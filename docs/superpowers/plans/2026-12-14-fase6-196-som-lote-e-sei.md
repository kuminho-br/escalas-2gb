# 6.196 O clique só na tela inicial, o som sem cópia, o lote que move para a vaga e o SEI da permuta no PDF Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Quatro itens decididos pelo usuário no pool da VALIDAÇÃO (enviados em 14/12): 184, 185, 199 e 201.

**Architecture:** Site (o som), API e site (o lote) e o PDF do Efetivo do dia. Sem migração.

**Tech Stack:** React, Hono, Vitest.

**Spec:** itens 184 (decisão A), 185 (decisão B), 199 (o usuário escolheu mover) e 201 do pool da VALIDAÇÃO; (U) é do usuário, (P) é proposta da VALIDAÇÃO aceita junto. Código: `apps/web/src/lib/sensacao.ts`, `apps/web/src/lib/som-do-clique.ts`, `apps/web/src/routes/_app.tsx`, `apps/api/src/escala/lote.ts`, `apps/web/src/componentes/grade/lote/`, `apps/api/src/documentos/textos.ts` e `folha.ts`.

## Global Constraints

- Sem migração. Nomes fictícios nos testes.
- Não mexer em `FuncoesPadrao.tsx`, `funcoes-padrao.ts` nem `pre-escala.ts` (a 6.193, com a DESENVOLVIMENTO).
- Memória apertada: só os testes afetados, o typecheck e o build; a suíte completa fica com a CI.

## Review Focus

1. O clique fora da tela inicial: nenhum som de clique; o encaixe, a recusa e o carimbo continuam onde estão.
2. Quem entra num aparelho com o som "ligado" e a conta desligada: a conta continua desligada (nada é copiado), e o aparelho passa a seguir a conta.
3. O lote com "Vaga: Motorista, ABT" e um militar no turno sem guarnição: o clique o move para a vaga, sem gastar cota; "Desfazer" o devolve ao turno sem função. Quem já tem função no turno continua "Já está neste turno".
4. A permuta com SEI comprido (60 caracteres) no PDF: a linha quebra sem sobrepor o nome nem a linha de baixo.
5. A permuta sem SEI: continua "entrou por permuta".

---

### Task 1: O som (184 e 185)

**Files:**
- Modify: `apps/web/src/lib/som-do-clique.ts` (o clique só soa na tela inicial: a rota `/`, como o roteador a chama)
- Modify: `apps/web/src/lib/sensacao.ts` (`sincronizarSomEVibracao`: sai a cópia do "ligado" do aparelho para a conta; vale sempre o da conta)
- Test: `som-dos-gestos.test.tsx`, `som-da-conta.test.tsx`

**Interfaces:** (U, 184 A) o som de clique só na tela inicial; nas outras telas ficam os sons que informam algo: encaixe, recusa e o carimbo da missão. (U, 185 B; P) a conta não recebe mais o "ligado" do navegador: todos começam desligados e quem quiser liga; quem já teve o "ligado" copiado fica como está. A marca da migração no aparelho pode sair (sem uso).

- [ ] **Step 1: Testes que falham:** Review Focus 1 e 2; o carimbo da missão continua soando fora da tela inicial.
- [ ] **Step 2:** ver falhar; **Step 3:** implementar; **Step 4:** ver passar.
- [ ] **Step 5:** commit (`6.196: o clique só na tela inicial e o som sem cópia para a conta`).

### Task 2: O lote move para a vaga quem está no turno sem guarnição (199)

**Files:**
- Modify: `apps/api/src/escala/lote.ts` (o `JA_NO_TURNO` da linha 79)
- Modify: o caminho do clique em `apps/web/src/componentes/grade/lote/useLoteDaGrade.ts` (e o "Desfazer")
- Test: o teste do mapa do lote na API e o do lote no site

**Interfaces:**
- No mapa, com uma vaga de função (`guarnicaoId`/`funcaoId`), quem está no turno **sem guarnição** nesta escala e unidade não recebe `JA_NO_TURNO`: a célula fica livre, marcada como mover (`moverAlocacaoId: string` na `CelulaDoLote`). Quem já tem guarnição no turno continua travado (P). Com "sem função" continua travado (P). Com "escolher a cada clique", o menu oferece as vagas e escolher uma move (P).
- O clique numa célula de mover usa o mesmo movimento do painel do dia (a alocação vai para a vaga, como na 6.40: procurar o "mover para a vaga" que o painel do dia usa) e não gasta cota (P). Vaga cheia e CNH continuam travando (P).
- "Desfazer" devolve a alocação ao turno sem guarnição e sem função (P), com um item no histórico do lote: `"Moveu {posto nome} para {Função}, {Guarnição}"`.

- [ ] **Step 1: Testes que falham:** Review Focus 3; a vaga cheia continua travada; com "sem função" continua "Já está neste turno"; a cota não muda.
- [ ] **Step 2:** ver falhar; **Step 3:** implementar; **Step 4:** ver passar.
- [ ] **Step 5:** commit (`6.196: o lote move para a vaga quem está no turno sem guarnição`).

### Task 3: O SEI da permuta no PDF do Efetivo do dia (201)

**Files:**
- Modify: `apps/api/src/documentos/textos.ts` (`entrouPorPermuta` vira uma função `(sei: string | null) => string`), `folha.ts` (perto da linha 534: a medida da linha usa o texto com o SEI) e quem monta a linha da permuta (procurar `entrouPorPermuta`; o `numero_sei` está na tabela da permuta, migração 0076)
- Test: os testes do PDF do Efetivo do dia (`documentos-folha.test.ts` e o de rotas)

**Interfaces:** com SEI: `"entrou por permuta (" + sei + ")"`; sem SEI: `"entrou por permuta"`. Só no PDF (U). As aspas do exemplo do usuário não entram (P).

- [ ] **Step 1: Testes que falham:** Review Focus 4 e 5.
- [ ] **Step 2:** ver falhar; **Step 3:** implementar; **Step 4:** ver passar.
- [ ] **Step 5:** commit (`6.196: o número do SEI da permuta no PDF do Efetivo do dia`).

### Fim

- [ ] Regras: a RN do som (6.102.9/6.136) e a do lote (RN-48 e a do lote da 6.84/6.187) com o texto novo; coluna "Funciona": 6.196.
- [ ] Typecheck, build:vercel e os testes afetados; a suíte completa fica com a CI.
- [ ] Revisão do Opus medium; push e o resumo à PLANEJAMENTO.

**Roteiro da VALIDAÇÃO (6.196):**
1. Com o som ligado: na tela inicial os botões fazem o clique; na Grade e nas outras telas, não, mas o encaixe, a recusa e o carimbo da missão continuam.
2. Numa conta nova, num navegador em que alguém já ligou o som: a conta começa desligada.
3. Lote da Grade, Escalar, "Vaga: Motorista, ABT": quem a pré-escala pôs no turno sem guarnição vai para a vaga com o clique; "Desfazer" o devolve sem função. Quem já tem função continua "Já está neste turno".
4. PDF do Efetivo do dia com uma permuta que tem o número do SEI: "entrou por permuta ({número})"; sem o número, como antes.
