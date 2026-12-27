-- 6.307.3 (Herança, etapa 5, parte 3): o "serviço fixo" sai. Ele era reconhecido pelo NOME (Pronto, Saldo, Expediente e JES): o gatilho `servico_fixo` (0020, refeito em 0042 e 0074) recusava
-- mudar o nome, o tipo e a situação deles e marcava a coluna `fixo`; o gatilho `servico_registra_papel` (0128) dava o papel ao serviço que nascia com o nome de um papel. No lugar, quem protege o
-- serviço é o papel que ele cumpre (`servico_do_papel`), e a API confere (409 com a frase da tela). O nome fica livre, desde que único na linha (0130).
-- O que a 0074 gravou pelo nome fica: `tira_do_expediente` do Saldo e `sem_escala` do Expediente já são colunas do cadastro. Quem cria um serviço novo marca as duas coisas no cadastro.
-- Roda numa transação só (a do migrador), é idempotente e não usa o prefixo do esquema. Aplicada DEPOIS do deploy do código que já não lê `fixo`.
drop trigger if exists servico_fixo on servico;
drop function if exists servico_fixo();
drop trigger if exists servico_registra_papel on servico;
drop function if exists servico_registra_papel();
alter table servico drop column if exists fixo;
