-- Entrega 6.236: a marca "Entra nos blocos" decidida por unidade. A escala herdada entra nos blocos do voluntariado de cada unidade com a marca que vale para ela: a unidade de baixo liga ou desliga a marca só
-- para ela, e a trava "Voluntariado" de uma unidade de cima deixa as marcas de baixo guardadas, sem valer. A marca da dona continua na coluna `escala.monta_blocos_voluntariado`; esta tabela guarda só a
-- das unidades que não são a dona da escala. A chave é (escala, unidade): uma marca por unidade e escala.
-- A auditoria desta tabela precisa de um `registro_id` e a chave composta não tem `id`: a função da 0058 (a mais recente; nenhuma migração depois dela a redefine) ganha, por último no `coalesce`, o par
-- escala:unidade; o resto dela não muda. Roda numa transação só (a do migrador), é idempotente e não usa o prefixo do esquema (vale para o real e para o espelho).

create table if not exists marca_de_blocos (
  escala_id uuid not null references escala (id) on delete cascade,
  unidade_id uuid not null references unidade (id),
  monta boolean not null,
  definida_por uuid references usuario (id),
  definida_em timestamptz not null default now(),
  primary key (escala_id, unidade_id)
);
create index if not exists marca_de_blocos_da_unidade on marca_de_blocos (unidade_id);

create or replace function registrar_auditoria() returns trigger language plpgsql as $$
declare
  r jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  unidade uuid := (r ->> 'unidade_id')::uuid;
  militar uuid;
begin
  if unidade is null and tg_table_name = 'unidade' then
    unidade := (r ->> 'id')::uuid;
  end if;
  if unidade is null and r ? 'escala_id' then
    select e.unidade_id into unidade from escala e where e.id = (r ->> 'escala_id')::uuid;
  end if;
  if unidade is null and r ? 'alocacao_id' then
    select e.unidade_id into unidade
      from alocacao a join escala e on e.id = a.escala_id where a.id = (r ->> 'alocacao_id')::uuid;
  end if;
  if unidade is null and r ? 'versao_id' then
    select e.unidade_id into unidade
      from escala_vinculo_versao v join escala e on e.id = v.escala_id where v.id = (r ->> 'versao_id')::uuid;
  end if;
  if unidade is null and r ? 'guarnicao_versao_id' then
    select g.unidade_id into unidade
      from guarnicao_versao v join guarnicao g on g.id = v.guarnicao_id where v.id = (r ->> 'guarnicao_versao_id')::uuid;
  end if;
  if unidade is null and r ? 'guarnicao_id' then
    select g.unidade_id into unidade from guarnicao g where g.id = (r ->> 'guarnicao_id')::uuid;
  end if;
  if unidade is null and r ? 'servico_id' then
    select s.unidade_id into unidade from servico s where s.id = (r ->> 'servico_id')::uuid;
  end if;
  if unidade is null and r ? 'mes_id' then
    select m.unidade_id into unidade from oficiais_mes m where m.id = (r ->> 'mes_id')::uuid;
  end if;
  if unidade is null and r ? 'cota_id' then
    select c.unidade_id into unidade from cota c where c.id = (r ->> 'cota_id')::uuid;
  end if;
  if unidade is null then
    militar := case when tg_table_name = 'militar' then (r ->> 'id')::uuid else (r ->> 'militar_id')::uuid end;
    if militar is not null then
      -- rastreio mais recente do militar
      select l.unidade_id into unidade from rastreio l
       where l.militar_id = militar order by l.desde desc limit 1;
    end if;
  end if;

  insert into auditoria (usuario_id, unidade_id, tabela, registro_id, acao, antes, depois)
  values (
    nullif(current_setting('app.usuario_id', true), '')::uuid,
    unidade,
    tg_table_name,
    coalesce(r ->> 'id', r ->> 'codigo', (r ->> 'escala_id') || ':' || (r ->> 'servico_id'), (r ->> 'escala_id') || ':' || (r ->> 'unidade_id')),
    lower(tg_op),
    case when tg_op = 'INSERT' then null else to_jsonb(old) end,
    case when tg_op = 'DELETE' then null else to_jsonb(new) end
  );
  return null;
end $$;

-- a auditoria, no padrão das outras tabelas (a unidade vem do `unidade_id` da própria linha)
drop trigger if exists auditoria_registro on marca_de_blocos;
create trigger auditoria_registro after insert or update or delete on marca_de_blocos
  for each row execute function registrar_auditoria();
