-- 9.1.1: o modelo de guarnição com o nome dele no banco.
--
-- Até aqui a tabela `guarnicao` era o MODELO (ABT, ABS, APH…) e o seu nome era o da guarnição que sai na rua. A 9.1 faz a guarnição virar cadastro próprio (vários ABS - SEDE, ABS - QCG do mesmo modelo
-- no mesmo dia); para o nome `guarnicao` ficar livre para ela (migração 0138), o modelo passa a se chamar `modelo_guarnicao`, e as colunas que apontam para ele, `modelo_id`.
-- SÓ TROCA DE NOME: nenhuma linha muda de lugar, nenhum comportamento muda.
--
-- NÃO É ADITIVA: o código de antes não roda com o banco de depois (a API nova e o banco novo andam juntos). Por isso esta migração vai ao banco real DEPOIS do deploy, numa janela curta, com o guarda de
-- migração pendente respondendo "O sistema está sendo atualizado" no intervalo. Roda numa transação: se qualquer nome do inventário não existir, ela volta atrás inteira (e a conferência do fim também aborta).
--
-- O inventário (tudo o que o banco guardava pelo nome `guarnicao`):
--   tabelas      guarnicao, guarnicao_versao, escala_guarnicao, guarnicao_ese, guarnicao_ese_funcao, guarnicao_funcao_ese (viram modelo_*); guarnicao_baixa FICA (a baixa será da guarnição, 9.1.2).
--   colunas      guarnicao_id (19 tabelas), guarnicao_versao_id, guarnicao_ese_id, guarnicao_original_id, guarnicao_depois_id. funcao.chefe_da_guarnicao FICA (é "chefe da guarnição", e a guarnição é a da rua).
--   restrições, índices, gatilhos: acompanham o nome da tabela e da coluna.
--   funções      registrar_auditoria (acha a unidade da linha pelas colunas guarnicao_versao_id e guarnicao_id), nome_na_linha (lista de tabelas com nome único na linha), mes_com_dados, copia_com_dados,
--                guarnicao_em_vigor (vira modelo_em_vigor) e as quatro funções de gatilho do ESE.
--   dados        auditoria.tabela (a auditoria é só de acréscimo: o gatilho é desligado só aqui, dentro da transação) e remocao.acumulos (a chave jsonb `guarnicaoId` guardava o id do MODELO).
--   FICAM        o assunto 'guarnicoes' das travas e da herança (é chave gravada em dados e nas rotas, não nome de tabela) e o `antes`/`depois` antigos da auditoria (com `guarnicao_id` dentro; quem lê o histórico
--                aceita os dois nomes: com `modelo_id` na linha, `guarnicao_id` é a guarnição; sem ele, é o modelo).
-- O espelho do Laboratório recebe esta mesma migração pelo `scripts/migrar.ts` (search_path do espelho): tudo o que ela cria ou renomeia sem escrever o schema acontece no schema dele.

-- 1. as tabelas do modelo
alter table guarnicao rename to modelo_guarnicao;
alter table guarnicao_versao rename to modelo_guarnicao_versao;
alter table escala_guarnicao rename to escala_modelo_guarnicao;
alter table guarnicao_ese rename to modelo_guarnicao_ese;
alter table guarnicao_ese_funcao rename to modelo_guarnicao_ese_funcao;
alter table guarnicao_funcao_ese rename to modelo_guarnicao_funcao_ese;

