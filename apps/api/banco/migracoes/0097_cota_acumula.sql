-- Entrega 6.178: a cota diz, no cadastro, se "Acumula para o mês seguinte". Só a cota com a opção ligada passa adiante o que faltou escalar no mês (a sobra, RN-143); a sobra é calculada da cota e das
-- alocações do mês anterior, então nenhuma tabela nova entra: só esta coluna.
-- O valor inicial: a cota nova nasce ligada; as dos meses anteriores a dezembro de 2026 ficam desligadas, porque esses meses não foram escalados no sistema e a sobra seria a cota inteira.
-- A conversão por mês é só desta vez. Roda numa transação só (a do migrador), sem o prefixo do esquema (vale para o real e para o espelho do Laboratório) e idempotente: só age se a coluna ainda não existe,
-- então uma segunda execução não religa nem desliga o que o usuário mudou depois.
do $$
begin
  if not exists (select 1 from information_schema.columns where table_schema = current_schema() and table_name = 'cota' and column_name = 'acumula') then
    alter table cota add column acumula boolean not null default true;
    update cota set acumula = false where mes < date '2026-12-01';
  end if;
end $$;
