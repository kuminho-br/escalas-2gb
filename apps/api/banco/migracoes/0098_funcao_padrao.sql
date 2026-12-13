-- Entrega 6.182: a função padrão do Pronto. Cada militar do Pronto ganha, por escala, unidade e mês, uma guarnição e uma função padrão: a pré-escala o põe nelas nos turnos A e B, em vez de deixar todos sem função.
-- "Sem padrão" é a ausência de linha. `mes` é o primeiro dia do mês. A unidade entra na chave porque a escala desce para as unidades (6.98.5), como em `escala_estado`. As chaves apagam em cascata com a escala,
-- o militar, a guarnição e a função. A coluna `id` existe só para a auditoria gravar o registro (a chave é escala, unidade, mês e militar).
-- Sem o prefixo do esquema (vale para o real e para o espelho do Laboratório) e idempotente: só cria o que ainda não existe.
create table if not exists funcao_padrao (
  id uuid not null unique default gen_random_uuid(),
  escala_id uuid not null references escala (id) on delete cascade,
  unidade_id uuid not null references unidade (id),
  mes date not null check (extract(day from mes) = 1),
  militar_id uuid not null references militar (id) on delete cascade,
  guarnicao_id uuid not null references guarnicao (id) on delete cascade,
  funcao_id uuid not null references funcao (id) on delete cascade,
  primary key (escala_id, unidade_id, mes, militar_id)
);
drop trigger if exists auditoria_registro on funcao_padrao;
create trigger auditoria_registro after insert or update or delete on funcao_padrao
  for each row execute function registrar_auditoria();
