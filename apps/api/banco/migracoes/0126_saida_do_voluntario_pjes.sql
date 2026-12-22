-- Entrega 6.295 (item 256): quem sai do voluntariado PJES mantém na ficha o número do processo de entrada, apagado, com "Saiu em [data]". A data da saída mora na coluna nova
-- `militar.voluntario_pjes_saiu_em`, e quem a preenche é um gatilho, e não as rotas: a caixa `voluntario_pjes` muda pela edição da ficha, pela aprovação do pedido, pelo lote do Pecúlio e pela
-- importação, e todos os caminhos de saída precisam deixar a data.
--  - true para false: grava o dia de hoje no fuso de Recife. Voltar a true (false para true) a deixa nula. Um update que não muda a caixa não mexe nela.
--  - o número do processo não é apagado na saída; quando o militar volta, a SP preenche um processo novo, que substitui o antigo (o antigo fica no registro de alterações).
--  - os de antes: quem hoje não é voluntário, tem processo e foi conferido (a aprovação do pedido de saída deixa o "Conferido em") recebe o dia do "Conferido em" como data da saída; quem saiu por outro
--    caminho não tem data, e a ficha mostra só o processo apagado.
-- Roda numa transação só (a do migrador), é idempotente e não usa o prefixo do esquema (vale para o real e para o espelho).

alter table militar add column if not exists voluntario_pjes_saiu_em date;

create or replace function militar_data_da_saida_do_voluntariado() returns trigger language plpgsql as $$
begin
  if old.voluntario_pjes is true and new.voluntario_pjes is not true then
    new.voluntario_pjes_saiu_em := (now() at time zone 'America/Recife')::date;
  elsif new.voluntario_pjes is true then
    new.voluntario_pjes_saiu_em := null;
  end if;
  return new;
end;
$$;

drop trigger if exists militar_data_da_saida_do_voluntariado on militar;
create trigger militar_data_da_saida_do_voluntariado before update of voluntario_pjes on militar
  for each row execute function militar_data_da_saida_do_voluntariado();

update militar
   set voluntario_pjes_saiu_em = (voluntario_pjes_conferido_em at time zone 'America/Recife')::date
 where voluntario_pjes is not true
   and voluntario_pjes_processo is not null
   and voluntario_pjes_conferido_em is not null
   and voluntario_pjes_saiu_em is null;
