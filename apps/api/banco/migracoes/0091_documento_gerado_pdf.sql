-- Entrega 6.161: o servidor gera o PDF da escala do mês e do efetivo do dia e guarda cada documento gerado na `documento_gerado`, que existe desde a 0005 e nunca foi usada. O documento
-- não nasce de um modelo de impressão nem de uma planilha: `modelo_id` e `xlsx` passam a aceitar nulo. Ganha `previa` (o documento saiu com a marca da prévia: o histórico só o mostra a quem veria
-- a prévia) e `titulo` (o que o histórico mostra). O `documento` continua com os valores de antes: 'escala_publicada' para a escala do mês (prévia ou não) e 'efetivo_dia'; a `referencia`
-- guarda o dia 1 do mês ou o dia de serviço. O índice serve ao histórico da unidade, do mais novo para o mais velho.
-- Roda numa transação só (a do migrador), é idempotente e não usa `public.` (vale para o real e para o espelho).

alter table documento_gerado alter column modelo_id drop not null;
alter table documento_gerado alter column xlsx drop not null;
alter table documento_gerado add column if not exists previa boolean not null default false;
alter table documento_gerado add column if not exists titulo text not null default '';
create index if not exists documento_gerado_unidade_gerado_em on documento_gerado (unidade_id, gerado_em desc);
