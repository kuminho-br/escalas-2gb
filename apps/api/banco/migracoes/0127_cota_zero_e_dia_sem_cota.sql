-- 6.296: a cota aceita quantidade 0 (itens 260 e 264) e o dia da cota aceita a meta 0 quando é "sem cota neste dia" (item 263): meta 0 e máximo 0.
-- A meta 0 só existe no dia sem cota: com o máximo 0 a regra do máximo do dia (`conferirCota`) já recusa quem for escalado nele; a meta 0 com outro máximo (ou sem máximo) não faz sentido e o banco recusa.
-- `is not distinct from` e não `= 0`: com o máximo nulo, `maximo = 0` dá nulo e o check passaria.
-- Roda numa transação só (a do migrador), é idempotente e não usa o prefixo do esquema. Os nomes dos checks antigos vêm do banco (inline: `cota_quantidade_check` e `cota_dia_minimo_check`), pela expressão.
do $$
declare
  c record;
begin
  -- cota.quantidade: de "> 0" para ">= 0"
  for c in select conname from pg_constraint where conrelid = to_regclass('cota') and contype = 'c' and pg_get_constraintdef(oid) = 'CHECK ((quantidade > 0))' loop
    execute format('alter table cota drop constraint %I', c.conname);
  end loop;
  if not exists (select 1 from pg_constraint where conname = 'cota_quantidade_nao_negativa' and conrelid = to_regclass('cota')) then
    alter table cota add constraint cota_quantidade_nao_negativa check (quantidade >= 0);
  end if;

  -- cota_dia.minimo: de ">= 1" para ">= 0", e a meta 0 só no dia sem cota (máximo 0); `maximo >= minimo` fica como está
  for c in select conname from pg_constraint where conrelid = to_regclass('cota_dia') and contype = 'c' and pg_get_constraintdef(oid) = 'CHECK ((minimo >= 1))' loop
    execute format('alter table cota_dia drop constraint %I', c.conname);
  end loop;
  if not exists (select 1 from pg_constraint where conname = 'cota_dia_minimo_nao_negativo' and conrelid = to_regclass('cota_dia')) then
    alter table cota_dia add constraint cota_dia_minimo_nao_negativo check (minimo >= 0);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'cota_dia_meta_zero_so_sem_cota' and conrelid = to_regclass('cota_dia')) then
    alter table cota_dia add constraint cota_dia_meta_zero_so_sem_cota check (minimo >= 1 or maximo is not distinct from 0);
  end if;
end $$;
