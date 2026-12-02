-- Entrega 6.98.2: a trava do tema. A unidade de cima trava um assunto da configuração (serviços, equipes, regras…) e a trava vale para as unidades de baixo dela, nunca para ela mesma.
-- `unidade_id` é a dona da trava; `marcada_por` é quem marcou de fato (o gestor da unidade, de uma acima ou de uma unidade com a competência do assunto). `item_id` é da 6.98.4 (trava do item);
-- nesta entrega é sempre nulo. A trava retirada fica guardada (`retirada_*`) e só a ativa conta. Roda numa transação só, é idempotente e não usa o prefixo do esquema.
create table if not exists trava (
  id uuid primary key default gen_random_uuid(),
  assunto text not null check (assunto in ('servicos', 'guarnicoes', 'funcoes', 'equipes', 'regras', 'ajuda', 'endereco', 'escalas', 'feriados', 'cotas', 'voluntariado', 'cronograma')),
  unidade_id uuid not null references unidade (id),
  item_id uuid,
  marcada_por uuid not null references usuario (id),
  marcada_em timestamptz not null default now(),
  retirada_por uuid references usuario (id),
  retirada_em timestamptz,
  check ((retirada_por is null) = (retirada_em is null))
);
-- uma trava ativa por assunto e unidade (a do item, da 6.98.4, terá o índice dela)
create unique index if not exists trava_ativa_do_tema on trava (assunto, unidade_id) where item_id is null and retirada_em is null;
create index if not exists trava_unidade on trava (unidade_id);

-- a auditoria, no padrão das outras tabelas (a unidade vem do `unidade_id` da própria linha)
drop trigger if exists auditoria_registro on trava;
create trigger auditoria_registro after insert or update or delete on trava
  for each row execute function registrar_auditoria();
