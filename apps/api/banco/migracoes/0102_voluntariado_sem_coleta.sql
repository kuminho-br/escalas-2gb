-- Entrega 6.186: o voluntariado sem coleta (item 197). O serviço que não considera o voluntariado apaga a marca do horário ao escalar o militar (RN-146).
-- Roda numa transação só (a do migrador), sem o prefixo do esquema (vale para o real e para o espelho) e pode rodar de novo. Não apaga `voluntariado_coleta`: as telas de hoje ainda a leem (6.186.1).

-- (1) O registro aceita a marca apagada pelo serviço. Sem sessão (carga, importação) não há usuário a gravar, e só nesse tipo ele pode faltar.
alter table registro_de_alteracao drop constraint if exists registro_de_alteracao_tipo_check;
alter table registro_de_alteracao add constraint registro_de_alteracao_tipo_check check (tipo in ('voluntariado_corrigido', 'voluntariado_apagado', 'escala_no_passado'));
alter table registro_de_alteracao alter column usuario_id drop not null;
alter table registro_de_alteracao drop constraint if exists registro_de_alteracao_usuario_check;
alter table registro_de_alteracao add constraint registro_de_alteracao_usuario_check check (tipo = 'voluntariado_apagado' or usuario_id is not null);
alter table registro_de_alteracao drop constraint if exists registro_de_alteracao_apagado_check;
alter table registro_de_alteracao add constraint registro_de_alteracao_apagado_check check (tipo <> 'voluntariado_apagado' or militar_id is not null);

-- (2) O gatilho em `alocacao`: o único ponto por onde passam todos os caminhos que escalam (pré-escala, à mão, permuta, oficiais, meta, expediente). Tirar o serviço não devolve a marca.
create or replace function voluntariado_apagado_pelo_servico() returns trigger language plpgsql as $$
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
  select s.nome into nome_do_servico from servico s where s.id = new.servico_id and not s.considera_voluntariado;
  if not found then return null; end if;
  select t.inicio, t.fim into comeca, termina from turno t where t.id = new.turno_id;
  de := extract(hour from comeca)::int * 60 + extract(minute from comeca)::int;
  ate := extract(hour from termina)::int * 60 + extract(minute from termina)::int;

  -- o turno que não termina depois do início passa da meia-noite: um pedaço no dia e outro no dia seguinte. Dia passado nunca muda.
  for pedaco in
    select p.dia, p.ini_min, p.fim_min
      from (values (new.data, de, case when ate > de then ate else 1440 end), (new.data + 1, 0, case when ate > de then 0 else ate end)) as p (dia, ini_min, fim_min)
     where p.fim_min > p.ini_min and p.dia >= hoje
  loop
    apagadas := '[]';
    for faixa in
      select d.id, d.inicio_min, d.fim_min, d.origem from disponibilidade d
       where d.militar_id = new.militar_id and d.data = pedaco.dia and d.inicio_min < pedaco.fim_min and d.fim_min > pedaco.ini_min
       order by d.inicio_min for update
    loop
      delete from disponibilidade where id = faixa.id;
      -- o que sobra de cada lado volta, com a mesma origem
      if faixa.inicio_min < pedaco.ini_min then
        insert into disponibilidade (militar_id, data, inicio_min, fim_min, origem) values (new.militar_id, pedaco.dia, faixa.inicio_min, pedaco.ini_min, faixa.origem);
      end if;
      if faixa.fim_min > pedaco.fim_min then
        insert into disponibilidade (militar_id, data, inicio_min, fim_min, origem) values (new.militar_id, pedaco.dia, pedaco.fim_min, faixa.fim_min, faixa.origem);
      end if;
      apagadas := apagadas || jsonb_build_object(
        'data', to_char(pedaco.dia, 'YYYY-MM-DD'),
        'inicio', to_char(make_interval(mins => greatest(faixa.inicio_min, pedaco.ini_min)), 'HH24:MI'),
        'fim', to_char(make_interval(mins => least(faixa.fim_min, pedaco.fim_min)), 'HH24:MI'));
    end loop;

    if apagadas <> '[]' then
      insert into registro_de_alteracao (usuario_id, unidade_id, tipo, militar_id, mes, data, antes, depois)
      values (nullif(current_setting('app.usuario_id', true), '')::uuid, new.unidade_id, 'voluntariado_apagado', new.militar_id, date_trunc('month', pedaco.dia)::date, pedaco.dia, apagadas,
              jsonb_build_object('servico', nome_do_servico, 'inicio', to_char(comeca, 'HH24:MI'), 'fim', to_char(termina, 'HH24:MI')));
    end if;
  end loop;
  return null;
end $$;

drop trigger if exists alocacao_apaga_voluntariado on alocacao;
create trigger alocacao_apaga_voluntariado after insert or update of militar_id, data, servico_id, turno_id on alocacao
  for each row execute function voluntariado_apagado_pelo_servico();
