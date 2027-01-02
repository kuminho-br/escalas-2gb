-- 9.1.2: a guarnição como cadastro, preso ao modelo (ABS - SEDE e ABS - QCG são duas guarnições do modelo ABS). A fundação das guarnições do mesmo modelo no mesmo dia.
--
-- ADITIVA: o código de antes (o da 9.1.1, que só conhece `modelo_id`) roda com o banco de depois. O gatilho de transição `preencher_guarnicao()` põe a guarnição da unidade quando a gravação não a manda, e as
-- restrições únicas que passam a usar a guarnição dão, com uma guarnição só por modelo e unidade (o que existe hoje), o mesmo resultado das de antes. Por isso esta migração pode ir ANTES do deploy, com a
-- autorização do usuário. A ressalva está no fim do cabeçalho.
-- Roda numa transação: se qualquer linha não achar a guarnição dela, ou se a restrição nova não couber nos dados, ela volta atrás inteira.
--
-- O que ela faz:
--   1. a tabela `guarnicao` (modelo, unidade, nome, ativa) e o gatilho da auditoria;
--   2. a coluna `guarnicao_id` em 11 tabelas (permuta_item leva duas): meta_padrao_item, meta_dia_item, alocacao, alocacao_acumulo, alocacao_acumulo_retirado, remocao, funcao_padrao,
--      funcao_padrao_acumulo, guarnicao_baixa, ocorrencia_empenho, permuta_item;
--   3. o preenchimento: cada par (modelo de origem, unidade) que aparece em qualquer delas ganha uma guarnição com o nome do modelo; as colunas são preenchidas e o jsonb `remocao.acumulos` ganha `guarnicaoId`;
--   4. as restrições únicas passam a usar a guarnição; a baixa aberta é uma por guarnição;
--   5. o gatilho que confere o modelo da linha (o da guarnição ou uma adaptação dele) e o de transição que preenche a guarnição; a guarnição da meta é da unidade da meta;
--   6. `registrar_auditoria()` acha a unidade pela guarnição; o modelo renomeado leva as guarnições de nome automático.
--
-- A guarnição pertence ao modelo de ORIGEM (G6): a adaptação é outro modelo (`adapta_id`), a meta guarda o modelo de origem e a alocação o adaptado; as duas caem na mesma guarnição.
-- A unidade de cada linha (G7): a meta, pela versão ou pelo dia; a alocação, a remoção e a função padrão, pela unidade delas (o acúmulo e o retirado, pela alocação); o item da permuta, pela unidade da alocação dele (a
-- permuta entre seções tem a unidade de cima) e, sem alocação, pela da permuta; o empenho e a baixa, pela unidade que mais tinha ESTE modelo alocado no dia (e, sem alocação, a unidade dona dele).
--
-- RESSALVA (o que pode impedir a migração no banco real, e por isso se ensaia numa cópia antes): se uma mesma meta, ou um mesmo acúmulo, tinha ao mesmo tempo o modelo e uma adaptação dele, as duas linhas caem na
-- mesma guarnição e a restrição única nova recusa. Conferência antes de aplicar (tem de dar zero):
--   select count(*) from (select i.versao_id from meta_padrao_item i join modelo_guarnicao m on m.id = i.modelo_id group by i.versao_id, coalesce(m.adapta_id, m.id) having count(*) > 1) x;
--   select count(*) from (select i.meta_dia_id from meta_dia_item i join modelo_guarnicao m on m.id = i.modelo_id group by i.meta_dia_id, coalesce(m.adapta_id, m.id) having count(*) > 1) x;
-- Na mesma linha de raciocínio, a restrição única nova também recusa (e a migração aborta) se uma mesma alocação acumulava a mesma função no modelo e numa adaptação dele, ou se o mesmo empenho da mesma ocorrência tinha o
-- modelo e uma adaptação dele (as baixas abertas não colidem: cada modelo tinha uma só):
--   select count(*) from (select x.alocacao_id from alocacao_acumulo x join modelo_guarnicao m on m.id = x.modelo_id group by x.alocacao_id, coalesce(m.adapta_id, m.id), x.funcao_id having count(*) > 1) y;
--   select count(*) from (select e.ocorrencia_id from ocorrencia_empenho e join modelo_guarnicao m on m.id = e.modelo_id group by e.ocorrencia_id, coalesce(m.adapta_id, m.id) having count(*) > 1) y;

