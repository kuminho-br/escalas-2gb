-- Entrega 6.173: o "Resumo por militar" no PDF da escala do mês. A escala escolhe se o documento leva, depois da tabela, uma linha por militar escalado, com os serviços dele no mês.
-- Começa em Sim nas escalas que já existem e nas novas (decisão do usuário, 11/12/2026).
-- Roda numa transação só (a do migrador), é idempotente e não usa `public.` (vale para o real e para o espelho).
alter table escala add column if not exists resumo_por_militar boolean not null default true;