-- 2. as colunas que apontam para o modelo
alter table alocacao rename column guarnicao_id to modelo_id;
alter table alocacao_acumulo rename column guarnicao_id to modelo_id;
alter table alocacao_acumulo_retirado rename column guarnicao_id to modelo_id;
alter table composicao rename column guarnicao_versao_id to modelo_versao_id;
alter table escala_modelo_guarnicao rename column guarnicao_id to modelo_id;
alter table funcao_padrao rename column guarnicao_id to modelo_id;
alter table funcao_padrao_acumulo rename column guarnicao_id to modelo_id;
alter table guarnicao_baixa rename column guarnicao_id to modelo_id;
alter table meta_dia_item rename column guarnicao_id to modelo_id;
alter table meta_padrao_item rename column guarnicao_id to modelo_id;
alter table modelo_guarnicao_ese rename column guarnicao_id to modelo_id;
alter table modelo_guarnicao_ese_funcao rename column guarnicao_ese_id to modelo_ese_id;
alter table modelo_guarnicao_funcao_ese rename column guarnicao_id to modelo_id;
alter table modelo_guarnicao_versao rename column guarnicao_id to modelo_id;
alter table ocorrencia_empenho rename column guarnicao_id to modelo_id;
alter table ordem_escala_item rename column guarnicao_id to modelo_id;
alter table permuta_item rename column guarnicao_depois_id to modelo_depois_id;
alter table permuta_item rename column guarnicao_original_id to modelo_original_id;
alter table remocao rename column guarnicao_id to modelo_id;

