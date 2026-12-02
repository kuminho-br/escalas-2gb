-- Entrega 6.98.6: a adaptação e a trava do item. A unidade de baixo adapta o serviço, a guarnição ou a escala que recebe: grava uma CÓPIA própria, ligada à origem (`adapta_id`) e válida do mês
-- `adaptacao_desde` até `adaptacao_ate` (nulo: segue valendo). Nenhum id já gravado muda: a troca é só na leitura, pelas funções abaixo. A trava do item (`trava.item_id`, criada na 0065) passa
-- a valer para os três cadastros; a trava (do item ou do tema) suspende a adaptação a partir do mês seguinte ao da marcação, até o mês da retirada. Roda numa transação só, é idempotente e não usa
-- o prefixo do esquema (vale para o real e para o espelho).

-- 1. o elo e a vigência nos três cadastros
alter table servico add column if not exists adapta_id uuid references servico (id);
alter table servico add column if not exists adaptacao_desde date;
alter table servico add column if not exists adaptacao_ate date;
alter table guarnicao add column if not exists adapta_id uuid references guarnicao (id);
alter table guarnicao add column if not exists adaptacao_desde date;
alter table guarnicao add column if not exists adaptacao_ate date;
alter table escala add column if not exists adapta_id uuid references escala (id);
alter table escala add column if not exists adaptacao_desde date;
alter table escala add column if not exists adaptacao_ate date;

do $$
declare
  t text;
begin
  foreach t in array array['servico', 'guarnicao', 'escala'] loop
    execute format('alter table %I drop constraint if exists %I', t, t || '_adaptacao_elo');
    execute format('alter table %I add constraint %I check ((adapta_id is null) = (adaptacao_desde is null) and (adapta_id is not null or adaptacao_ate is null))', t, t || '_adaptacao_elo');
    execute format('alter table %I drop constraint if exists %I', t, t || '_adaptacao_meses');
    execute format('alter table %I add constraint %I check ((adaptacao_desde is null or extract(day from adaptacao_desde) = 1) and (adaptacao_ate is null or extract(day from adaptacao_ate) = 1))', t, t || '_adaptacao_meses');
    execute format('alter table %I drop constraint if exists %I', t, t || '_adaptacao_ordem');
    execute format('alter table %I add constraint %I check (adaptacao_ate is null or adaptacao_ate >= adaptacao_desde)', t, t || '_adaptacao_ordem');
    -- uma adaptação aberta por unidade e origem
    execute format('create unique index if not exists %I on %I (unidade_id, adapta_id) where adapta_id is not null and adaptacao_ate is null', t || '_adaptacao_aberta', t);
    execute format('create index if not exists %I on %I (adapta_id) where adapta_id is not null', t || '_adapta', t);
  end loop;
end $$;

-- 2. a trava do item: só nos três cadastros que se adaptam, uma ativa por item
alter table trava drop constraint if exists trava_item_do_assunto;
alter table trava add constraint trava_item_do_assunto check (item_id is null or assunto in ('servicos', 'guarnicoes', 'escalas'));
create unique index if not exists trava_ativa_do_item on trava (item_id) where item_id is not null and retirada_em is null;

-- 3. o que vale no mês
create index if not exists alocacao_servico_data on alocacao (servico_id, data);
create index if not exists alocacao_guarnicao_data on alocacao (guarnicao_id, data) where guarnicao_id is not null;
create index if not exists remocao_servico_data on remocao (servico_id, data);