-- 1. as funções de apoio (a cadeia de adaptações do modelo e a unidade do modelo no dia)

-- o modelo, o de que ele é adaptação, o de que esse é adaptação… até o de origem (o último da lista)
create function cadeia_do_modelo(p_modelo uuid) returns uuid[] language sql stable as $$
  with recursive c (id, adapta_id, n) as (
    select id, adapta_id, 0 from modelo_guarnicao where id = p_modelo
    union all
    select m.id, m.adapta_id, c.n + 1 from modelo_guarnicao m join c on m.id = c.adapta_id where c.n < 20
  )
  select coalesce(array_agg(id order by n), '{}'::uuid[]) from c
$$;

-- o modelo de origem (o que não é adaptação de nenhum outro)
create function modelo_de_origem(p_modelo uuid) returns uuid language sql stable as $$
  select (cadeia_do_modelo(p_modelo))[cardinality(cadeia_do_modelo(p_modelo))]
$$;

-- o modelo de origem e todas as adaptações dele
create function modelos_da_origem(p_modelo uuid) returns setof uuid language sql stable as $$
  with recursive d (id, n) as (
    select modelo_de_origem(p_modelo), 0
    union all
    select m.id, d.n + 1 from modelo_guarnicao m join d on m.adapta_id = d.id where d.n < 20
  )
  select id from d
$$;

-- G7: a unidade do empenho e da baixa é a que mais tinha ESTE modelo alocado no dia (no empate, a de menor id); sem alocação, a unidade dona dele. O modelo é o da linha, e não o de origem: duas adaptações do mesmo
-- modelo (uma em cada seção) são modelos diferentes para a baixa e o empenho, e cada uma fica na guarnição da seção dela.
create function unidade_do_modelo_no_dia(p_modelo uuid, p_dia date) returns uuid language sql stable as $$
  select coalesce(
    (select a.unidade_id from alocacao a
      where a.modelo_id = p_modelo and a.data = p_dia
      group by a.unidade_id order by count(*) desc, a.unidade_id limit 1),
    (select m.unidade_id from modelo_guarnicao m where m.id = p_modelo))
$$;

-- 2. a tabela nova

create table guarnicao (
  id uuid primary key default gen_random_uuid(),
  modelo_id uuid not null references modelo_guarnicao (id),
  unidade_id uuid not null references unidade (id),
  nome text not null check (btrim(nome) <> ''),
  ativa boolean not null default true,
  criada_em timestamptz not null default now(),
  unique (unidade_id, modelo_id, nome)
);
create index guarnicao_do_modelo on guarnicao (modelo_id);
create trigger auditoria_registro after insert or update or delete on guarnicao for each row execute function registrar_auditoria();

-- a guarnição da unidade para o modelo: a ativa, se há uma só; cria a do nome do modelo se não há nenhuma (com "<modelo> 2", "<modelo> 3"… se o nome é de uma desativada);
-- recusa se há mais de uma. O modelo vale pelo de origem (a adaptação cai na guarnição do modelo dela).
create function guarnicao_da_unidade(p_modelo uuid, p_unidade uuid) returns uuid language plpgsql as $$
declare
  cadeia uuid[] := cadeia_do_modelo(p_modelo);
  origem uuid := cadeia[cardinality(cadeia)];
  ativas uuid[];
  base text;
  candidato text;
  n int := 1;
  criada uuid;
