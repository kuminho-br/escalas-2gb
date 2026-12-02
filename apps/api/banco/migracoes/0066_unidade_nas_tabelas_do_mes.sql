-- Entrega 6.98.3: a unidade nas tabelas do mês. A alocação, a remoção, o estado da escala e o dia vermelho passam a guardar a unidade em que foram lançados (hoje, sempre a dona da escala; com serviços,
-- guarnições e escalas descendo, na 6.98.4, várias unidades usam a mesma escala). A migração só PREENCHE a coluna nova com a dona da escala de cada linha: não apaga nem muda mais nada.
-- (A `escala_previa` do desenho já não existe: a 0046 a fundiu em `escala_estado`.) O expediente do Adm fica sem escala (6.40): a unidade dele é a do serviço.
-- Roda numa transação só (a do migrador), é idempotente e não usa o prefixo do esquema (vale para o real e para o espelho).

-- 1. a coluna, preenchida com a dona da escala (ou do serviço, na linha sem escala)
alter table alocacao add column if not exists unidade_id uuid references unidade (id);
alter table remocao add column if not exists unidade_id uuid references unidade (id);
alter table escala_estado add column if not exists unidade_id uuid references unidade (id);
alter table dia_vermelho add column if not exists unidade_id uuid references unidade (id);

-- o preenchimento não pode deixar rastro nem refazer a conferência de cada linha antiga: a auditoria e o gatilho de coerência da alocação ficam desligados só durante ele
alter table alocacao disable trigger auditoria_registro;
alter table alocacao disable trigger alocacao_coerencia;
alter table remocao disable trigger auditoria_registro;
alter table escala_estado disable trigger auditoria_registro;
alter table dia_vermelho disable trigger auditoria_registro;

update alocacao x set unidade_id = coalesce((select e.unidade_id from escala e where e.id = x.escala_id), (select s.unidade_id from servico s where s.id = x.servico_id)) where x.unidade_id is null;
update remocao x set unidade_id = coalesce((select e.unidade_id from escala e where e.id = x.escala_id), (select s.unidade_id from servico s where s.id = x.servico_id)) where x.unidade_id is null;
update escala_estado x set unidade_id = e.unidade_id from escala e where e.id = x.escala_id and x.unidade_id is null;
update dia_vermelho x set unidade_id = e.unidade_id from escala e where e.id = x.escala_id and x.unidade_id is null;

alter table alocacao enable trigger auditoria_registro;
alter table alocacao enable trigger alocacao_coerencia;
alter table remocao enable trigger auditoria_registro;
alter table escala_estado enable trigger auditoria_registro;
alter table dia_vermelho enable trigger auditoria_registro;

-- aviso (não falha): linha cujo serviço é de uma unidade diferente da dona da escala; a coluna fica com a dona da escala (a 6.98.3 não muda nenhum resultado quando não há nenhuma)
do $$
declare
  n_aloc int;
  n_rem int;
begin
  select count(*) into n_aloc from alocacao a join escala e on e.id = a.escala_id join servico s on s.id = a.servico_id where e.unidade_id <> s.unidade_id;
  select count(*) into n_rem from remocao r join escala e on e.id = r.escala_id join servico s on s.id = r.servico_id where e.unidade_id <> s.unidade_id;
  if n_aloc + n_rem > 0 then
    raise notice 'Linhas com o serviço de outra unidade que a dona da escala: % alocação(ões) e % remoção(ões).', n_aloc, n_rem;
  end if;
end $$;

-- 2. nenhuma linha pode ficar sem unidade: se ficar, a migração inteira falha
do $$
declare
  t text;
  sobrou boolean;
begin
  foreach t in array array['alocacao', 'remocao', 'escala_estado', 'dia_vermelho'] loop
    execute format('select exists (select 1 from %I where unidade_id is null)', t) into sobrou;
    if sobrou then
      raise exception 'Linha de % sem escala: confira antes de migrar.', t;
    end if;
  end loop;
end $$;

alter table alocacao alter column unidade_id set not null;
alter table remocao alter column unidade_id set not null;
alter table escala_estado alter column unidade_id set not null;
alter table dia_vermelho alter column unidade_id set not null;

create index if not exists alocacao_unidade on alocacao (unidade_id);
create index if not exists remocao_unidade on remocao (unidade_id);
create index if not exists escala_estado_unidade on escala_estado (unidade_id);
create index if not exists dia_vermelho_unidade on dia_vermelho (unidade_id);

-- 3. as chaves do mês passam a ter a unidade (a do estado e a do dia vermelho; as únicas da alocação e da remoção ficam: o militar não tem o mesmo turno em duas unidades)
do $$
declare
  nome text;
begin
  if not exists (
    select 1 from pg_index i join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any (i.indkey)
     where i.indrelid = to_regclass(current_schema() || '.escala_estado') and i.indisprimary and a.attname = 'unidade_id'
  ) then
    select conname into nome from pg_constraint where conrelid = to_regclass(current_schema() || '.escala_estado') and contype = 'p';
    execute format('alter table escala_estado drop constraint %I', nome);
    alter table escala_estado add primary key (escala_id, unidade_id, mes);
  end if;
  if not exists (
    select 1 from pg_index i join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any (i.indkey)
     where i.indrelid = to_regclass(current_schema() || '.dia_vermelho') and i.indisprimary and a.attname = 'unidade_id'
  ) then
    select conname into nome from pg_constraint where conrelid = to_regclass(current_schema() || '.dia_vermelho') and contype = 'p';
    execute format('alter table dia_vermelho drop constraint %I', nome);
    alter table dia_vermelho add primary key (escala_id, unidade_id, dia);
  end if;
end $$;

-- 4. o gatilho: quem grava sem a unidade recebe a dona da escala (ou do serviço, no expediente sem escala); a unidade que vem precisa ser a dona ou uma de baixo dela
create or replace function unidade_do_mes() returns trigger language plpgsql as $$
declare
  dona uuid;
begin
  if new.escala_id is not null then
    select e.unidade_id into dona from escala e where e.id = new.escala_id;
  elsif tg_table_name in ('alocacao', 'remocao') then
    select s.unidade_id into dona from servico s where s.id = new.servico_id;
  end if;
  if new.unidade_id is null then
    new.unidade_id := dona;
    return new;
  end if;
  if dona is not null and not exists (select 1 from unidade d join unidade u on u.id = new.unidade_id where d.id = dona and d.caminho @> u.caminho) then
    raise exception 'A unidade precisa ser a dona da escala ou uma de baixo dela.';
  end if;
  return new;
end $$;

drop trigger if exists unidade_do_mes on alocacao;
create trigger unidade_do_mes before insert or update of unidade_id, escala_id, servico_id on alocacao for each row execute function unidade_do_mes();
drop trigger if exists unidade_do_mes on remocao;
create trigger unidade_do_mes before insert or update of unidade_id, escala_id, servico_id on remocao for each row execute function unidade_do_mes();
drop trigger if exists unidade_do_mes on escala_estado;
create trigger unidade_do_mes before insert or update of unidade_id, escala_id on escala_estado for each row execute function unidade_do_mes();
drop trigger if exists unidade_do_mes on dia_vermelho;
create trigger unidade_do_mes before insert or update of unidade_id, escala_id on dia_vermelho for each row execute function unidade_do_mes();
