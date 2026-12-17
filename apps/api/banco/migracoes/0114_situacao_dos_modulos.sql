-- Entrega 6.244.1 (item 218): cada módulo é publicado ou em desenvolvimento. O publicado aparece para todos; o em desenvolvimento, só para os administradores e as matrículas liberadas, com os dados de teste.
--  - `modulo_situacao`: a situação que o administrador marcou em Configurações; sem linha, vale o padrão do código (`SITUACAO_PADRAO`, contratos). Uma linha por módulo.
--  - `modulo_liberado`: a matrícula liberada a ver um módulo em desenvolvimento, módulo a módulo. A liberação fica guardada mesmo com o módulo publicado (sem valer).
-- A lista dos módulos é a do contrato (`ID_DOS_MODULOS`): os do site mais o Laboratório. O Quiz segue as Instruções e Configurações é sempre publicado, por isso nenhum dos dois entra.
-- A auditoria precisa de um `registro_id`, e a função em vigor (a da 0113) só entende `id`, `codigo` e os pares escala:servico e escala:unidade: as duas tabelas ganham uma coluna `id` só para a auditoria (como a 0100 fez
-- com `imagem_do_modulo`), e a chave de verdade continua sendo a do módulo (e do militar). A função não é redefinida.
-- Roda numa transação só (a do migrador), é idempotente e não usa o prefixo do esquema (vale para o real e para o espelho, onde as tabelas nascem sem uso).

create table if not exists modulo_situacao (
  id uuid not null unique default gen_random_uuid(),
  modulo text primary key check (modulo in ('escalas', 'peculio', 'visualizacao', 'meu-voluntariado', 'minha-ficha', 'estrutura', 'instrucoes', 'ocorrencias', 'laboratorio')),
  situacao text not null check (situacao in ('publicado', 'em_desenvolvimento')),
  -- o Laboratório fica sempre em desenvolvimento: nem a API nem um comando direto o publicam
  constraint modulo_situacao_laboratorio check (modulo <> 'laboratorio' or situacao = 'em_desenvolvimento'),
  mudado_por uuid references usuario (id),
  mudado_em timestamptz not null default now()
);

create table if not exists modulo_liberado (
  id uuid not null unique default gen_random_uuid(),
  modulo text not null check (modulo in ('escalas', 'peculio', 'visualizacao', 'meu-voluntariado', 'minha-ficha', 'estrutura', 'instrucoes', 'ocorrencias', 'laboratorio')),
  militar_id uuid not null references militar (id),
  liberado_por uuid references usuario (id),
  liberado_em timestamptz not null default now(),
  primary key (modulo, militar_id)
);
create index if not exists modulo_liberado_do_militar on modulo_liberado (militar_id);

drop trigger if exists auditoria_registro on modulo_situacao;
create trigger auditoria_registro after insert or update or delete on modulo_situacao
  for each row execute function registrar_auditoria();
drop trigger if exists auditoria_registro on modulo_liberado;
create trigger auditoria_registro after insert or update or delete on modulo_liberado
  for each row execute function registrar_auditoria();
