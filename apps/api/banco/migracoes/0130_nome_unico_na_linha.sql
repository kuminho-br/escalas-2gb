-- 6.306 (etapa 4 da herança, spec 5.3): o nome de serviço, escala, guarnição, função e equipe é único na LINHA da árvore, não só na unidade: dois itens do mesmo cadastro
-- não têm o mesmo nome se a unidade de um está acima da do outro, ou se é a mesma. Unidades irmãs e outros ramos podem repetir. Contam também os itens desativados e os guardados.
-- A comparação é `lower(btrim(nome))` (a da spec e a do índice 0038), não a normalização das rotas (que tira acentos).
-- A regra fica no banco para valer em toda porta (rotas, importação, Laboratório, scripts). Vale ao criar, ao renomear e ao subir de dona; o que já está no banco não é conferido de novo
-- (um item antigo repetido só é recusado quando alguém gravar o nome ou a unidade dele), então a migração nunca falha. Roda numa transação só (a do migrador), é idempotente e não usa o prefixo do esquema.

-- o primeiro item da mesma linha que já tem esse nome (com o nome da unidade dona); sem conflito, nenhuma linha. `exceto` é o próprio item, quando se renomeia ou sobe de dona.
create or replace function nome_na_linha(p_tabela text, p_unidade uuid, p_nome text, p_exceto uuid default null)
returns table (item_nome text, unidade_nome text) language plpgsql as $$
begin
  if p_tabela not in ('servico', 'escala', 'guarnicao', 'funcao', 'equipe') then
    raise exception 'nome_na_linha: cadastro sem nome único na linha (%)', p_tabela;
  end if;
  return query execute format(
    'select t.nome, d.nome from %I t
       join unidade d on d.id = t.unidade_id
       join unidade a on a.id = $1
      where (a.caminho @> d.caminho or a.caminho <@ d.caminho)
        and lower(btrim(t.nome)) = lower(btrim($2))
        and ($3::uuid is null or t.id <> $3)
      order by d.caminho, t.nome
      limit 1', p_tabela) using p_unidade, p_nome, p_exceto;
end $$;

-- a regra: dois pedidos ao mesmo tempo (um na seção, outro na unidade de cima) não passam juntos, porque o segundo espera o primeiro terminar e então procura
create or replace function nome_unico_na_linha() returns trigger language plpgsql as $$
declare
  achado record;
begin
  if tg_op = 'UPDATE' and new.nome is not distinct from old.nome and new.unidade_id is not distinct from old.unidade_id then
    return new;
  end if;
  perform pg_advisory_xact_lock(hashtext('nome_unico_' || tg_table_name));
  select * into achado from nome_na_linha(tg_table_name::text, new.unidade_id, new.nome, new.id);
  if found then
    raise exception 'Já existe "%" em %, na mesma linha da árvore. Escolha outro nome.', achado.item_nome, achado.unidade_nome using errcode = 'P0001';
  end if;
  return new;
end $$;

do $$
declare
  alvo text;
begin
  foreach alvo in array array['servico', 'escala', 'guarnicao', 'funcao', 'equipe'] loop
    execute format('drop trigger if exists nome_unico_na_linha on %I', alvo);
    execute format('create trigger nome_unico_na_linha before insert or update of nome, unidade_id on %I for each row execute function nome_unico_na_linha()', alvo);
  end loop;
end $$;
