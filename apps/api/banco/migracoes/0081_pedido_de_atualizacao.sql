-- Entrega 6.116: o militar pede a atualização da própria ficha. Um pedido aberto por vez ("aguardando"; o índice único parcial garante), com os campos pedidos: cada um guarda o valor que a ficha tinha
-- (`valor_atual`) e o pedido (`valor_pedido`), em JSON, e a decisão de quem cuida do Pecúlio (aprovado ou recusado, com o motivo). Quando todos os campos estão decididos, o pedido fica "concluido".
-- `secao_editavel` é a configuração, por unidade, das seções que o militar edita (a mais próxima vale; sem nada, o padrão do código).
-- `decidido_por` e `definida_por` aceitam vazio e NÃO entram em nenhuma regra (check): apagar a conta de quem decidiu (6.13) só esvazia a referência. Idempotente e sem prefixo de esquema (vale para o real e o espelho).
create table if not exists pedido_de_atualizacao (
  id uuid primary key default gen_random_uuid(),
  militar_id uuid not null references militar (id),
  situacao text not null default 'aguardando' check (situacao in ('aguardando', 'concluido')),
  pedido_em timestamptz not null default now(),
  concluido_em timestamptz,
  visto_em timestamptz
);
create unique index if not exists pedido_de_atualizacao_um_aguardando on pedido_de_atualizacao (militar_id) where situacao = 'aguardando';
create index if not exists pedido_de_atualizacao_do_militar on pedido_de_atualizacao (militar_id, pedido_em desc);

create table if not exists pedido_campo (
  id uuid primary key default gen_random_uuid(),
  pedido_id uuid not null references pedido_de_atualizacao (id),
  secao text not null check (secao in ('identificacao', 'contato', 'dados_pessoais', 'habilitacoes')),
  campo text not null,
  valor_atual jsonb,
  valor_pedido jsonb,
  situacao text not null default 'pendente' check (situacao in ('pendente', 'aprovado', 'recusado')),
  motivo text,
  decidido_por uuid references usuario (id),
  decidido_em timestamptz,
  unique (pedido_id, campo)
);

create table if not exists secao_editavel (
  id uuid primary key default gen_random_uuid(),
  unidade_id uuid not null references unidade (id),
  secao text not null check (secao in ('identificacao', 'contato', 'dados_pessoais', 'habilitacoes')),
  editavel boolean not null,
  definida_por uuid references usuario (id),
  definida_em timestamptz not null default now(),
  unique (unidade_id, secao)
);

-- a auditoria, no padrão das outras tabelas
do $$
declare t text;
begin
  foreach t in array array['pedido_de_atualizacao', 'pedido_campo', 'secao_editavel'] loop
    execute format('drop trigger if exists auditoria_registro on %I', t);
    execute format('create trigger auditoria_registro after insert or update or delete on %I for each row execute function registrar_auditoria()', t);
  end loop;
end $$;