begin
  select array_agg(g.id order by g.criada_em, g.id) into ativas from guarnicao g where g.unidade_id = p_unidade and g.ativa and g.modelo_id = any (cadeia);
  if cardinality(ativas) = 1 then
    return ativas[1];
  elsif cardinality(ativas) > 1 then
    raise exception 'Este modelo tem mais de uma guarnição na unidade: escolha qual.';
  end if;
  select m.nome into base from modelo_guarnicao m where m.id = origem;
  candidato := base;
  while exists (select 1 from guarnicao g where g.unidade_id = p_unidade and g.modelo_id = origem and g.nome = candidato) loop
    n := n + 1;
    candidato := base || ' ' || n;
  end loop;
  insert into guarnicao (modelo_id, unidade_id, nome) values (origem, p_unidade, candidato) returning id into criada;
  return criada;
end $$;

-- 3. as colunas `guarnicao_id`

alter table meta_padrao_item add column guarnicao_id uuid references guarnicao (id);
alter table meta_dia_item add column guarnicao_id uuid references guarnicao (id);
alter table alocacao add column guarnicao_id uuid references guarnicao (id);
alter table alocacao_acumulo add column guarnicao_id uuid references guarnicao (id);
alter table alocacao_acumulo_retirado add column guarnicao_id uuid references guarnicao (id);
alter table remocao add column guarnicao_id uuid references guarnicao (id);
alter table funcao_padrao add column guarnicao_id uuid references guarnicao (id);
alter table funcao_padrao_acumulo add column guarnicao_id uuid references guarnicao (id);
alter table guarnicao_baixa add column guarnicao_id uuid references guarnicao (id);
alter table ocorrencia_empenho add column guarnicao_id uuid references guarnicao (id);
alter table permuta_item add column guarnicao_original_id uuid references guarnicao (id), add column guarnicao_depois_id uuid references guarnicao (id);

-- 4. a unidade de cada linha, para o gatilho de transição (e, por ele, o preenchimento)
create function unidade_da_linha_da_guarnicao(p_tabela text, p_linha jsonb, p_modelo uuid) returns uuid language plpgsql stable as $$
declare
  unidade uuid;
begin
  if p_tabela = 'meta_padrao_item' then
    select v.unidade_id into unidade from meta_padrao_versao v where v.id = (p_linha ->> 'versao_id')::uuid;
  elsif p_tabela = 'meta_dia_item' then
    select d.unidade_id into unidade from meta_dia d where d.id = (p_linha ->> 'meta_dia_id')::uuid;
  elsif p_tabela in ('alocacao_acumulo', 'alocacao_acumulo_retirado') then
    select a.unidade_id into unidade from alocacao a where a.id = (p_linha ->> 'alocacao_id')::uuid;
  elsif p_tabela = 'permuta_item' then
    -- a permuta entre seções tem a unidade de cima: cada lado é da unidade da alocação dele (sem alocação, a da permuta)
    select coalesce((select a.unidade_id from alocacao a where a.id = (p_linha ->> 'alocacao_id')::uuid), (select p.unidade_id from permuta p where p.id = (p_linha ->> 'permuta_id')::uuid)) into unidade;
  elsif p_tabela = 'guarnicao_baixa' then
    unidade := unidade_do_modelo_no_dia(p_modelo, ((p_linha ->> 'desde')::timestamptz at time zone 'America/Recife')::date);
  elsif p_tabela = 'ocorrencia_empenho' then
    unidade := unidade_do_modelo_no_dia(p_modelo, ((p_linha ->> 'empenhada_em')::timestamptz at time zone 'America/Recife')::date);
  else
    -- alocacao, remocao, funcao_padrao e funcao_padrao_acumulo têm a unidade na própria linha
    unidade := (p_linha ->> 'unidade_id')::uuid;
  end if;
  return unidade;
end $$;

