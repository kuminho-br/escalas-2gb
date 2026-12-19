-- Entrega 6.272: o militar pede, em "Minha ficha", a atualização do Voluntário PJES (item 210). A seção nova, "voluntariado", entra nas duas listas de seções (a do campo do pedido e a da configuração por
-- unidade). Só alarga dois `check`: nada é apagado nem reescrito. Roda numa transação só (a do migrador), é idempotente e não usa o prefixo do esquema (vale para o real e para o espelho).

alter table pedido_campo drop constraint if exists pedido_campo_secao_check;
alter table pedido_campo add constraint pedido_campo_secao_check check (secao in ('identificacao', 'contato', 'dados_pessoais', 'habilitacoes', 'voluntariado'));

alter table secao_editavel drop constraint if exists secao_editavel_secao_check;
alter table secao_editavel add constraint secao_editavel_secao_check check (secao in ('identificacao', 'contato', 'dados_pessoais', 'habilitacoes', 'voluntariado'));
