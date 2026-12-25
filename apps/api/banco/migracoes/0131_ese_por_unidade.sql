-- Entrega 6.268.1: o bloco "No ESE" de cada unidade na guarnição. As marcas do ESE de uma guarnição passam a ser DE CADA UNIDADE: o lançamento, a função do ESE de cada função da composição e a função do ESE de cada
-- combinação (a função principal mais as acumuladas). Cada unidade tem duas exportações por guarnição: a `normal` e a `acumulada`. O que a unidade não marca vem da unidade de cima mais próxima que marcou (a regra
-- está em `apps/api/src/ese/blocos.ts`). Esta migração só CRIA e COPIA: o código de antes ignora as tabelas novas e segue lendo `guarnicao.ese_lancamento_id` e `guarnicao_funcao_ese`, que ficam no banco (saem numa limpeza futura).
--  - `guarnicao_ese`: o bloco de uma guarnição numa unidade, num modo. `lancamento_id` nulo quer dizer "segue o de cima" (o bloco só guarda funções). A guarnição some junto com os blocos dela (`on delete cascade`):
--    assim o código de antes, que apaga a guarnição de uma adaptação desfeita, não esbarra nas linhas novas.
--  - `guarnicao_ese_funcao`: a função do ESE de uma função da composição, sozinha (`acumuladas` = '{}') ou numa combinação (as acumuladas, sem repetir e em ordem crescente).
--  - a cópia: cada guarnição com lançamento vira um bloco normal da unidade dona, e as funções do ESE que são filhas desse lançamento viram linhas simples. As guardadas de outro lançamento não vão.
-- Roda numa transação só (a do migrador), é idempotente e não usa o prefixo do esquema (vale para o real e para o espelho).

-- (1) As acumuladas vêm sem repetição e em ordem crescente (um uuid só é maior que o anterior): a mesma combinação tem sempre a mesma chave.
create or replace function ese_acumuladas_em_ordem(a uuid[]) returns boolean language sql immutable as $$
  select a is not null and array_position(a, null) is null and not exists (
    select 1 from unnest(a) with ordinality as x(v, i) join unnest(a) with ordinality as y(v, i) on y.i = x.i + 1 where y.v <= x.v
  )
$$;

-- (2) O bloco "No ESE" de uma guarnição numa unidade.
create table if not exists guarnicao_ese (
  id uuid primary key default gen_random_uuid(),
  guarnicao_id uuid not null references guarnicao (id) on delete cascade,
  unidade_id uuid not null references unidade (id),
  modo text not null check (modo in ('normal', 'acumulada')),
  lancamento_id uuid references ese_item (id),
  unique (guarnicao_id, unidade_id, modo)
);
create index if not exists guarnicao_ese_da_unidade on guarnicao_ese (unidade_id);

create or replace function guarnicao_ese_confere() returns trigger language plpgsql as $$
begin
  if new.lancamento_id is not null and not ese_item_do_tipo(new.lancamento_id, 'lancamento') then
    raise exception 'O item do ESE não é do tipo certo para este campo.';
  end if;
  return new;
end $$;
drop trigger if exists guarnicao_ese_confere on guarnicao_ese;
create trigger guarnicao_ese_confere before insert or update of lancamento_id on guarnicao_ese
  for each row execute function guarnicao_ese_confere();

drop trigger if exists auditoria_registro on guarnicao_ese;
create trigger auditoria_registro after insert or update or delete on guarnicao_ese
  for each row execute function registrar_auditoria();

-- (3) A função do ESE de uma função (ou combinação) no bloco.
create table if not exists guarnicao_ese_funcao (
  id uuid primary key default gen_random_uuid(),
  guarnicao_ese_id uuid not null references guarnicao_ese (id) on delete cascade,
  funcao_id uuid not null references funcao (id),
  acumuladas uuid[] not null default '{}',
  ese_funcao_id uuid not null references ese_item (id),
  constraint guarnicao_ese_funcao_acumuladas_em_ordem check (ese_acumuladas_em_ordem(acumuladas)),
  unique (guarnicao_ese_id, funcao_id, acumuladas)
);

-- a função do ESE é do tipo função e, havendo lançamento no bloco, é filha dele. Só confere a linha que se grava: trocar o lançamento do bloco depois não mexe nas linhas (ficam guardadas e deixam de valer).
-- Bloco sem lançamento (segue o de cima): quem confere que a função é do lançamento que vale é a API.
create or replace function guarnicao_ese_funcao_confere() returns trigger language plpgsql as $$
declare
  lancamento uuid;
begin
  if not ese_item_do_tipo(new.ese_funcao_id, 'funcao') then
    raise exception 'O item do ESE não é do tipo certo para este campo.';
  end if;
  select lancamento_id into lancamento from guarnicao_ese where id = new.guarnicao_ese_id;
  if lancamento is not null and (select pai_id from ese_item where id = new.ese_funcao_id) is distinct from lancamento then
    raise exception 'Esta função do ESE não pertence ao lançamento da guarnição.';
  end if;
  return new;
end $$;
drop trigger if exists guarnicao_ese_funcao_confere on guarnicao_ese_funcao;
create trigger guarnicao_ese_funcao_confere before insert or update on guarnicao_ese_funcao
  for each row execute function guarnicao_ese_funcao_confere();

drop trigger if exists auditoria_registro on guarnicao_ese_funcao;
create trigger auditoria_registro after insert or update or delete on guarnicao_ese_funcao
  for each row execute function registrar_auditoria();

-- (4) A cópia das marcas de hoje: são da unidade dona da guarnição, que é quem as fez. `on conflict do nothing` deixa a migração rodar de novo sem repetir linha.
insert into guarnicao_ese (guarnicao_id, unidade_id, modo, lancamento_id)
select g.id, g.unidade_id, 'normal', g.ese_lancamento_id from guarnicao g where g.ese_lancamento_id is not null
on conflict (guarnicao_id, unidade_id, modo) do nothing;

insert into guarnicao_ese_funcao (guarnicao_ese_id, funcao_id, acumuladas, ese_funcao_id)
select b.id, f.funcao_id, '{}', f.ese_funcao_id
  from guarnicao_funcao_ese f
  join guarnicao g on g.id = f.guarnicao_id and g.ese_lancamento_id is not null
  join guarnicao_ese b on b.guarnicao_id = g.id and b.unidade_id = g.unidade_id and b.modo = 'normal'
  join ese_item i on i.id = f.ese_funcao_id and i.pai_id = g.ese_lancamento_id
on conflict (guarnicao_ese_id, funcao_id, acumuladas) do nothing;
