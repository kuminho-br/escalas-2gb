-- Entrega 6.115: a seção Voluntariado da ficha do militar. Além da caixa que já existe (`voluntario_pjes`), o número do processo (texto livre, até 60 caracteres) e o "Conferido", um controle
-- temporário de quem cuida do Pecúlio: marcado, com quem (`_por`) e quando (`_em`). Mudar a caixa ou o processo desmarca o "Conferido" (a regra é do código, na mesma transação da mudança).
-- `_por` aceita vazio e NÃO entra em nenhuma regra (check) da tabela, de propósito: apagar a conta de quem conferiu (6.13) só esvazia a referência, e o "Conferido" dos outros militares
-- continua (a exclusão só esvazia coluna que não está em check). É idempotente e não usa o prefixo do esquema (vale para o real e para o espelho).
alter table militar add column if not exists voluntario_pjes_processo text;
alter table militar add column if not exists voluntario_pjes_conferido boolean not null default false;
alter table militar add column if not exists voluntario_pjes_conferido_por uuid references usuario (id);
alter table militar add column if not exists voluntario_pjes_conferido_em timestamptz;

alter table militar drop constraint if exists militar_voluntario_pjes_processo_tamanho;
alter table militar add constraint militar_voluntario_pjes_processo_tamanho check (voluntario_pjes_processo is null or char_length(voluntario_pjes_processo) between 1 and 60);
