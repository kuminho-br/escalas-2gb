-- 6.302: a exportação para o ESE guarda um intervalo de dias ("Alguns dias", de... até...). `dia` passou a ser o primeiro dia do recorte e `ate` o último; um dia só tem `ate = dia`.
-- As duas colunas são nulas quando a exportação cobriu o mês inteiro. As exportações de um dia só, gravadas antes (6.292, migração 0125), ficam com `ate = dia`.
-- Roda numa transação só (a do migrador), é idempotente e não usa o prefixo do esquema. Não mexe em nenhuma outra migração.
alter table ese_exportacao add column if not exists ate date;

update ese_exportacao set ate = dia where dia is not null and ate is null;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'ese_exportacao_intervalo' and conrelid = to_regclass('ese_exportacao')) then
    alter table ese_exportacao add constraint ese_exportacao_intervalo check ((dia is null) = (ate is null) and (ate is null or (ate >= dia and date_trunc('month', ate)::date = mes)));
  end if;
end $$;