-- 3. as restrições e os índices (o nome continua dizendo o que são; o que tem índice de apoio, o índice vai junto)
alter table alocacao rename constraint alocacao_guarnicao_id_fkey to alocacao_modelo_id_fkey;
alter table alocacao_acumulo rename constraint alocacao_acumulo_alocacao_id_guarnicao_id_funcao_id_key to alocacao_acumulo_alocacao_id_modelo_id_funcao_id_key;
alter table alocacao_acumulo rename constraint alocacao_acumulo_guarnicao_id_fkey to alocacao_acumulo_modelo_id_fkey;
alter table alocacao_acumulo_retirado rename constraint alocacao_acumulo_retirado_guarnicao_id_fkey to alocacao_acumulo_retirado_modelo_id_fkey;
alter table composicao rename constraint composicao_guarnicao_versao_id_fkey to composicao_modelo_versao_id_fkey;
alter table composicao rename constraint composicao_guarnicao_versao_id_funcao_id_key to composicao_modelo_versao_id_funcao_id_key;
alter table escala_modelo_guarnicao rename constraint escala_guarnicao_faixa_unica to escala_modelo_guarnicao_faixa_unica;
alter table escala_modelo_guarnicao rename constraint escala_guarnicao_guarnicao_id_fkey to escala_modelo_guarnicao_modelo_id_fkey;
alter table escala_modelo_guarnicao rename constraint escala_guarnicao_pkey to escala_modelo_guarnicao_pkey;
alter table escala_modelo_guarnicao rename constraint escala_guarnicao_versao_id_fkey to escala_modelo_guarnicao_versao_id_fkey;
alter table funcao_padrao rename constraint funcao_padrao_guarnicao_id_fkey to funcao_padrao_modelo_id_fkey;
alter table funcao_padrao_acumulo rename constraint funcao_padrao_acumulo_guarnicao_id_fkey to funcao_padrao_acumulo_modelo_id_fkey;
alter table guarnicao_baixa rename constraint guarnicao_baixa_guarnicao_id_fkey to guarnicao_baixa_modelo_id_fkey;
alter table meta_dia_item rename constraint meta_dia_item_guarnicao_id_fkey to meta_dia_item_modelo_id_fkey;
alter table meta_dia_item rename constraint meta_dia_item_meta_dia_id_guarnicao_id_key to meta_dia_item_meta_dia_id_modelo_id_key;
alter table meta_padrao_item rename constraint meta_padrao_item_guarnicao_id_fkey to meta_padrao_item_modelo_id_fkey;
alter table meta_padrao_item rename constraint meta_padrao_item_versao_id_guarnicao_id_key to meta_padrao_item_versao_id_modelo_id_key;
alter table modelo_guarnicao rename constraint guarnicao_adapta_id_fkey to modelo_guarnicao_adapta_id_fkey;
alter table modelo_guarnicao rename constraint guarnicao_adaptacao_elo to modelo_guarnicao_adaptacao_elo;
alter table modelo_guarnicao rename constraint guarnicao_adaptacao_meses to modelo_guarnicao_adaptacao_meses;
alter table modelo_guarnicao rename constraint guarnicao_adaptacao_ordem to modelo_guarnicao_adaptacao_ordem;
alter table modelo_guarnicao rename constraint guarnicao_atividade_id_fkey to modelo_guarnicao_atividade_id_fkey;
alter table modelo_guarnicao rename constraint guarnicao_ese_lancamento_id_fkey to modelo_guarnicao_ese_lancamento_id_fkey;
alter table modelo_guarnicao rename constraint guarnicao_pkey to modelo_guarnicao_pkey;
alter table modelo_guarnicao rename constraint guarnicao_unidade_id_fkey to modelo_guarnicao_unidade_id_fkey;
alter table modelo_guarnicao rename constraint guarnicao_unidade_id_nome_key to modelo_guarnicao_unidade_id_nome_key;
alter table modelo_guarnicao_ese rename constraint guarnicao_ese_guarnicao_id_fkey to modelo_guarnicao_ese_modelo_id_fkey;
alter table modelo_guarnicao_ese rename constraint guarnicao_ese_guarnicao_id_unidade_id_modo_key to modelo_guarnicao_ese_modelo_id_unidade_id_modo_key;
alter table modelo_guarnicao_ese rename constraint guarnicao_ese_lancamento_id_fkey1 to modelo_guarnicao_ese_lancamento_id_fkey1;
alter table modelo_guarnicao_ese rename constraint guarnicao_ese_modo_check to modelo_guarnicao_ese_modo_check;
alter table modelo_guarnicao_ese rename constraint guarnicao_ese_pkey to modelo_guarnicao_ese_pkey;
alter table modelo_guarnicao_ese rename constraint guarnicao_ese_unidade_id_fkey to modelo_guarnicao_ese_unidade_id_fkey;
alter table modelo_guarnicao_ese_funcao rename constraint guarnicao_ese_funcao_acumuladas_em_ordem to modelo_guarnicao_ese_funcao_acumuladas_em_ordem;
alter table modelo_guarnicao_ese_funcao rename constraint guarnicao_ese_funcao_ese_funcao_id_fkey to modelo_guarnicao_ese_funcao_ese_funcao_id_fkey;
alter table modelo_guarnicao_ese_funcao rename constraint guarnicao_ese_funcao_funcao_id_fkey to modelo_guarnicao_ese_funcao_funcao_id_fkey;
alter table modelo_guarnicao_ese_funcao rename constraint guarnicao_ese_funcao_guarnicao_ese_id_fkey to modelo_guarnicao_ese_funcao_modelo_ese_id_fkey;
-- o nome de antes, com a coluna nova, passaria dos 63 caracteres do Postgres
alter table modelo_guarnicao_ese_funcao rename constraint guarnicao_ese_funcao_guarnicao_ese_id_funcao_id_acumuladas_key to modelo_guarnicao_ese_funcao_unica;
alter table modelo_guarnicao_ese_funcao rename constraint guarnicao_ese_funcao_pkey to modelo_guarnicao_ese_funcao_pkey;
alter table modelo_guarnicao_funcao_ese rename constraint guarnicao_funcao_ese_ese_funcao_id_fkey to modelo_guarnicao_funcao_ese_ese_funcao_id_fkey;
alter table modelo_guarnicao_funcao_ese rename constraint guarnicao_funcao_ese_funcao_id_fkey to modelo_guarnicao_funcao_ese_funcao_id_fkey;
alter table modelo_guarnicao_funcao_ese rename constraint guarnicao_funcao_ese_guarnicao_id_fkey to modelo_guarnicao_funcao_ese_modelo_id_fkey;
alter table modelo_guarnicao_funcao_ese rename constraint guarnicao_funcao_ese_id_key to modelo_guarnicao_funcao_ese_id_key;
alter table modelo_guarnicao_funcao_ese rename constraint guarnicao_funcao_ese_pkey to modelo_guarnicao_funcao_ese_pkey;
alter table modelo_guarnicao_versao rename constraint guarnicao_versao_guarnicao_id_fkey to modelo_guarnicao_versao_modelo_id_fkey;
alter table modelo_guarnicao_versao rename constraint guarnicao_versao_guarnicao_id_vigencia_desde_key to modelo_guarnicao_versao_modelo_id_vigencia_desde_key;
alter table modelo_guarnicao_versao rename constraint guarnicao_versao_pkey to modelo_guarnicao_versao_pkey;
alter table modelo_guarnicao_versao rename constraint guarnicao_versao_vigencia_desde_check to modelo_guarnicao_versao_vigencia_desde_check;
alter table ocorrencia_empenho rename constraint ocorrencia_empenho_guarnicao_id_fkey to ocorrencia_empenho_modelo_id_fkey;
alter table ocorrencia_empenho rename constraint ocorrencia_empenho_ocorrencia_id_guarnicao_id_key to ocorrencia_empenho_ocorrencia_id_modelo_id_key;
alter table ordem_escala_item rename constraint ordem_escala_item_guarnicao_id_fkey to ordem_escala_item_modelo_id_fkey;
alter table ordem_escala_item rename constraint ordem_escala_item_versao_id_guarnicao_id_funcao_id_vaga_key to ordem_escala_item_versao_id_modelo_id_funcao_id_vaga_key;
alter table permuta_item rename constraint permuta_item_guarnicao_depois_id_fkey to permuta_item_modelo_depois_id_fkey;
alter table permuta_item rename constraint permuta_item_guarnicao_original_id_fkey to permuta_item_modelo_original_id_fkey;
alter table remocao rename constraint remocao_guarnicao_id_fkey to remocao_modelo_id_fkey;

