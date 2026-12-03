-- Entrega 6.102.4: as missões cadastradas pelo gestor ou pelo auxiliar administrativo. A lista de destinatários se grava no cadastro (quem estava na unidade, na equipe ou no nível de acesso naquele dia) e não
-- cresce depois. A missão cancelada e a pessoa tirada saem das telas e continuam no banco. No modo "uma vez basta" o cumprimento é da missão; no "cada um", de cada destinatário.
-- As colunas de "quem" (menos o autor) ficam fora de qualquer check: apagar o militar que marcou, tirou ou cancelou esvazia a coluna e não leva a missão dos outros (6.13).
-- Roda numa transação só, é idempotente e não usa o prefixo do esquema (vale para o real e para o espelho).
create table if not exists missao (
  id uuid primary key default gen_random_uuid(),
  unidade_id uuid not null references unidade (id),
  autor_id uuid not null references usuario (id),
  texto text not null check (char_length(texto) between 1 and 200),
  prazo date,
  modo text not null check (modo in ('cada_um', 'uma_vez')),
  destino text not null check (destino in ('pessoa', 'unidade', 'equipe', 'nivel', 'lista')),
  destino_unidade_id uuid references unidade (id),
  destino_so_a_unidade boolean not null default false,
  destino_equipe_id uuid references equipe (id),
  destino_papel text check (destino_papel in ('gestor', 'escalante')),
  criada_em timestamptz not null default now(),
  cancelada_em timestamptz,
  cancelada_por uuid references usuario (id),
  cumprida_em timestamptz,
  cumprida_por uuid references militar (id),
  marcada_por uuid references usuario (id),
  constraint missao_cumprida_so_uma_vez check (cumprida_em is null or modo = 'uma_vez'),
  constraint missao_unidade_do_destino check ((destino_unidade_id is not null) = (destino in ('unidade', 'equipe', 'nivel'))),
  constraint missao_equipe_do_destino check ((destino_equipe_id is not null) = (destino = 'equipe')),
  constraint missao_nivel_do_destino check ((destino_papel is not null) = (destino = 'nivel'))
);
create index if not exists missao_do_autor on missao (autor_id);

create table if not exists missao_destinatario (
  -- a auditoria precisa de um id
  id uuid not null unique default gen_random_uuid(),
  missao_id uuid not null references missao (id) on delete cascade,
  militar_id uuid not null references militar (id),
  incluido_em timestamptz not null default now(),
  tirado_em timestamptz,
  tirado_por uuid references usuario (id),
  cumprida_em timestamptz,
  marcada_por uuid references usuario (id),
  primary key (missao_id, militar_id)
);
create index if not exists missao_destinatario_do_militar on missao_destinatario (militar_id);

create or replace function missao_destinatario_sem_cumprimento_unico() returns trigger language plpgsql as $$
begin
  if new.cumprida_em is not null and exists (select 1 from missao m where m.id = new.missao_id and m.modo = 'uma_vez') then
    raise exception 'Na missão que uma vez basta, o cumprimento fica na própria missão.';
  end if;
  return new;
end $$;
drop trigger if exists missao_destinatario_cumprimento on missao_destinatario;
create trigger missao_destinatario_cumprimento before insert or update on missao_destinatario
  for each row execute function missao_destinatario_sem_cumprimento_unico();

drop trigger if exists auditoria_registro on missao;
create trigger auditoria_registro after insert or update or delete on missao
  for each row execute function registrar_auditoria();
drop trigger if exists auditoria_registro on missao_destinatario;
create trigger auditoria_registro after insert or update or delete on missao_destinatario
  for each row execute function registrar_auditoria();