-- 5. o preenchimento dos dados que já existem. Nada disto é ação de usuário: a auditoria e os gatilhos de coerência das tabelas ficam de lado só aqui (a alocação que já existe continua valendo como está).
alter table meta_padrao_item disable trigger auditoria_registro;
alter table meta_dia_item disable trigger auditoria_registro;
alter table alocacao disable trigger auditoria_registro;
alter table alocacao disable trigger alocacao_coerencia;
alter table alocacao_acumulo disable trigger auditoria_registro;
alter table alocacao_acumulo_retirado disable trigger auditoria_registro;
alter table remocao disable trigger auditoria_registro;
alter table funcao_padrao disable trigger auditoria_registro;
alter table funcao_padrao_acumulo disable trigger auditoria_registro;
alter table guarnicao_baixa disable trigger auditoria_registro;
alter table ocorrencia_empenho disable trigger auditoria_registro;
alter table permuta_item disable trigger auditoria_registro;
alter table permuta_item disable trigger permuta_itens_conta;

update meta_padrao_item i set guarnicao_id = guarnicao_da_unidade(i.modelo_id, (select v.unidade_id from meta_padrao_versao v where v.id = i.versao_id));
update meta_dia_item i set guarnicao_id = guarnicao_da_unidade(i.modelo_id, (select d.unidade_id from meta_dia d where d.id = i.meta_dia_id));
update alocacao a set guarnicao_id = guarnicao_da_unidade(a.modelo_id, a.unidade_id) where a.modelo_id is not null;
update alocacao_acumulo x set guarnicao_id = guarnicao_da_unidade(x.modelo_id, (select a.unidade_id from alocacao a where a.id = x.alocacao_id));
update alocacao_acumulo_retirado x set guarnicao_id = guarnicao_da_unidade(x.modelo_id, (select a.unidade_id from alocacao a where a.id = x.alocacao_id));
update remocao r set guarnicao_id = guarnicao_da_unidade(r.modelo_id, r.unidade_id) where r.modelo_id is not null;
-- o jsonb da remoção: cada acúmulo guarda também a guarnição (o `modeloId` já é do modelo, desde a 0137)
update remocao r set acumulos = (
    select coalesce(jsonb_agg(case when e ? 'modeloId' and (e ->> 'modeloId') in (select id::text from modelo_guarnicao)
                                   then e || jsonb_build_object('guarnicaoId', guarnicao_da_unidade((e ->> 'modeloId')::uuid, r.unidade_id))
                                   else e end order by o), '[]'::jsonb)
      from jsonb_array_elements(r.acumulos) with ordinality as t (e, o))
 where jsonb_array_length(r.acumulos) > 0;
update funcao_padrao f set guarnicao_id = guarnicao_da_unidade(f.modelo_id, f.unidade_id);
update funcao_padrao_acumulo f set guarnicao_id = guarnicao_da_unidade(f.modelo_id, f.unidade_id);
update guarnicao_baixa b set guarnicao_id = guarnicao_da_unidade(b.modelo_id, unidade_do_modelo_no_dia(b.modelo_id, (b.desde at time zone 'America/Recife')::date));
update ocorrencia_empenho e set guarnicao_id = guarnicao_da_unidade(e.modelo_id, unidade_do_modelo_no_dia(e.modelo_id, (e.empenhada_em at time zone 'America/Recife')::date));
update permuta_item i set
    guarnicao_original_id = case when i.modelo_original_id is not null then guarnicao_da_unidade(i.modelo_original_id, coalesce((select a.unidade_id from alocacao a where a.id = i.alocacao_id), (select p.unidade_id from permuta p where p.id = i.permuta_id))) end,
    guarnicao_depois_id = case when i.modelo_depois_id is not null then guarnicao_da_unidade(i.modelo_depois_id, coalesce((select a.unidade_id from alocacao a where a.id = i.alocacao_id), (select p.unidade_id from permuta p where p.id = i.permuta_id))) end
 where i.modelo_original_id is not null or i.modelo_depois_id is not null;