alter index alocacao_guarnicao_data rename to alocacao_modelo_data;
alter index guarnicao_adapta rename to modelo_guarnicao_adapta;
alter index guarnicao_adaptacao_aberta rename to modelo_guarnicao_adaptacao_aberta;
alter index guarnicao_unidade_nome_sem_caixa rename to modelo_guarnicao_unidade_nome_sem_caixa;
alter index guarnicao_ese_da_unidade rename to modelo_guarnicao_ese_da_unidade;
alter index ocorrencia_empenho_da_guarnicao rename to ocorrencia_empenho_do_modelo;
-- (guarnicao_baixa_aberta fica: é a baixa aberta da tabela guarnicao_baixa, que a 9.1.2 passa para a guarnição)

-- as restrições "não nulo" têm nome próprio a partir do Postgres 18 (antes, nem existem no catálogo): quem as tem acompanha a tabela e a coluna
do $$
declare
  r record;
begin
  for r in
    select c.relname as tabela, k.conname as nome, a.attname as coluna
      from pg_constraint k
      join pg_class c on c.oid = k.conrelid
      join pg_attribute a on a.attrelid = k.conrelid and a.attnum = k.conkey[1]
     where k.contype = 'n' and c.relnamespace = (select oid from pg_namespace where nspname = current_schema())
       and k.conname like '%guarnicao%' and a.attname <> 'chefe_da_guarnicao' and k.conname <> c.relname || '_' || a.attname || '_not_null'
  loop
    execute format('alter table %I rename constraint %I to %I', r.tabela, r.nome, r.tabela || '_' || r.coluna || '_not_null');
  end loop;
end $$;

