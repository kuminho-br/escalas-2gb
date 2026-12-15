# 6.208.1 A tela inicial clara e a opção Claro (item 195, segunda entrega) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task, and frontend-design:frontend-design for every screen task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A tela inicial ganha a versão clara, e a opção Claro aparece nas Preferências (tudo claro, inclusive a inicial).

**Architecture:** Só o site. A coluna `tema` já aceita `claro` (0108, na 6.208). A tela inicial v5 troca as cores dela pelas das telas internas quando o tema é Claro. Sem migração. Depois da 6.208.

**Tech Stack:** React, Tailwind, Vitest.

**Spec:** o mockup da DESIGN, quase gabarito: `docs/telas/refatoracao/temas/` (a tabela "O claro na tela inicial"), item 195; o plano da 6.208.

## Global Constraints

- Sem migração. Nomes fictícios nos testes.
- Decisões do usuário de 15/12 (o mockup aprovado como está): a arte dos módulos fica na inicial clara, sob véu claro; o fogo do bloco em evidência mantém a chama (as mesmas partículas, sem a mistura de luz, com contorno laranja de 2,5 px).
- Fidelidade máxima ao mockup; listar os desvios.
- Memória apertada: os testes afetados; a suíte completa fica com a CI.

## Review Focus

1. Escolher Claro: a tela inicial fica clara (a foto do alto sob um véu claro; os blocos com a arte, o chanfro e o anel, com texto escuro); as outras telas como no Padrão.
2. O bloco em evidência no claro: contorno laranja de 2,5 px (#D9480F), fundo de brasa clara, chamas mais densas.
3. As cores da v5 trocadas pelas das telas internas, como na tabela do mockup; contraste de texto suficiente em todos os blocos.
4. Os Destaques e a animação de entrada continuam escuros com o Claro.

---

### Task 1: A tela inicial clara

**Files:**
- Modify: a tela inicial v5 (`apps/web/src/componentes/inicio/` e o CSS dela) e `apps/web/src/lib/tema-da-inicial.ts` (o Claro deixa a inicial clara)
- Test: os testes da tela inicial v5

- [ ] **Step 1: Testes que falham:** Review Focus 1 a 4.
- [ ] **Step 2:** ver falhar; **Step 3:** implementar com a skill de design front-end; **Step 4:** ver passar.
- [ ] **Step 5:** commit (`6.208.1: a tela inicial clara`).

### Task 2: A opção Claro nas Preferências

**Files:**
- Modify: a tela "Minhas preferências" (o terceiro cartão, Claro)
- Test: `configuracoes-gerais.test.tsx`

- [ ] **Step 1: Teste que falha:** o cartão Claro aparece, grava e aplica.
- [ ] **Step 2:** ver falhar; **Step 3:** implementar; **Step 4:** ver passar.
- [ ] **Step 5:** commit (`6.208.1: a opção Claro nas Preferências`).

### Fim

- [ ] Typecheck, build:vercel e os testes afetados; a suíte completa fica com a CI.
- [ ] Fotografar a tela inicial clara (computador e celular, com e sem módulo em evidência) e comparar com o mockup.
- [ ] Revisão do Opus medium; push e o resumo à PLANEJAMENTO.

**Roteiro da VALIDAÇÃO (6.208.1):**
1. Preferências › Claro: a tela inicial fica clara, com a foto sob véu claro e os blocos legíveis.
2. O módulo em evidência no claro: o contorno laranja e as chamas.
3. Os Destaques e a animação de entrada continuam escuros.
