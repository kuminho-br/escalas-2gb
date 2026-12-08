-- Entrega 6.140.2: o mural de ofertas de permuta. O militar publica um serviço com o motivo, quem pode trocar responde com um serviço seu (sem motivo) e quem publicou escolhe: aí nasce a permuta de sempre,
-- que a tabela `permuta` guarda sem mudar. "Vencida" não é gravada: é a oferta aberta cujo dia já passou. Roda numa transação só, é idempotente e não usa `public.` (vale para o real e para o espelho).

-- o serviço que sai da Grade leva a oferta e as respostas dele junto: o "Remover" nunca esbarra no mural
create table if not exists oferta_de_permuta (
  id uuid primary key default gen_random_uuid(),
  alocacao_id uuid not null references alocacao (id) on delete cascade,
  motivo text not null check (char_length(motivo) between 3 and 500),
  publicada_por uuid not null references militar (id),
  publicada_em timestamptz not null default now(),
  situacao text not null default 'aberta' check (situacao in ('aberta', 'fechada', 'retirada')),
  -- quando deixou de estar aberta (fechada ou retirada)
  fechada_em timestamptz,
  -- a permuta que nasceu da escolha
  permuta_id uuid references permuta (id)
);
create unique index if not exists oferta_de_permuta_aberta on oferta_de_permuta (alocacao_id) where situacao = 'aberta';
create index if not exists oferta_de_permuta_de_quem on oferta_de_permuta (publicada_por);

create table if not exists resposta_a_oferta (
  id uuid primary key default gen_random_uuid(),
  oferta_id uuid not null references oferta_de_permuta (id) on delete cascade,
  militar_id uuid not null references militar (id),
  -- o serviço que quem responde oferece em troca
  alocacao_id uuid not null references alocacao (id) on delete cascade,
  respondida_em timestamptz not null default now(),
  escolhida boolean not null default false,
  constraint resposta_a_oferta_uma_por_militar unique (oferta_id, militar_id)
);
create index if not exists resposta_a_oferta_de_quem on resposta_a_oferta (militar_id);

drop trigger if exists auditoria_registro on oferta_de_permuta;
create trigger auditoria_registro after insert or update or delete on oferta_de_permuta
  for each row execute function registrar_auditoria();
drop trigger if exists auditoria_registro on resposta_a_oferta;
create trigger auditoria_registro after insert or update or delete on resposta_a_oferta
  for each row execute function registrar_auditoria();
