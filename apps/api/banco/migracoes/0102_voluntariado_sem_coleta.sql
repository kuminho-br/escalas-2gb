-- Entrega 6.186: o voluntariado sem coleta (item 197). O serviço que não considera o voluntariado apaga a marca do horário a partir da prévia da escala (RN-146).
-- Roda numa transação só (a do migrador), sem o prefixo do esquema (vale para o real e para o espelho) e pode rodar de novo. Não apaga `voluntariado_coleta`: as telas de hoje ainda a leem (6.186.1).

-- (1) O registro aceita a marca apagada pelo serviço. Sem sessão (carga, importação) não há usuário a gravar, e só nesse tipo ele pode faltar.
alter table registro_de_alteracao drop constraint if exists registro_de_alteracao_tipo_check;
alter table registro_de_alteracao add constraint registro_de_alteracao_tipo_check check (tipo in ('voluntariado_corrigido', 'voluntariado_apagado', 'escala_no_passado'));
alter table registro_de_alteracao alter column usuario_id drop not null;
alter table registro_de_alteracao drop constraint if exists registro_de_alteracao_usuario_check;
alter table registro_de_alteracao add constraint registro_de_alteracao_usuario_check check (tipo = 'voluntariado_apagado' or usuario_id is not null);
alter table registro_de_alteracao drop constraint if exists registro_de_alteracao_apagado_check;
alter table registro_de_alteracao add constraint registro_de_alteracao_apagado_check check (tipo <> 'voluntariado_apagado' or militar_id is not null);

-- (2) O que apaga, um só para os dois gatilhos: as marcas do horário de uma alocação num serviço que não considera o voluntariado, de hoje em diante, com o registro.
create or replace function voluntariado_apagado_da_alocacao(o_militar uuid, o_dia date, o_servico uuid, o_turno uuid, a_unidade uuid) returns void language plpgsql as $$
declare
  nome_do_servico text;
  hoje date := (now() at time zone 'America/Recife')::date;
  comeca time;
  termina time;
  de int;
  ate int;
  pedaco record;
  faixa record;
  apagadas jsonb;
begin
  select s.nome into nome_do_servico from servico s where s.id = o_servico and not s.considera_voluntariado;
  if not found then return; end if;
  select t.inicio, t.fim into comeca, termina from turno t where t.id = o_turno;
  de := extract(hour from comeca)::int * 60 + extract(minute from comeca)::int;
  ate := extract(hour from termina)::int * 60 + extract(minute from termina)::int;

  -- o turno que não termina depois do início passa da meia-noite: um pedaço no dia e outro no dia seguinte. Dia passado nunca muda.
  for pedaco in
    select p.dia, p.ini_min, p.fim_min
      from (values (o_dia, de, case when ate > de then ate else 1440 end), (o_dia + 1, 0, case when ate > de then 0 else ate end)) as p (dia, ini_min, fim_min)
     where p.fim_min > p.ini_min and p.dia >= hoje
  loop
    apagadas := '[]';
    for faixa in
      select d.id, d.inicio_min, d.fim_min, d.origem from disponibilidade d
       where d.militar_id = o_militar and d.data = pedaco.dia and d.inicio_min < pedaco.fim_min and d.fim_min > pedaco.ini_min
       order by d.inicio_min for update
    loop
      delete from disponibilidade where id = faixa.id;
      -- o que sobra de cada lado volta, com a mesma origem
      if faixa.inicio_min < pedaco.ini_min then
        insert into disponibilidade (militar_id, data, inicio_min, fim_min, origem) values (o_militar, pedaco.dia, faixa.inicio_min, pedaco.ini_min, faixa.origem);
      end if;
      if faixa.fim_min > pedaco.fim_min then
        insert into disponibilidade (militar_id, data, inicio_min, fim_min, origem) values (o_militar, pedaco.dia, pedaco.fim_min, faixa.fim_min, faixa.origem);
      end if;
      apagadas := apagadas || jsonb_build_object(
        'data', to_char(pedaco.dia, 'YYYY-MM-DD'),
        'inicio', to_char(make_interval(mins => greatest(faixa.inicio_min, pedaco.ini_min)), 'HH24:MI'),
        'fim', to_char(make_interval(mins => least(faixa.fim_min, pedaco.fim_min)), 'HH24:MI'));
    end loop;

    if apagadas <> '[]' then
      insert into registro_de_alteracao (usuario_id, unidade_id, tipo, militar_id, mes, data, antes, depois)
      values (nullif(current_setting('app.usuario_id', true), '')::uuid, a_unidade, 'voluntariado_apagado', o_militar, date_trunc('month', pedaco.dia)::date, pedaco.dia, apagadas,
              jsonb_build_object('servico', nome_do_servico, 'inicio', to_char(comeca, 'HH24:MI'), 'fim', to_char(termina, 'HH24:MI')));
    end if;
  end loop;
end $$;

-- Uma alocação conta para o voluntariado a partir da prévia: a escala dela tem linha em `escala_estado` (da unidade e do mês da alocação) ou ela não tem escala (6.106). Sem a linha, é rascunho: não ocupa nem apaga.

-- (3) O gatilho em `alocacao`: o único ponto por onde passam todos os caminhos que escalam (pré-escala, à mão, permuta, oficiais, meta, expediente). Tirar o serviço não devolve a marca.
create or replace function voluntariado_apagado_pelo_servico() returns trigger language plpgsql as $$
begin
  if new.escala_id is null or exists (select 1 from escala_estado k where k.escala_id = new.escala_id and k.unidade_id = new.unidade_id and k.mes = date_trunc('month', new.data)::date) then
    perform voluntariado_apagado_da_alocacao(new.militar_id, new.data, new.servico_id, new.turno_id, new.unidade_id);
  end if;
  return null;
end $$;

drop trigger if exists alocacao_apaga_voluntariado on alocacao;
create trigger alocacao_apaga_voluntariado after insert or update of militar_id, data, servico_id, turno_id, escala_id, unidade_id on alocacao
  for each row execute function voluntariado_apagado_pelo_servico();

-- (4) O gatilho em `escala_estado`: o lançamento da prévia (ou a publicação direta do rascunho) passa a contar o que já estava escalado. Só a linha nova: publicar depois da prévia atualiza a linha que já existe
-- (`on conflict do update` não dispara o `after insert`) e não apaga de novo. O `exists` pula a alocação de quem não tem marca no dia nem no seguinte.
create or replace function voluntariado_apagado_pela_previa() returns trigger language plpgsql as $$
declare
  a record;
begin
  for a in
    select x.militar_id, x.data, x.servico_id, x.turno_id, x.unidade_id
      from alocacao x join servico s on s.id = x.servico_id and not s.considera_voluntariado join turno t on t.id = x.turno_id
     where x.escala_id = new.escala_id and x.unidade_id = new.unidade_id and x.data >= new.mes and x.data < new.mes + interval '1 month'
       and exists (select 1 from disponibilidade d where d.militar_id = x.militar_id and d.data between x.data and x.data + 1)
     order by x.data, t.inicio, x.militar_id
  loop
    perform voluntariado_apagado_da_alocacao(a.militar_id, a.data, a.servico_id, a.turno_id, a.unidade_id);
  end loop;
  return null;
end $$;

drop trigger if exists escala_estado_apaga_voluntariado on escala_estado;
create trigger escala_estado_apaga_voluntariado after insert on escala_estado
  for each row execute function voluntariado_apagado_pela_previa();
