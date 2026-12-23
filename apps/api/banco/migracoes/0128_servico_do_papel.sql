-- 6.300 (etapa 1 da migração da herança): o serviço de cada papel, por unidade. Hoje o código decide pelo NOME do serviço (Pronto no rodízio das equipes, Expediente no Adm, Saldo no operacional do Adm);
-- esta tabela diz qual serviço cumpre cada papel, e a API passa a comparar o id. O valor que vale é o da unidade mais próxima, subindo a árvore; nenhum resultado muda.
-- Roda numa transação só (a do migrador), é idempotente e não usa o prefixo do esquema. `id` só serve à auditoria (como em `cota_dia`).
create table if not exists servico_do_papel (
  id uuid not null default gen_random_uuid() unique,
  unidade_id uuid not null references unidade (id),
  papel text not null check (papel in ('rodizio', 'administrativo', 'operacional')),
  servico_id uuid not null references servico (id) on delete cascade,
  primary key (unidade_id, papel)
);
create index if not exists servico_do_papel_servico on servico_do_papel (servico_id);

drop trigger if exists auditoria_registro on servico_do_papel;
create trigger auditoria_registro after insert or update or delete on servico_do_papel
  for each row execute function registrar_auditoria();

-- O preenchimento: em cada unidade que TEM serviço próprio, ativo e que não é adaptação, com o nome do papel (o mesmo lower(btrim()) da herança de hoje), o papel é desse serviço; a unidade sem serviço
-- assim não ganha linha e herda da de cima mais próxima. A adaptação (6.98.6) não é o papel: ela vale pela origem dela, que é o papel (a conferência aceita o papel e as adaptações dele). Pronto = rodízio, Expediente = administrativo, Saldo = operacional. O serviço de cima nunca se repete numa unidade de baixo: a linha só existe
-- onde o resultado difere do da unidade de cima.
insert into servico_do_papel (unidade_id, papel, servico_id)
select distinct on (s.unidade_id, p.papel) s.unidade_id, p.papel, s.id
  from servico s
  join (values ('rodizio', 'pronto'), ('administrativo', 'expediente'), ('operacional', 'saldo')) as p (papel, nome) on lower(btrim(s.nome)) = p.nome
 where s.ativo and s.adapta_id is null
 order by s.unidade_id, p.papel, (s.nome = btrim(s.nome)) desc, s.fixo desc, s.id::text
on conflict (unidade_id, papel) do nothing;

-- Enquanto o nome ainda decide em algum lugar (até a etapa 5), o serviço que nasce, ou é renomeado, com o nome de um papel assume o papel na unidade se ela ainda não tem quem o cumpra: assim a unidade que cria a
-- sua própria cópia do Saldo continua usando a cópia, como hoje. Quem já tem o papel não é trocado (renomear o serviço depois não muda nada: a tabela aponta para o id).
create or replace function servico_registra_papel() returns trigger language plpgsql as $$
declare
  novo text := case lower(btrim(new.nome)) when 'pronto' then 'rodizio' when 'expediente' then 'administrativo' when 'saldo' then 'operacional' end;
begin
  if novo is not null and new.ativo and new.adapta_id is null and (tg_op = 'INSERT' or lower(btrim(old.nome)) is distinct from lower(btrim(new.nome))) then
    insert into servico_do_papel (unidade_id, papel, servico_id) values (new.unidade_id, novo, new.id) on conflict (unidade_id, papel) do nothing;
  end if;
  return null;
end $$;

drop trigger if exists servico_registra_papel on servico;
create trigger servico_registra_papel after insert or update of nome on servico
  for each row execute function servico_registra_papel();
