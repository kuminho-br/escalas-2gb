-- Entrega 6.98.7: a mudança de cima. Toda gravação no item de origem que tem adaptação aberta embaixo vira uma MUDANÇA, com um AVISO por adaptação. O gestor da dona pode FORÇAR a mudança: o item fica
-- travado (a trava do item, da 6.98.6) e cada adaptação ganha uma GUARDA a partir do mês seguinte, que não sai sozinha com a trava: a unidade escolhe voltar a usá-la. A guarda entra na
-- `adaptacao_cede` da 0067, e com isso o encobrimento e as funções *_em_vigor a respeitam. Roda numa transação só, é idempotente e não usa o prefixo do esquema (vale para o real e para o espelho).

-- 1. a mudança feita na dona (as gravações da mesma pessoa, no mesmo item e no mesmo dia somam numa só)
create table if not exists mudanca_de_cima (
  id uuid primary key default gen_random_uuid(),
  assunto text not null check (assunto in ('servicos', 'guarnicoes', 'escalas')),
  item_id uuid not null,
  unidade_id uuid not null references unidade (id),
  o_que text[] not null,
  modo text not null default 'avisar' check (modo in ('avisar', 'forcar')),
  feita_por uuid not null references usuario (id),
  feita_em timestamptz not null default now(),
  forcada_por uuid references usuario (id),
  forcada_em timestamptz,
  check ((modo = 'forcar') = (forcada_em is not null))
);
create index if not exists mudanca_de_cima_do_item on mudanca_de_cima (item_id, feita_em desc);

-- 2. o aviso a cada adaptação direta do item (a `unidade_id` é a da cópia)
create table if not exists aviso_de_mudanca (
  id uuid primary key default gen_random_uuid(),
  mudanca_id uuid not null references mudanca_de_cima (id) on delete cascade,
  adaptacao_id uuid not null,
  unidade_id uuid not null references unidade (id),
  lido_em timestamptz,
  lido_por uuid references usuario (id),
  unique (mudanca_id, adaptacao_id)
);
create index if not exists aviso_de_mudanca_por_ler on aviso_de_mudanca (adaptacao_id) where lido_em is null;

-- 3. a guarda aberta por uma mudança forçada: do mês `desde` até `ate` (nulo: até a unidade voltar a usar a adaptação)
create table if not exists adaptacao_guardada (
  id uuid primary key default gen_random_uuid(),
  assunto text not null check (assunto in ('servicos', 'guarnicoes', 'escalas')),
  adaptacao_id uuid not null,
  unidade_id uuid not null references unidade (id),
  mudanca_id uuid not null references mudanca_de_cima (id),
  desde date not null check (extract(day from desde) = 1),
  ate date check (ate is null or extract(day from ate) = 1),
  check (ate is null or ate >= desde)
);
create unique index if not exists adaptacao_guardada_aberta on adaptacao_guardada (adaptacao_id) where ate is null;
create index if not exists adaptacao_guardada_da_copia on adaptacao_guardada (adaptacao_id);

-- a auditoria, no padrão das outras tabelas (a unidade vem do `unidade_id` da própria linha)
do $$
declare
  t text;
begin
  foreach t in array array['mudanca_de_cima', 'aviso_de_mudanca', 'adaptacao_guardada'] loop
    execute format('drop trigger if exists auditoria_registro on %I', t);
    execute format('create trigger auditoria_registro after insert or update or delete on %I for each row execute function registrar_auditoria()', t);
  end loop;
end $$;

-- 4. o que vale no mês passa a contar a guarda
-- A cópia está guardada no mês? Há guarda dela cobrindo o mês e nada lançado com a cópia nele: forçar não esconde o já lançado.
create or replace function adaptacao_guardada_no_mes(p_assunto text, p_copia uuid, p_mes date) returns boolean
language sql stable as $$
  select exists (
    select 1 from adaptacao_guardada g
     where g.assunto = p_assunto and g.adaptacao_id = p_copia and g.desde <= p_mes and (g.ate is null or g.ate >= p_mes)
       and not mes_com_dados(p_assunto, p_copia, g.unidade_id, p_mes, false)
  )
$$;

-- A da 0067 (o mês montado com a origem enquanto a trava valia), mais a guarda da mudança forçada.
create or replace function adaptacao_cede(p_assunto text, p_copia uuid, p_origem uuid, p_unidade uuid, p_mes date) returns boolean
language sql stable as $$
  select (mes_com_dados(p_assunto, p_origem, p_unidade, p_mes, true) and not mes_com_dados(p_assunto, p_copia, p_unidade, p_mes, false))
      or adaptacao_guardada_no_mes(p_assunto, p_copia, p_mes)
$$;
