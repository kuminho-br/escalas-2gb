-- Entrega 6.285: a coluna "Serviço" no PDF da escala do mês e da escala executada. Começa ligada nas escalas que já existem e nas novas (decisão do usuário, 20/12/2026).
-- Roda numa transação só (a do migrador), é idempotente e não usa `public.` (vale para o real e para o espelho).
alter table escala add column if not exists servico_no_pdf boolean not null default true;
