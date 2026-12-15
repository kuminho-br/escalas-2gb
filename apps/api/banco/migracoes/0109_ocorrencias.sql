-- Entrega 6.210.1: o registro de ocorrências do 2º GB (docs/ideias/ocorrencias.md). Os catálogos do administrador, o que é do GB (área de atendimento, despachantes habilitados), as marcas novas no que já
-- existe (função, modelo de guarnição, unidade, competência), o serviço do dia (despacho assumido, guarnição baixada) e a ocorrência com o andamento e o empenho das guarnições. Sem `public.`: vale no espelho.

-- 1. os catálogos (únicos, não descem nem travam)
create table if not exists ocorrencia_natureza (
  id uuid primary key default gen_random_uuid(),
  nome text not null unique,
  ordem_no_mapa int not null default 0
);
create table if not exists ocorrencia_grupo (
  id uuid primary key default gen_random_uuid(),
  natureza_id uuid not null references ocorrencia_natureza (id),
  nome text not null,
  unique (natureza_id, nome)
);
create table if not exists ocorrencia_subgrupo (
  id uuid primary key default gen_random_uuid(),
  grupo_id uuid not null references ocorrencia_grupo (id),
  nome text not null,
  pede_area boolean not null default false,
  unique (grupo_id, nome)
);
create table if not exists ocorrencia_motivo (
  id uuid primary key default gen_random_uuid(),
  nome text not null unique,
  conta_no_mapa text not null check (conta_no_mapa in ('pela_natureza', 'linha_propria', 'nao_conta')),
  linha_no_mapa text,
  exige_classificacao boolean not null default false,
  check ((conta_no_mapa = 'linha_propria') = (linha_no_mapa is not null))
);
-- os seis do AppSheet, só na primeira vez (depois o administrador os edita, e uma nova execução não os recria)
insert into ocorrencia_motivo (nome, conta_no_mapa, linha_no_mapa, exige_classificacao)
select * from (values
  ('Atendida', 'pela_natureza', null, true),
  ('Sem atuação', 'linha_propria', 'Sem atuação', false),
  ('Cancelada', 'linha_propria', 'Cancelada', false),
  ('Trote', 'linha_propria', 'Trote', false),
  ('Destaque', 'linha_propria', 'Destaque', false),
  ('Anulada', 'nao_conta', null, false)
) as novos (nome, conta_no_mapa, linha_no_mapa, exige_classificacao)
where not exists (select 1 from ocorrencia_motivo);
create table if not exists municipio (
  id uuid not null unique default gen_random_uuid(),
  codigo_ibge text primary key check (codigo_ibge ~ '^\d{7}$'),
  nome text not null
);

-- 2. o que é do GB
create table if not exists ocorrencia_area_de_atendimento (
  id uuid primary key default gen_random_uuid(),
  codigo_ibge text not null unique references municipio (codigo_ibge),
  unidade_id uuid not null references unidade (id)
);
alter table unidade add column if not exists atua_em_qualquer_lugar boolean not null default false;
-- as marcas do tipo de unidade (como as da 0060): que unidades reúnem as ocorrências (de onde se despacha e o alcance de quem despacha) e quais atendem (a unidade que se escolhe na ocorrência).
-- A regra lê as marcas, nunca o código do tipo (6.25): os códigos "grupamento" e "secao" só servem à carga abaixo.
alter table tipo_unidade add column if not exists reune_ocorrencias boolean not null default false;
alter table tipo_unidade add column if not exists atende_ocorrencias boolean not null default false;
update tipo_unidade set reune_ocorrencias = true where codigo = 'grupamento';
update tipo_unidade set atende_ocorrencias = true where codigo = 'secao';
create table if not exists despachante_habilitado (
  id uuid primary key default gen_random_uuid(),
  unidade_id uuid not null references unidade (id),
  militar_id uuid not null references militar (id),
  incluido_por uuid references usuario (id),
  incluido_em timestamptz not null default now(),
  tirado_por uuid references usuario (id),
  tirado_em timestamptz
);
create unique index if not exists despachante_habilitado_vigente on despachante_habilitado (unidade_id, militar_id) where tirado_em is null;

-- 3. no que já existe
alter table funcao add column if not exists despacha_ocorrencias boolean not null default false;
alter table funcao add column if not exists chefe_da_guarnicao boolean not null default false;
alter table guarnicao_versao add column if not exists telefone_funcional text;
alter table competencia drop constraint if exists competencia_assunto_check;
alter table competencia add constraint competencia_assunto_check check (assunto in ('peculio', 'escalas', 'instrucao', 'ocorrencias'));

-- 4. o serviço do dia
create table if not exists despacho_assumido (
  id uuid primary key default gen_random_uuid(),
  militar_id uuid not null references militar (id),
  -- o grupamento em que assumiu: quem despacha vê as ocorrências dele
  unidade_id uuid not null references unidade (id),
  dia_de_servico date not null,
  assumido_em timestamptz not null default now(),
  unique (militar_id, unidade_id, dia_de_servico)
);
create table if not exists guarnicao_baixa (
  id uuid primary key default gen_random_uuid(),
  guarnicao_id uuid not null references guarnicao (id),
  desde timestamptz not null default now(),
  motivo text not null,
  previsao_de_volta timestamptz,
  marcada_por uuid references usuario (id),
  voltou_em timestamptz,
  voltou_por uuid references usuario (id)
);
create unique index if not exists guarnicao_baixa_aberta on guarnicao_baixa (guarnicao_id) where voltou_em is null;

