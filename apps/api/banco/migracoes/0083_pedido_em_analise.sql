-- Entrega 6.127: o "Em análise" e o "Ciente" de cada campo do pedido de atualização da ficha (6.116).
-- `analisando_por` e `analisando_desde`: a pessoa que cuida do Pecúlio e está analisando o campo, e desde quando. É só um sinal para o setor: não trava os outros nem decide nada, e aprovar ou recusar o limpa.
-- `ciente_em`: o dia em que o militar deu "Ciente" no campo decidido (aprovado ou recusado); tira a marca daquele campo, e o aviso da tela inicial fica até o último campo decidido ganhar o ciente.
-- `analisando_por` aceita vazio e NÃO entra em nenhuma regra (check), como o `decidido_por` da 6.116: apagar a conta de quem analisa (6.13) só esvazia a referência.
-- `pedido_de_atualizacao.visto_em` deixa de ser usado (continua na tabela, sem apagar). Idempotente e sem prefixo de esquema (vale para o real e o espelho).
alter table pedido_campo add column if not exists analisando_por uuid references usuario (id);
alter table pedido_campo add column if not exists analisando_desde timestamptz;
alter table pedido_campo add column if not exists ciente_em timestamptz;