alter table meta_padrao_item enable trigger auditoria_registro;
alter table meta_dia_item enable trigger auditoria_registro;
alter table alocacao enable trigger auditoria_registro;
alter table alocacao enable trigger alocacao_coerencia;
alter table alocacao_acumulo enable trigger auditoria_registro;
alter table alocacao_acumulo_retirado enable trigger auditoria_registro;
alter table remocao enable trigger auditoria_registro;
alter table funcao_padrao enable trigger auditoria_registro;
alter table funcao_padrao_acumulo enable trigger auditoria_registro;
alter table guarnicao_baixa enable trigger auditoria_registro;
alter table ocorrencia_empenho enable trigger auditoria_registro;
alter table permuta_item enable trigger auditoria_registro;
alter table permuta_item enable trigger permuta_itens_conta;

-- 6. a guarnição anda junto do modelo: as duas colunas nulas, ou as duas preenchidas. Onde o modelo é obrigatório, a guarnição também é (e a função padrão a exige, D1).
alter table meta_padrao_item add constraint meta_padrao_item_guarnicao_junto_do_modelo check ((modelo_id is null) = (guarnicao_id is null));
alter table meta_dia_item add constraint meta_dia_item_guarnicao_junto_do_modelo check ((modelo_id is null) = (guarnicao_id is null));
alter table alocacao add constraint alocacao_guarnicao_junto_do_modelo check ((modelo_id is null) = (guarnicao_id is null));
alter table alocacao_acumulo add constraint alocacao_acumulo_guarnicao_junto_do_modelo check ((modelo_id is null) = (guarnicao_id is null));
alter table alocacao_acumulo_retirado add constraint alocacao_acumulo_retirado_guarnicao_junto_do_modelo check ((modelo_id is null) = (guarnicao_id is null));
alter table remocao add constraint remocao_guarnicao_junto_do_modelo check ((modelo_id is null) = (guarnicao_id is null));
alter table funcao_padrao add constraint funcao_padrao_guarnicao_junto_do_modelo check ((modelo_id is null) = (guarnicao_id is null));
alter table funcao_padrao_acumulo add constraint funcao_padrao_acumulo_guarnicao_junto_do_modelo check ((modelo_id is null) = (guarnicao_id is null));
alter table guarnicao_baixa add constraint guarnicao_baixa_guarnicao_junto_do_modelo check ((modelo_id is null) = (guarnicao_id is null));
alter table ocorrencia_empenho add constraint ocorrencia_empenho_guarnicao_junto_do_modelo check ((modelo_id is null) = (guarnicao_id is null));
alter table permuta_item add constraint permuta_item_guarnicao_original_junta check ((modelo_original_id is null) = (guarnicao_original_id is null));
alter table permuta_item add constraint permuta_item_guarnicao_depois_junta check ((modelo_depois_id is null) = (guarnicao_depois_id is null));
alter table funcao_padrao alter column guarnicao_id set not null;
alter table funcao_padrao_acumulo alter column guarnicao_id set not null;

-- 7. as restrições únicas passam a usar a guarnição (as `unique (…, ordem)` ficam: a ordem da meta é da guarnição)
alter table meta_padrao_item drop constraint meta_padrao_item_versao_id_modelo_id_key;
alter table meta_padrao_item add constraint meta_padrao_item_versao_id_guarnicao_id_key unique (versao_id, guarnicao_id);
alter table meta_dia_item drop constraint meta_dia_item_meta_dia_id_modelo_id_key;
alter table meta_dia_item add constraint meta_dia_item_meta_dia_id_guarnicao_id_key unique (meta_dia_id, guarnicao_id);
alter table alocacao_acumulo drop constraint alocacao_acumulo_alocacao_id_modelo_id_funcao_id_key;
alter table alocacao_acumulo add constraint alocacao_acumulo_alocacao_id_guarnicao_id_funcao_id_key unique (alocacao_id, guarnicao_id, funcao_id);
alter table alocacao_acumulo_retirado drop constraint alocacao_acumulo_retirado_pkey;
alter table alocacao_acumulo_retirado add constraint alocacao_acumulo_retirado_pkey primary key (alocacao_id, guarnicao_id, funcao_id);
alter table funcao_padrao_acumulo drop constraint funcao_padrao_acumulo_pkey;
alter table funcao_padrao_acumulo add constraint funcao_padrao_acumulo_pkey primary key (escala_id, unidade_id, mes, militar_id, guarnicao_id, funcao_id);
-- a baixa aberta é uma por guarnição (senão, com a ABS - QCG em baixa, a ABS - SEDE não poderia ser baixada)
drop index guarnicao_baixa_aberta;
create unique index guarnicao_baixa_aberta on guarnicao_baixa (guarnicao_id) where voltou_em is null;
alter table ocorrencia_empenho drop constraint ocorrencia_empenho_ocorrencia_id_modelo_id_key;
alter table ocorrencia_empenho add constraint ocorrencia_empenho_ocorrencia_id_guarnicao_id_key unique (ocorrencia_id, guarnicao_id);
create index alocacao_guarnicao_data on alocacao (guarnicao_id, data) where guarnicao_id is not null;
create index ocorrencia_empenho_da_guarnicao on ocorrencia_empenho (guarnicao_id);

