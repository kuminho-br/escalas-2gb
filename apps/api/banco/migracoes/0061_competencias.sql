-- Entrega 6.93: as competências da unidade. A unidade cuida de um assunto (Pecúlio, Escalas ou Instrução) sobre um alcance: a própria árvore (relativo: cada unidade que herda cuida
-- da sua) ou uma unidade fixa (absoluto: a mesma para todas que herdam). Vale para a unidade e as de baixo, e a mais próxima vence. Quem tem nível de acesso na unidade recebe o assunto.
-- Roda numa transação só (a do migrador), é idempotente e não usa o prefixo do esquema (vale para o real e para o espelho).
create table if not exists competencia (
  id uuid primary key default gen_random_uuid(),
  unidade_id uuid not null references unidade (id),
  assunto text not null check (assunto in ('peculio', 'escalas', 'instrucao')),
  alcance text not null check (alcance in ('propria_arvore', 'unidade_fixa')),
  alcance_unidade_id uuid references unidade (id),
  desde date not null,
  ate date,
  check ((alcance = 'unidade_fixa') = (alcance_unidade_id is not null)),
  check (ate is null or ate >= desde),
  -- duas competências do mesmo assunto na mesma unidade não se sobrepõem no tempo (como os níveis de acesso)
  exclude using gist (unidade_id with =, assunto with =, daterange(desde, ate, '[]') with &&)
);
create index if not exists competencia_unidade on competencia (unidade_id);

-- a auditoria, no padrão das outras tabelas (a unidade vem do `unidade_id` da própria linha)
drop trigger if exists auditoria_registro on competencia;
create trigger auditoria_registro after insert or update or delete on competencia
  for each row execute function registrar_auditoria();

-- Carga: na unidade raiz, os três assuntos, com o alcance da própria árvore. Quem tem nível de acesso numa unidade cuida do Pecúlio, das escalas e da instrução da própria árvore:
-- é o que a pessoa faz hoje, mais o Pecúlio da própria unidade para o escalante da seção (decisão 5). As competências de alcance fixo o usuário cadastra na Estrutura.
insert into competencia (unidade_id, assunto, alcance, desde)
select u.id, a.assunto, 'propria_arvore', date '2026-01-01'
  from unidade u cross join (values ('peculio'), ('escalas'), ('instrucao')) as a (assunto)
 where u.mae_id is null
   and not exists (select 1 from competencia c where c.unidade_id = u.id and c.assunto = a.assunto);
