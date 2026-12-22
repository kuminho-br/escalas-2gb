-- 6.292: a exportação para o ESE guarda o dia em que mexeu. `dia` é nulo quando ela cobriu o mês inteiro (as de antes ficam assim); com um dia, é o dia só em que o escalante pediu o lançamento ("Um dia só").
-- Sem a coluna, a completa de um dia se gravaria como completa do mês e zeraria o esperado dos outros dias na próxima diferença. As linhas (`ese_exportacao_linha.dia`) já guardam o dia de cada uma.
-- Roda numa transação só (a do migrador), é idempotente e não usa o prefixo do esquema.
alter table ese_exportacao add column if not exists dia date;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'ese_exportacao_dia_no_mes' and conrelid = to_regclass('ese_exportacao')) then
    alter table ese_exportacao add constraint ese_exportacao_dia_no_mes check (dia is null or date_trunc('month', dia)::date = mes);
  end if;
end $$;