-- O mês já tem algo lançado com o item, na unidade ou numa abaixo dela? Com `p_so_escalados`, só o que está escalado (na escala, também o estado do mês); sem ele, também a remoção, o acúmulo e a cota.
create or replace function mes_com_dados(p_assunto text, p_item uuid, p_unidade uuid, p_mes date, p_so_escalados boolean) returns boolean
language sql stable as $$
  select exists (
    select 1 from (
      select a.unidade_id from alocacao a where p_assunto = 'servicos' and a.servico_id = p_item and a.data >= p_mes and a.data < p_mes + interval '1 month'
      union all
      select a.unidade_id from alocacao a where p_assunto = 'guarnicoes' and a.guarnicao_id = p_item and a.data >= p_mes and a.data < p_mes + interval '1 month'
      union all
      select a.unidade_id from alocacao a where p_assunto = 'escalas' and a.escala_id = p_item and a.data >= p_mes and a.data < p_mes + interval '1 month'
      union all
      select e.unidade_id from escala_estado e where p_assunto = 'escalas' and e.escala_id = p_item and e.mes = p_mes
      union all
      select r.unidade_id from remocao r where not p_so_escalados and r.data >= p_mes and r.data < p_mes + interval '1 month'
         and ((p_assunto = 'servicos' and r.servico_id = p_item) or (p_assunto = 'guarnicoes' and r.guarnicao_id = p_item) or (p_assunto = 'escalas' and r.escala_id = p_item))
      union all
      select a.unidade_id from alocacao_acumulo x join alocacao a on a.id = x.alocacao_id
       where not p_so_escalados and p_assunto = 'guarnicoes' and x.guarnicao_id = p_item and a.data >= p_mes and a.data < p_mes + interval '1 month'
      union all
      select c.unidade_id from cota c where not p_so_escalados and p_assunto = 'servicos' and c.servico_id = p_item and c.mes = p_mes
    ) l
    join unidade u on u.id = l.unidade_id join unidade dona on dona.id = p_unidade
    where dona.caminho @> u.caminho
  )
$$;

-- Alguma adaptação do item, feita pela unidade ou por uma acima dela e em vigor no mês, já tem algo lançado nele? Esse mês continua com ela: a trava nunca esconde o que já foi lançado.
create or replace function copia_com_dados(p_assunto text, p_origem uuid, p_para uuid, p_mes date) returns boolean
language sql stable as $$
  select exists (
    select 1 from (
      select x.id, x.unidade_id, x.adaptacao_desde, x.adaptacao_ate from servico x where p_assunto = 'servicos' and x.adapta_id = p_origem
      union all
      select x.id, x.unidade_id, x.adaptacao_desde, x.adaptacao_ate from guarnicao x where p_assunto = 'guarnicoes' and x.adapta_id = p_origem
      union all
      select x.id, x.unidade_id, x.adaptacao_desde, x.adaptacao_ate from escala x where p_assunto = 'escalas' and x.adapta_id = p_origem
    ) c
    join unidade d on d.id = c.unidade_id join unidade u on u.id = p_para
    where d.caminho @> u.caminho and c.adaptacao_desde <= p_mes and (c.adaptacao_ate is null or c.adaptacao_ate >= p_mes)
      and mes_com_dados(p_assunto, c.id, c.unidade_id, p_mes, false)
  )
$$;

-- O contrário: o mês foi montado com a origem (enquanto uma trava valia) e nada com a cópia. A adaptação cede esse mês, para o escalado não sumir quando a trava sai.
create or replace function adaptacao_cede(p_assunto text, p_copia uuid, p_origem uuid, p_unidade uuid, p_mes date) returns boolean
language sql stable as $$
  select mes_com_dados(p_assunto, p_origem, p_unidade, p_mes, true) and not mes_com_dados(p_assunto, p_copia, p_unidade, p_mes, false)
$$;

-- As travas (do item ou do tema) marcadas acima da unidade `p_para` que valem no mês: do mês seguinte ao da marcação até o mês da retirada (hora de Recife).
create or replace function travas_sobre(p_assunto text, p_item uuid, p_para uuid, p_mes date) returns table (nivel int, sigla text, do_item boolean)
language sql stable as $$
  select nlevel(a.caminho), a.sigla, t.item_id is not null
    from trava t join unidade a on a.id = t.unidade_id join unidade u on u.id = p_para
   where a.caminho @> u.caminho and a.id <> u.id
     and (t.item_id = p_item or (t.item_id is null and t.assunto = p_assunto))
     and p_mes >= (date_trunc('month', t.marcada_em at time zone 'America/Recife') + interval '1 month')::date
     and (t.retirada_em is null or p_mes <= date_trunc('month', t.retirada_em at time zone 'America/Recife')::date)
$$;

-- A sigla da unidade da trava mais alta que suspende o item para a unidade no mês (nula sem trava, ou quando o mês já tem algo lançado com a adaptação).
create or replace function trava_que_suspende(p_assunto text, p_item uuid, p_para uuid, p_mes date) returns text
language sql stable as $$
  select s.sigla from travas_sobre(p_assunto, p_item, p_para, p_mes) s
   where not copia_com_dados(p_assunto, p_item, p_para, p_mes)
   order by s.nivel
   limit 1
