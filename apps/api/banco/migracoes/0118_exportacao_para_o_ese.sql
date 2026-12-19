-- Entrega 6.264.2: a exportação da escala para o ESE. Cada vez que o escalante gera o script, o sistema guarda a exportação e as linhas que foram nela, para a próxima "só a diferença" saber o que o ESE já recebeu.
--  - `ese_exportacao`: uma por geração do script, da escala, da unidade e do mês (a mesma chave do estado da escala). `incluir` e `tirar` são os totais, para o histórico ler sem as linhas.
--  - `ese_exportacao_linha`: uma linha por militar, como foi naquela exportação, com os TEXTOS do ESE copiados no momento (o catálogo pode mudar depois). `alocacao_id` não tem chave estrangeira: pode ficar órfã.
-- A auditoria só entra na `ese_exportacao`: nas linhas seriam mil registros de auditoria por exportação.
-- Roda numa transação só (a do migrador), é idempotente e não usa o prefixo do esquema (vale para o real e para o espelho).

create table if not exists ese_exportacao (
  id uuid primary key default gen_random_uuid(),
  escala_id uuid not null references escala (id),
  unidade_id uuid not null references unidade (id),
  mes date not null check (extract(day from mes) = 1),
  tipo text not null check (tipo in ('completa', 'diferenca')),
  estado_da_escala text not null,
  feita_em timestamptz not null default now(),
  feita_por uuid not null references usuario (id),
  base_id uuid references ese_exportacao (id),
  incluir int not null check (incluir >= 0),
  tirar int not null check (tirar >= 0)
);
create index if not exists ese_exportacao_da_escala on ese_exportacao (escala_id, mes, unidade_id, feita_em desc);

create table if not exists ese_exportacao_linha (
  exportacao_id uuid not null references ese_exportacao (id) on delete cascade,
  acao text not null check (acao in ('incluir', 'tirar')),
  dia date not null,
  ome text not null,
  ponto_base text not null,
  grupo text not null,
  lancamento text not null,
  turno text not null,
  categoria text not null,
  funcao text not null,
  matricula text not null check (matricula ~ '^\d{7}$'),
  alocacao_id uuid
);
create index if not exists ese_exportacao_linha_da_exportacao on ese_exportacao_linha (exportacao_id);

drop trigger if exists auditoria_registro on ese_exportacao;
create trigger auditoria_registro after insert or update or delete on ese_exportacao
  for each row execute function registrar_auditoria();
