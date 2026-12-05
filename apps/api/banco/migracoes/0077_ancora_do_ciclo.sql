-- Entrega 6.111: a âncora do ciclo do Pronto, "a equipe da posição P trabalha no dia D". A unidade marca uma vez e as de baixo a seguem (com a trava do assunto das equipes, 6.98); a mais nova de cada
-- unidade é a que vale, e as antigas ficam guardadas. Quem marcou aceita vazio: apagar a conta não leva a âncora (6.13). Roda numa transação só (a do migrador), é idempotente e não usa o prefixo do
-- esquema (vale para o real e para o espelho).
create table if not exists ancora_do_ciclo (
  id uuid primary key default gen_random_uuid(),
  unidade_id uuid not null references unidade (id),
  posicao int not null check (posicao between 1 and 8),
  data date not null,
  definida_por uuid references usuario (id),
  definida_em timestamptz not null default now()
);
create index if not exists ancora_do_ciclo_da_unidade on ancora_do_ciclo (unidade_id, definida_em desc);

-- a auditoria, no padrão das outras tabelas (a unidade vem do `unidade_id` da própria linha)
drop trigger if exists auditoria_registro on ancora_do_ciclo;
create trigger auditoria_registro after insert or update or delete on ancora_do_ciclo
  for each row execute function registrar_auditoria();
