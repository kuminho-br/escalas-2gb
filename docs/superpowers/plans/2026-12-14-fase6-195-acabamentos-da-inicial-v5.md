# 6.195 Acabamentos da tela inicial v5 (menores da 6.183) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Os menores que a revisão da 6.183 (a tela inicial, versão 5) deixou para depois: a evidência vencida, a foto órfã, o título do menu para o leitor de tela e o teste da tela inicial no Laboratório.

**Architecture:** API e site; sem migração (a limpeza da evidência vencida é feita na leitura e na exclusão da unidade, sem mudar a tabela).

**Tech Stack:** Hono, Postgres (PGlite nos testes), React, Vitest.

**Spec:** o resumo da DESENVOLVIMENTO da 6.183 (13/12), parte 6, e o plano `2026-12-13-fase6-183-tela-inicial-v5.md`. A decisão de 13/12: a unidade de baixo vê a evidência de cima, não a tira e põe as dela.

## Global Constraints

- Sem migração. Nomes fictícios nos testes. Imagens de teste geradas no teste (nunca foto de produção).
- Não mexer em `FuncoesPadrao.tsx`, `funcoes-padrao.ts` nem `pre-escala.ts` (6.192, aberta em paralelo).
- Memória apertada: os testes afetados; a suíte completa fica com a CI.

## Review Focus

1. Excluir uma unidade que só tem evidências vencidas: a exclusão passa (a evidência vencida não trava mais).
2. Dois envios da imagem de um módulo ao mesmo tempo: no fim há uma imagem só e nenhum arquivo sem dono.
3. A evidência da unidade de baixo escondida porque a de cima pôs o mesmo módulo depois: quando a de cima vence ou sai, a de baixo volta a aparecer.
4. No computador, o leitor de tela lê o título de cada bloco do menu.

---

### Task 1: A evidência vencida e a exclusão da unidade

**Files:**
- Modify: `apps/api/src/inicio/evidencia.ts`; a exclusão da unidade em `apps/api/src/cadastros/estrutura.ts` (onde hoje vem o 409 com a frase em português)
- Test: `apps/api/test/evidencia-dos-modulos.test.ts`, o teste da exclusão da unidade

**Interfaces:** a exclusão da unidade apaga antes as evidências **vencidas** dela (o "até" passado, por Recife) e só recusa pelas vigentes; a leitura continua ignorando as vencidas. Review Focus 3: a de baixo, escondida pela de cima, volta quando a de cima não vale mais (conferir se já é assim; se for, só o teste).

- [ ] **Step 1: Testes que falham:** Review Focus 1 e 3.
- [ ] **Step 2:** ver falhar; **Step 3:** implementar; **Step 4:** ver passar.
- [ ] **Step 5:** commit (`6.195: a evidência vencida não trava a exclusão da unidade`).

### Task 2: A imagem do módulo sem arquivo órfão

**Files:**
- Modify: `apps/api/src/inicio/imagens.ts` (o `PUT /unidades/:u/imagens-dos-modulos`)
- Test: `apps/api/test/imagens-dos-modulos.test.ts`

**Interfaces:** o envio trava a unidade e o módulo (`pg_advisory_xact_lock(hashtext('imagem:' || unidade || ':' || modulo))`) antes de ler a imagem atual, e apaga o arquivo anterior na mesma transação; o segundo envio espera o primeiro.

- [ ] **Step 1: Teste que falha:** o comando da trava vem antes da primeira escrita (o PGlite serializa, então conferir a ordem dos comandos, como o teste da trava da 6.182.1); depois de dois envios, uma linha só e nenhum arquivo sem dono (Review Focus 2).
- [ ] **Step 2:** ver falhar; **Step 3:** implementar; **Step 4:** ver passar.
- [ ] **Step 5:** commit (`6.195: a imagem do módulo sem arquivo órfão`).

### Task 3: O título do menu e o teste no Laboratório

**Files:**
- Modify: o menu dos blocos da tela inicial em `apps/web/src/componentes/inicio/` (o título com `aria-hidden` no computador)
- Test: o teste da tela inicial; um teste novo da tela inicial no Laboratório (a foto do Laboratório no bloco dele, como no roteiro da 6.183)

- [ ] **Step 1: Testes que falham:** Review Focus 4; a tela inicial no Laboratório mostra o bloco do Laboratório com a foto posta nele.
- [ ] **Step 2:** ver falhar; **Step 3:** implementar; **Step 4:** ver passar.
- [ ] **Step 5:** commit (`6.195: o título do menu para o leitor de tela e o teste no Laboratório`).

### Fim

- [ ] Typecheck, build:vercel e os testes afetados; a suíte completa fica com a CI.
- [ ] Revisão do Opus medium; push e o resumo à PLANEJAMENTO.

**Roteiro da VALIDAÇÃO (6.195):**
1. Ponha um módulo em evidência numa unidade de teste com o "até" de ontem; exclua a unidade: a exclusão passa.
2. Na unidade de baixo, ponha um módulo em evidência; na de cima, o mesmo módulo até amanhã; depois de amanhã, o da unidade de baixo volta a aparecer.
3. No computador, com o leitor de tela, o título de cada bloco do menu é lido.
