-- Entrega 6.264.1: o catálogo do ESE (o sistema antigo de escalas do CBMPE) e as equivalências nos cadastros. É a primeira metade da exportação da escala para o ESE (a 6.264.2 usa estes campos).
--  - `ese_item`: uma opção de lista do ESE (OME, Ponto-base, Grupo, Lançamento, Categoria, Turno, Função), do administrador. O lançamento aponta para o grupo e a função aponta para o lançamento.
--  - os campos de equivalência, vazios por padrão (vazio quer dizer "não vai ao ESE"): `unidade.ese_ome_id` (só no Grupamento) e `unidade.ese_ponto_base_id` (só na Seção), `guarnicao.ese_lancamento_id`,
--    `servico.ese_categoria_id`, `turno.ese_turno_id`. O tipo do item tem de bater com o campo: um gatilho confere (não dá para `check` com subconsulta).
--  - `guarnicao_funcao_ese`: a função do ESE de cada função de cada guarnição. Trocar o lançamento da guarnição NÃO apaga estas linhas: elas ficam guardadas e deixam de valer (a 6.264.2 as conta como faltando).
--  - a carga inicial do catálogo (as opções levantadas pela SAC em 18/12/2026, `docs/ideias/ese.md`). Nenhuma equivalência é marcada aqui: isso é dado, e o escalante marca na tela.
-- Roda numa transação só (a do migrador), é idempotente e não usa o prefixo do esquema (vale para o real e para o espelho).

-- (1) O catálogo.
create table if not exists ese_item (
  id uuid primary key default gen_random_uuid(),
  tipo text not null check (tipo in ('ome', 'ponto_base', 'grupo', 'lancamento', 'categoria', 'turno', 'funcao')),
  nome text not null check (btrim(nome) <> ''),
  codigo_ese text,
  pai_id uuid references ese_item (id),
  so_no_editar boolean not null default false,
  ativo boolean not null default true,
  ordem int not null default 0,
  -- "só no Editar" é coisa da função
  constraint ese_item_so_no_editar_e_da_funcao check (not so_no_editar or tipo = 'funcao'),
  -- o lançamento tem o grupo por pai e a função tem o lançamento; os outros tipos não têm pai
  constraint ese_item_pai_conforme_o_tipo check ((tipo in ('lancamento', 'funcao')) = (pai_id is not null))
);
-- único por tipo, pai e nome (o "sem pai" entra como um uuid zerado, para a regra valer também nos itens sem pai): a Unidade Tática de Salvamento existe uma vez em cada grupo
create unique index if not exists ese_item_unico on ese_item (tipo, coalesce(pai_id, '00000000-0000-0000-0000-000000000000'::uuid), nome);
create index if not exists ese_item_do_pai on ese_item (pai_id);

create or replace function ese_item_pai_coerente() returns trigger language plpgsql as $$
declare
  tipo_do_pai text;
begin
  if new.pai_id is null then return new; end if;
  select tipo into tipo_do_pai from ese_item where id = new.pai_id;
  if (new.tipo = 'lancamento' and tipo_do_pai is distinct from 'grupo') or (new.tipo = 'funcao' and tipo_do_pai is distinct from 'lancamento') then
    raise exception 'O item de cima não é do tipo certo na lista do ESE.';
  end if;
  return new;
end $$;
drop trigger if exists ese_item_pai_coerente on ese_item;
create trigger ese_item_pai_coerente before insert or update of tipo, pai_id on ese_item
  for each row execute function ese_item_pai_coerente();

drop trigger if exists auditoria_registro on ese_item;
create trigger auditoria_registro after insert or update or delete on ese_item
  for each row execute function registrar_auditoria();

-- (2) O item é do tipo que o campo pede? (o item nulo não é conferido por quem chama)
create or replace function ese_item_do_tipo(o_item uuid, o_tipo text) returns boolean language sql stable as $$
  select exists (select 1 from ese_item where id = o_item and tipo = o_tipo)
$$;

