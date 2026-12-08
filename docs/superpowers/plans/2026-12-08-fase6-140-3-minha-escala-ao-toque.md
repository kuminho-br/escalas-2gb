# 6.140.3: a Minha escala ao toque (game feel) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Terceira parte do item 157 (decidido pelo usuário em 08/12, que pediu mais game feel): o que responde ao toque na Minha escala refeita (6.140.1) e no mural (6.140.2).

**Architecture:** sem migração e sem API. Animações em CSS nos componentes de `apps/web/src/componentes/minha-escala/`, com um módulo pequeno para as partículas, se o CSS não bastar.

**Tech Stack:** React, CSS, Vitest.

**Spec:**
- **Item 157** do pool da VALIDAÇÃO.
- **Mockup aprovado (quase gabarito):** `docs/telas/refatoracao/minha-escala/`, seção "O que responde ao toque". O `minha-escala.js` e o `minha-escala.css` têm cada movimento funcionando.
- **Depende da 6.140.1 e da 6.140.2,** que precisam estar na main antes.

## Global Constraints

**Cada movimento responde a um toque,** dura menos de meio segundo e some para quem pede menos movimento (`prefers-reduced-motion: reduce`). Sem som e sem número que rola. Os movimentos são os da seção do mockup:
- **a entrada e a troca de aba:** a cascata de cima para baixo, o painel entrando pelo lado da aba e o cursor das abas que desliza;
- **confirmar o aceite:**
  - as duas pontas cruzam e a seta gira;
  - uma luz verde varre o cartão;
  - o carimbo "Aceita" bate e solta partículas na cor do serviço;
  - enquanto o pedido espera, o botão Aceitar pulsa;
- **recusar:** o cartão balança uma vez, fica cinza e recebe o carimbo cinza ("Recusada");
- **escolher uma resposta:** as outras saem para o lado, a escolhida voa até "Você assume", as pontas cruzam e o carimbo "Fechada" bate, com as partículas;
- **retirar a oferta e cancelar o pedido:** o cartão encolhe e apaga antes de mudar;
- **enviar, publicar e oferecer:**
  - o botão diz "Enviando…" por meio segundo;
  - o selo verde cresce e solta uma onda e as partículas;
  - os carimbos são "Aceita", "Fechada" e "Oferecido";
- **a contagem da aba Permutas** pula e pisca em âmbar quando muda;
- **o sino da faixa** toca uma vez quando ela aparece;
- **a guarnição:** os lugares entram um a um, o lugar do militar acende em verde por um instante e a seta do botão gira;
- **ao passar o mouse:**
  - a barra de cor do serviço engrossa;
  - a seta do botão "Permuta" gira;
  - os cartões dos caminhos levantam e o ícone pula;
- **a janela:** entra crescendo do centro e, no celular, sobe como uma folha.

**O "botão com peso"** da 6.136 continua valendo. Não duplique.

**Mockup quase gabarito:** fidelidade máxima, com cada desvio listado ao fim. Ative a skill de design front-end.

## Review Focus

1. **"Menos movimento" ligado:** nenhum desses movimentos roda, e todas as ações continuam funcionando, com o mesmo resultado na tela. O teste fica na Task 1.
2. **A resposta do servidor demora mais que a animação:** o carimbo só bate depois da resposta de sucesso. Na recusa do servidor, nada de "Aceita": a tela mostra o motivo. O teste fica na Task 1.
3. **Dois toques rápidos em "Aceitar":** um pedido só. O teste fica na Task 1.
4. **O celular em 390 px:** as partículas e o voo da resposta não criam rolagem para o lado. A conferência é pela foto da Task 2.
5. **Trocar de aba no meio de uma animação:** nada fica preso no meio. O teste fica na Task 1.

---

### Task 1: Os movimentos

**Files:**
- Modify: os componentes e o CSS de `componentes/minha-escala/`
- Test: `apps/web/src/__testes__/minha-escala-toque.test.tsx`

- [ ] **Step 1: Os testes que falham.** Review Focus 1, 2, 3 e 5, e um teste por movimento, que confere a classe ou o atributo que dispara cada um (o jsdom não anima).
- [ ] **Step 2:** Rode `pnpm --filter web test -- minha-escala-toque`. Esperado: FALHA.
- [ ] **Step 3: Implemente pelo mockup.**
- [ ] **Step 4:** Rode e rode `pnpm --filter web test`. Esperado: PASSA.
- [ ] **Step 5: Commit.** `6.140.3: a Minha escala ao toque`.

### Task 2: Fechamento

- [ ] **Step 1:** Rode `pnpm test && pnpm typecheck && pnpm build:vercel`. Esperado: tudo verde.
- [ ] **Step 2:** No site local com dados fictícios, em 1440 e 390 px, grave ou fotografe cada movimento ao lado do mockup.
- [ ] **Step 3:** Revisão pelo Opus medium. Envie a branch e o resumo à PLANEJAMENTO, com os desvios do mockup.