-- 4. os gatilhos e as funções
alter trigger ese_na_guarnicao on modelo_guarnicao rename to ese_no_modelo;
alter function ese_na_guarnicao_confere() rename to ese_no_modelo_confere;
alter trigger guarnicao_ese_confere on modelo_guarnicao_ese rename to modelo_guarnicao_ese_confere;
alter function guarnicao_ese_confere() rename to modelo_guarnicao_ese_confere;
alter trigger guarnicao_ese_funcao_confere on modelo_guarnicao_ese_funcao rename to modelo_guarnicao_ese_funcao_confere;
alter function guarnicao_ese_funcao_confere() rename to modelo_guarnicao_ese_funcao_confere;
alter trigger guarnicao_funcao_ese_confere on modelo_guarnicao_funcao_ese rename to modelo_guarnicao_funcao_ese_confere;
alter function guarnicao_funcao_ese_confere() rename to modelo_guarnicao_funcao_ese_confere;
alter function guarnicao_em_vigor(uuid, uuid, date) rename to modelo_em_vigor;

-- a função do gatilho do ESE que olha o lançamento do modelo e a da função que olha o lançamento do bloco: as tabelas e as colunas novas (os textos dos erros não mudam)
create or replace function modelo_guarnicao_ese_funcao_confere() returns trigger language plpgsql as $$
declare
  lancamento uuid;
begin
  if not ese_item_do_tipo(new.ese_funcao_id, 'funcao') then
    raise exception 'O item do ESE não é do tipo certo para este campo.';
  end if;
  select lancamento_id into lancamento from modelo_guarnicao_ese where id = new.modelo_ese_id;
  if lancamento is not null and (select pai_id from ese_item where id = new.ese_funcao_id) is distinct from lancamento then
    raise exception 'Esta função do ESE não pertence ao lançamento da guarnição.';
  end if;
  return new;
end $$;

create or replace function modelo_guarnicao_funcao_ese_confere() returns trigger language plpgsql as $$
begin
  if not ese_item_do_tipo(new.ese_funcao_id, 'funcao') then
    raise exception 'O item do ESE não é do tipo certo para este campo.';
  end if;
  if (select pai_id from ese_item where id = new.ese_funcao_id) is distinct from (select ese_lancamento_id from modelo_guarnicao where id = new.modelo_id) then
    raise exception 'Esta função do ESE não pertence ao lançamento da guarnição.';
  end if;
  return new;
end $$;

-- o modelo que vale no mês (a adaptação da unidade de cima ou de baixo)
create or replace function modelo_em_vigor(p_item uuid, p_unidade uuid, p_mes date) returns uuid language plpgsql stable as $$
declare
  atual uuid := p_item;
  proximo uuid;
  mes date := date_trunc('month', p_mes)::date;
begin
  for i in 1..10 loop
    select x.id into proximo
      from modelo_guarnicao x join unidade d on d.id = x.unidade_id join unidade u on u.id = p_unidade
     where x.adapta_id = atual and d.caminho @> u.caminho
       and x.adaptacao_desde <= mes and (x.adaptacao_ate is null or x.adaptacao_ate >= mes)
       and trava_que_suspende('guarnicoes', atual, x.unidade_id, mes) is null and not adaptacao_cede('guarnicoes', x.id, atual, x.unidade_id, mes)
     order by nlevel(d.caminho) desc
     limit 1;
    exit when proximo is null;
    atual := proximo;
  end loop;
  return atual;
end $$;