-- 8. os gatilhos

-- o modelo da linha é o da guarnição ou uma adaptação dele (G6): senão, recusa. Recebe os nomes das duas colunas.
create function conferir_modelo_da_guarnicao() returns trigger language plpgsql as $$
declare
  r jsonb := to_jsonb(new);
  modelo uuid := (r ->> tg_argv[1])::uuid;
  da_guarnicao uuid := (r ->> tg_argv[0])::uuid;
begin
  if modelo is null or da_guarnicao is null then
    return new;
  end if;
  if not exists (select 1 from guarnicao g where g.id = da_guarnicao and g.modelo_id = any (cadeia_do_modelo(modelo))) then
    raise exception 'Este modelo não é o da guarnição (nem uma adaptação dele).';
  end if;
  return new;
end $$;

-- a guarnição de uma meta é da unidade da meta (o modelo pode vir de cima; a guarnição, não)
create function conferir_unidade_da_guarnicao_na_meta() returns trigger language plpgsql as $$
declare
  da_meta uuid;
  da_guarnicao uuid;
begin
  if new.guarnicao_id is null then
    return new;
  end if;
  if tg_table_name = 'meta_padrao_item' then
    select v.unidade_id into da_meta from meta_padrao_versao v where v.id = new.versao_id;
  else
    select d.unidade_id into da_meta from meta_dia d where d.id = new.meta_dia_id;
  end if;
  select g.unidade_id into da_guarnicao from guarnicao g where g.id = new.guarnicao_id;
  if da_meta is distinct from da_guarnicao then
    raise exception 'A guarnição da meta tem de ser da unidade da meta.';
  end if;
  return new;
end $$;

-- TRANSIÇÃO (sai na 9.1.5, com o `not null`): a gravação que não manda a guarnição (o código de antes) recebe a da unidade da linha: a ativa, se há uma só; uma com o nome do modelo, se não há nenhuma;
-- a recusa com a frase de escolher, se há mais de uma. Vale também quando o modelo muda e a guarnição que a linha tinha é de outro modelo, e quando o modelo some (a guarnição sai junto). Recebe os nomes das duas colunas.
create function preencher_guarnicao() returns trigger language plpgsql as $$
declare
  r jsonb := to_jsonb(new);
  modelo uuid := (r ->> tg_argv[1])::uuid;
  atual uuid := (r ->> tg_argv[0])::uuid;
begin
  if modelo is null then
    -- o código de antes que tira a vaga (modelo nulo) não conhece a guarnição: ela sai junto, senão a checagem das duas colunas recusaria
    if atual is not null and tg_op = 'UPDATE' and (to_jsonb(old) ->> tg_argv[1]) is not null and (to_jsonb(old) ->> tg_argv[0]) = atual::text then
      new := jsonb_populate_record(new, jsonb_build_object(tg_argv[0], null));
    end if;
    return new;
  end if;
  if atual is not null then
    if tg_op = 'INSERT' then
      return new;
    end if;
    if (to_jsonb(old) ->> tg_argv[1]) is not distinct from (r ->> tg_argv[1]) then
      return new;
    end if;
    if exists (select 1 from guarnicao g where g.id = atual and g.modelo_id = any (cadeia_do_modelo(modelo))) then
      return new;
    end if;
  end if;
  new := jsonb_populate_record(new, jsonb_build_object(tg_argv[0], guarnicao_da_unidade(modelo, unidade_da_linha_da_guarnicao(tg_table_name, r, modelo))));
  return new;
