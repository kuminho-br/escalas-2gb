# 6.215 — O segundo corte do tráfego do banco — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Cortar o que ainda pesa na leitura do banco depois da 6.213, sem mudar nenhum resultado. São seis pontos, cada um com um teste que mede antes e depois:
- o memo do pedido na Grade do dia e no lote;
- a janela de alocações lida uma vez;
- a Grade da Confecção lendo só o que a tela usa;
- o Efetivo do dia;
- o Efetivo da corporação;
- as Permutas.

**Architecture:** A técnica é a da 6.213 (Task 3). O que se lê várias vezes num pedido passa a ser lido uma vez, para todos os ids de uma vez (`= any($1)`), e guardado no `MemoDoPedido` (`apps/api/src/cadastros/guarnicoes.ts`). O memo é passado por parâmetro e nunca é global entre pedidos. Nas consultas grandes, sai do `select` o que a resposta não usa. Para medir, os testes usam o `noPedido` do medidor da 6.214 (`apps/api/src/banco/medidor.ts`), que devolve a `Medida` do pedido: consultas, linhas e `bytesLidos`.

**Tech Stack:** Hono + Postgres (PGlite nos testes), Vitest.

**Spec:** as conclusões da revisão final da 6.213, no resumo da DESENVOLVIMENTO 2 de 15/12, partes 5 e 7, com o ranking do `pg_stat_statements` que o usuário mandou pelo SAC. A decisão do usuário de 15/12 vale: economizar tráfego sem mudar o que as telas mostram. O plano anterior é `docs/superpowers/plans/2026-12-15-fase6-213-economia-de-trafego.md`.

## Ajuste depois da medição (15/12, pela DESENVOLVIMENTO 2)

- **O painel do dia:** já lê as versões e os vínculos uma vez por escala e por faixa. O memo da Task 1 vale só para o caso de várias escalas e faixas (`grade/dia.ts:251` e `:273`). Se o ganho for pequeno, o código fica como está.
- **O lote:** já usa um memo local. O peso dele está nas avaliações de cada dia (~150 consultas e 102 KB num pedido típico), e é para lá que o alvo da Task 1 muda: ler em lote o que hoje se lê por dia, sem mudar nenhum resultado. Se isso pedir mudar a lógica da avaliação, a PLANEJAMENTO é consultada antes.
- **A janela de alocações (Task 2):** vai em cópias, porque `somarOutrasUnidades` altera os objetos. Um teste prova que a segunda leitura recebe os objetos intactos.
- **Os números:** onde os do ranking não batem com a medição local, vale a medição. O resumo registra os dois.

## Global Constraints

- **Nenhum resultado muda:** os testes de hoje das rotas tocadas passam sem mudança. Se algum precisar mudar, pare e avise a PLANEJAMENTO.
- **O memo:** é do pedido, passado por parâmetro, nunca global (nem em módulo, nem entre pedidos).
- **Teste de cada ponto:** mede a `Medida` de um pedido típico antes e depois. O teste novo falha antes da mudança, com o teto novo, e passa depois.
- Sem migração. Sem mudar o contrato nem a tela. As colunas que saem do `select` são só as que nenhuma resposta usa.
- **Os tetos de consultas que já existem** (o do Efetivo do dia está em 37, depois da 6.211 e da 6.213) descem para o número novo. Nunca sobem.
- Nada de dado pessoal real nos testes: nomes fictícios.

## Review Focus

1. **O memo com dado velho dentro de uma gravação:** uma rota que grava e depois lê a versão ou o vínculo no mesmo pedido não pode ler do memo o valor de antes da gravação. Nessas rotas, o memo não é usado depois da escrita, ou é limpo.
2. **A janela de alocações de um mês inteiro passada para baixo:** quem antes lia só um dia tem de filtrar do mesmo jeito. O resultado do dia deve ser idêntico, inclusive na virada do mês e no turno que passa da meia-noite.
3. **A coluna tirada do `select` que uma tela usava:** confira no contrato (`pacotes/contratos`) e no site cada campo da resposta antes de tirar.
4. **As unidades:** o memo guarda por id. Um pedido de uma unidade nunca recebe a versão ou o vínculo de outra pelo cache.
5. **As Permutas e o Efetivo da corporação, com muitos militares:** a leitura em lote (`= any($1)`) com uma lista vazia não pode quebrar nem ler a tabela inteira.

---

### Task 1: O memo na Grade do dia e no lote

**Files:**
- Modify: `apps/api/src/grade/dia.ts` (as leituras perto das linhas 251 e 273, a cada clique no painel do dia) e `apps/api/src/escala/lote.ts` (a 6.211 lê versões e vínculos a cada vaga)
- Test: `apps/api/test/trafego-grade-do-dia.test.ts`, novo

**Interfaces:**
- Consumes:
  - `MemoDoPedido`, `novoMemoDoPedido()` e `versoesDasGuarnicoes(c, ids, memo?)` de `cadastros/guarnicoes.ts`;
  - o equivalente dos vínculos em `cadastros/escalas.ts`;
  - `noPedido` de `banco/medidor.ts`.

- [ ] **Step 1: Escreva o teste, que falha.** Pegue o painel do dia de uma escala fictícia, com 3 guarnições e 10 vagas, e o lote com 10 vagas. A `Medida` de cada um fica no teto novo:
  - as versões e os vínculos são lidos uma vez por pedido;
  - o resultado é igual ao de antes, comparado com `toEqual` sobre a resposta de hoje.