-- 5. a ocorrência
create table if not exists ocorrencia (
  id uuid primary key default gen_random_uuid(),
  unidade_id uuid not null references unidade (id),
  codigo_ibge text not null references municipio (codigo_ibge),
  natureza_id uuid not null references ocorrencia_natureza (id),
  grupo_id uuid references ocorrencia_grupo (id),
  subgrupo_id uuid references ocorrencia_subgrupo (id),
  outro text,
  estado text not null default 'acionada' check (estado in ('acionada', 'em_andamento', 'finalizada')),
  acionada_em timestamptz not null,
  -- gravados no acionamento: a troca de um não mexe no outro, e o Mapa lê daqui
  dia_de_servico date not null,
  turno_do_mapa smallint not null check (turno_do_mapa in (1, 2)),
  endereco text,
  latitude numeric check (latitude between -90 and 90),
  longitude numeric check (longitude between -180 and 180),
  relato text,
  origem_do_chamado text,
  protocolo_externo text,
  numero_de_vitimas int check (numero_de_vitimas >= 0),
  -- dado de saúde (LGPD): só quem vê a ocorrência
  estado_das_vitimas text,
  oficial_acionado boolean,
  registrada_por uuid not null references usuario (id),
  registrada_em timestamptz not null default now(),
  encerrada_em timestamptz,
  motivo_id uuid references ocorrencia_motivo (id),
  resumo_final text,
  danos_materiais text,
  houve_apoio boolean,
  apoio_quais text,
  causa_provavel text,
  situacao_do_local text,
  avcb text check (avcb in ('sim', 'nao', 'nao_se_aplica')),
  area_atingida numeric check (area_atingida > 0),
  area_unidade text check (area_unidade in ('m2', 'ha')),
  finalizada_por uuid references usuario (id),
  atualizado_em timestamptz not null default now(),
  check ((latitude is null) = (longitude is null)),
  -- reaberta, a ocorrência guarda o encerramento anterior para a nova finalização
  check (estado <> 'finalizada' or (motivo_id is not null and encerrada_em is not null)),
  check (encerrada_em is null or encerrada_em >= acionada_em)
);
create index if not exists ocorrencia_do_dia on ocorrencia (dia_de_servico);
create index if not exists ocorrencia_aberta on ocorrencia (estado) where estado <> 'finalizada';

-- o andamento é uma linha do tempo: cada entrada é nova, nenhuma se edita nem se apaga
create table if not exists ocorrencia_andamento (
  id uuid primary key default gen_random_uuid(),
  ocorrencia_id uuid not null references ocorrencia (id),
  quando timestamptz not null,
  registrado_por uuid not null references usuario (id),
  registrado_em timestamptz not null default now(),
  situacao text,
  acoes text,
  riscos text,
  precisa_reforco boolean,
  apoio text,
  previsao text
);
create index if not exists ocorrencia_andamento_da_ocorrencia on ocorrencia_andamento (ocorrencia_id);
create or replace function ocorrencia_andamento_imutavel() returns trigger language plpgsql as $$
begin
  raise exception 'O andamento não se altera nem se apaga.' using errcode = '55000';
end $$;
drop trigger if exists andamento_imutavel on ocorrencia_andamento;
create trigger andamento_imutavel before update or delete on ocorrencia_andamento for each row execute function ocorrencia_andamento_imutavel();

create table if not exists ocorrencia_empenho (
  id uuid primary key default gen_random_uuid(),
  ocorrencia_id uuid not null references ocorrencia (id),
  guarnicao_id uuid not null references guarnicao (id),
  empenhada_em timestamptz not null,
  empenhada_por uuid references usuario (id),
  saiu_do_quartel timestamptz,
  chegou_ao_local timestamptz,
  saiu_do_local timestamptz,
  chegou_ao_hospital timestamptz,
  saiu_do_hospital timestamptz,
  chegou_no_zero timestamptz,
  -- a volta interrompida por outra ocorrência: o empenho novo
  desviada_para uuid references ocorrencia_empenho (id),
  unique (ocorrencia_id, guarnicao_id)
);
create index if not exists ocorrencia_empenho_da_guarnicao on ocorrencia_empenho (guarnicao_id);
-- quem estava na guarnição quando foi empenhada: mudar a escala depois não muda a ocorrência
create table if not exists ocorrencia_empenho_militar (
  id uuid primary key default gen_random_uuid(),
  empenho_id uuid not null references ocorrencia_empenho (id) on delete cascade,
  militar_id uuid not null references militar (id),
  funcao_id uuid references funcao (id),
  unique (empenho_id, militar_id, funcao_id)
);

-- a auditoria das tabelas novas, no padrão das outras
do $$
declare
  alvo text;
begin
  foreach alvo in array array['ocorrencia_natureza', 'ocorrencia_grupo', 'ocorrencia_subgrupo', 'ocorrencia_motivo', 'municipio', 'ocorrencia_area_de_atendimento', 'despachante_habilitado', 'despacho_assumido', 'guarnicao_baixa', 'ocorrencia', 'ocorrencia_andamento', 'ocorrencia_empenho', 'ocorrencia_empenho_militar'] loop
    execute format('drop trigger if exists auditoria_registro on %I', alvo);
    execute format('create trigger auditoria_registro after insert or update or delete on %I for each row execute function registrar_auditoria()', alvo);
  end loop;
end $$;
