-- 6.312: a "função do adjunto de dia" sai das Configurações da escala. Com as Funções padrão, o próprio escalante diz quem é o adjunto, e a vaga dele é uma vaga como as outras: nada mais lê
-- a escolha da unidade, então a tabela `funcao_do_adjunto` (0122) é apagada em vez de ficar sem uso. A função "ADJUNTO DE DIA" do catálogo do ESE não muda.
-- Idempotente, roda na transação do migrador e não usa o prefixo do esquema. Aplicada DEPOIS do deploy do código que já não a lê.
drop table if exists funcao_do_adjunto;
