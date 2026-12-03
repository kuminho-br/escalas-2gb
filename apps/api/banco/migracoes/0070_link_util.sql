-- Entrega 6.102.3: os links úteis da tela inicial, os atalhos que cada pessoa monta para outros sistemas. O ícone é da galeria, são as iniciais sobre uma cor, ou é um PNG de até 100 KB, guardado na própria
-- linha (o depósito `arquivo` é da unidade; o ícone é da pessoa e sai junto com o link). É preferência da pessoa: sem auditoria. Roda numa transação só, é idempotente e não usa o prefixo do esquema
-- (vale para o real e para o espelho).
create table if not exists link_util (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null references usuario (id) on delete cascade,
  ordem int not null,
  nome text not null check (char_length(nome) between 1 and 40),
  endereco text not null check (char_length(endereco) between 1 and 500),
  icone text not null check (icone in ('galeria', 'iniciais', 'imagem')),
  galeria text check (galeria in ('documento', 'email', 'portal', 'link', 'dinheiro', 'jornal', 'telefone', 'calendario', 'mapa', 'pasta', 'escudo', 'cruz', 'chama', 'conversa')),
  iniciais text check (char_length(iniciais) between 1 and 2),
  cor text check (cor in ('#8E1B1B', '#2F6FB0', '#2F8F5B', '#6E56A8', '#C08A1E', '#4A5765')),
  imagem bytea check (octet_length(imagem) <= 102400),
  criado_em timestamptz not null default now(),
  check ((icone = 'galeria') = (galeria is not null)),
  check ((icone = 'iniciais') = (iniciais is not null)),
  check ((icone = 'iniciais') = (cor is not null)),
  check ((icone = 'imagem') = (imagem is not null))
);
create index if not exists link_util_da_pessoa on link_util (usuario_id, ordem);
