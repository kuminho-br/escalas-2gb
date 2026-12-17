-- Entrega 6.245.1: o acervo de conteúdo das Instruções (item 222): uma árvore de pastas que desce na hierarquia, material só por link, os baralhos do Quiz dentro das pastas e a instrução apontando para o
-- material do acervo. A 0115 cria já as tabelas das três entregas (6.245.1 a 6.245.3): adaptar o nome, travar a adaptação e espalhar (6.245.2) só usam o que está aqui.
-- Decisão do usuário (17/12): o Quiz de hoje era teste e se apaga por inteiro (temas, baralhos, cartões, sessões, jogadores e respostas): as Deficiências partem do zero. O apagar roda uma vez só,
-- enquanto `quiz_baralho.tema_id` existe; depois da troca por `pasta_id`, rodar de novo não mexe no que o Quiz novo gravou.
-- Roda numa transação só (a do migrador), é idempotente e não usa o prefixo do esquema (vale para o real e para o espelho). A função `registrar_auditoria()` não é redefinida: toda tabela nova tem `id`.

-- 1. a pasta: a dona é a unidade de quem criou; `pasta_pai_id` vazio é pasta de cima (raiz)
create table if not exists acervo_pasta (
  id uuid primary key default gen_random_uuid(),
  unidade_id uuid not null references unidade (id),
  pasta_pai_id uuid references acervo_pasta (id),
  nome text not null check (char_length(btrim(nome)) between 1 and 80),
  criado_por uuid references usuario (id) on delete set null,
  criado_em timestamptz not null default now()
);
create index if not exists acervo_pasta_da_unidade on acervo_pasta (unidade_id);
create index if not exists acervo_pasta_do_pai on acervo_pasta (pasta_pai_id);

-- 2. o material: só link. A dona é a unidade de quem criou, que pode ser de baixo da dona da pasta (criar dentro de pasta de cima vale)
create table if not exists acervo_material (
  id uuid primary key default gen_random_uuid(),
  pasta_id uuid not null references acervo_pasta (id),
  unidade_id uuid not null references unidade (id),
  titulo text not null check (char_length(btrim(titulo)) between 1 and 120),
  link text not null check (link ~* '^https?://' and char_length(link) <= 2000),
  descricao text check (descricao is null or char_length(descricao) <= 300),
  -- as tags são fixas no código (operacionalidade, administrativo, militarismo); a lista de dentro é a mesma do `TAGS_DO_ACERVO`
  tags text[] not null default '{}' check (tags <@ array['operacionalidade', 'administrativo', 'militarismo']::text[]),
  ordem int not null default 0,
  criado_por uuid references usuario (id) on delete set null,
  criado_em timestamptz not null default now()
);
create index if not exists acervo_material_da_pasta on acervo_material (pasta_id, ordem);
create index if not exists acervo_material_da_unidade on acervo_material (unidade_id);

-- 3. adaptar o nome (6.245.2): a unidade de cima dá outro nome à pasta, para ela e as de baixo; a pasta apagada leva a adaptação
create table if not exists acervo_nome_adaptado (
  id uuid primary key default gen_random_uuid(),
  pasta_id uuid not null references acervo_pasta (id) on delete cascade,
  unidade_id uuid not null references unidade (id),
  nome text not null check (char_length(btrim(nome)) between 1 and 80),
  adaptado_por uuid references usuario (id) on delete set null,
  adaptado_em timestamptz not null default now(),
  unique (pasta_id, unidade_id)
);

-- 4. a trava (6.245.2): a unidade que trava a pasta faz a adaptação de baixo deixar de valer (a adaptação fica guardada)
create table if not exists acervo_trava (
  id uuid primary key default gen_random_uuid(),
  pasta_id uuid not null references acervo_pasta (id) on delete cascade,
  unidade_id uuid not null references unidade (id),
  travado_por uuid references usuario (id) on delete set null,
  travado_em timestamptz not null default now(),
  unique (pasta_id, unidade_id)
);

-- 5. espalhar (6.245.2): a de cima replica o que um filho criou, para as unidades dela o verem; não copia e não muda a dona
create table if not exists acervo_espalhado (
  id uuid primary key default gen_random_uuid(),
  pasta_id uuid references acervo_pasta (id) on delete cascade,
  material_id uuid references acervo_material (id) on delete cascade,
  unidade_id uuid not null references unidade (id),
  espalhado_por uuid references usuario (id) on delete set null,
  espalhado_em timestamptz not null default now(),
  check ((pasta_id is not null)::int + (material_id is not null)::int = 1)
);
create unique index if not exists acervo_espalhado_da_pasta on acervo_espalhado (pasta_id, unidade_id) where pasta_id is not null;
create unique index if not exists acervo_espalhado_do_material on acervo_espalhado (material_id, unidade_id) where material_id is not null;

-- 6. o Quiz de teste apagado e os baralhos nas pastas: sai o tema, entra a pasta. O apagar é na ordem das chaves (respostas, jogadores, sessões, cartões, baralhos, temas) e só roda uma vez
do $$
begin
  if exists (select 1 from information_schema.columns where table_schema = current_schema() and table_name = 'quiz_baralho' and column_name = 'tema_id') then
    delete from quiz_resposta;
    delete from quiz_jogador;
    delete from quiz_sessao;
    delete from quiz_cartao;
    delete from quiz_baralho;
    delete from quiz_tema;
    alter table quiz_baralho drop column tema_id;
    drop table quiz_tema;
  end if;
end $$;
alter table quiz_baralho add column if not exists pasta_id uuid references acervo_pasta (id);
alter table quiz_baralho alter column pasta_id set not null;
create index if not exists quiz_baralho_da_pasta on quiz_baralho (pasta_id);

-- 7. a instrução aponta para o material do acervo; o material apagado deixa a linha, marcada (como o arquivo apagado). O check é o antigo (link, arquivo, arquivo apagado) mais os dois novos
alter table instrucao_material add column if not exists acervo_material_id uuid references acervo_material (id) on delete set null;
alter table instrucao_material add column if not exists material_apagado boolean not null default false;
alter table instrucao_material drop constraint if exists instrucao_material_check;
alter table instrucao_material drop constraint if exists instrucao_material_uma_origem;
alter table instrucao_material add constraint instrucao_material_uma_origem
  check ((link is not null)::int + (arquivo_id is not null)::int + arquivo_apagado::int + (acervo_material_id is not null)::int + material_apagado::int = 1);
create index if not exists instrucao_material_do_acervo on instrucao_material (acervo_material_id) where acervo_material_id is not null;

create or replace function instrucao_material_do_acervo_apagado() returns trigger language plpgsql as $$
begin
  update instrucao_material set acervo_material_id = null, material_apagado = true where acervo_material_id = old.id;
  return old;
end $$;
drop trigger if exists instrucao_material_do_acervo_apagado on acervo_material;
create trigger instrucao_material_do_acervo_apagado before delete on acervo_material for each row execute function instrucao_material_do_acervo_apagado();

-- 8. a auditoria das tabelas novas, no padrão das outras
do $$
declare
  alvo text;
begin
  foreach alvo in array array['acervo_pasta', 'acervo_material', 'acervo_nome_adaptado', 'acervo_trava', 'acervo_espalhado'] loop
    execute format('drop trigger if exists auditoria_registro on %I', alvo);
    execute format('create trigger auditoria_registro after insert or update or delete on %I for each row execute function registrar_auditoria()', alvo);
  end loop;
end $$;
