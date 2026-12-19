# 6.251 — Depois de lançar, a Grade relê só a linha do militar (economia de tráfego, parte B)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** com a Grade na tela, escalar, remover, desfazer, permutar ou "tirar de lá e escalar aqui" um militar passa a reler só a linha dele (ou as dos dois militares) e não o mês inteiro.

**Architecture:**
- **API:** uma rota nova `GET /api/unidades/:u/grade/:mes/linhas?militares=<id>,<id>` devolve as linhas desses militares, montadas pelo mesmo caminho de `montarGradeDoMes`. Use a mesma opção "só as linhas destes ids" da 6.250, se ela já existir na main. A rota devolve também o que fica fora da linha e muda com o lançamento (o inventário da tarefa 1).
- **Site:** em `apps/web/src/api/escala-do-mes.ts`, `atualizarQuemDependeDaEscala` deixa de invalidar `['grade']` nos lançamentos de um ou dois militares. No lugar, chama `atualizarLinhasDaGrade(queryClient, unidadeId, mes, militarIds)`, que pede a rota nova e troca as linhas no cache das Grades abertas daquele mês (`setQueryData`).
- **O que continua relendo a Grade inteira:** o lote, o Zerar, a pré-escala e o afastamento que tira serviços (`atualizarDepoisDaRemocao`).

**Tech Stack:** Hono + PGlite, TanStack Query, Vitest.

**Spec:** o pedido da BACK-END de 17/12, aprovado pelo usuário, parte B. A Grade custou 326 chamadas e 87,4 MB por dia (cerca de 270 KB por chamada, 39% do dia). **Efeito que o usuário aceitou:** o lançamento de outro escalante na mesma Grade aparece em até 60 s (o `staleTime`) ou ao reabrir, e não mais no próximo lançamento de quem está na tela.

## Global Constraints

- O que a Grade mostra depois de um lançamento é **igual** ao que mostraria se relesse o mês inteiro. O teste da tarefa 1 compara as duas.
- **A permuta e o resolverChoque** tocam duas alocações, então relêem as linhas dos dois militares.
- **O militar com mais de um período no mês** tem mais de uma linha: todas as dele são trocadas.
- **Fora da linha, entram no inventário com um teste cada:**
  - os externos de baixo (6.121);
  - as marcas de nota (6.237/6.248/6.249);
  - as travas do Remover (6.206, `marcarTravasDoRemover`);
  - a cota de saldo da linha do Adm;
  - os máximos do cabeçalho;
  - os choques e os pares de choque;
  - a linha que aparece ou some no mês (o primeiro serviço de um externo, o último removido);
  - o grupo da busca (6.239/6.250);
  - qualquer outro que a leitura de `montarGradeDoMes` mostrar.
- **A linha nova ou que some:** se o lançamento faz uma linha entrar ou sair da Grade, ou trocar de grupo, relê a Grade inteira, para ficar simples e certo.
- As outras invalidações de hoje (`cotas`, `efetivo-do-dia`, `lote`, `registro-do-passado`) continuam.
- Sem migração. Sem mudança de tela.
- **Base:** a origin/main **depois** da 6.249 (as notas na Grade) e, se possível, da 6.250 (a busca), que mexem nos mesmos lugares.

## Review Focus

- **Dois lançamentos seguidos rápidos** no mesmo militar: a segunda resposta não é sobrescrita pela primeira (cancelar o pedido anterior ou conferir a ordem).
- **A Grade aberta em "Unidades subordinadas" e a Grade sem elas:** as duas caches do mês recebem a linha nova certa.
- **Lançamento no Efetivo por dia ou na Escala do mês com a Grade em cache:** o cache da Grade também é atualizado.
- **A permuta:** as duas linhas mudam juntas.
- **O tráfego:** um lançamento lê menos de 10% das linhas que a Grade inteira lê, medido pelo `noPedido` na rota nova.

---

### Task 1: O inventário e a rota das linhas

**Files:**
- Modify: `apps/api/src/grade/rotas.ts` e `apps/api/src/grade/grade.ts` (a opção, se a 6.250 não a trouxe)
- Modify: `pacotes/contratos/src/grade.ts` (`LinhasDaGrade = { linhas: LinhaDaGrade[]; <o que o inventário pedir> }`)
- Test: `apps/api/test/grade-linhas.test.ts`

- [ ] **Step 1:** leia `montarGradeDoMes` e escreva no topo do teste a lista de tudo o que um lançamento muda fora da linha.
- [ ] **Step 2: os testes.** Para cada lançamento (escalar, remover, desfazer, permuta, resolverChoque), as linhas da rota nova são iguais às mesmas linhas de `montarGradeDoMes` inteira depois do lançamento. Um teste para cada item da lista. Mais o teste de tráfego.
- [ ] **Step 3:** rode e veja falhar. Implemente. Rode e veja passar.
- [ ] **Step 4:** commit `6.251: a rota das linhas da Grade`.

### Task 2: O site troca só as linhas

**Files:**
- Modify: `apps/web/src/api/escala-do-mes.ts` e um `apps/web/src/api/grade.ts` (`atualizarLinhasDaGrade`)
- Test: `apps/web/src/__testes__/grade-rele-so-a-linha.test.tsx`

- [ ] **Step 1: os testes.**
  - Escalar na Grade pede `/linhas?militares=<id>` e **não** `/grade/:mes`.
  - A permuta pede as duas linhas.
  - Uma linha que entra ou sai pede a Grade inteira.
  - O lote, o Zerar, a pré-escala e o afastamento relêem a Grade inteira.
  - Dois lançamentos rápidos terminam com a linha do segundo.
- [ ] **Step 2:** rode e veja falhar. Implemente. Rode e veja passar.
- [ ] **Step 3:** a linha em `docs/decisoes.md` (17/12: a Grade relê só a linha; o lançamento de outro escalante aparece em até 60 s).
- [ ] **Step 4:** `pnpm test && pnpm typecheck && pnpm build:vercel` → verde.
- [ ] **Step 5:** commit `6.251: depois de lançar, a Grade relê só a linha do militar`. No resumo, ponha a medida de um lançamento antes e depois.
