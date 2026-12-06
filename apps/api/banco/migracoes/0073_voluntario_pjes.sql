-- Entrega 6.105: o voluntário é do tipo de serviço PJES (JES, CPRH, Defensoria…), e não do serviço JES: o atributo passa a se chamar "voluntário PJES". Só renomeia a coluna.
-- Roda numa transação só (a do migrador), sem o prefixo do esquema (vale para o real e para o espelho) e idempotente.
do $$
begin
  if exists (select 1 from information_schema.columns where table_schema = current_schema() and table_name = 'militar' and column_name = 'voluntario_jes') then
    alter table militar rename column voluntario_jes to voluntario_pjes;
  end if;
end $$;
