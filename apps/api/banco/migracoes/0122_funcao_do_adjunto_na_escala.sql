-- Entrega 6.284: a função do adjunto de dia sai das Instruções (`instrucao_config`) e vai para a escala (`funcao_do_adjunto`), desfazendo o acoplamento A01 (a escala deixa de ler as Instruções).
-- Uma linha por unidade; a herança (vale a da própria unidade ou a da unidade de cima mais próxima que escolheu) continua sendo feita na leitura, e por isso a cópia leva só o que cada unidade escolheu.
-- Roda numa transação só (a do migrador), é idempotente (sem a tabela antiga, a segunda execução não faz nada) e não usa o prefixo do esquema (vale para o real e para o espelho).

create table if not exists funcao_do_adjunto (
  id uuid not null unique default gen_random_uuid(),
  unidade_id uuid primary key references unidade (id),
  funcao_id uuid not null references funcao (id)
);

do $$
begin
  if to_regclass('instrucao_config') is not null then
    insert into funcao_do_adjunto (unidade_id, funcao_id)
      select unidade_id, funcao_adjunto_id from instrucao_config where funcao_adjunto_id is not null
      on conflict (unidade_id) do nothing;
    drop table instrucao_config;
  end if;
end $$;

drop trigger if exists auditoria_registro on funcao_do_adjunto;
create trigger auditoria_registro after insert or update or delete on funcao_do_adjunto
  for each row execute function registrar_auditoria();
