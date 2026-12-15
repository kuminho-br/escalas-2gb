-- Entrega 6.192: o acúmulo das funções padrão. Além da guarnição e da função principais (`funcao_padrao`), o militar pode acumular outras vagas, na ordem gravada; a pré-escala as põe em `alocacao_acumulo`.
-- A linha só existe com a principal (a chave estrangeira apaga em cascata) e some com a guarnição e a função. A coluna `id` existe só para a auditoria gravar o registro.
-- Sem o prefixo do esquema (vale para o real e para o espelho do Laboratório) e idempotente: só cria o que ainda não existe.
create table if not exists funcao_padrao_acumulo (
  id uuid not null unique default gen_random_uuid(),
  escala_id uuid not null,
  unidade_id uuid not null,
  mes date not null,
  militar_id uuid not null,
  guarnicao_id uuid not null references guarnicao (id) on delete cascade,
  funcao_id uuid not null references funcao (id) on delete cascade,
  ordem smallint not null,
  primary key (escala_id, unidade_id, mes, militar_id, guarnicao_id, funcao_id),
  foreign key (escala_id, unidade_id, mes, militar_id) references funcao_padrao (escala_id, unidade_id, mes, militar_id) on delete cascade
);
drop trigger if exists auditoria_registro on funcao_padrao_acumulo;
create trigger auditoria_registro after insert or update or delete on funcao_padrao_acumulo
  for each row execute function registrar_auditoria();

-- O acúmulo tirado à mão não volta quando a pré-escala é gerada de novo (como o militar removido). A linha vive enquanto a alocação viver: zerada a escala, as alocações saem e o registro sai junto.
create table if not exists alocacao_acumulo_retirado (
  id uuid not null unique default gen_random_uuid(),
  alocacao_id uuid not null references alocacao (id) on delete cascade,
  guarnicao_id uuid not null references guarnicao (id) on delete cascade,
  funcao_id uuid not null references funcao (id) on delete cascade,
  primary key (alocacao_id, guarnicao_id, funcao_id)
);
drop trigger if exists auditoria_registro on alocacao_acumulo_retirado;
create trigger auditoria_registro after insert or update or delete on alocacao_acumulo_retirado
  for each row execute function registrar_auditoria();
