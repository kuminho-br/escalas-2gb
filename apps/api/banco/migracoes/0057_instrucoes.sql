-- Entrega 6.88: o módulo Instruções (etapa 1, "Instrução do dia"): o cronograma da unidade, o material (arquivo ou link), a leitura de cada militar, o registro do adjunto de dia e a presença de quem estava de serviço.
-- O depósito de arquivos guarda o conteúdo no Postgres (`bytea`, até 4 MB: o corpo de um pedido na Vercel vai até 4,5 MB), como o modelo de impressão já faz.
-- Roda numa transação só (a do migrador), é idempotente e não usa `public.` (vale para o real e para o espelho).

-- 1. o depósito de arquivos: o material de hoje, e as fotos e o Acervo depois
create table if not exists arquivo (
  id uuid primary key default gen_random_uuid(),
  unidade_id uuid not null references unidade (id),
  nome text not null,
  tipo text not null,
  tamanho int not null check (tamanho > 0 and tamanho <= 4194304),
  conteudo bytea not null,
  enviado_por uuid references usuario (id),
  enviado_em timestamptz not null default now()
);
create index if not exists arquivo_da_unidade on arquivo (unidade_id);

-- 2. a instrução: um tema e um período (uma semana é o comum); quem ministra é texto livre
create table if not exists instrucao (
  id uuid primary key default gen_random_uuid(),
  unidade_id uuid not null references unidade (id),
  titulo text not null,
  objetivo text not null default '',
  inicio date not null,
  fim date not null,
  quem_ministra text not null,
  cadastrada_por uuid references usuario (id),
  cadastrada_em timestamptz not null default now(),
  check (fim >= inicio)
);
create index if not exists instrucao_da_unidade on instrucao (unidade_id, inicio);

-- 3. o material: link ou arquivo. Apagar o arquivo deixa o material, marcado como "arquivo apagado" (o gatilho abaixo); por isso a conta do check é de um entre link, arquivo e apagado.
create table if not exists instrucao_material (
  id uuid primary key default gen_random_uuid(),
  instrucao_id uuid not null references instrucao (id) on delete cascade,
  titulo text not null,
  link text,
  arquivo_id uuid references arquivo (id) on delete set null,
  arquivo_apagado boolean not null default false,
  ordem int not null default 0,
  check ((link is not null)::int + (arquivo_id is not null)::int + arquivo_apagado::int = 1)
);
create index if not exists instrucao_material_da_instrucao on instrucao_material (instrucao_id, ordem);

create or replace function instrucao_arquivo_apagado() returns trigger language plpgsql as $$
begin
  update instrucao_material set arquivo_id = null, arquivo_apagado = true where arquivo_id = old.id;
  return old;
end $$;
drop trigger if exists instrucao_arquivo_apagado on arquivo;
create trigger instrucao_arquivo_apagado before delete on arquivo for each row execute function instrucao_arquivo_apagado();

-- 4. a leitura: uma por militar e instrução; `pelo_proprio` falso quando a SICT registrou por ele. A coluna `id` existe só para a auditoria gravar o registro (a chave é a dupla).
create table if not exists instrucao_leitura (
  id uuid not null unique default gen_random_uuid(),
  instrucao_id uuid not null references instrucao (id) on delete cascade,
  militar_id uuid not null references militar (id),
  lida_em timestamptz not null default now(),
  registrada_por uuid references usuario (id),
  pelo_proprio boolean not null default true,
  primary key (instrucao_id, militar_id)
);

-- 5. o registro do adjunto: um por instrução, unidade e dia; o adjunto escolhido fica guardado
create table if not exists instrucao_aplicacao (
  id uuid primary key default gen_random_uuid(),
  instrucao_id uuid not null references instrucao (id) on delete cascade,
  unidade_id uuid not null references unidade (id),
  data date not null,
  horario time not null,
  quem_ministrou text not null default '',
  adjunto_id uuid references militar (id),
  registrada_por uuid references usuario (id),
  enviada_em timestamptz not null default now(),
  observacao text,
  unique (instrucao_id, unidade_id, data)
);

-- 6. a presença: a lista de quem estava de serviço, guardada como estava ao enviar
create table if not exists instrucao_participacao (
  id uuid not null unique default gen_random_uuid(),
  aplicacao_id uuid not null references instrucao_aplicacao (id) on delete cascade,
  militar_id uuid not null references militar (id),
  presente boolean not null,
  motivo text,
  primary key (aplicacao_id, militar_id)
);

-- 7. a função do adjunto de dia, por unidade (herdada da unidade de cima mais próxima que tenha escolhido)
create table if not exists instrucao_config (
  id uuid not null unique default gen_random_uuid(),
  unidade_id uuid primary key references unidade (id),
  funcao_adjunto_id uuid references funcao (id)
);

-- a auditoria das tabelas novas, no padrão das outras. A do `arquivo` fica de fora: a linha leva o conteúdo (até 4 MB), e a auditoria o copiaria inteiro a cada gravação; quem enviou e quando já está na própria linha.
do $$
declare
  alvo text;
begin
  foreach alvo in array array['instrucao', 'instrucao_material', 'instrucao_leitura', 'instrucao_aplicacao', 'instrucao_participacao', 'instrucao_config'] loop
    execute format('drop trigger if exists auditoria_registro on %I', alvo);
    execute format('create trigger auditoria_registro after insert or update or delete on %I for each row execute function registrar_auditoria()', alvo);
  end loop;
end $$;
