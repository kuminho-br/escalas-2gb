# 6.303: a fusão da guarnição leva o lançamento do ESE

> **Para quem executa:** use superpowers:executing-plans, tarefa por tarefa. Os passos usam caixas (`- [ ]`).

**Objetivo:** quando uma guarnição marcada para o ESE se junta a uma guarnição sem marcação, a que sobra passa a ter o lançamento do ESE da fundida, junto com as funções do ESE. Hoje essa fusão é recusada.

**Origem:** a prévia da 6.301 no banco real, rodada em 23/12, teve duas recusas. As guarnições Incêndio e Resgate da 1ª SB têm lançamento do ESE e funções do ESE marcados. As do CBMPE, com as quais elas se juntariam, não têm lançamento. Ao reapontar `guarnicao_funcao_ese`, o gatilho `guarnicao_funcao_ese_confere` recusa: "Esta função do ESE não pertence ao lançamento da guarnição.". Decisão do usuário de 24/12, opção B: juntar, levando o lançamento do ESE para a guarnição do CBMPE.

**Arquitetura:** em `fundir()` (`apps/api/src/heranca/fusoes.ts`), no ramo `cad === 'guarnicao'`, o lançamento do ESE é acertado antes de reapontar as tabelas. O relatório ganha uma seção que lista os lançamentos que passam de uma guarnição para outra.

**Plano anterior:** [2026-12-23-fase6-301-fusoes-e-nomes-unicos.md](2026-12-23-fase6-301-fusoes-e-nomes-unicos.md).

## Restrições gerais

- A regra da fusão da guarnição, nos quatro casos:
  - A que sobra não tem lançamento (`ese_lancamento_id` nulo) e a fundida tem: a que sobra recebe o lançamento da fundida. Depois, `guarnicao_funcao_ese` é reapontada como hoje.
  - As duas têm o mesmo lançamento: nada muda, e segue como hoje.
  - As duas têm lançamentos diferentes: é recusa, com o motivo `as duas guarnições estão marcadas com lançamentos diferentes do ESE; marque o mesmo lançamento nas duas, ou mantenha a de baixo como própria`. A fusão desse item não é feita.
  - A fundida não tem lançamento: nada muda.
- Quando várias guarnições se juntam à mesma (por exemplo, o Incêndio da 1ª SB e o da 6ª SB no do CBMPE), vale a ordem em que as fusões rodam. A primeira que tem lançamento o passa para a que sobra. Uma seguinte com outro lançamento cai na recusa da regra acima.
- Nenhum dado pessoal real nos testes. O relatório real fica fora do repositório.
- Não mexer na 0128 nem na 0129, e nenhuma migração nova.

## Pontos para a revisão

1. **Prévia e gravação:** o lançamento acertado entra na mesma transação. Na prévia, ele é desfeito junto com o resto.
2. **A conferência do fim:** depois do acerto, `guarnicao_funcao_ese` da que sobra só tem funções do lançamento dela.
3. **"O que deixa de estar em cada escala":** a prévia real diz que a escala PE-Seguro da 5ª SB "deixa de ter a guarnição PE-Seguro". Só que a guarnição PE-Seguro da 5ª SB também se junta à PE-Seguro do CBMPE. Confira se a linha só reflete a ordem das fusões (escala antes da guarnição) e se, no fim, a escala que sobra tem a guarnição que sobra. Se o relatório estiver enganando, conserte o relatório. Se a escala que sobra de fato perde a guarnição, a escala tem de levar a guarnição junto, como na decisão P7 de 23/12.

---

### Tarefa 1: O lançamento do ESE na fusão da guarnição

**Arquivos:**
- Modificar: `apps/api/src/heranca/fusoes.ts` (ramo da guarnição em `fundir`) e `apps/api/src/heranca/relatorio-das-fusoes.ts`
- Teste: `apps/api/test/fusoes-heranca.test.ts`

**Interfaces:**
- Produz:
  - `Execucao.lancamentosDoEse: { item: string; de: string; para: string; lancamento: string }[]`, onde `item` é o rótulo da guarnição fundida, `de` e `para` são as unidades e `lancamento` é o nome do lançamento no ESE.
  - No relatório, a seção `## O lançamento do ESE que passa para a guarnição que sobra`, logo depois de "Tomadas de posse". Cada linha diz: `"Incêndio" na 1ª SB leva o lançamento "<nome>" para "Incêndio" no CBMPE`. A seção só aparece quando a lista não está vazia.

- [ ] **Passo 1: escrever os testes, com dados fictícios.**
  - A guarnição de baixo, com lançamento e duas funções do ESE, se junta à de cima, sem lançamento. Não há recusa. A de cima fica com o lançamento e com as duas linhas de `guarnicao_funcao_ese`. O relatório tem a seção nova.
  - As duas têm o mesmo lançamento: não há recusa e a seção não aparece.
  - Os lançamentos são diferentes: há recusa com o motivo exato das restrições, e a fusão desse item não é feita.
  - Duas guarnições de baixo se juntam à mesma de cima. Uma tem lançamento e a outra não: as duas se juntam e a de cima fica com o lançamento.
  - A prévia termina em rollback: o lançamento da de cima continua nulo no banco.
  - O ponto 3 da revisão, com uma escala e uma guarnição de mesmo nome subindo juntas.
- [ ] **Passo 2:** rodar os testes e conferir que falham.
- [ ] **Passo 3: implementar no ramo `cad === 'guarnicao'` de `fundir()`, antes de reapontar.**
  - Ler `ese_lancamento_id` das duas guarnições.
  - Aplicar a regra das restrições.
  - No caso que passa o lançamento: `update guarnicao set ese_lancamento_id = $1 where id = $2` na que sobra, e registrar o item em `lancamentosDoEse`.
  - O nome do lançamento vem de `ese_item`.
- [ ] **Passo 4:** `pnpm --filter api test -- fusoes-heranca levantamento-heranca`, `pnpm typecheck` e `pnpm build:vercel` passam.
- [ ] **Passo 5:** commit "6.303: a fusão da guarnição leva o lançamento do ESE".

## Depois do merge (PLANEJAMENTO)

Rodar de novo a prévia no banco real, com o arquivo de decisões sem a linha do Apoio Aquartelado da 2ª SB (decisão do usuário de 24/12). Ela tem de dar zero recusas, zero decisões não achadas, zero cópias de fixo e zero nomes repetidos. A gravação só vem depois, com a autorização do usuário e uma cópia de segurança.
