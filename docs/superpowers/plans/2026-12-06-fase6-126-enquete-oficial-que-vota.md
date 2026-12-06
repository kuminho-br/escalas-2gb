# 6.126: a enquete, o oficial que vota (a tela final e o deslize) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Corrigir o retorno da 6.123 para o oficial que vota, quando a enquete tem "Os oficiais (QOC e QOA) também votam" ligado. Hoje, ao votar, o papel dele passa direto de `'votante'` para `'oficial'`. A carta vai de `'pendente'` para `'oficial'`, o deslize não roda, e a tela final só oferece "Voltar à tela inicial". O QBMG continua como está.

**Architecture:** só site, sem migração e sem API nova. A API já devolve o papel certo (`enqueteDaPessoa`, `apps/api/src/enquete/quem.ts`).
- `apps/web/src/componentes/enquete/TelaDeVotar.tsx` (a tela final, ~linhas 205–225): os dois botões do oficial.
- `apps/web/src/componentes/enquete/deslize.ts`: o deslize também de `'pendente'` para `'oficial'`.
- `apps/web/src/componentes/enquete/CartaDaEnquete.tsx`: a carta "Acompanhe a votação" que chega agora enche a barra da participação do zero e acende o ícone.

**Tech Stack:** React, Vitest.

**Spec:** item 145 do pool da VALIDAÇÃO (decidido com a DESIGN em 6/12, escolhas 1A e 2A); a linha de 06/12 em `docs/decisoes.md` ("o oficial que vota"); o mockup aprovado em `docs/telas/refatoracao/enquete/oficial.html` (Manual, versão 60, área "Enquete: o oficial que vota").

## Global Constraints

- **O mockup aprovado é quase um gabarito** (instrução do usuário de 6/12). Siga-o o mais fielmente possível: textos, botões, ordem, duração e curva do deslize, a barra e o ícone. Afaste-se só onde o software não permitir, e liste cada desvio no resumo, com o motivo. Ative a skill de design front-end.
- **A tela final do oficial que votou** oferece "Ver a votação", o botão principal, que abre `/destaques/acompanhamento`, e "Voltar à tela inicial". Ela sabe que a pessoa é oficial pelo `papel` da resposta do voto (`POST .../voto` devolve a `MinhaEnquete` já com `papel: 'oficial'`).
- **O QBMG continua como está:** mesma tela final, mesmo deslize de `'pendente'` para `'votado'`.
- **O deslize na volta à tela inicial:** de `'pendente'` para `'oficial'`, as cartas deslizam em 560 ms, com a mesma curva do QBMG (`cubic-bezier(.2,.8,.2,1)`).
- **A carta larga "Acompanhe a votação",** quando acaba de chegar: a barra da participação enche do zero até o número de agora, e o ícone acende no lugar do brasão.
- **Menos movimento:** com `prefers-reduced-motion`, nada anima (`podeAnimar()`), e a carta aparece já no estado final.

## Review Focus

1. **O oficial que votou e volta pelo "Ver a votação",** e só depois vai à tela inicial: o deslize roda uma vez, na primeira volta, sem repetir.
2. **O oficial com a opção desligada** (que nunca foi `'pendente'`): nada desliza e nada acende.
3. **A enquete encerra com o oficial em `'pendente'`:** a carta vira `'oficial'` sem deslize de voto, porque ele não votou. A barra e o ícone não fazem a animação de "acabou de votar".
4. **O QBMG:** o teste de hoje do deslize de `'pendente'` para `'votado'` continua passando, sem mudança.

---

### Task 1: A tela final do oficial

**Files:**
- Modify: `apps/web/src/componentes/enquete/TelaDeVotar.tsx`
- Test: o teste da tela de votar em `apps/web/src/__testes__` (ache com `git grep -ln "Voltar à tela inicial" apps/web/src/__testes__`)

- [ ] **Step 1: Os testes que falham.**
  - `o oficial que vota vê "Ver a votação" e "Voltar à tela inicial"`. "Ver a votação" é o primeiro e leva a `/destaques/acompanhamento`.
  - `o QBMG vê só "Voltar à tela inicial"`.
- [ ] **Step 2:** Rode. Esperado: FALHA no primeiro.
- [ ] **Step 3: Implemente,** pelo mockup.
- [ ] **Step 4:** Rode. Esperado: PASSA.
- [ ] **Step 5: Commit.** `6.126: a tela final do oficial que vota`.

### Task 2: O deslize e a carta do acompanhamento que chega

**Files:**
- Modify: `apps/web/src/componentes/enquete/deslize.ts`, `apps/web/src/componentes/enquete/CartaDaEnquete.tsx` e, se preciso, `apps/web/src/componentes/inicio/TelaInicial.tsx`
- Test: o teste do deslize da enquete em `apps/web/src/__testes__`

- [ ] **Step 1: Os testes que falham.**
  - `de pendente para oficial, as cartas deslizam e a função devolve recem = true`;
  - `a carta do acompanhamento recém-chegada enche a barra do zero e acende o ícone`;
  - Review Focus 1, 2 e 3.
- [ ] **Step 2:** Rode. Esperado: FALHA.
- [ ] **Step 3: Implemente.**
  - Em `usarDeslizeDaEnquete`, a condição passa a `antes?.estado === 'pendente' && (estado === 'votado' || estado === 'oficial')`.
  - O "acabou de votar" do oficial distingue o voto do encerramento (Review Focus 3): ele só vale quando houve voto. Use o `meuVoto` da `MinhaEnquete`, ou o que a TelaInicial já tiver.
  - A carta segue o mockup na barra e no ícone.
- [ ] **Step 4:** Rode e rode `pnpm --filter web test`. Esperado: PASSA.
- [ ] **Step 5: Commit.** `6.126: o deslize do oficial que acaba de votar`.

### Task 3: Fechamento

- [ ] **Step 1:** Rode `pnpm test && pnpm typecheck && pnpm build:vercel`. Esperado: tudo verde.
- [ ] **Step 2:** No site local com dados fictícios, em 1440 e 390 px: o oficial vota, vê "Ver a votação", volta e vê as cartas deslizarem. Compare com o mockup, lado a lado, e liste cada desvio.
- [ ] **Step 3:** Revisão pelo Opus medium. Envie a branch, o resumo e as fotos à PLANEJAMENTO.
