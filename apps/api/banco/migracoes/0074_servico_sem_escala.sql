-- Entrega 6.106 (item 109): o serviço ganha a marca "Não usa escala nem guarnição", no lugar da exceção do nome "Expediente" no gatilho da alocação. Qualquer serviço pode ter a marca; o Expediente
-- nasce marcado e a marca dele não sai. Roda numa transação só (a do migrador), sem o prefixo do esquema (vale para o real e para o espelho) e idempotente.
alter table servico add column if not exists sem_escala boolean not null default false;
update servico set sem_escala = true where lower(btrim(nome)) = 'expediente' and not sem_escala;

-- o gatilho dos serviços fixos (0042): o Expediente de qualquer origem (tela, importação, carga, espelho) é marcado
create or replace function servico_fixo() returns trigger language plpgsql as $$
declare
  tipo_fixo text := case lower(btrim(new.nome))
    when 'pronto' then 'ordinario'
    when 'saldo' then 'ordinario'
    when 'expediente' then 'ordinario'
    when 'jes' then 'pjes'
  end;
begin
  if tg_op = 'UPDATE' and old.fixo and (new.nome is distinct from old.nome or new.tipo is distinct from old.tipo or not new.ativo) then
    if new.tipo is distinct from old.tipo and new.nome is not distinct from old.nome and new.ativo then
      raise exception 'O serviço % é fixo e precisa ser do tipo %.', old.nome, tipo_fixo;
    end if;
    raise exception 'O serviço % é fixo: o nome, o tipo e a situação não mudam.', old.nome;
  end if;
  if tipo_fixo is not null and new.tipo <> tipo_fixo then
    raise exception 'O serviço % é fixo e precisa ser do tipo %.', btrim(new.nome), tipo_fixo;
  end if;
  new.fixo := tipo_fixo is not null;
  if tg_op = 'INSERT' and lower(btrim(new.nome)) = 'saldo' then new.tira_do_expediente := true; end if;
  if lower(btrim(new.nome)) = 'expediente' then new.sem_escala := true; end if;
  return new;
end $$;

-- a alocação (0067): sem escala, só a do serviço marcado. A marca vale para o que se lança: a alocação que já está sem escala continua valendo se o cadastro mudar depois
create or replace function alocacao_coerente() returns trigger language plpgsql as $$
declare
  confere boolean := true;
begin
  if new.escala_id is null then
    if tg_op = 'UPDATE' then
      confere := old.escala_id is not null or old.servico_id is distinct from new.servico_id;
    end if;
    if confere and not exists (select 1 from servico where id = new.servico_id and sem_escala) then
      raise exception 'Este serviço usa escala: escolha a escala.';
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
