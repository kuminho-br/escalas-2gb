-- Entrega 6.85: as permutas (registrar e autorizar). As tabelas `permuta` e `permuta_item` da 0004 nunca foram usadas e estão vazias: ganham a unidade, o número do ano, o motivo, a situação e o item
-- guarda tudo o que a autorização muda. Roda numa transação só (a do migrador), é idempotente e não usa `public.` (vale para o real e para o espelho).

-- 1. a permuta: de quem é (a unidade), o número ("12/2026"), o motivo, a situação e quem decidiu
do $$
begin
  if not exists (select 1 from information_schema.columns where table_schema = current_schema() and table_name = 'permuta' and column_name = 'situacao') then
    alter table permuta
      add column unidade_id uuid not null references unidade (id),
      add column numero int not null,
      add column ano int not null,
      add column motivo text not null,
      add column situacao text not null check (situacao in ('aguardando_aceite', 'aguardando_aprovacao', 'autorizada', 'recusada', 'desfeita')),
      add column registrada_como text not null check (registrada_como in ('escalante', 'gestor', 'militar')),
      add column decidida_por uuid references usuario (id),
      add column decidida_em timestamptz,
      add column motivo_da_recusa text,
      add column aviso text;
    alter table permuta add constraint permuta_numero_do_ano unique (unidade_id, ano, numero);
    create index permuta_da_unidade on permuta (unidade_id, mes);
  end if;
end $$;

-- 2. o item: a alocação some sem bloquear ninguém (o Remover e o Trocar da Grade nunca esbarram numa permuta); o item guarda o dia, o serviço, o turno e a vaga de antes e de depois
do $$
begin
  if not exists (select 1 from information_schema.columns where table_schema = current_schema() and table_name = 'permuta_item' and column_name = 'vigente') then
    alter table permuta_item drop constraint permuta_item_alocacao_id_key;
    alter table permuta_item drop constraint permuta_item_alocacao_id_fkey;
    alter table permuta_item alter column alocacao_id drop not null;
    alter table permuta_item add constraint permuta_item_alocacao_id_fkey foreign key (alocacao_id) references alocacao (id) on delete set null;
    alter table permuta_item
      add column vigente boolean not null default true,
      add column data date not null,
      add column servico_id uuid not null references servico (id),
      add column turno_id uuid not null references turno (id),
      add column guarnicao_original_id uuid references guarnicao (id),
      add column funcao_original_id uuid references funcao (id),
      add column militar_novo_id uuid not null references militar (id),
      add column guarnicao_depois_id uuid references guarnicao (id),
      add column funcao_depois_id uuid references funcao (id);
  end if;
end $$;

-- uma alocação só fica numa permuta vigente (aguardando ou autorizada); a recusada e a desfeita saem do índice
create unique index if not exists permuta_item_alocacao_vigente on permuta_item (alocacao_id) where vigente and alocacao_id is not null;

-- no máximo dois itens por permuta, na hora (o gatilho adiado da 0004 confere, no fim da transação, que são exatamente dois)
create or replace function permuta_no_maximo_dois() returns trigger language plpgsql as $$
begin
  if (select count(*) from permuta_item where permuta_id = new.permuta_id) >= 2 then
    raise exception 'Uma permuta precisa de exatamente 2 itens';
  end if;
  return new;
end $$;
drop trigger if exists permuta_item_maximo on permuta_item;
create trigger permuta_item_maximo before insert on permuta_item for each row execute function permuta_no_maximo_dois();

-- os três parâmetros novos ficam no catálogo do código (Regras do processo); a auditoria das duas tabelas já vem da 0006