end $$;

-- a ordem dos gatilhos da mesma hora é a do nome: estes vêm por último (depois do `unidade_do_mes`, que dá a unidade à alocação e à remoção que a gravam sem ela) e, entre si, primeiro preenche e depois confere
create trigger zz_guarnicao_1_preenche before insert or update of guarnicao_id, modelo_id on meta_padrao_item for each row execute function preencher_guarnicao('guarnicao_id', 'modelo_id');
create trigger zz_guarnicao_2_confere before insert or update of guarnicao_id, modelo_id on meta_padrao_item for each row execute function conferir_modelo_da_guarnicao('guarnicao_id', 'modelo_id');
create trigger zz_guarnicao_3_da_unidade before insert or update of guarnicao_id, versao_id on meta_padrao_item for each row execute function conferir_unidade_da_guarnicao_na_meta();
create trigger zz_guarnicao_1_preenche before insert or update of guarnicao_id, modelo_id on meta_dia_item for each row execute function preencher_guarnicao('guarnicao_id', 'modelo_id');
create trigger zz_guarnicao_2_confere before insert or update of guarnicao_id, modelo_id on meta_dia_item for each row execute function conferir_modelo_da_guarnicao('guarnicao_id', 'modelo_id');
create trigger zz_guarnicao_3_da_unidade before insert or update of guarnicao_id, meta_dia_id on meta_dia_item for each row execute function conferir_unidade_da_guarnicao_na_meta();
create trigger zz_guarnicao_1_preenche before insert or update of guarnicao_id, modelo_id on alocacao for each row execute function preencher_guarnicao('guarnicao_id', 'modelo_id');
create trigger zz_guarnicao_2_confere before insert or update of guarnicao_id, modelo_id on alocacao for each row execute function conferir_modelo_da_guarnicao('guarnicao_id', 'modelo_id');
create trigger zz_guarnicao_1_preenche before insert or update of guarnicao_id, modelo_id on alocacao_acumulo for each row execute function preencher_guarnicao('guarnicao_id', 'modelo_id');
create trigger zz_guarnicao_2_confere before insert or update of guarnicao_id, modelo_id on alocacao_acumulo for each row execute function conferir_modelo_da_guarnicao('guarnicao_id', 'modelo_id');
create trigger zz_guarnicao_1_preenche before insert or update of guarnicao_id, modelo_id on alocacao_acumulo_retirado for each row execute function preencher_guarnicao('guarnicao_id', 'modelo_id');
create trigger zz_guarnicao_2_confere before insert or update of guarnicao_id, modelo_id on alocacao_acumulo_retirado for each row execute function conferir_modelo_da_guarnicao('guarnicao_id', 'modelo_id');
create trigger zz_guarnicao_1_preenche before insert or update of guarnicao_id, modelo_id on remocao for each row execute function preencher_guarnicao('guarnicao_id', 'modelo_id');
create trigger zz_guarnicao_2_confere before insert or update of guarnicao_id, modelo_id on remocao for each row execute function conferir_modelo_da_guarnicao('guarnicao_id', 'modelo_id');
create trigger zz_guarnicao_1_preenche before insert or update of guarnicao_id, modelo_id on funcao_padrao for each row execute function preencher_guarnicao('guarnicao_id', 'modelo_id');
create trigger zz_guarnicao_2_confere before insert or update of guarnicao_id, modelo_id on funcao_padrao for each row execute function conferir_modelo_da_guarnicao('guarnicao_id', 'modelo_id');
create trigger zz_guarnicao_1_preenche before insert or update of guarnicao_id, modelo_id on funcao_padrao_acumulo for each row execute function preencher_guarnicao('guarnicao_id', 'modelo_id');
create trigger zz_guarnicao_2_confere before insert or update of guarnicao_id, modelo_id on funcao_padrao_acumulo for each row execute function conferir_modelo_da_guarnicao('guarnicao_id', 'modelo_id');
create trigger zz_guarnicao_1_preenche before insert or update of guarnicao_id, modelo_id on guarnicao_baixa for each row execute function preencher_guarnicao('guarnicao_id', 'modelo_id');
create trigger zz_guarnicao_2_confere before insert or update of guarnicao_id, modelo_id on guarnicao_baixa for each row execute function conferir_modelo_da_guarnicao('guarnicao_id', 'modelo_id');
create trigger zz_guarnicao_1_preenche before insert or update of guarnicao_id, modelo_id on ocorrencia_empenho for each row execute function preencher_guarnicao('guarnicao_id', 'modelo_id');
create trigger zz_guarnicao_2_confere before insert or update of guarnicao_id, modelo_id on ocorrencia_empenho for each row execute function conferir_modelo_da_guarnicao('guarnicao_id', 'modelo_id');
create trigger zz_guarnicao_1_preenche_original before insert or update of guarnicao_original_id, modelo_original_id on permuta_item for each row execute function preencher_guarnicao('guarnicao_original_id', 'modelo_original_id');
create trigger zz_guarnicao_1_preenche_depois before insert or update of guarnicao_depois_id, modelo_depois_id on permuta_item for each row execute function preencher_guarnicao('guarnicao_depois_id', 'modelo_depois_id');
create trigger zz_guarnicao_2_confere_original before insert or update of guarnicao_original_id, modelo_original_id on permuta_item for each row execute function conferir_modelo_da_guarnicao('guarnicao_original_id', 'modelo_original_id');
create trigger zz_guarnicao_2_confere_depois before insert or update of guarnicao_depois_id, modelo_depois_id on permuta_item for each row execute function conferir_modelo_da_guarnicao('guarnicao_depois_id', 'modelo_depois_id');