-- (3) Os campos de equivalência.
alter table unidade add column if not exists ese_ome_id uuid references ese_item (id);
alter table unidade add column if not exists ese_ponto_base_id uuid references ese_item (id);
alter table guarnicao add column if not exists ese_lancamento_id uuid references ese_item (id);
alter table servico add column if not exists ese_categoria_id uuid references ese_item (id);
alter table turno add column if not exists ese_turno_id uuid references ese_item (id);

-- a OME só vale na unidade de tipo Grupamento e o Ponto-base só na Seção; a conferência roda quando o campo muda (ou quando o tipo da unidade muda com a marca posta)
create or replace function ese_na_unidade_confere() returns trigger language plpgsql as $$
begin
  if new.ese_ome_id is not null and (tg_op = 'INSERT' or new.ese_ome_id is distinct from old.ese_ome_id or new.tipo is distinct from old.tipo) then
    if not ese_item_do_tipo(new.ese_ome_id, 'ome') then raise exception 'O item do ESE não é do tipo certo para este campo.'; end if;
    if new.tipo <> 'grupamento' then raise exception 'A OME do ESE só vale numa unidade do tipo Grupamento.'; end if;
  end if;
  if new.ese_ponto_base_id is not null and (tg_op = 'INSERT' or new.ese_ponto_base_id is distinct from old.ese_ponto_base_id or new.tipo is distinct from old.tipo) then
    if not ese_item_do_tipo(new.ese_ponto_base_id, 'ponto_base') then raise exception 'O item do ESE não é do tipo certo para este campo.'; end if;
    if new.tipo <> 'secao' then raise exception 'O Ponto-base do ESE só vale numa unidade do tipo Seção.'; end if;
  end if;
  return new;
end $$;
drop trigger if exists ese_na_unidade on unidade;
create trigger ese_na_unidade before insert or update of ese_ome_id, ese_ponto_base_id, tipo on unidade
  for each row execute function ese_na_unidade_confere();

create or replace function ese_na_guarnicao_confere() returns trigger language plpgsql as $$
begin
  if new.ese_lancamento_id is not null and not ese_item_do_tipo(new.ese_lancamento_id, 'lancamento') then
    raise exception 'O item do ESE não é do tipo certo para este campo.';
  end if;
  return new;
end $$;
drop trigger if exists ese_na_guarnicao on guarnicao;
create trigger ese_na_guarnicao before insert or update of ese_lancamento_id on guarnicao
  for each row execute function ese_na_guarnicao_confere();

create or replace function ese_no_servico_confere() returns trigger language plpgsql as $$
begin
  if new.ese_categoria_id is not null and not ese_item_do_tipo(new.ese_categoria_id, 'categoria') then
    raise exception 'O item do ESE não é do tipo certo para este campo.';
  end if;
  return new;
end $$;
drop trigger if exists ese_no_servico on servico;
create trigger ese_no_servico before insert or update of ese_categoria_id on servico
  for each row execute function ese_no_servico_confere();

create or replace function ese_no_turno_confere() returns trigger language plpgsql as $$
begin
  if new.ese_turno_id is not null and not ese_item_do_tipo(new.ese_turno_id, 'turno') then
    raise exception 'O item do ESE não é do tipo certo para este campo.';
  end if;
  return new;
end $$;
drop trigger if exists ese_no_turno on turno;
create trigger ese_no_turno before insert or update of ese_turno_id on turno
  for each row execute function ese_no_turno_confere();

-- (4) A função do ESE de cada função de cada guarnição. A coluna `id` só existe para a auditoria (como na 0114); a chave de verdade é o par guarnição e função.
create table if not exists guarnicao_funcao_ese (
  id uuid not null unique default gen_random_uuid(),
  guarnicao_id uuid not null references guarnicao (id),
  funcao_id uuid not null references funcao (id),
  ese_funcao_id uuid not null references ese_item (id),
  primary key (guarnicao_id, funcao_id)
);

