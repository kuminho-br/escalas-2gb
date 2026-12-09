-- Entrega 6.145: as duas travas do mural de permutas (a conferência da DOMÍNIO sobre a 0087). Cada oferta tem no máximo uma resposta escolhida, e a situação da oferta combina com o fechamento:
-- aberta (sem fechada_em e sem permuta_id), fechada (com os dois) e retirada (com fechada_em e sem permuta_id). Antes de cada trava, um bloco confere as linhas que ela violaria: se houver alguma,
-- a migração para e diz quantas são e quais (até 10), para quem a aplica saber o que corrigir. Roda numa transação só, é idempotente e não usa `public.` (vale para o real e para o espelho).

-- 1. uma só resposta escolhida por oferta
do $$
declare
  quantas int;
  quais text;
begin
  select count(*) into quantas from (select oferta_id from resposta_a_oferta where escolhida group by oferta_id having count(*) > 1) x;
  if quantas > 0 then
    select string_agg(oferta_id::text, ', ' order by oferta_id) into quais
      from (select oferta_id from resposta_a_oferta where escolhida group by oferta_id having count(*) > 1 order by oferta_id limit 10) x;
    raise exception 'Migração 0088 parada: % com mais de uma resposta escolhida (ids, até 10: %). Deixe só uma escolhida em cada e rode de novo.',
      case when quantas = 1 then '1 oferta' else quantas::text || ' ofertas' end, quais;
  end if;
end $$;
create unique index if not exists resposta_a_oferta_uma_escolhida on resposta_a_oferta (oferta_id) where escolhida;

-- 2. a situação da oferta combina com o fechamento
do $$
declare
  quantas int;
  quais text;
begin
  select count(*) into quantas from oferta_de_permuta
   where not ((situacao = 'aberta' and fechada_em is null and permuta_id is null)
           or (situacao = 'fechada' and fechada_em is not null and permuta_id is not null)
           or (situacao = 'retirada' and fechada_em is not null and permuta_id is null));
  if quantas > 0 then
    select string_agg(id::text, ', ' order by id) into quais
      from (select id from oferta_de_permuta
             where not ((situacao = 'aberta' and fechada_em is null and permuta_id is null)
                     or (situacao = 'fechada' and fechada_em is not null and permuta_id is not null)
                     or (situacao = 'retirada' and fechada_em is not null and permuta_id is null))
             order by id limit 10) x;
    raise exception 'Migração 0088 parada: % de permuta com a situação incoerente com o fechamento (ids, até 10: %). Acerte a situação, o fechada_em e o permuta_id de cada uma e rode de novo.',
      case when quantas = 1 then '1 oferta' else quantas::text || ' ofertas' end, quais;
  end if;
end $$;
alter table oferta_de_permuta drop constraint if exists oferta_de_permuta_situacao_coerente;
alter table oferta_de_permuta add constraint oferta_de_permuta_situacao_coerente check (
  (situacao = 'aberta' and fechada_em is null and permuta_id is null)
  or (situacao = 'fechada' and fechada_em is not null and permuta_id is not null)
  or (situacao = 'retirada' and fechada_em is not null and permuta_id is null));
