# 6.116: o militar pede a atualização da própria ficha — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Em "Minha ficha", o militar edita as seções liberadas e envia "Pedir atualização"; quem cuida do Pecúlio aprova ou recusa campo a campo na tela nova "Atualizações pedidas", que também configura quais seções o militar pode editar.

**Architecture:**
- **Banco:** a migração `0080_pedido_de_atualizacao.sql` (use o próximo número livre) cria:
  - `pedido_de_atualizacao (id, militar_id, situacao check in ('aguardando','concluido'), pedido_em, concluido_em, visto_em)`, com no máximo um `aguardando` por militar (índice único parcial);
  - `pedido_campo (id, pedido_id, secao, campo, valor_atual jsonb, valor_pedido jsonb, situacao check in ('pendente','aprovado','recusado'), motivo text, decidido_por, decidido_em)`, único por `(pedido_id, campo)`;
  - `secao_editavel (id, unidade_id, secao, editavel boolean, definida_por, definida_em)`, único por `(unidade_id, secao)`.
- **API:** um módulo `apps/api/src/pedidos-da-ficha/`: o pedido do militar (`/eu/ficha/pedido`), a fila e as decisões do Pecúlio, e a configuração das seções. O campo aprovado é gravado na ficha pela mesma função que a edição do Pecúlio usa hoje (com a auditoria de sempre).
- **Site:** "Minha ficha" passa a editar as seções liberadas e mostra o pedido aguardando e o resultado; a tela "Atualizações pedidas" no módulo do Pecúlio; o aviso na tela inicial.

**Tech Stack:** Hono + Postgres (PGlite nos testes), React + TanStack Query, zod, Vitest.

**Spec:** item 134 do pool da VALIDAÇÃO (grupo Q), decisão do usuário de 3/12/2026 em `docs/decisoes.md` (sem CONCEPÇÃO); linha 6.116 do roadmap.

## Global Constraints

**O pedido (decisão de 3/12):**
- Em "Minha ficha" (hoje só mostra), as seções liberadas ficam editáveis, e o botão "Pedir atualização" envia o pedido. Só vão os campos que mudaram, com o valor atual ao lado.
- A ficha mostra que está aguardando ("Atualização pedida em {dd/mm}: aguardando a análise.") e, depois, o resultado de cada campo ("Aprovado" ou "Recusado: {motivo}"). Um aviso na tela inicial diz "Sua atualização da ficha foi analisada." até o militar abrir "Minha ficha" (`visto_em`).
- Um pedido aberto por vez: editar de novo junta ao pedido que está esperando (o campo repetido fica com o valor novo).
- O campo aprovado vale na hora e fica na auditoria.

**A tela "Atualizações pedidas" (módulo do Pecúlio):**
- Lista os pedidos aguardando dos militares que a pessoa alcança; em cada um, só os campos pedidos, com o valor atual e o pedido lado a lado; "Aprovar" e "Recusar" por campo; a recusa pede o motivo (obrigatório).
- Quando todos os campos de um pedido estão decididos, o pedido fica concluído.
- Aprova quem tem o poder ou a competência de Pecúlio na unidade do militar ou numa unidade acima (ex.: quem tem o Pecúlio na DNT1, acima do GB) — `podeNoAssunto(..., 'peculio', { militarId })`, o mesmo sentido da 6.104.
- Na mesma tela, "Seções que o militar edita": marcar e desmarcar seção por seção. Por padrão vêm marcadas Identificação, Contato, Dados pessoais e Habilitações (as outras desmarcadas). A configuração é por unidade e desce pela hierarquia, valendo a mais próxima (a da própria unidade, senão a da unidade de cima mais próxima, senão o padrão). Quem configura: quem tem o Pecúlio na unidade.

**Os campos de cada seção:** os que a ficha completa já edita em cada seção (`Identificacao`, `Contato`, `DadosPessoais`, `Motorista` = Habilitações). A matrícula, a lotação, a situação e o voluntariado PJES nunca entram no pedido.

**Dados:** nada pessoal nos testes; CPF, nascimento e endereço só fictícios.

## Review Focus

