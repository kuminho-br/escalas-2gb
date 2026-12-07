-- Entrega 6.128: os links da unidade na tela inicial. Públicos: descem na hierarquia como os avisos (a conta lotada na unidade ou abaixo dela os vê, sem opção de esconder), e quem os cadastra, edita e retira é
-- quem publica aviso na unidade (hierarquia e competência). As colunas e as regras do ícone são as de `link_util` (0070): galeria, iniciais sobre uma cor, ou um PNG de até 100 KB guardado na própria linha.
-- Diferente dos pessoais, é cadastro da unidade: tem a auditoria. `autor_id` fica sem regra (check) para que apagar a conta só esvazie a referência, como nos avisos. Roda numa transação só, é
-- idempotente e não usa o prefixo do esquema (vale para o real e para o espelho).
create table if not exists link_da_unidade (
  id uuid primary key default gen_random_uuid(),
  unidade_id uuid not null references unidade (id),
  autor_id uuid references usuario (id),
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
create index if not exists link_da_unidade_da_unidade on link_da_unidade (unidade_id, ordem);

-- a auditoria, no padrão das outras tabelas de cadastro
drop trigger if exists auditoria_registro on link_da_unidade;
create trigger auditoria_registro after insert or update or delete on link_da_unidade for each row execute function registrar_auditoria();
