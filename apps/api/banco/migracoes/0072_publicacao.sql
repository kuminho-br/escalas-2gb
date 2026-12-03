-- Entrega 6.102.5: as publicações da tela inicial, textos maiores com capa e um anexo (arquivo do depósito ou link), com endereço próprio. Os lotados na unidade da publicação e nas de baixo a veem.
-- A publicação retirada não some do banco e guarda o endereço. `retirada_por` fica fora de qualquer check: apagar o militar que retirou não apaga a publicação de outro autor (6.13).
-- Roda numa transação só, é idempotente e não usa o prefixo do esquema (vale para o real e para o espelho).
create table if not exists publicacao (
  id uuid primary key default gen_random_uuid(),
  unidade_id uuid not null references unidade (id),
  autor_id uuid not null references usuario (id),
  titulo text not null check (char_length(titulo) between 1 and 120),
  resumo text not null check (char_length(resumo) between 1 and 200),
  texto text not null check (char_length(texto) between 1 and 20000),
  endereco text not null unique,
  capa_id uuid references arquivo (id) on delete set null,
  anexo_nome text,
  anexo_link text,
  anexo_arquivo_id uuid references arquivo (id) on delete set null,
  anexo_arquivo_apagado boolean not null default false,
  publicada_em timestamptz not null default now(),
  atualizada_em timestamptz,
  retirada_em timestamptz,
  retirada_por uuid references usuario (id),
  constraint publicacao_um_anexo check ((anexo_link is not null)::int + (anexo_arquivo_id is not null)::int + anexo_arquivo_apagado::int <= 1),
  constraint publicacao_anexo_com_nome check ((anexo_nome is not null) = (anexo_link is not null or anexo_arquivo_id is not null or anexo_arquivo_apagado))
);
create index if not exists publicacao_da_unidade on publicacao (unidade_id) where retirada_em is null;

-- o arquivo apagado do depósito deixa a publicação, marcada como "arquivo apagado" (como o material da instrução); a capa só some
create or replace function publicacao_arquivo_apagado() returns trigger language plpgsql as $$
begin
  update publicacao set anexo_arquivo_id = null, anexo_arquivo_apagado = true where anexo_arquivo_id = old.id;
  return old;
end $$;
drop trigger if exists publicacao_arquivo_apagado on arquivo;
create trigger publicacao_arquivo_apagado before delete on arquivo for each row execute function publicacao_arquivo_apagado();

-- quem abriu e quando: a marca "Nova" e o "Aberta por" do autor. É uso: sem auditoria
create table if not exists publicacao_leitura (
  publicacao_id uuid not null references publicacao (id) on delete cascade,
  militar_id uuid not null references militar (id),
  aberta_em timestamptz not null default now(),
  primary key (publicacao_id, militar_id)
);
create index if not exists publicacao_leitura_do_militar on publicacao_leitura (militar_id);

drop trigger if exists auditoria_registro on publicacao;
create trigger auditoria_registro after insert or update or delete on publicacao
  for each row execute function registrar_auditoria();
