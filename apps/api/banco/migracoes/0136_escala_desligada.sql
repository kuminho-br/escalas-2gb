-- Entrega 6.322: a unidade desliga, só para si e para as de baixo, uma escala herdada que não usa, a partir de um mês. `escala_desligada` guarda quem desligou, a partir de que mês e até quando
-- (o molde da `equipe_desligada`, 0064). A escala continua valendo para a dona e para as outras unidades; o que já foi alocado nela não muda.
-- Roda numa transação só (a do migrador), é idempotente e não usa o prefixo do esquema (vale para o real e para o espelho).

-- a escala desligada na unidade (apaga junto com a escala, se a de cima a excluir): vale para ela e para as de baixo, a partir do primeiro dia do mês `desde` e até `ate` (aberto quando nulo)
create table if not exists escala_desligada (
  id uuid primary key default gen_random_uuid(),
  escala_id uuid not null references escala (id) on delete cascade,
  unidade_id uuid not null references unidade (id),
  desde date not null check (extract(day from desde) = 1),
  ate date check (ate is null or ate > desde),
  desligada_por uuid references usuario (id)
);
-- um desligamento aberto por escala e unidade
create unique index if not exists escala_desligada_aberta on escala_desligada (escala_id, unidade_id) where ate is null;
create index if not exists escala_desligada_unidade on escala_desligada (unidade_id);

-- a auditoria, no padrão das outras tabelas (a unidade vem do `unidade_id` da própria linha)
drop trigger if exists auditoria_registro on escala_desligada;
create trigger auditoria_registro after insert or update or delete on escala_desligada
  for each row execute function registrar_auditoria();