-- a função do ESE é do tipo função e pertence ao lançamento que a guarnição tem agora. Só confere a linha que se grava: trocar o lançamento da guarnição depois não mexe nas linhas daqui.
create or replace function guarnicao_funcao_ese_confere() returns trigger language plpgsql as $$
begin
  if not ese_item_do_tipo(new.ese_funcao_id, 'funcao') then
    raise exception 'O item do ESE não é do tipo certo para este campo.';
  end if;
  if (select pai_id from ese_item where id = new.ese_funcao_id) is distinct from (select ese_lancamento_id from guarnicao where id = new.guarnicao_id) then
    raise exception 'Esta função do ESE não pertence ao lançamento da guarnição.';
  end if;
  return new;
end $$;
drop trigger if exists guarnicao_funcao_ese_confere on guarnicao_funcao_ese;
create trigger guarnicao_funcao_ese_confere before insert or update on guarnicao_funcao_ese
  for each row execute function guarnicao_funcao_ese_confere();

drop trigger if exists auditoria_registro on guarnicao_funcao_ese;
create trigger auditoria_registro after insert or update or delete on guarnicao_funcao_ese
  for each row execute function registrar_auditoria();

-- (5) A carga inicial, na ordem do documento. `on conflict do nothing` deixa a migração rodar de novo sem repetir linha.
insert into ese_item (tipo, nome, codigo_ese, ordem) values
  ('ome', '2º GB - 2º GRUPAMENTO DE BOMBEIROS', null, 1),
  ('ponto_base', '1ªSB / CARUARU', '65', 1),
  ('categoria', 'PRONTO', '1', 1),
  ('categoria', 'SALDO', '2', 2),
  ('categoria', 'PJES', '3', 3),
  ('turno', '1º TURNO - 08:00 às 20:00', '17', 1),
  ('turno', '2º TURNO - 20:00 às 08:00', '18', 2),
  ('grupo', 'APOIO OPERACIONAL', null, 1),
  ('grupo', 'INCÊNDIO', null, 2),
  ('grupo', 'ATENDIMENTO PRÉ-HOSPITALAR', null, 3),
  ('grupo', 'SALVAMENTO', null, 4)
on conflict do nothing;

insert into ese_item (tipo, nome, pai_id, ordem)
select 'lancamento', v.nome, g.id, v.ordem
  from (values
    ('APOIO OPERACIONAL', 'SERVIÇO DE APOIO OPERACIONAL AQUARTELADO', 1),
    ('INCÊNDIO', 'UNIDADE TÁTICA DE INCÊNDIO', 2),
    ('ATENDIMENTO PRÉ-HOSPITALAR', 'UNIDADE TÁTICA DE ATENDIMENTO PRÉ-HOSPITALAR', 3),
    ('SALVAMENTO', 'UNIDADE TÁTICA DE SALVAMENTO', 4),
    ('INCÊNDIO', 'UNIDADE TÁTICA DE SALVAMENTO', 5)
  ) as v (grupo, nome, ordem)
  join ese_item g on g.tipo = 'grupo' and g.nome = v.grupo
on conflict do nothing;