1. **Dois pedidos seguidos antes da análise:** viram um só, com o valor mais novo de cada campo. O teste fica na Task 1.
2. **O valor atual mudou entre o pedido e a aprovação** (a SP mexeu no campo): a tela mostra o valor de agora ao lado, e aprovar grava o pedido. O teste fica na Task 1.
3. **Seção desmarcada depois do pedido:** os campos dela já pedidos continuam na fila e podem ser decididos; a ficha do militar não deixa editar mais. O teste fica na Task 2.
4. **Quem cuida do Pecúlio só da 2ª SB** não vê os pedidos dos militares da 1ª SB. O teste fica na Task 1.
5. **Telefone inválido no pedido:** a validação é a mesma da ficha; o pedido não é enviado. O teste fica na Task 3.

---

### Task 1: O pedido e as decisões, na API

**Files:** Create a migração e `apps/api/src/pedidos-da-ficha/` (`pedidos.ts`, `rotas.ts`). Modify `apps/api/src/rotas/eu.ts`, `apps/api/src/app.ts` (ou `rotas-do-sistema.ts`), contratos. Test `apps/api/test/pedido-de-atualizacao.test.ts`.

**Interfaces:** Produces `POST /eu/ficha/pedido` (`{ campos: { secao, campo, valor }[] }`), `GET /eu/ficha/pedido`, `GET /unidades/:u/pedidos-da-ficha`, `POST /pedidos-da-ficha/campos/:id/aprovar`, `POST /pedidos-da-ficha/campos/:id/recusar` (`{ motivo }`).

- [ ] **Step 1:** Testes que falham para as regras do pedido e das decisões e para a Review Focus 1, 2 e 4.
- [ ] **Step 2:** Rode e confira que falham.
- [ ] **Step 3:** Implemente.
- [ ] **Step 4:** Rode de novo. Expected: PASS.
- [ ] **Step 5:** Commit. `git commit -am "6.116: o pedido de atualização da ficha e as decisões"`

### Task 2: As seções que o militar edita

**Files:** Modify `pedidos.ts`, `rotas.ts`, contratos. Test `apps/api/test/secoes-editaveis.test.ts`.

**Interfaces:** Produces `GET/PUT /unidades/:u/secoes-editaveis` e `secoesEditaveis(c, militarId): Promise<Secao[]>` (a mais próxima na hierarquia, senão o padrão).

- [ ] **Step 1:** Testes que falham: o padrão; a da unidade de cima vale para a de baixo; a própria vence; a Review Focus 3; o `POST /eu/ficha/pedido` recusa campo de seção não editável (400 "Esta parte da ficha não pode ser pedida.").
- [ ] **Step 2:** Rode e confira que falham.
- [ ] **Step 3:** Implemente.
- [ ] **Step 4:** Rode de novo. Expected: PASS.
- [ ] **Step 5:** Commit. `git commit -am "6.116: as seções que o militar edita, por unidade"`

### Task 3: As telas

**Files:** Modify `apps/web/src/routes/_app/minha-ficha.tsx`, `apps/web/src/lib/modulos.ts` (o item "Atualizações pedidas" no trilho do Pecúlio, para quem cuida do Pecúlio), a tela inicial (o aviso). Create a rota `peculio/atualizacoes` e os componentes. Test `apps/web/src/__testes__/minha-ficha.test.tsx`, `apps/web/src/__testes__/atualizacoes-pedidas.test.tsx`.

- [ ] **Step 1:** Testes que falham: Minha ficha edita só as seções liberadas, envia, mostra "aguardando" e o resultado por campo; a Review Focus 5; a tela das atualizações com o valor atual e o pedido lado a lado, aprovar, recusar com motivo obrigatório; a configuração das seções; o aviso na tela inicial some depois de abrir Minha ficha.
- [ ] **Step 2:** Rode e confira que falham.
- [ ] **Step 3:** Implemente (ative a skill de design front-end; sem mockup, siga o padrão das telas do Pecúlio).
- [ ] **Step 4:** Rode `pnpm --filter web test`. Expected: PASS.
- [ ] **Step 5:** Commit. `git commit -am "6.116: Minha ficha pede atualização e a tela Atualizações pedidas"`

### Task 4: Verificação e revisão

- [ ] **Step 1:** `pnpm test && pnpm typecheck && pnpm build:vercel`. Expected: saída 0.
- [ ] **Step 2:** No site local, com dados fictícios: o militar pede, a SP aprova um campo e recusa outro, o militar vê o resultado e o aviso; em 1440 e 390 px.
- [ ] **Step 3:** Revisão final no Opus medium; corrija os críticos e importantes, cada um com um teste.
- [ ] **Step 4:** Envie a branch `fase6-116-pedido-de-atualizacao` à PLANEJAMENTO, com o resumo. Não aplique a migração no banco real.
