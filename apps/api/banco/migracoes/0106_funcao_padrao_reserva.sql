-- Entrega 6.193: a reserva das funções padrão. Nos dias em que o titular está afastado, a pré-escala põe a reserva (um militar da mesma equipe) na vaga dele. Vive na linha do titular e some com a reserva.
-- Sem o prefixo do esquema (vale para o real e para o espelho do Laboratório) e idempotente.
alter table funcao_padrao add column if not exists reserva_militar_id uuid references militar (id) on delete set null;
alter table funcao_padrao drop constraint if exists funcao_padrao_reserva_outra;
alter table funcao_padrao add constraint funcao_padrao_reserva_outra check (reserva_militar_id is distinct from militar_id);
