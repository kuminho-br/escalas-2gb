-- Entrega 6.122: a enquete dos destaques (docs/ideias/enquete-destaques.md). Quem vota, quem pode ser votado, quem acompanha e a situação da conta são consultas sobre `rastreio` e `usuario`, sem
-- tabela. O voto não muda nem se apaga (regra no banco; só o voto de uma enquete de teste sai, na limpeza dos dados de teste), e a marca do visto é o último voto que o oficial viu. Quem cadastrou
-- aceita vazio: apagar a conta não leva a enquete (6.13). Roda numa transação só (a do migrador), é idempotente e não usa o prefixo do esquema (vale para o real e para o espelho; as rotas só
-- existem no real).

create table if not exists enquete (
  id uuid primary key default gen_random_uuid(),
  titulo text not null check (btrim(titulo) <> ''),
  unidade_id uuid not null references unidade (id),
  abre_em timestamptz not null,
  fecha_em timestamptz not null check (fecha_em > abre_em),
  de_teste boolean not null default false,
  criada_por uuid references usuario (id),
  criada_em timestamptz not null default now()
);
create index if not exists enquete_da_unidade on enquete (unidade_id, abre_em);

-- o quadro de quem pode ser votado é sempre o QBMG (fixo, como a hierarquia de CNH): sem coluna
create table if not exists enquete_categoria (
  id uuid primary key default gen_random_uuid(),
  enquete_id uuid not null references enquete (id) on delete cascade,
  nome text not null check (btrim(nome) <> ''),
  ordem int not null,
  jornada text not null check (jornada in ('pronto', 'adm')),
  arte text not null check (arte in ('operacional', 'administrativo')),
  unique (enquete_id, ordem)
);

create table if not exists enquete_voto (
  id uuid primary key default gen_random_uuid(),
  ordem bigint generated always as identity,
  enquete_id uuid not null references enquete (id),
  categoria_id uuid not null references enquete_categoria (id),
  votante_id uuid not null references militar (id),
  votado_id uuid not null references militar (id),
  votado_em timestamptz not null default now(),
  unique (categoria_id, votante_id),
  check (votante_id <> votado_id)
);
create index if not exists enquete_voto_da_enquete on enquete_voto (enquete_id, ordem);

create or replace function enquete_voto_imutavel() returns trigger language plpgsql as $$
begin
  -- o voto da enquete de teste sai com o militar de teste na limpeza dos dados de teste (6.58); o de verdade, nunca
  if tg_op = 'DELETE' and exists (select 1 from enquete e where e.id = old.enquete_id and e.de_teste) then
    return old;
  end if;
  raise exception 'O voto não muda depois de confirmado.';
end $$;
drop trigger if exists enquete_voto_imutavel on enquete_voto;
create trigger enquete_voto_imutavel before update or delete on enquete_voto for each row execute function enquete_voto_imutavel();

create or replace function enquete_voto_da_categoria() returns trigger language plpgsql as $$
begin
  if not exists (select 1 from enquete_categoria c where c.id = new.categoria_id and c.enquete_id = new.enquete_id) then
    raise exception 'A categoria não é desta enquete.' using errcode = 'check_violation';
  end if;
  return new;
end $$;
drop trigger if exists enquete_voto_da_categoria on enquete_voto;
create trigger enquete_voto_da_categoria before insert on enquete_voto for each row execute function enquete_voto_da_categoria();

-- a marca de leitura do oficial (sem auditoria); não segura o apagar de uma conta
create table if not exists enquete_visto (
  enquete_id uuid not null references enquete (id) on delete cascade,
  usuario_id uuid not null references usuario (id) on delete cascade,
  ate_ordem bigint not null,
  visto_em timestamptz not null default now(),
  primary key (enquete_id, usuario_id)
);

do $$
declare t text;
begin
  foreach t in array array['enquete', 'enquete_categoria', 'enquete_voto'] loop
    execute format('drop trigger if exists auditoria_registro on %I', t);
    execute format('create trigger auditoria_registro after insert or update or delete on %I for each row execute function registrar_auditoria()', t);
  end loop;
end $$;
