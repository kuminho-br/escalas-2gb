-- Entrega 6.100 (RN-138): o gestor delegado. O gestor titular dá os poderes de gestor a um auxiliar administrativo da sua unidade ou de uma de baixo, com início e fim opcional.
-- A delegação é uma linha de `papel_usuario` com papel 'gestor' e `delegado_de` apontando o nível de gestor titular (o que tem `delegado_de` nulo) que a originou: toda conferência de
-- acesso que já lê o gestor passa a valer para o delegado sem mudar. O fim do poder de origem (o nível de gestor de quem delegou; o de auxiliar de quem recebeu) é propagado ao `ate` da
-- delegação por gatilho, e esse gatilho nunca aumenta um `ate`. Roda numa transação só (a do migrador), é idempotente e não usa o prefixo do esquema (vale para o real e para o espelho).

-- 1. a coluna e o índice (a delegação some junto com a origem se a origem for apagada: a coluna entra numa regra, e o apagar militar da 6.13 tira a linha junto)
alter table papel_usuario add column if not exists delegado_de uuid references papel_usuario (id);
create index if not exists papel_usuario_delegado_de on papel_usuario (delegado_de) where delegado_de is not null;

-- 2. só o nível de gestor se delega
alter table papel_usuario drop constraint if exists papel_usuario_delegado_so_de_gestor;
alter table papel_usuario add constraint papel_usuario_delegado_so_de_gestor check (delegado_de is null or papel = 'gestor');

-- 3. a origem existe, é um nível de gestor titular e a unidade dela contém a da delegação. Só confere quando a delegação nasce ou muda de origem, de nível ou de unidade: um ajuste do
-- `ate` (o do gatilho abaixo) não precisa conferir de novo.
create or replace function papel_usuario_delegacao_valida() returns trigger language plpgsql as $$
declare
  origem record;
begin
  if new.delegado_de is null then
    return new;
  end if;
  if tg_op = 'UPDATE' and new.delegado_de is not distinct from old.delegado_de and new.papel = old.papel and new.unidade_id = old.unidade_id then
    return new;
  end if;
  select o.papel, o.delegado_de, o.unidade_id into origem from papel_usuario o where o.id = new.delegado_de;
  if not found or origem.papel <> 'gestor' or origem.delegado_de is not null then
    raise exception 'A delegação precisa sair de um nível de gestor titular.';
  end if;
  if not exists (select 1 from unidade a join unidade u on u.id = new.unidade_id where a.id = origem.unidade_id and a.caminho @> u.caminho) then
    raise exception 'A delegação só vale na unidade do gestor que delega ou numa de baixo dela.';
  end if;
  return new;
end $$;

drop trigger if exists papel_usuario_delegacao_valida on papel_usuario;
create trigger papel_usuario_delegacao_valida before insert or update on papel_usuario
  for each row execute function papel_usuario_delegacao_valida();

-- 4. o fim pelo poder de origem. Quando o `ate` de um nível muda:
--  - na linha de gestor titular: as delegações que nasceram dela acabam, no máximo, nesse dia;
--  - na linha de auxiliar: cada delegação do mesmo usuário cuja unidade a linha cobre acaba, no máximo, no maior fim entre as linhas de auxiliar dele que cobrem a unidade
--    (sem fim vale mais que qualquer data): se outra linha de auxiliar continua, a delegação continua.
-- Nunca aumenta um `ate`. A delegação que ainda nem começou e passaria a acabar antes do próprio início nunca valeu: é apagada (o `ate` não pode ficar antes do `desde`).
create or replace function papel_usuario_propaga_o_fim() returns trigger language plpgsql as $$
declare
  d record;
  fim date;
  sem_fim boolean;
begin
  if new.papel = 'gestor' and new.delegado_de is null then
    if new.ate is not null then
      delete from papel_usuario x where x.delegado_de = new.id and x.desde > new.ate;
      update papel_usuario x set ate = new.ate where x.delegado_de = new.id and (x.ate is null or x.ate > new.ate);
    end if;
  elsif new.papel = 'escalante' then
    for d in
      select x.id, x.desde, x.ate, x.unidade_id
        from papel_usuario x
        join unidade ux on ux.id = x.unidade_id
        join unidade ua on ua.id = new.unidade_id
       where x.usuario_id = new.usuario_id and x.papel = 'gestor' and x.delegado_de is not null and ua.caminho @> ux.caminho
    loop
      select bool_or(k.ate is null), max(k.ate) into sem_fim, fim
        from papel_usuario k
        join unidade uk on uk.id = k.unidade_id
        join unidade ud on ud.id = d.unidade_id
       where k.usuario_id = new.usuario_id and k.papel = 'escalante' and uk.caminho @> ud.caminho;
      if sem_fim then
        continue;
      end if;
      if fim < d.desde then
        delete from papel_usuario x where x.id = d.id;
      elsif d.ate is null or d.ate > fim then
        update papel_usuario x set ate = fim where x.id = d.id;
      end if;
    end loop;
  end if;
  return null;
end $$;

drop trigger if exists papel_usuario_propaga_o_fim on papel_usuario;
create trigger papel_usuario_propaga_o_fim after update of ate on papel_usuario
  for each row when (old.ate is distinct from new.ate) execute function papel_usuario_propaga_o_fim();
