-- 6.288 (item 249): a sala guarda quando a primeira pergunta foi ao ar. Só a sala em que o condutor passou pelo menos uma pergunta o impede de competir nas outras salas do baralho (6.271).
-- A marca não vem de `cartao_atual_id` nem de `liberada_em` (os dois são apagados quando a sala encerra), nem só de `quiz_resposta` (uma sala sem jogadores passa perguntas e não deixa resposta).
alter table quiz_sessao add column if not exists primeira_pergunta_em timestamptz;

-- as salas de antes: conta como conduzida a que está com a pergunta no ar, nas respostas, no placar ou no pódio, e a encerrada que deixou resposta. A sala sem jogador que passou pergunta antes
-- desta migração não ganha a marca (não há como saber): a marca dali em diante nasce na hora.
update quiz_sessao s set primeira_pergunta_em = coalesce(s.liberada_em, s.criada_em)
 where s.primeira_pergunta_em is null
   and (s.estado in ('pergunta_no_ar', 'respostas', 'placar', 'podio')
        or exists (select 1 from quiz_resposta r where r.sessao_id = s.id));
