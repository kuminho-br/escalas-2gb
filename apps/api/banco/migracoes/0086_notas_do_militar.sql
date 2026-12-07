-- 6.130: as notas do militar. Um recado sobre o militar, escrito no Pecúlio ou nas Escalas (uma lista só), com prazo opcional e, se quiser, quem lembrar; cada lembrete vira uma Missão (0071).
-- O texto vai até 200 caracteres porque é o texto da Missão. Quem escreveu e quem encerrou apontam para `usuario` e ficam sem regra (check): quando a conta sai, a linha fica e o nome some.
create table if not exists nota_do_militar (
  id uuid primary key default gen_random_uuid(),
  militar_id uuid not null references militar (id),
  texto text not null check (char_length(texto) between 1 and 200),
  prazo date,
  modulo text not null check (modulo in ('peculio', 'escalas')),
  autor_id uuid references usuario (id),
  criada_em timestamptz not null default now(),
  encerrada_em timestamptz,
  encerrada_por uuid references usuario (id),
  -- o que foi feito, se quem encerrou quis dizer
  encerrada_como text
);
create index if not exists nota_do_militar_do_militar on nota_do_militar (militar_id);

-- um lembrete da nota: a pessoa lembrada, ou a unidade por um assunto (quem cuida do Pecúlio nela, ou quem escala nela). A Missão que ele criou fica no `missao_id`.
create table if not exists nota_lembrete (
  id uuid primary key default gen_random_uuid(),
  nota_id uuid not null references nota_do_militar (id) on delete cascade,
  tipo text not null check (tipo in ('pessoa', 'unidade')),
  militar_id uuid references militar (id),
  unidade_id uuid references unidade (id),
  assunto text check (assunto in ('peculio', 'escalas')),
  missao_id uuid not null references missao (id),
  -- a posição na lista de quem a nota lembra: a ordem em que a pessoa escolheu
  ordem smallint not null default 0,
  constraint nota_lembrete_da_pessoa check ((tipo = 'pessoa') = (militar_id is not null)),
  constraint nota_lembrete_da_unidade check ((tipo = 'unidade') = (unidade_id is not null and assunto is not null))
);
create index if not exists nota_lembrete_da_nota on nota_lembrete (nota_id);
create index if not exists nota_lembrete_da_missao on nota_lembrete (missao_id);

drop trigger if exists auditoria_registro on nota_do_militar;
create trigger auditoria_registro after insert or update or delete on nota_do_militar
  for each row execute function registrar_auditoria();
drop trigger if exists auditoria_registro on nota_lembrete;
create trigger auditoria_registro after insert or update or delete on nota_lembrete
  for each row execute function registrar_auditoria();
