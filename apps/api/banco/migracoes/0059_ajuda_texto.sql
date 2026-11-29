-- Entrega 6.91: os textos de ajuda das telas de escalas. Um texto é de uma unidade e de uma chave (a tela ou função que ele explica); o que está em vigor numa unidade é o da própria unidade,
-- o da unidade de cima mais próxima que tenha ou o texto inicial que vem no código (a herança dos parâmetros, sem vigência por mês).
-- Roda numa transação só (a do migrador), é idempotente e não usa o prefixo do esquema (vale para o real e para o espelho).
create table if not exists ajuda_texto (
  id uuid primary key default gen_random_uuid(),
  unidade_id uuid not null references unidade (id),
  chave text not null,
  texto text not null check (char_length(texto) between 1 and 4000),
  atualizado_por uuid references usuario (id),
  atualizado_em timestamptz not null default now(),
  unique (unidade_id, chave)
);

-- a auditoria, no padrão das outras tabelas (a unidade vem do `unidade_id` da própria linha)
drop trigger if exists auditoria_registro on ajuda_texto;
create trigger auditoria_registro after insert or update or delete on ajuda_texto
  for each row execute function registrar_auditoria();
