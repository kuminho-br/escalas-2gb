-- Entrega 6.262 (item 232): cada horário do voluntariado guarda quem o marcou e quando, para a tela mostrar listrado o que o escalante pôs.
-- Roda numa transação só (a do migrador), sem o prefixo do esquema (vale para o real e para o espelho) e pode rodar de novo.

-- (1) Quem marcou e quando. As duas podem ser nulas: as linhas de antes (e as importadas) ficam sem autor e sem data.
alter table disponibilidade add column if not exists marcado_por uuid references usuario (id);
alter table disponibilidade add column if not exists marcado_em timestamptz;

-- (2) O que apaga as marcas quando um serviço entra no horário (a 0104): as sobras dos dois lados voltam com a origem, o autor e a data da faixa original.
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
    -- a mesma trava de `travarMes` (voluntariado/lancamento.ts), antes de ler as marcas: quem grava o voluntariado deste militar neste mês termina primeiro, ou espera
    perform pg_advisory_xact_lock(hashtext('voluntariado:' || o_militar || ':' || to_char(pedaco.dia, 'YYYY-MM')));
    apagadas := '[]';
    for faixa in
      select d.id, d.inicio_min, d.fim_min, d.origem, d.marcado_por, d.marcado_em from disponibilidade d
       where d.militar_id = o_militar and d.data = pedaco.dia and d.inicio_min < pedaco.fim_min and d.fim_min > pedaco.ini_min
       order by d.inicio_min for update
    loop
      delete from disponibilidade where id = faixa.id;
      -- o que sobra de cada lado volta, com a mesma origem, o mesmo autor e a mesma data
      if faixa.inicio_min < pedaco.ini_min then
        insert into disponibilidade (militar_id, data, inicio_min, fim_min, origem, marcado_por, marcado_em)
        values (o_militar, pedaco.dia, faixa.inicio_min, pedaco.ini_min, faixa.origem, faixa.marcado_por, faixa.marcado_em);
      end if;
      if faixa.fim_min > pedaco.fim_min then
        insert into disponibilidade (militar_id, data, inicio_min, fim_min, origem, marcado_por, marcado_em)
        values (o_militar, pedaco.dia, pedaco.fim_min, faixa.fim_min, faixa.origem, faixa.marcado_por, faixa.marcado_em);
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
