# 6.230: o choque na virada do período, na Grade (plano de implementação)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** O militar que muda de período no mês (lotação ou equipe) aparece na Grade numa linha por período. Cada linha só vê as alocações dos seus dias, e por isso um choque entre os dois lados da virada não aparece na Grade. Hoje ele só aparece no painel do dia. Esta entrega faz o choque aparecer também na Grade. É o item "Rastreio por dia (6.5): Grade sem choque na virada do período", que voltou da 6.227 depois de ser reproduzido.

**Architecture:** Em `apps/api/src/grade/grade.ts`, `montarLinha`: a conta do choque de cada dia passa a olhar as alocações do militar no mês inteiro, de todas as linhas dele, e não só as da linha. A linha continua mostrando só os seus dias. A regra do choque não muda: é a mesma do painel do dia.

**Tech Stack:** Hono, Vitest.

**Spec:**
- `docs/pendencias.md`, item "Rastreio por dia (6.5)";
- o resumo da 6.227, de 15/12, parte "Voltam para você";
- a regra do choque, a mesma que o painel do dia usa (`grade/dia.ts`).

## Global Constraints

- Nada muda em quem é escalado nem na regra do choque. Só a Grade passa a mostrar o choque que o painel do dia já mostra.
- A ordem e o conteúdo dos dias de cada linha ficam como estão: é a guarda da 6.219 (`grade-ordem-dos-dias`).
- O tráfego não pode subir. As alocações do militar já vêm na janela (6.219), então reaproveite o que o pedido já leu, sem consulta nova. Confira com o teto de `trafego-grade`.
- Sem migração.

## Review Focus

1. **Turno C cruzando a virada:** o militar que troca de equipe no dia 15 e tem um turno C no dia 14 (que vai até a manhã do 15) choca com um serviço na manhã do 15, que já está na outra linha. A Grade mostra o choque nas duas linhas.
2. **Sem choque de verdade:** dois serviços em dias diferentes, um em cada linha, sem sobreposição, não aparecem como choque.
3. **O militar com uma linha só** fica igual a hoje.

### Task 1: o choque olha o mês do militar

**Files:**
- Modify: `apps/api/src/grade/grade.ts`, em `montarLinha`.
- Test: `apps/api/test/rastreio-por-dia.test.ts`, com os 3 pontos do Review Focus, e `trafego-grade`, com o teto igual.

- [ ] **Step 1:** Escreva os testes. Esperado: FAIL no 1.
- [ ] **Step 2:** Implemente.
- [ ] **Step 3:** Rode `rastreio-por-dia`, `grade*`, `trafego-grade` e `grade-ordem-dos-dias`. Esperado: PASS. Depois o typecheck.
- [ ] **Step 4:** Tire o item de `docs/pendencias.md`. Commit: `6.230: a Grade mostra o choque na virada do período`.

## Roteiro para a VALIDAÇÃO

1. Escolha um militar que troca de equipe no meio do mês. Escale-o num turno C no último dia da equipe antiga e num serviço da manhã seguinte na nova.
2. A Grade marca o choque nas duas linhas dele, como o painel do dia já marca.