-- G8: a guarnição com nome automático ("<modelo>", "<modelo> 2"…) muda de nome junto com o modelo; a que o usuário nomeou fica
create function modelo_renomeado_renomeia_guarnicoes() returns trigger language plpgsql as $$
begin
  update guarnicao g set nome = new.nome || substr(g.nome, length(old.nome) + 1)
   where g.modelo_id = new.id
     and left(g.nome, length(old.nome)) = old.nome and substr(g.nome, length(old.nome) + 1) ~ '^( [0-9]+)?$'
     and not exists (select 1 from guarnicao x where x.unidade_id = g.unidade_id and x.modelo_id = g.modelo_id and x.id <> g.id and x.nome = new.nome || substr(g.nome, length(old.nome) + 1));
  return null;
end $$;
create trigger modelo_renomeado after update of nome on modelo_guarnicao for each row when (old.nome is distinct from new.nome) execute function modelo_renomeado_renomeia_guarnicoes();

-- 9. a auditoria acha a unidade pela guarnição (a do modelo pode ser de cima): antes do modelo_id, e também antes do modelo_versao_id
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
  if unidade is null and r ? 'guarnicao_id' then
    select g.unidade_id into unidade from guarnicao g where g.id = (r ->> 'guarnicao_id')::uuid;
  end if;
  if unidade is null and r ? 'modelo_versao_id' then
    select g.unidade_id into unidade
      from modelo_guarnicao_versao v join modelo_guarnicao g on g.id = v.modelo_id where v.id = (r ->> 'modelo_versao_id')::uuid;
  end if;
  if unidade is null and r ? 'modelo_id' then
    select g.unidade_id into unidade from modelo_guarnicao g where g.id = (r ->> 'modelo_id')::uuid;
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
