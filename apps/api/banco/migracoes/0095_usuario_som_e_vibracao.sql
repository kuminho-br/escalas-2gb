-- Entrega 6.102.9: a escolha "Som e vibração" passa a ficar na conta (vale em todo aparelho em que a pessoa entrar), e não só no navegador (6.136).
-- Desligada por padrão: a conta nova e a que nunca ligou não fazem som nem vibram. Não há como saber, no servidor, quem ligou num aparelho: o site grava "ligado" na conta uma vez, na primeira
-- entrada depois do deploy, para quem tinha ligado (a marca fica no navegador).
-- Sem o prefixo do esquema (vale para o real e para o espelho do Laboratório) e idempotente: uma segunda execução não mexe no que a pessoa escolheu.
alter table usuario add column if not exists som_e_vibracao boolean not null default false;
