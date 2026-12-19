-- Entrega 6.273: remessar a escala e gerar a escala executada (fase 9). A remessa é mais uma passagem de `escala_estado` (o estado "remessada" já existia); o que é só dela mora aqui:
-- o número do SEI, o estado de antes (para o desfazer) e o desfazer. Corrigir o SEI mexe só nesta tabela: não toca `escala_estado` nem acende o "desatualizado" dos PDFs.
--  - `escala_remessa`: uma linha por remessa, da escala, da unidade e do mês (a mesma chave do estado). Desfeita, a linha fica guardada (com o SEI); uma remessa nova grava outra, e vale a que não tem
--    `desfeita_em` (no máximo uma, pelo índice único parcial).
--  - `registro_de_alteracao` ganha o tipo `remessa_desfeita`, que exige a escala e a justificativa de pelo menos 10 letras, como `escala_no_passado`.
-- Roda numa transação só (a do migrador), é idempotente e não usa o prefixo do esquema (vale para o real e para o espelho).

create table if not exists escala_remessa (
  id uuid primary key default gen_random_uuid(),
  escala_id uuid not null references escala (id),
  unidade_id uuid not null references unidade (id),
  mes date not null check (extract(day from mes) = 1),
  sei text check (sei is null or char_length(btrim(sei)) between 1 and 60),
  estado_antes text not null check (estado_antes in ('publicada', 'retificada')),
  remessada_por uuid not null references usuario (id),
  remessada_em timestamptz not null default now(),
  desfeita_por uuid references usuario (id),
  desfeita_em timestamptz,
  check ((desfeita_em is null) = (desfeita_por is null))
);
create unique index if not exists escala_remessa_viva on escala_remessa (escala_id, unidade_id, mes) where desfeita_em is null;
create index if not exists escala_remessa_do_mes on escala_remessa (escala_id, unidade_id, mes, remessada_em desc);

drop trigger if exists auditoria_registro on escala_remessa;
create trigger auditoria_registro after insert or update or delete on escala_remessa
  for each row execute function registrar_auditoria();

alter table registro_de_alteracao drop constraint if exists registro_de_alteracao_tipo_check;
alter table registro_de_alteracao add constraint registro_de_alteracao_tipo_check check (tipo in ('voluntariado_corrigido', 'voluntariado_apagado', 'escala_no_passado', 'remessa_desfeita'));
alter table registro_de_alteracao drop constraint if exists registro_de_alteracao_remessa_check;
alter table registro_de_alteracao add constraint registro_de_alteracao_remessa_check check (tipo <> 'remessa_desfeita' or (escala_id is not null and coalesce(char_length(btrim(justificativa)), 0) >= 10));
