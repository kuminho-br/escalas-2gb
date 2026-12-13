-- Entrega 6.161.1: quem assina a escala. O cadastro da escala ganha o militar que assina (a ficha dele dá o nome completo e o posto na hora de gerar o PDF) e a função dele, digitada,
-- impressa abaixo da linha da assinatura no PDF da escala do mês. Estrutura provisória, até o QOD: nenhuma tabela nova, e nada liga o militar a um cargo na unidade.
-- Roda numa transação só (a do migrador), sem o prefixo do esquema (vale para o real e para o espelho do Laboratório) e idempotente: só age se as colunas ainda não existem.
do $$
begin
  if not exists (select 1 from information_schema.columns where table_schema = current_schema() and table_name = 'escala' and column_name = 'assinante_id') then
    alter table escala add column assinante_id uuid references militar (id) on delete set null;
  end if;
  if not exists (select 1 from information_schema.columns where table_schema = current_schema() and table_name = 'escala' and column_name = 'assinante_funcao') then
    alter table escala add column assinante_funcao text check (assinante_funcao is null or (char_length(assinante_funcao) <= 80 and assinante_funcao = btrim(assinante_funcao) and assinante_funcao <> ''));
  end if;
end $$;
