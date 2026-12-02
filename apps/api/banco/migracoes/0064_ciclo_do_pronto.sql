-- Entrega 6.98.1: o ciclo do Pronto vira configuração. O tamanho do ciclo é o parâmetro CICLO_DO_PRONTO_EQUIPES (de 2 a 8, vigência por mês), e a posição da equipe do Pronto
-- vai de 1 a 8 (era de 1 a 4). A unidade pode desligar, só para si, uma equipe do Pronto herdada de cima: `equipe_desligada` guarda quem desligou, a partir de que mês e até quando.
-- Roda numa transação só (a do migrador), é idempotente e não usa o prefixo do esquema (vale para o real e para o espelho).

-- 1. a posição do Pronto passa a caber em 1 a 8 (a regra da tabela, refeita com o novo limite)
alter table equipe drop constraint if exists equipe_posicao_do_pronto;
alter table equipe add constraint equipe_posicao_do_pronto check ((tipo = 'pronto') = (posicao_ciclo is not null) and (posicao_ciclo is null or posicao_ciclo between 1 and 8));

-- 2. a equipe desligada na unidade (apaga junto com a equipe, se a de cima a excluir): vale para ela e para as de baixo, a partir do primeiro dia do mês `desde` e até `ate` (aberto quando nulo)
create table if not exists equipe_desligada (
  id uuid primary key default gen_random_uuid(),
  equipe_id uuid not null references equipe (id) on delete cascade,
  unidade_id uuid not null references unidade (id),
  desde date not null check (extract(day from desde) = 1),
  ate date check (ate is null or ate > desde)
);
-- um desligamento aberto por equipe e unidade
create unique index if not exists equipe_desligada_aberta on equipe_desligada (equipe_id, unidade_id) where ate is null;
create index if not exists equipe_desligada_unidade on equipe_desligada (unidade_id);

-- a auditoria, no padrão das outras tabelas (a unidade vem do `unidade_id` da própria linha)
drop trigger if exists auditoria_registro on equipe_desligada;
create trigger auditoria_registro after insert or update or delete on equipe_desligada
  for each row execute function registrar_auditoria();
