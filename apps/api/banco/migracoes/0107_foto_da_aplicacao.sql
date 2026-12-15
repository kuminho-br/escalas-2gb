-- Entrega 6.204: as fotos de comprovação do registro da instrução do dia. O conteúdo fica no depósito (`arquivo`, 0057); aqui, de que registro é, quem enviou e, quando a foto é apagada, quem e quando.
-- A foto enviada e ainda não anexada a um registro fica com `aplicacao_id` nulo (o registro a anexa ao ser enviado; a que sobra é apagada depois de um dia).
create table if not exists instrucao_foto (
  id uuid primary key default gen_random_uuid(),
  aplicacao_id uuid references instrucao_aplicacao (id) on delete cascade,
  arquivo_id uuid references arquivo (id) on delete set null,
  enviada_por uuid references usuario (id),
  enviada_em timestamptz not null default now(),
  apagada_por uuid references usuario (id),
  apagada_em timestamptz,
  -- a foto tem o conteúdo ou a marca de apagada: nunca as duas coisas nem nenhuma
  check ((arquivo_id is null) = (apagada_em is not null))
);
create index if not exists instrucao_foto_da_aplicacao on instrucao_foto (aplicacao_id);
create index if not exists instrucao_foto_do_arquivo on instrucao_foto (arquivo_id);

drop trigger if exists auditoria_registro on instrucao_foto;
create trigger auditoria_registro after insert or update or delete on instrucao_foto for each row execute function registrar_auditoria();
