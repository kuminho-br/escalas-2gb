-- Entrega 6.118: o quiz da instrução (docs/ideias/quiz.md): o acervo de temas e baralhos, a sessão ao vivo, os jogadores e as respostas (as deficiências são consultas sobre as respostas).
-- As rotas só existem no Laboratório: as tabelas nascem nos dois lados, e só o espelho recebe registros. As colunas de "quem" (criou, conduz) aceitam vazio: apagar a conta não leva o que é dos
-- outros (6.13). Roda numa transação só (a do migrador), é idempotente e não usa o prefixo do esquema (vale para o real e para o espelho).

create table if not exists quiz_tema (
  id uuid primary key default gen_random_uuid(),
  unidade_id uuid not null references unidade (id),
  nome text not null check (char_length(btrim(nome)) between 1 and 80),
  tema_pai_id uuid references quiz_tema (id),
  criado_por uuid references usuario (id),
  criado_em timestamptz not null default now()
);
create index if not exists quiz_tema_da_unidade on quiz_tema (unidade_id);

-- a cópia guarda de onde veio (a origem some se o original for apagado; a unidade dele fica, para a etiqueta)
create table if not exists quiz_baralho (
  id uuid primary key default gen_random_uuid(),
  tema_id uuid not null references quiz_tema (id),
  unidade_id uuid not null references unidade (id),
  nome text not null check (char_length(btrim(nome)) between 1 and 120),
  criado_por uuid references usuario (id),
  criado_em timestamptz not null default now(),
  origem_baralho_id uuid references quiz_baralho (id) on delete set null,
  origem_unidade_id uuid references unidade (id),
  copiado_em timestamptz
);
create index if not exists quiz_baralho_do_tema on quiz_baralho (tema_id);
create index if not exists quiz_baralho_da_unidade on quiz_baralho (unidade_id);

create table if not exists quiz_cartao (
  id uuid primary key default gen_random_uuid(),
  baralho_id uuid not null references quiz_baralho (id) on delete cascade,
  pergunta text not null check (char_length(btrim(pergunta)) between 1 and 300),
  tipo text not null check (tipo in ('multipla', 'vf')),
  a text not null check (char_length(btrim(a)) between 1 and 120),
  b text not null check (char_length(btrim(b)) between 1 and 120),
  c text check (char_length(btrim(c)) between 1 and 120),
  d text check (char_length(btrim(d)) between 1 and 120),
  certa text not null check (certa in ('A', 'B', 'C', 'D')),
  tempo_segundos int not null check (tempo_segundos between 5 and 120),
  ordem int not null,
  -- a pergunta que já saiu numa sala e foi mudada ou tirada: some do baralho e guarda o que foi respondido
  retirado_em timestamptz,
  check (d is null or c is not null),
  check (tipo <> 'vf' or (c is null and d is null)),
  check (certa <> 'C' or c is not null),
  check (certa <> 'D' or d is not null)
);
create index if not exists quiz_cartao_do_baralho on quiz_cartao (baralho_id, ordem);

-- a sessão ao vivo: a data e o horário (de quando a sala abriu, ou o da instrução registrada no dia) dizem quem está de serviço e a guarnição de cada um
create table if not exists quiz_sessao (
  id uuid primary key default gen_random_uuid(),
  baralho_id uuid not null references quiz_baralho (id),
  unidade_id uuid not null references unidade (id),
  instrucao_id uuid references instrucao (id) on delete set null,
  conduz_usuario_id uuid references usuario (id),
  data date not null,
  horario time not null,
  estado text not null default 'sala_aberta' check (estado in ('sala_aberta', 'pergunta_no_ar', 'respostas', 'placar', 'podio', 'encerrada')),
  cartao_atual_id uuid references quiz_cartao (id),
  liberada_em timestamptz,
  criada_em timestamptz not null default now(),
  encerrada_em timestamptz,
  check ((estado = 'encerrada') = (encerrada_em is not null))
);
-- uma sala aberta por unidade: o militar de serviço vê uma só
create unique index if not exists quiz_sessao_aberta_da_unidade on quiz_sessao (unidade_id) where estado <> 'encerrada';

create table if not exists quiz_jogador (
  -- a auditoria precisa de um id
  id uuid not null unique default gen_random_uuid(),
  sessao_id uuid not null references quiz_sessao (id) on delete cascade,
  militar_id uuid not null references militar (id),
  equipe text not null,
  pontos int not null default 0,
  sequencia int not null default 0,
  entrou_em timestamptz not null default now(),
  primary key (sessao_id, militar_id)
);

-- a resposta; sem alternativa é quem deixou o tempo acabar (a linha nasce quando a pergunta fecha, e conta como erro nas deficiências)
create table if not exists quiz_resposta (
  id uuid not null unique default gen_random_uuid(),
  sessao_id uuid not null references quiz_sessao (id) on delete cascade,
  cartao_id uuid not null references quiz_cartao (id),
  militar_id uuid not null references militar (id),
  alternativa text check (alternativa in ('A', 'B', 'C', 'D')),
  acertou boolean not null,
  milissegundos int check (milissegundos >= 0),
  pontos int not null default 0,
  em timestamptz not null default now(),
  primary key (sessao_id, cartao_id, militar_id)
);
create index if not exists quiz_resposta_do_militar on quiz_resposta (militar_id);

do $$
declare t text;
begin
  foreach t in array array['quiz_tema', 'quiz_baralho', 'quiz_cartao', 'quiz_sessao', 'quiz_jogador', 'quiz_resposta'] loop
    execute format('drop trigger if exists auditoria_registro on %I', t);
    execute format('create trigger auditoria_registro after insert or update or delete on %I for each row execute function registrar_auditoria()', t);
  end loop;
end $$;