$$;

-- O nível da unidade mais alta que travou o TEMA, quando nenhuma trava do próprio item o alcança (nulo se há trava do item, ou nenhuma).
create or replace function nivel_da_trava_so_do_tema(p_assunto text, p_item uuid, p_para uuid, p_mes date) returns int
language sql stable as $$
  select case when bool_or(s.do_item) then null else min(s.nivel) end from travas_sobre(p_assunto, p_item, p_para, p_mes) s
$$;

-- O serviço que vale para a unidade no mês: o próprio item, ou a adaptação dele feita pela unidade ou por uma acima (a mais próxima), seguindo a cadeia (uma adaptação de adaptação).
create or replace function servico_em_vigor(p_item uuid, p_unidade uuid, p_mes date) returns uuid
language plpgsql stable as $$
declare
  atual uuid := p_item;
  proximo uuid;
  mes date := date_trunc('month', p_mes)::date;
begin
  for i in 1..10 loop
    select x.id into proximo
      from servico x join unidade d on d.id = x.unidade_id join unidade u on u.id = p_unidade
     where x.adapta_id = atual and d.caminho @> u.caminho
       and x.ativo and x.adaptacao_desde <= mes and (x.adaptacao_ate is null or x.adaptacao_ate >= mes)
       and trava_que_suspende('servicos', atual, x.unidade_id, mes) is null and not adaptacao_cede('servicos', x.id, atual, x.unidade_id, mes)
     order by nlevel(d.caminho) desc
     limit 1;
    exit when proximo is null;
    atual := proximo;
  end loop;
  return atual;
end $$;

-- O mesmo para a guarnição. Não olha o ativo: a versão da guarnição já diz se ela está ativa no mês.
create or replace function guarnicao_em_vigor(p_item uuid, p_unidade uuid, p_mes date) returns uuid
language plpgsql stable as $$
declare
  atual uuid := p_item;
  proximo uuid;
  mes date := date_trunc('month', p_mes)::date;
begin
  for i in 1..10 loop
    select x.id into proximo
      from guarnicao x join unidade d on d.id = x.unidade_id join unidade u on u.id = p_unidade
     where x.adapta_id = atual and d.caminho @> u.caminho
       and x.adaptacao_desde <= mes and (x.adaptacao_ate is null or x.adaptacao_ate >= mes)
       and trava_que_suspende('guarnicoes', atual, x.unidade_id, mes) is null and not adaptacao_cede('guarnicoes', x.id, atual, x.unidade_id, mes)
     order by nlevel(d.caminho) desc
     limit 1;
    exit when proximo is null;
    atual := proximo;
  end loop;
  return atual;
end $$;

-- A composição da escala como a unidade a lê no mês: cada serviço pelo que vale para ela, na mesma ordem.
create or replace function servicos_da_escala(p_escala uuid, p_unidade uuid, p_mes date) returns table (servico_id uuid, ordem int)
language sql stable as $$
  select servico_em_vigor(es.servico_id, p_unidade, p_mes), es.ordem from escala_servico es where es.escala_id = p_escala
$$;

-- 4. a alocação aceita, na escala de cima, também o serviço que vale para a unidade no mês (a adaptação). A composição gravada continua aceita: nenhum id gravado muda.
create or replace function alocacao_coerente() returns trigger language plpgsql as $$
begin
  if new.escala_id is null then
    if not exists (select 1 from servico where id = new.servico_id and lower(btrim(nome)) = 'expediente') then
      raise exception 'Só o serviço Expediente pode ficar sem escala';
    end if;
  elsif not exists (select 1 from escala_servico where escala_id = new.escala_id and servico_id = new.servico_id)
    -- a unidade ainda pode vir vazia aqui (o gatilho que a preenche roda depois): vale a dona da escala
    and not exists (select 1 from servicos_da_escala(new.escala_id, coalesce(new.unidade_id, (select unidade_id from escala where id = new.escala_id)), new.data) x where x.servico_id = new.servico_id) then
    raise exception 'O serviço não faz parte desta escala';
  end if;
  if not exists (select 1 from turno where id = new.turno_id and servico_id = new.servico_id) then
    raise exception 'O turno não é deste serviço';
  end if;
  return new;
end $$;
