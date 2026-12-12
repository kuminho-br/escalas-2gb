-- Entrega 6.177: o código de acesso por e-mail passa a valer 7 dias (era 24 horas), e um pedido novo não mata o anterior: a tabela passa a ter uma linha por PEDIDO (a chave é `pedido_id`),
-- e o militar pode ter até 3 códigos vivos (o teto é da rota). As tentativas erradas continuam sendo do MILITAR: todas as linhas vivas dele repetem o mesmo valor em `tentativas`.
-- Os códigos que já existem continuam valendo até o `vale_ate` deles: nenhuma linha muda, só a chave. Um por militar era a regra da 0051; aqui ela sai.
-- Escrita sem o prefixo do esquema (vale para o real e para o espelho do Laboratório) e idempotente: o bloco confere, no catálogo do esquema corrente, se a chave ainda é a do militar antes de trocar,
-- e uma segunda execução não muda nada.
do $$
declare
  nome_da_chave text;
begin
  select c.conname into nome_da_chave
    from pg_constraint c
    join pg_class t on t.oid = c.conrelid
    join pg_namespace n on n.oid = t.relnamespace
   where n.nspname = current_schema() and t.relname = 'codigo_de_acesso' and c.contype = 'p'
     and exists (select 1 from pg_attribute a where a.attrelid = c.conrelid and a.attnum = any (c.conkey) and a.attname = 'militar_id');
  if nome_da_chave is not null then
    execute format('alter table codigo_de_acesso drop constraint %I', nome_da_chave);
    alter table codigo_de_acesso add primary key (pedido_id);
  end if;
  -- a busca do código é por militar (as duas rotas)
  create index if not exists codigo_de_acesso_do_militar on codigo_de_acesso (militar_id);
end $$;
