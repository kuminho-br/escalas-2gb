-- Entrega 6.182.1: o mês salvo das funções padrão. Esvaziar todos os padrões de um mês copiado e salvar não ficava gravado (o salvar vazio só apagava linhas, e o mês voltava a copiar o anterior). Agora uma
-- linha marca o mês salvo, por escala, unidade e mês: o mês com marca é "gravado" mesmo sem nenhum padrão, e a cópia do mês seguinte vem do último mês com marca. `salvo_por` é quem salvou (nulo nos meses
-- marcados por esta migração, que não sabe quem os salvou). As chaves apagam em cascata com a escala, como em `funcao_padrao`. A coluna `id` existe só para a auditoria gravar o registro.
-- Sem o prefixo do esquema (vale para o real e para o espelho do Laboratório) e idempotente: só cria o que ainda não existe e só marca o mês que ainda não tem marca.
create table if not exists funcao_padrao_mes (
  id uuid not null unique default gen_random_uuid(),
  escala_id uuid not null references escala (id) on delete cascade,
  unidade_id uuid not null references unidade (id),
  mes date not null check (extract(day from mes) = 1),
  salvo_por uuid references usuario (id) on delete set null,
  salvo_em timestamptz not null default now(),
  primary key (escala_id, unidade_id, mes)
);
drop trigger if exists auditoria_registro on funcao_padrao_mes;
create trigger auditoria_registro after insert or update or delete on funcao_padrao_mes
  for each row execute function registrar_auditoria();

-- os meses que já têm padrões gravados ganham a marca
insert into funcao_padrao_mes (escala_id, unidade_id, mes)
select distinct escala_id, unidade_id, mes from funcao_padrao
on conflict do nothing;
