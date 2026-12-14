# 6.194 Acertos das buscas, do foco e de uma frase (menores da 6.189 e da 6.191) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Quatro menores que as revisões da 6.189 e da 6.191 deixaram para depois, de poucos minutos cada.

**Architecture:** Só o site e uma frase da API. Sem migração.

**Tech Stack:** React, Hono, Vitest.

**Spec:** os resumos da DESENVOLVIMENTO 2 (6.189) e da DESENVOLVIMENTO (6.191) de 14/12.

## Global Constraints

- Sem migração. Nomes fictícios nos testes.
- Não mexer em `FuncoesPadrao.tsx`, `funcoes-padrao.ts` nem `pre-escala.ts` (são da 6.192, aberta em paralelo).

## Review Focus

1. A matrícula digitada sem o hífen ("1000088") acha "100008-8" no "Trocar" e no "Escolher militar"; com o hífen também.
2. "Descer" na composição: o foco fica no "Descer" da mesma função, na posição nova (e no "Subir" quando ela chega ao fim da lista).
3. No "Trocar", com a busca preenchida, o militar que impede a troca continua visível no grupo dele, mesmo que o nome não bata com a busca.
4. A recusa do voluntariado de outro militar fala do militar, e não de quem grava.

---

### Task 1: As buscas e o foco (menores 1 a 3 da 6.189)

**Files:**
- Modify: `apps/web/src/componentes/grade/TrocarServico.tsx`, `apps/web/src/componentes/escala-do-mes/EscolherMilitar.tsx` (a busca passa a usar `correspondeABusca` de `@/lib/texto`, como as telas Militares e Pecúlio)
- Modify: `apps/web/src/componentes/guarnicoes/Composicao.tsx` (o foco depois de "Subir"/"Descer")
- Test: os testes do "Trocar", do "Escolher militar" e da composição

- [ ] **Step 1: Testes que falham:** Review Focus 1, 2 e 3.
- [ ] **Step 2:** ver falhar; **Step 3:** implementar; **Step 4:** ver passar.
- [ ] **Step 5:** commit (`6.194: as buscas acham a matrícula sem hífen, o foco da composição e o militar que impede a troca`).

### Task 2: A frase da recusa do voluntariado de outro (menor da 6.191)

**Files:**
- Modify: `apps/api/src/voluntariado/rotas.ts` (o `PATCH /militares/:id/voluntariado/:mes`) e o texto em `apps/api/src/voluntariado/edicao.ts`
- Test: `apps/api/test/voluntariado-sem-coleta.test.ts`

**Interfaces:** quando quem grava não é o próprio militar, a recusa diz `"A situação de {posto} {nome} em {mês} não permite escala. Fale com quem cuida do cadastro dele."`; para o próprio, continua a frase de hoje.

- [ ] **Step 1: Teste que falha:** o escalante grava o de um militar desativado e recebe a frase nova; o próprio, a de hoje.
- [ ] **Step 2:** ver falhar; **Step 3:** implementar; **Step 4:** ver passar.
- [ ] **Step 5:** commit (`6.194: a recusa do voluntariado de outro fala do militar`).

### Fim

- [ ] Typecheck, build:vercel e os testes afetados; a suíte completa fica com a CI.
- [ ] Revisão do Opus medium; push e o resumo à PLANEJAMENTO.

**Roteiro da VALIDAÇÃO (6.194):**
1. No "Trocar" e no "Escolher militar", busque uma matrícula sem o hífen: o militar aparece.
2. Na composição de uma guarnição, use "Descer" pelo teclado: o foco continua na mesma função.
3. Grave o voluntariado de um militar desativado: a recusa fala dele.
