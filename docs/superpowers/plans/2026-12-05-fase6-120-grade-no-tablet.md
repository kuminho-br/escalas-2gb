# 6.120: a Grade e o topo no tablet, e a frase do choque sem escala — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Três reparos vindos da DESENVOLVIMENTO:
1. a 768 px, o cabeçalho da Grade de uma unidade com unidades abaixo cabe na largura;
2. a 768 px, as migalhas do topo não passam por cima do menu da conta;
3. no Escolher militar, o choque com um serviço sem escala sai sem "(, 1ª SB)".

**Architecture:** só site, sem migração. Os dois primeiros reparos são de CSS (Tailwind) em `apps/web/src/routes/_app/grade.tsx`, `apps/web/src/componentes/Topo.tsx` e `apps/web/src/componentes/DegrausDaUnidade.tsx`. O terceiro é a montagem da frase em `apps/web/src/componentes/escala-do-mes/EscolherMilitar.tsx` (linha ~212).

**Tech Stack:** React, Tailwind, Vitest.

**Spec:** linha 6.120 do roadmap (retornos da DESENVOLVIMENTO na 6.111, na 6.112 e na 6.121, em 5/12).

## Global Constraints

- **A medida:** em 390, 768, 1024 e 1440 px, a página não rola para o lado: `document.documentElement.scrollWidth <= window.innerWidth`.
  - Na Grade, isso vale numa unidade com unidades abaixo, com "Unidades subordinadas" ligado e desligado, com o lote ligado e com a segunda busca aberta.
  - No topo, vale em qualquer tela com o seletor de unidade de vários degraus.
- **O cabeçalho da Grade pode quebrar em duas linhas.** Nada some e nenhum botão muda de nome.
- **O menu da conta fica inteiro** (as iniciais e, do `md` para cima, o nome e o nível de acesso). Quem encolhe são as migalhas: os degraus cortam o texto com reticências, e o degrau atual é o último a encolher.
- **A frase do choque:** com a escala, "(Escala X, 1ª SB)". Sem a escala, "(1ª SB)".
- **Nada muda acima de 1024 px**, a não ser o que a medida exigir.

## Review Focus

1. **O nome da unidade muito comprido no último degrau** (ex.: "Seção de Instrução e Ensino do 2º GB") a 768 px: corta com reticências e não empurra o menu. A conferência fica na Task 1, pela foto.
2. **A Grade com "Unidades subordinadas" ligado e "Por unidade"/"Por equipe" aparecendo:** o grupo de botões quebra a linha junto, sem transbordar. A conferência fica na Task 1.
3. **O choque com um serviço da mesma unidade e sem escala, em outro dia:** "Já está em Sobreaviso das … às … do dia 11/12 (1ª SB).". O teste fica na Task 2.
4. **O choque de expediente:** continua "De expediente neste dia.". O teste fica na Task 2.
5. **O celular (390 px):** o topo continua com a sigla só, e a Grade continua com os botões de 44 px de altura (`max-md:h-11`). A conferência fica na Task 1.

---

### Task 1: A Grade e o topo cabem a 768 px

**Files:**
- Modify: `apps/web/src/routes/_app/grade.tsx` (a barra de cima, linhas ~337–360, e `BotaoDeBaixo`, linha ~472)
- Modify: `apps/web/src/componentes/Topo.tsx` (o gatilho do menu da conta) e `apps/web/src/componentes/DegrausDaUnidade.tsx` (a lista de degraus no `md`)

- [ ] **Step 1: Meça antes.**
  - Rode o site local com dados fictícios (`site-local-para-fotografar-telas`).
  - Abra a Grade de uma unidade com unidades abaixo, a 768 px.
  - Rode no console `document.documentElement.scrollWidth - innerWidth`. Esperado hoje: cerca de 82.
  - Ache o elemento que não quebra: inspecione os filhos da barra de cima e veja qual tem largura mínima fixa (`w-56` nas buscas, o grupo `ml-auto` sem `min-w-0`, o `self-end max-md:w-full` de `BotaoDeBaixo`).
  - Anote no resumo da entrega qual era.
- [ ] **Step 2: Corrija a Grade.** Faça os grupos da barra quebrarem a linha no `md` (`flex-wrap`, `min-w-0`, as buscas com `w-56 max-lg:w-48` ou `flex-1 min-w-40`, o que a medida pedir), sem mudar acima de 1024 px.
- [ ] **Step 3: Corrija o topo.**
  - O gatilho do menu da conta ganha `shrink-0`.
  - A navegação dos degraus fica com `min-w-0 flex-1 overflow-hidden` no `md`.
  - Cada degrau que não é o atual ganha `min-w-0` e `truncate`.
  - O atual fica com `shrink` menor, por exemplo `shrink-[0.2]`, para ser o último a encolher.
- [ ] **Step 4: Meça depois.** A medida dos Global Constraints dá 0 em 390, 768, 1024 e 1440 px, na Grade (os quatro estados) e no topo com o caminho mais comprido do banco de teste. Fotografe a 768 px a Grade (com o botão ligado e desligado) e o topo, e guarde as fotos para o resumo.
- [ ] **Step 5:** Rode `pnpm --filter web test`. Esperado: passa. Os testes de Topo e Grade que conferem classes podem precisar de ajuste: ajuste só a classe, nunca a regra.
- [ ] **Step 6: Commit.** `6.120: a Grade e o topo cabem no tablet`.

### Task 2: A frase do choque sem escala

**Files:**
- Modify: `apps/web/src/componentes/escala-do-mes/EscolherMilitar.tsx` (`ItemEmChoque`)
- Test: o teste já existente do Escolher militar em `apps/web/src/__testes__`. Ache-o com `git grep -ln "Já está em" apps/web/src/__testes__`.

- [ ] **Step 1: Os testes que falham.**
  - `o choque com serviço sem escala não mostra a escala vazia`: um candidato em choque com `{ tipo: 'alocacao', servico: 'Sobreaviso', escala: '', unidadeSigla: '1ª SB', data: <outro dia>, ... }`. Espere o texto com "(1ª SB)." e sem "(, ".
  - O choque com escala continua com "(Escala X, 1ª SB).".
  - O de expediente continua "De expediente neste dia.".
- [ ] **Step 2:** Rode `pnpm --filter web test -- <arquivo>`. Esperado: FALHA no primeiro.
- [ ] **Step 3: Implemente.** Monte o parêntese com `[ch.escala, ch.unidadeSigla].filter(Boolean).join(', ')`.
- [ ] **Step 4:** Rode o teste. Esperado: PASSA.
- [ ] **Step 5: Commit.** `6.120: a frase do choque sem escala`.

### Task 3: Fechamento

- [ ] **Step 1:** Rode `pnpm test && pnpm typecheck && pnpm build:vercel`. Esperado: tudo verde.
- [ ] **Step 2:** Faça a revisão pelo Opus medium (`superpowers:requesting-code-review`, model explícito). Envie a branch, o resumo e as fotos de 768 px à PLANEJAMENTO.
