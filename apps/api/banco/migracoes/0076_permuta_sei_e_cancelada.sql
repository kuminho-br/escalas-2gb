-- Entrega 6.109: a permuta ganha o número SEI do documento (opcional, editável depois) e a situação "cancelada" (quem pediu cancela antes da autorização).
-- Roda numa transação só (a do migrador), é idempotente e não usa o prefixo do esquema (vale para o real e para o espelho).
alter table permuta add column if not exists numero_sei text check (char_length(btrim(numero_sei)) between 1 and 60);

alter table permuta drop constraint if exists permuta_situacao_check;
alter table permuta add constraint permuta_situacao_check check (situacao in ('aguardando_aceite', 'aguardando_aprovacao', 'autorizada', 'recusada', 'desfeita', 'cancelada'));
