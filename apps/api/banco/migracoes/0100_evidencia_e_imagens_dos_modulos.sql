-- Entrega 6.183: a tela inicial, versão 5. Duas tabelas de cadastro, as duas por unidade:
--  - `modulo_em_evidencia`: o gestor (ou o administrador) põe um módulo da tela inicial em evidência até uma data (inclusive, pelo dia de Recife); vale para a unidade e as de baixo;
--  - `imagem_do_modulo`: a foto que a unidade põe no lugar da arte do sistema de um módulo (a foto fica no depósito `arquivo`); vale para a unidade e as de baixo, até uma delas pôr a sua.
-- A lista dos módulos é a do contrato (`MODULOS_DA_INICIAL`): os do mosaico e, só para a evidência, `missoes` e `publicacoes`. A coluna `id` da imagem existe só para a auditoria gravar o registro.
-- Sem o prefixo do esquema (vale para o real e para o espelho do Laboratório) e idempotente: só cria o que ainda não existe.
create table if not exists modulo_em_evidencia (
  id uuid primary key default gen_random_uuid(),
  unidade_id uuid not null references unidade (id),
  modulo text not null check (modulo in ('escalas', 'peculio', 'estrutura', 'visualizacao', 'meu-voluntariado', 'minha-ficha', 'instrucoes', 'quiz', 'configuracoes', 'laboratorio', 'missoes', 'publicacoes')),
  ate date not null,
  posto_por uuid references usuario (id),
  posto_em timestamptz not null default now(),
  unique (unidade_id, modulo)
);
drop trigger if exists auditoria_registro on modulo_em_evidencia;
create trigger auditoria_registro after insert or update or delete on modulo_em_evidencia
  for each row execute function registrar_auditoria();

create table if not exists imagem_do_modulo (
  id uuid not null unique default gen_random_uuid(),
  unidade_id uuid not null references unidade (id),
  modulo text not null check (modulo in ('escalas', 'peculio', 'estrutura', 'visualizacao', 'meu-voluntariado', 'minha-ficha', 'instrucoes', 'quiz', 'configuracoes', 'laboratorio')),
  arquivo_id uuid not null references arquivo (id) on delete cascade,
  posta_por uuid references usuario (id),
  posta_em timestamptz not null default now(),
  primary key (unidade_id, modulo)
);
drop trigger if exists auditoria_registro on imagem_do_modulo;
create trigger auditoria_registro after insert or update or delete on imagem_do_modulo
  for each row execute function registrar_auditoria();
