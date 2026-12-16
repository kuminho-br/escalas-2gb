# 6.219 — O terceiro corte do tráfego do banco — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fazer os três cortes da lista da 6.215 que não mudam a lógica de nenhuma regra:
- a Grade da Confecção lê as alocações da unidade uma vez só;
- o painel do dia lê os ocupantes da função por faixa;
- o Efetivo do dia lê os vínculos das escalas em lote.

**Architecture:** É a mesma técnica da 6.213 e da 6.215: ler uma vez, em lote, e medir com o `noPedido` do medidor da 6.214. Os dois cortes que exigem reescrever a regra de qual lotação vale em cada dia ficam de fora:
- o pool de candidatos do lote;
- a elegibilidade das Permutas.

Eles esperam a medição real em Configurações › Tráfego do banco, para ver se valem o risco.

**Tech Stack:** Hono + Postgres (PGlite), Vitest.

**Spec:** a parte 7 do resumo da 6.215 (DESENVOLVIMENTO 2, 15/12), itens 1, 4 e 5. As medidas de partida são as da 6.215.

## Global Constraints

- **Nenhuma resposta de rota muda,** com uma exceção, no item 1: o empate de duas alocações do mesmo militar no mesmo dia e na mesma hora de início passa a ser desempatado por `alocacaoId`. Antes a ordem era indefinida; agora fica estável. Isso também resolve o M2 da 6.215.
- O memo é do pedido e nunca global. As rotas que gravam não usam o memo.
- Cada corte tem um teste com o teto novo da `Medida`, que falha antes e passa depois. Os tetos só descem.
- Sem migração.

## Review Focus

1. **A Grade com as unidades de baixo ligadas e desligadas:** as alocações lidas só da janela têm de ser as mesmas que a consulta da unidade trazia (as da unidade, no mês), sem perder as do último dia nem o turno que passa da meia-noite.
2. **A ordem nova (por `alocacaoId` no empate) é estável:** duas leituras seguidas dão a mesma ordem.
3. **Os ocupantes da função por faixa:** a vaga com função acumulada (`alocacao_acumulo`) continua mostrando quem acumula.
4. **Os vínculos em lote no Efetivo do dia:** uma escala sem vínculo (lista vazia) não consulta e não some da resposta.

### Task 1: A Grade da Confecção lê as alocações da unidade uma vez

**Files:** Modify `apps/api/src/grade/grade.ts`. As alocações da unidade passam a vir só da janela (que já as traz), e a primeira consulta fica só com o `militar_id` de quem é lotado. Test: `apps/api/test/trafego-grade.test.ts` (os tetos descem: a meta é cerca de 38% menos bytes na seção) e os testes da Grade de hoje.

- [ ] **Step 1:** Escreva o teste com o teto novo e com a ordem estável (Review Focus 1 e 2). Esperado: FAIL.
- [ ] **Step 2:** Implemente.
- [ ] **Step 3:** Rode `trafego-grade`, `grade*` (api) e `grade.test.tsx` (web). Esperado: PASS.
- [ ] **Step 4:** Faça o commit: `6.219: a Grade da Confecção lê as alocações da unidade uma vez (e desempata por alocação)`.

### Task 2: Os ocupantes da função por faixa no painel do dia

**Files:** Modify `apps/api/src/grade/dia.ts`, `ocupantesDaFuncao`: uma consulta por faixa, para todas as vagas, e não uma por vaga. Test: `trafego-grade-do-dia.test.ts` (teto novo) e `grade-dia`.

- [ ] **Step 1:** Escreva o teste com o teto novo e com a função acumulada (Review Focus 3). Esperado: FAIL.
- [ ] **Step 2:** Implemente.
- [ ] **Step 3:** Rode `trafego-grade-do-dia` e `grade-dia`. Esperado: PASS.
- [ ] **Step 4:** Faça o commit: `6.219: os ocupantes da função lidos por faixa no painel do dia`.

### Task 3: Os vínculos em lote no Efetivo do dia

**Files:** Modify `apps/api/src/efetivo/efetivo-do-dia.ts`, onde `vinculosDaEscala` (3 consultas por escala) passa a ler todas as escalas do pedido de uma vez, com `= any($1)`. Use o equivalente de vínculos do `MemoDoPedido`, se servir. Test: `trafego-efetivo-e-permutas.test.ts` e o teto de `efetivo-do-dia`, que desce de 36.

- [ ] **Step 1:** Escreva o teste com o teto novo e com a escala sem vínculo (Review Focus 4). Esperado: FAIL.
- [ ] **Step 2:** Implemente.
- [ ] **Step 3:** Rode `trafego-efetivo-e-permutas`, `efetivo-do-dia` e `efetivo-por-dia`. Esperado: PASS.
- [ ] **Step 4:** Faça o commit: `6.219: os vínculos das escalas em lote no Efetivo do dia`.

## Roteiro para a VALIDAÇÃO

1. A Grade da Confecção, o painel do dia e o Efetivo do dia mostram o mesmo de antes.
2. Na Grade, dois serviços do mesmo militar no mesmo dia e hora aparecem sempre na mesma ordem.
3. No dia seguinte, em Tráfego do banco, a rota da Grade cai mais.
