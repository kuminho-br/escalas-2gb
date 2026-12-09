-- Entrega 6.147 (item 85): apagar a cota apaga os dias dela, e o histórico desses dias ficava sem a unidade: o dia da cota não tem `unidade_id`, a função de auditoria acha a unidade pela `cota_id`
-- (0058), e os dias saíam em cascata DEPOIS de a cota ser apagada, quando ela já não existia para dar a unidade. Agora um gatilho `before delete` na cota apaga os dias antes: a cota ainda existe
-- quando o gatilho de auditoria de `cota_dia` roda, por qualquer caminho (a tela, o banco, a unidade que sai). A auditoria é só de acréscimo (0006): as linhas antigas sem unidade ficam como estão.
-- Roda numa transação só (a do migrador), é idempotente (`create or replace` e `drop trigger if exists`) e não usa `public.` (vale para o real e para o espelho).

create or replace function apagar_dias_da_cota() returns trigger language plpgsql as $$
begin
  delete from cota_dia where cota_id = old.id;
  return old;
end $$;

drop trigger if exists cota_apaga_os_dias on cota;
create trigger cota_apaga_os_dias before delete on cota
  for each row execute function apagar_dias_da_cota();
