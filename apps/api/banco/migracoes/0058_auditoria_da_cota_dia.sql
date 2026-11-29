-- Entrega 6.81: a auditoria de `cota_dia` (os dias da cota, 6.72) passa a guardar a unidade: o dia não tem `unidade_id`, então a função acha a unidade pela `cota_id`.
-- É a função da 0038 (a mais recente; nenhuma migração depois dela a redefine) com um ramo a mais, antes do ramo do militar. A auditoria das outras tabelas não muda.
-- Roda numa transação só (a do migrador), é idempotente (`create or replace`) e não usa `public.` (vale para o real e para o espelho).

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
    coalesce(r ->> 'id', r ->> 'codigo', (r ->> 'escala_id') || ':' || (r ->> 'servico_id')),
    lower(tg_op),
    case when tg_op = 'INSERT' then null else to_jsonb(old) end,
    case when tg_op = 'DELETE' then null else to_jsonb(new) end
  );
  return null;
end $$;