create or replace function mes_com_dados(p_assunto text, p_item uuid, p_unidade uuid, p_mes date, p_so_escalados boolean) returns boolean language sql stable as $$
  select exists (
    select 1 from (
      select a.unidade_id from alocacao a where p_assunto = 'servicos' and a.servico_id = p_item and a.data >= p_mes and a.data < p_mes + interval '1 month'
      union all
      select a.unidade_id from alocacao a where p_assunto = 'guarnicoes' and a.modelo_id = p_item and a.data >= p_mes and a.data < p_mes + interval '1 month'
      union all
      select a.unidade_id from alocacao a where p_assunto = 'escalas' and a.escala_id = p_item and a.data >= p_mes and a.data < p_mes + interval '1 month'
      union all
      select e.unidade_id from escala_estado e where p_assunto = 'escalas' and e.escala_id = p_item and e.mes = p_mes
      union all
      select r.unidade_id from remocao r where not p_so_escalados and r.data >= p_mes and r.data < p_mes + interval '1 month'
         and ((p_assunto = 'servicos' and r.servico_id = p_item) or (p_assunto = 'guarnicoes' and r.modelo_id = p_item) or (p_assunto = 'escalas' and r.escala_id = p_item))
      union all
      select a.unidade_id from alocacao_acumulo x join alocacao a on a.id = x.alocacao_id
       where not p_so_escalados and p_assunto = 'guarnicoes' and x.modelo_id = p_item and a.data >= p_mes and a.data < p_mes + interval '1 month'
      union all
      select c.unidade_id from cota c where not p_so_escalados and p_assunto = 'servicos' and c.servico_id = p_item and c.mes = p_mes
    ) l
    join unidade u on u.id = l.unidade_id join unidade dona on dona.id = p_unidade
    where dona.caminho @> u.caminho
  )
$$;

create or replace function copia_com_dados(p_assunto text, p_origem uuid, p_para uuid, p_mes date) returns boolean language sql stable as $$
  select exists (
    select 1 from (
      select x.id, x.unidade_id, x.adaptacao_desde, x.adaptacao_ate from servico x where p_assunto = 'servicos' and x.adapta_id = p_origem
      union all
      select x.id, x.unidade_id, x.adaptacao_desde, x.adaptacao_ate from modelo_guarnicao x where p_assunto = 'guarnicoes' and x.adapta_id = p_origem
      union all
      select x.id, x.unidade_id, x.adaptacao_desde, x.adaptacao_ate from escala x where p_assunto = 'escalas' and x.adapta_id = p_origem
    ) c
    join unidade d on d.id = c.unidade_id join unidade u on u.id = p_para
    where d.caminho @> u.caminho and c.adaptacao_desde <= p_mes and (c.adaptacao_ate is null or c.adaptacao_ate >= p_mes)
      and mes_com_dados(p_assunto, c.id, c.unidade_id, p_mes, false)
  )
$$;

-- o nome único na linha: a tabela do modelo na lista (o gatilho passa o nome da própria tabela, que mudou)
create or replace function nome_na_linha(p_tabela text, p_unidade uuid, p_nome text, p_exceto uuid default null)
returns table (item_nome text, unidade_nome text) language plpgsql as $$
begin
  if p_tabela not in ('servico', 'escala', 'modelo_guarnicao', 'funcao', 'equipe') then
    raise exception 'nome_na_linha: cadastro sem nome único na linha (%)', p_tabela;
  end if;
  return query execute format(
    'select t.nome, d.nome from %I t
       join unidade d on d.id = t.unidade_id
       join unidade a on a.id = $1
      where (a.caminho @> d.caminho or a.caminho <@ d.caminho)
        and lower(btrim(t.nome)) = lower(btrim($2))
        and ($3::uuid is null or t.id <> $3)
      order by d.caminho, t.nome
      limit 1', p_tabela) using p_unidade, p_nome, p_exceto;
end $$;

-- a auditoria acha a unidade da linha pelas colunas: o modelo e a versão do modelo agora se chamam modelo_id e modelo_versao_id
-- (sem isto a unidade ficaria nula, sem erro, e a consulta do nome antigo falharia). A 9.1.2 volta a olhar guarnicao_id, agora o da guarnição.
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

-- 5. os dados que guardam o nome antigo
-- a) o histórico: a tabela de cada registro passa a ter o nome novo. A auditoria é só de acréscimo (gatilho `auditoria_sem_alteracao`, 0006): o gatilho fica desligado só aqui, dentro da transação.
--    O `antes` e o `depois` ficam como estão (com `guarnicao_id` dentro): quem lê o histórico e mostra o modelo aceita os dois nomes.
alter table auditoria disable trigger auditoria_sem_alteracao;
update auditoria set tabela = case tabela
    when 'guarnicao' then 'modelo_guarnicao'
    when 'guarnicao_versao' then 'modelo_guarnicao_versao'
    when 'escala_guarnicao' then 'escala_modelo_guarnicao'
    when 'guarnicao_ese' then 'modelo_guarnicao_ese'
    when 'guarnicao_ese_funcao' then 'modelo_guarnicao_ese_funcao'
    when 'guarnicao_funcao_ese' then 'modelo_guarnicao_funcao_ese'
  end
 where tabela in ('guarnicao', 'guarnicao_versao', 'escala_guarnicao', 'guarnicao_ese', 'guarnicao_ese_funcao', 'guarnicao_funcao_ese');
