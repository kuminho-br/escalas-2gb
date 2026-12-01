-- Entrega 6.93.1: o acesso é a soma de dois poderes, a hierarquia (o nível de acesso numa unidade vale para ela e as de baixo, em todos os assuntos) e a competência (uma unidade fixa, com a marca
-- "inclui as unidades de baixo"). A competência perde o alcance "a própria árvore", porque a hierarquia já dá isso a quem tem nível; e as competências se somam, em vez de valer só a mais próxima.
-- Roda numa transação só (a do migrador), é idempotente e não usa o prefixo do esquema (vale para o real e para o espelho).
alter table competencia add column if not exists inclui_abaixo boolean not null default true;

do $$
declare
  apagadas int := 0;
  restrição record;
begin
  if exists (select 1 from information_schema.columns where table_schema = current_schema() and table_name = 'competencia' and column_name = 'alcance') then
    -- 1. as de "a própria árvore" (as três da carga da raiz e as que alguém cadastrou) saem: quem tem nível já age sobre a árvore dele em todos os assuntos
    delete from competencia where alcance = 'propria_arvore';
    get diagnostics apagadas = row_count;
    raise notice '0063: % competência(s) da própria árvore apagada(s)', apagadas;
    -- 2. a coluna sai (com os checks que a citam), e a unidade do alcance passa a ser obrigatória
    alter table competencia drop column alcance;
  end if;
  alter table competencia alter column alcance_unidade_id set not null;
  -- 3. a regra de sobreposição troca: o mesmo assunto na mesma unidade pode ter alcances diferentes; só o mesmo alcance com período sobreposto é recusado
  for restrição in select conname from pg_constraint where conrelid = to_regclass('competencia') and contype = 'x' and conname <> 'competencia_sem_sobreposicao' loop
    execute format('alter table competencia drop constraint %I', restrição.conname);
  end loop;
  if not exists (select 1 from pg_constraint where conrelid = to_regclass('competencia') and conname = 'competencia_sem_sobreposicao') then
    alter table competencia add constraint competencia_sem_sobreposicao
      exclude using gist (unidade_id with =, assunto with =, alcance_unidade_id with =, daterange(desde, ate, '[]') with &&);
  end if;
end $$;
