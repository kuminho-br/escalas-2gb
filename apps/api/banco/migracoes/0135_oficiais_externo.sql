-- 6.313.2: os oficiais de outras unidades na escala dos oficiais. A escala dos oficiais é de uma unidade (o 2º GB), mas oficiais de outras unidades tiram serviço nela. O gestor traz o oficial por um
-- vínculo próprio, com data de início e, se quiser, de fim; ele aparece só na escala dos oficiais (não entra nas outras escalas, na Grade, nas operações nem na lista de Militares da unidade) e a lotação dele não muda.
-- `oficiais_externo` não é o `vinculo_externo` (o das praças e das operações, RN-32): são dois vínculos de externo diferentes, débito aceito pelo usuário (spec 2.4).
--  - os períodos do mesmo oficial na mesma escala não se sobrepõem (`exclude`, como no `vinculo_externo`); `ate` nulo é "até alguém tirar";
--  - só serve escala com distribuição "rodada_de_cotas": um gatilho confere ao gravar (a API recusa antes, com a frase);
--  - a auditoria é a de sempre (a unidade vem da escala).
-- Roda numa transação só (a do migrador), é idempotente e não usa o prefixo do esquema. Aditiva: o código antigo a ignora; o novo precisa dela.
create table if not exists oficiais_externo (
  id uuid primary key default gen_random_uuid(),
  escala_id uuid not null references escala (id),
  militar_id uuid not null references militar (id),
  desde date not null,
  ate date check (ate is null or ate >= desde),
  observacao text,
  exclude using gist (escala_id with =, militar_id with =, daterange(desde, ate, '[]') with &&)
);
create index if not exists oficiais_externo_da_escala on oficiais_externo (escala_id);

create or replace function oficiais_externo_confere() returns trigger language plpgsql as $$
begin
  if not exists (select 1 from escala e where e.id = new.escala_id and e.distribuicao = 'rodada_de_cotas') then
    raise exception 'Só a escala dos oficiais (rodada de cotas) traz oficiais de outras unidades.';
  end if;
  return new;
end $$;
drop trigger if exists oficiais_externo_confere on oficiais_externo;
create trigger oficiais_externo_confere before insert or update of escala_id on oficiais_externo
  for each row execute function oficiais_externo_confere();

drop trigger if exists auditoria_registro on oficiais_externo;
create trigger auditoria_registro after insert or update or delete on oficiais_externo
  for each row execute function registrar_auditoria();