alter table auditoria enable trigger auditoria_sem_alteracao;

-- b) a remoção que se devolve guarda os acúmulos num jsonb, e a chave `guarnicaoId` tem o id do MODELO: passa a `modeloId` (a 0138 criará o `guarnicaoId` da guarnição, e sem esta troca apagaria o modelo)
alter table remocao disable trigger auditoria_registro;
update remocao r set acumulos = (
    select coalesce(jsonb_agg(case when e ? 'guarnicaoId' then (e - 'guarnicaoId') || jsonb_build_object('modeloId', e -> 'guarnicaoId') else e end order by o), '[]'::jsonb)
      from jsonb_array_elements(r.acumulos) with ordinality as t (e, o))
 where exists (select 1 from jsonb_array_elements(r.acumulos) e where e ? 'guarnicaoId');
alter table remocao enable trigger auditoria_registro;

-- 6. a conferência: nada do modelo pode ter ficado com o nome antigo (senão a 0138, que cria `guarnicao`, bateria nele). Fica só o que o inventário manda ficar: guarnicao_baixa e funcao.chefe_da_guarnicao.
do $$
declare
  ns oid := (select oid from pg_namespace where nspname = current_schema());
  sobra text;
begin
  select string_agg(o, ', ' order by o) into sobra from (
    select 'tabela ou índice ' || c.relname as o from pg_class c where c.relnamespace = ns and c.relkind in ('r', 'p', 'v', 'm', 'S', 'i') and c.relname ~* '(?<!modelo_)guarnicao' and c.relname !~ '^guarnicao_baixa'
    union all
    select 'coluna ' || c.relname || '.' || a.attname from pg_attribute a join pg_class c on c.oid = a.attrelid
     where c.relnamespace = ns and c.relkind in ('r', 'p') and a.attnum > 0 and not a.attisdropped and a.attname ~* '(?<!modelo_)guarnicao' and a.attname <> 'chefe_da_guarnicao'
    union all
    select 'restrição ' || k.conname from pg_constraint k where k.connamespace = ns and k.conname ~* '(?<!modelo_)guarnicao' and k.conname !~ '^guarnicao_baixa' and k.conname <> 'funcao_chefe_da_guarnicao_not_null'
    union all
    select 'gatilho ' || t.tgname from pg_trigger t join pg_class c on c.oid = t.tgrelid where c.relnamespace = ns and not t.tgisinternal and t.tgname ~* '(?<!modelo_)guarnicao'
    union all
    select 'função ' || p.proname from pg_proc p
     where p.pronamespace = ns and (p.proname ~* '(?<!modelo_)guarnicao' or p.prosrc ~* '(?<!modelo_)guarnicao') and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
    union all
    select 'auditoria com a tabela ' || a.tabela from auditoria a where a.tabela in ('guarnicao', 'guarnicao_versao', 'escala_guarnicao', 'guarnicao_ese', 'guarnicao_ese_funcao', 'guarnicao_funcao_ese') group by a.tabela
  ) s;
  if sobra is not null then
    raise exception '0137: ficou com o nome antigo: %', sobra;
  end if;
end $$;