-- as funções: a marca "só no Editar" vale para as que só a tela Editar do ESE oferece e para as vistas no Editar que a Inclusão talvez não ofereça (a SAC confere na intranet)
insert into ese_item (tipo, nome, pai_id, so_no_editar, ordem)
select 'funcao', v.nome, l.id, v.so_no_editar, v.ordem
  from (values
    ('APOIO OPERACIONAL', 'SERVIÇO DE APOIO OPERACIONAL AQUARTELADO', 'MOTORISTA ACO', false, 1),
    ('APOIO OPERACIONAL', 'SERVIÇO DE APOIO OPERACIONAL AQUARTELADO', 'DESPACHANTE DE CENTRO DE OPERAÇÕES', false, 2),
    ('APOIO OPERACIONAL', 'SERVIÇO DE APOIO OPERACIONAL AQUARTELADO', 'ADJUNTO DE DIA', false, 3),

    ('INCÊNDIO', 'UNIDADE TÁTICA DE INCÊNDIO', 'MOTORISTA', false, 1),
    ('INCÊNDIO', 'UNIDADE TÁTICA DE INCÊNDIO', 'CHEFE DE GRUPO', false, 2),
    ('INCÊNDIO', 'UNIDADE TÁTICA DE INCÊNDIO', 'COMBATENTE - CHEFE DE LINHA', false, 3),
    ('INCÊNDIO', 'UNIDADE TÁTICA DE INCÊNDIO', 'COMBATENTE - AUXILIAR DE LINHA', false, 4),
    ('INCÊNDIO', 'UNIDADE TÁTICA DE INCÊNDIO', 'COMBATENTE', false, 5),
    ('INCÊNDIO', 'UNIDADE TÁTICA DE INCÊNDIO', 'MOTORISTA / CHEFE', false, 6),
    ('INCÊNDIO', 'UNIDADE TÁTICA DE INCÊNDIO', 'CHEFE DE 1ª LINHA', true, 7),
    ('INCÊNDIO', 'UNIDADE TÁTICA DE INCÊNDIO', 'AUXILIAR DE 1ª LINHA', true, 8),
    ('INCÊNDIO', 'UNIDADE TÁTICA DE INCÊNDIO', '4º COMBATENTE', true, 9),
    ('INCÊNDIO', 'UNIDADE TÁTICA DE INCÊNDIO', 'AUXILIAR DE 2ª LINHA', true, 10),
    ('INCÊNDIO', 'UNIDADE TÁTICA DE INCÊNDIO', 'CHEFE DE 2ª LINHA', true, 11),
    ('INCÊNDIO', 'UNIDADE TÁTICA DE INCÊNDIO', 'CHEFE / GRADUADO', true, 12),
    ('INCÊNDIO', 'UNIDADE TÁTICA DE INCÊNDIO', 'MOTORISTA ACO', true, 13),
    ('INCÊNDIO', 'UNIDADE TÁTICA DE INCÊNDIO', 'MOTORISTA / CHEFE / GRADUADO', true, 14),
    ('INCÊNDIO', 'UNIDADE TÁTICA DE INCÊNDIO', 'MOTORISTA / GRADUADO', true, 15),
    ('INCÊNDIO', 'UNIDADE TÁTICA DE INCÊNDIO', 'MOTORISTA / OPERADOR', true, 16),

    ('ATENDIMENTO PRÉ-HOSPITALAR', 'UNIDADE TÁTICA DE ATENDIMENTO PRÉ-HOSPITALAR', 'MOTORISTA', false, 1),
    ('ATENDIMENTO PRÉ-HOSPITALAR', 'UNIDADE TÁTICA DE ATENDIMENTO PRÉ-HOSPITALAR', 'CHEFE DE GRUPO', false, 2),
    ('ATENDIMENTO PRÉ-HOSPITALAR', 'UNIDADE TÁTICA DE ATENDIMENTO PRÉ-HOSPITALAR', 'SOCORRISTA', false, 3),
    ('ATENDIMENTO PRÉ-HOSPITALAR', 'UNIDADE TÁTICA DE ATENDIMENTO PRÉ-HOSPITALAR', 'MOTORISTA / CHEFE', false, 4),

    ('SALVAMENTO', 'UNIDADE TÁTICA DE SALVAMENTO', 'MOTORISTA', false, 1),
    ('SALVAMENTO', 'UNIDADE TÁTICA DE SALVAMENTO', 'CHEFE DE GRUPO', false, 2),
    ('SALVAMENTO', 'UNIDADE TÁTICA DE SALVAMENTO', 'SOCORRISTA', true, 3),

    ('INCÊNDIO', 'UNIDADE TÁTICA DE SALVAMENTO', 'CHEFE DE GRUPO', false, 1),
    ('INCÊNDIO', 'UNIDADE TÁTICA DE SALVAMENTO', 'SOCORRISTA', true, 2)
  ) as v (grupo, lancamento, nome, so_no_editar, ordem)
  join ese_item g on g.tipo = 'grupo' and g.nome = v.grupo
  join ese_item l on l.tipo = 'lancamento' and l.pai_id = g.id and l.nome = v.lancamento
on conflict do nothing;
