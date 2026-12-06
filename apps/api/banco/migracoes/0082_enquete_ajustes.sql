-- Entrega 6.123: cinco ajustes da enquete dos destaques. (1) `oficiais_votam`: cada enquete pode deixar os oficiais (QOC e QOA) votarem; nasce falso, então as já cadastradas ficam como são.
-- (2) A exclusão da enquete apaga tudo, inclusive os votos confirmados: o voto continua imutável (UPDATE sempre recusado; DELETE só da enquete de teste, na limpeza da 6.58), e passa a sair também
-- quando a transação marca a enquete que está sendo excluída com `set_config('escalas.excluir_enquete', <id>, true)`. A marca vale só para a transação de quem a põe. Idempotente e sem o prefixo do
-- esquema (vale para o real e para o espelho).
alter table enquete add column if not exists oficiais_votam boolean not null default false;

create or replace function enquete_voto_imutavel() returns trigger language plpgsql as $$
begin
  -- o voto da enquete de teste sai com o militar de teste na limpeza dos dados de teste (6.58) e o da enquete que está sendo excluída sai com ela (6.123); o de verdade, nunca fora disso
  if tg_op = 'DELETE' and (
       exists (select 1 from enquete e where e.id = old.enquete_id and e.de_teste)
       or old.enquete_id::text = current_setting('escalas.excluir_enquete', true)
     ) then
    return old;
  end if;
  raise exception 'O voto não muda depois de confirmado.';
end $$;
