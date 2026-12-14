# 6.199 O "Desfazer" da Escala do mês e do Trocar sem apagar o lugar do militar Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** O "Tirar de lá e escalar aqui" e o "Trocar" com resolver choque, quando movem a alocação que o militar já tinha no turno sem função, nunca a apagam no "Desfazer": devolvem ao turno sem função. E o "Escolher militar" diz se moveu pelo que a API fez.

**Architecture:** Usa o `movida` que a 6.198 pôs na resposta da criação da alocação. Sem migração.

**Tech Stack:** Hono, zod, React, Vitest.

**Spec:** o "Para decidir" da DESENVOLVIMENTO 2 na 6.198 (14/12), confirmado pelo revisor: perda de dado. `apps/api/src/escala/alocacoes.ts:452` e `:462` descartam o `movida`; `apps/api/src/escala/trocar.ts:186` passa pelo mesmo caminho; o `desfazerResolucao` apaga como se fosse nova.

## Global Constraints

- Sem migração. Nomes fictícios nos testes.
- Base: a 6.198 (#687) mesclada, ou o branch dela.
- Não mexer em `FuncoesPadrao.tsx`, `funcoes-padrao.ts`, `vagas-descobertas.ts` nem `pre-escala.ts` (a 6.197).
- Memória apertada: só os testes afetados, o typecheck e o build; a suíte completa fica com a CI.

## Review Focus

1. Um militar no turno sem função (da pré-escala); "Tirar de lá e escalar aqui" o move para uma vaga; "Desfazer" o devolve ao turno sem função, com a mesma origem. Ele não perde o lugar.
2. O "Tirar de lá e escalar aqui" que de fato criou uma alocação nova continua apagando no "Desfazer".
3. O "Trocar" com resolver choque, no mesmo caso do 1: o "Desfazer" devolve, não apaga.
4. O "Escolher militar" com a lista velha (outra pessoa pôs o militar no turno antes): o aviso diz "Moveu" pelo que a API respondeu.

---

### Task 1: A resolução guarda se moveu, e o "Desfazer" respeita

**Files:**
- Modify: `apps/api/src/escala/alocacoes.ts` (perto das linhas 452 e 462: guardar o `movida` na resolução que o `desfazerResolucao` lê; o desfazer do movido volta ao turno sem guarnição e sem função)
- Modify: `apps/api/src/escala/trocar.ts` (perto da linha 186: o mesmo)
- Test: os testes da resolução de choque e do trocar na API

- [ ] **Step 1: Testes que falham:** Review Focus 1, 2 e 3.
- [ ] **Step 2:** ver falhar; **Step 3:** implementar (onde a resolução é guardada para o desfazer, levar o `movida` e o estado de antes da alocação movida); **Step 4:** ver passar.
- [ ] **Step 5:** commit (`6.199: o Desfazer da resolução devolve o movido ao turno, sem apagar`).

### Task 2: O "Escolher militar" pelo que a API fez

**Files:**
- Modify: `apps/web/src/componentes/escala-do-mes/EscolherMilitar.tsx` (o aviso de "moveu" vem do `movida` da resposta, e não da lista lida antes)
- Test: o teste do "Escolher militar"

- [ ] **Step 1: Teste que falha:** Review Focus 4.
- [ ] **Step 2:** ver falhar; **Step 3:** implementar; **Step 4:** ver passar.
- [ ] **Step 5:** commit (`6.199: o Escolher militar avisa o movimento pelo que a API fez`).

### Fim

- [ ] Typecheck, build:vercel e os testes afetados; a suíte completa fica com a CI.
- [ ] Revisão do Opus medium; push e o resumo à PLANEJAMENTO.

**Roteiro da VALIDAÇÃO (6.199):**
1. Escala do mês: um militar que a pré-escala pôs no turno sem função; use "Tirar de lá e escalar aqui" para pô-lo numa vaga e depois "Desfazer": ele volta ao turno sem função, e não some.
2. O mesmo pelo "Trocar" da Grade com resolver choque.