- [ ] **Step 2:** `pnpm --filter api exec vitest run test/trafego-grade-do-dia.test.ts`. Esperado: FAIL, com o número de consultas acima do teto.
- [ ] **Step 3:** Crie o memo no começo do pedido e passe-o adiante.
- [ ] **Step 4:** Rode o teste novo e os de hoje da Grade e do lote (`grade*`, `lote*`, `escala-alocacao`). Esperado: PASS.
- [ ] **Step 5:** Faça o commit: `6.215: o memo do pedido na Grade do dia e no lote`.

### Task 2: A janela de alocações uma vez por pedido

**Files:**
- Modify: `apps/api/src/escala/horarios.ts` (`alocacoesDaJanela`, linha 61: cerca de 465 linhas e 8,3 mil chamadas no ranking). Também quem a chama de novo no mesmo pedido: `lerLeiturasDoMes` e `grade/dia.ts`. A janela lida uma vez é passada como parâmetro opcional.
- Test: `apps/api/test/trafego-janela-de-alocacoes.test.ts`, novo

- [ ] **Step 1: Escreva o teste, que falha.** Um pedido da Escala do mês e um do painel do dia leem a janela uma vez cada. Os resultados são idênticos aos de hoje, inclusive o turno C que passa da meia-noite do último dia do mês.
- [ ] **Step 2:** Rode. Esperado: FAIL.
- [ ] **Step 3:** Implemente.
- [ ] **Step 4:** Rode o teste novo e `escala-leitura`, `escala-candidatos`, `escala-alocacao`, `efetivo-do-dia` e os testes da Grade. Esperado: PASS.
- [ ] **Step 5:** Faça o commit: `6.215: a janela de alocações lida uma vez por pedido`.

### Task 3: A Grade da Confecção lê só o que a tela usa

**Files:**
- Modify: `apps/api/src/grade/grade.ts`, a consulta perto da linha 113 (cerca de 1.100 linhas por chamada)
- Test: `apps/api/test/trafego-grade.test.ts`, novo

Sai do `select` toda coluna que a resposta da Grade (o tipo em `pacotes/contratos`) não usa. Se a consulta traz linhas que a resposta descarta depois (outra unidade, fora do mês, afastamento já filtrado na tela), o filtro vai para o `where`. Paginar ou mudar o que a tela mostra fica fora: isso pede a DESIGN e o usuário.

- [ ] **Step 1: Escreva o teste, que falha.** A Grade de um mês fictício, com 30 militares e 3 equipes. Os `bytesLidos` da `Medida` ficam abaixo do teto novo, e a resposta é igual à de hoje.
- [ ] **Step 2:** Rode. Esperado: FAIL.
- [ ] **Step 3:** Implemente.
- [ ] **Step 4:** Rode o teste novo e os testes da Grade (api e web, `grade.test.tsx`). Esperado: PASS.
- [ ] **Step 5:** Faça o commit: `6.215: a Grade da Confecção lê só o que a tela usa`.

### Task 4: Efetivo do dia, Efetivo da corporação e Permutas

**Files:**
- Modify:
  - `apps/api/src/efetivo/efetivo-do-dia.ts:127` (cerca de 1.000 linhas);
  - `apps/api/src/efetivo/efetivo-da-corporacao.ts:121`;
  - `apps/api/src/permutas/permutas.ts:174` e `:409`. Confira os caminhos: os números de linha são do ranking.
- Test: `apps/api/test/trafego-efetivo-e-permutas.test.ts`, novo. Também o teto do teste de hoje do Efetivo do dia, que desce.

A mesma técnica nos três:
- tirar as colunas que não são usadas;
- levar o filtro para o `where`;
- ler em lote o que hoje é lido por militar ou por dia.

Se a lista estiver vazia, não consulte (Review Focus 5).

- [ ] **Step 1: Escreva os testes, que falham:** um por rota, com a `Medida` no teto novo e o resultado igual ao de hoje.
- [ ] **Step 2:** Rode. Esperado: FAIL.
- [ ] **Step 3:** Implemente.
- [ ] **Step 4:** Rode os testes novos e `efetivo-do-dia`, `efetivo-por-dia`, os de permutas e os do Efetivo da corporação. Esperado: PASS.
- [ ] **Step 5:** Faça o commit: `6.215: o Efetivo do dia, o da corporação e as Permutas leem menos`.

### Task 5: Os restos da 6.213

**Files:**
- `pacotes/contratos`: sai o tipo órfão `PainelDoDiaVisto`.
- `apps/api/src/grade/grade.ts`: sai o `marcarSoPorEscala`, se não tiver mais uso.
- O CSS órfão da Grade da Visualização.
- `/grade-da-corporacao` passa a levar à tela inicial com um aviso (o mesmo mecanismo de `aviso` que a inicial já usa), no lugar de "Página não encontrada". O texto do aviso: "A Grade geral agora fica só na Confecção de escalas."

- [ ] **Step 1:** O teste do aviso, que falha. Depois remova o código órfão e rode o tsc de contratos, api e web.
- [ ] **Step 2:** Rode `guarda-de-estilo` e os testes da inicial. Esperado: PASS.
- [ ] **Step 3:** Faça o commit: `6.215: os restos da Grade da Visualização e o aviso no endereço antigo`.

## Roteiro para a VALIDAÇÃO

1. Abra a Grade da Confecção, o painel do dia, a Escala do mês, o Efetivo do dia, o Efetivo da corporação e as Permutas. Tudo deve mostrar o mesmo de antes.
2. Abra o endereço antigo `/grade-da-corporacao`: ele leva à inicial com "A Grade geral agora fica só na Confecção de escalas.".
3. No dia seguinte ao deploy, em Configurações › Tráfego do banco, compare os 7 dias. As rotas da Grade, do Efetivo e das Permutas devem cair.
