-- 6.313.1: o papel de cada serviço na escala dos oficiais. A escala de rodada de cotas achava o JES pelo nome e o Saldo pela ordem; agora o cadastro diz o que cada serviço faz:
-- "saldo" (exatamente um: os lugares que sobram vão para ele) ou "lancado_antes" (um ou mais: vêm por cota e são lançados à mão). Só a escala com distribuição "rodada_de_cotas" usa a coluna;
-- nas outras ela fica nula. O mesmo serviço pode ter papéis diferentes em escalas diferentes.
-- As escalas de rodada que já existem ficam com o que o código decidia: o serviço de nome "JES" (sem caixa nem acento) é lançado antes, o primeiro dos outros (na ordem da escala) é o saldo,
-- e os demais são lançados antes. Depois disso, nada lê o nome nem a ordem.
-- Roda numa transação só (a do migrador), é idempotente (só preenche o que está nulo) e não usa o prefixo do esquema. Aditiva: o código antigo a ignora; o novo precisa dela.
alter table escala_servico add column if not exists papel text check (papel in ('saldo', 'lancado_antes'));

with sem_acento as (
  select es.escala_id, es.servico_id, es.ordem,
         translate(lower(btrim(s.nome)), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc') = 'jes' as eh_jes
    from escala_servico es
    join escala e on e.id = es.escala_id
    join servico s on s.id = es.servico_id
   where e.distribuicao = 'rodada_de_cotas'
), primeiro_dos_outros as (
  select distinct on (escala_id) escala_id, servico_id
    from sem_acento
   where not eh_jes
   order by escala_id, ordem, servico_id
)
update escala_servico es
   set papel = case when exists (select 1 from primeiro_dos_outros p where p.escala_id = es.escala_id and p.servico_id = es.servico_id) then 'saldo' else 'lancado_antes' end
  from sem_acento x
 where x.escala_id = es.escala_id and x.servico_id = es.servico_id and es.papel is null;
