# 6.141: a escala dos oficiais no ciclo das escalas — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Corrigir um defeito, pela opção A do usuário (07/12): a escala dos oficiais passa pelo mesmo ciclo das demais escalas.

Hoje os serviços dos oficiais não aparecem na tela inicial, na Minha escala nem na lista "Escalas". Eles são gravados em `alocacao`, mas a escala nunca sai do rascunho: a tela dos oficiais não tem "Lançar prévia" nem "Publicar".

**Architecture:** sem migração.
- **A rodada dos oficiais já é uma `escala`.** As rotas de estado que já existem (`POST /api/escalas/:id/mes/:mes/previa`, `publicar` e `republicar`, em `apps/api/src/escala/rotas.ts`) valem para ela sem mudança.
- **O que falta:**
  - os botões na tela `apps/web/src/routes/_app/oficiais.tsx`, reaproveitando `componentes/escala-do-mes/EstadoDaEscala`;
  - a trava do passado e a retificação nas rotas que mexem em `alocacao` em `apps/api/src/oficiais/rotas.ts`, passando por `comPassado` (`apps/api/src/escala/passado.ts`), que já marca a retificação.

**Tech Stack:** Hono + Postgres (PGlite nos testes), React, Vitest.

**Spec:**
- **O pedido do usuário,** trazido pela DEPURAÇÃO em 08/12, com a decisão de 07/12 (opção A). Foram recusadas a B (fechar o mês publica sozinho) e a C (mostrar os serviços em rascunho).
- **A spec da fase 7:** `docs/superpowers/specs/2026-11-25-fase7-visualizacao-de-escalas-design.md`, decisões 11 a 17 e "Escolhas da PLANEJAMENTO".
- **A RN-118** em `docs/negocio/regras/estados-e-visualizacao.md`.
- **A reprodução da DEPURAÇÃO,** com banco em memória e dados fictícios. O serviço lançado pela tela dos oficiais dá 0 nos próximos serviços e 0 na Minha escala. Depois do `POST /publicar` na mesma escala, dá 1 e 1.

## Global Constraints

**O ciclo, igual às outras escalas:**
- **Só o gestor (ou o administrador) monta a escala dos oficiais, como hoje (decisão do usuário de 08/12).** Por isso, nela, lançar a prévia também é do gestor; publicar e republicar, como em toda escala. O escalante sem gestão recebe 403 nas três passagens desta escala.
- As frases e os 409 são os de `estado.ts`.
- **A decisão 17 continua:** na prévia, só os oficiais da unidade e das de baixo a veem. Confirme que a leitura da prévia já trata a escala dos oficiais assim. Se não tratar, corrija na Task 1.

**"Em retificação":** acende quando a escala publicada muda pela tela dos oficiais. Isso vale para o lançamento, a retirada e o que mais gravar ou apagar `alocacao` nas rotas dos oficiais. Ache essas rotas com `git grep -n "alocacao" apps/api/src/oficiais`.

**A trava do passado** entra na rodada dos oficiais. Ela é a mesma das escalas:
- o turno já começado só muda pelo gestor ou pelo administrador, com justificativa e registro;
- no rascunho, não há trava.

**A frase da spec muda.** "a rodada dos oficiais […] ficam fora da trava do passado nesta fase" passa a dizer que a rodada dos oficiais entra na trava desde a 6.141. O expediente sem escala continua fora.

**O fechamento e o encerramento do mês** mudam na 6.142, pela decisão do usuário de 08/12: a publicação passa a fazer o papel deles. Nesta entrega, "Fechar" e "Encerrar" continuam como estão.

**Documentos no mesmo PR:**
- a frase da spec da fase 7 (linhas 76 e 90);
- a RN-118, se ela disser algo contrário;
- a linha de 07/12 da decisão do usuário em `docs/decisoes.md`, que a PLANEJAMENTO já pôs com este plano.

**Dados:** nada pessoal nos testes; nomes fictícios; nunca matrícula `990xxx-x`.

## Review Focus

1. **O oficial escalado pela tela dos oficiais:** depois de "Lançar prévia", ele vê o serviço na Minha escala e nos próximos serviços. Um militar de uma unidade acima, sem nível de acesso, não vê a prévia. O teste fica na Task 1.
2. **O escalante (sem gestão) tenta lançar a prévia ou publicar a escala dos oficiais:** recebe 403. Numa escala comum, o escalante continua lançando a prévia. O teste fica na Task 1.
3. **Escala publicada, um lançamento novo pela tela dos oficiais:** a escala fica "em retificação"; republicar apaga a marca. O teste fica na Task 1.
4. **O escalante retira o lançamento de um turno que já começou:** recebe a recusa da trava. O gestor consegue, com justificativa, e fica o registro. O teste fica na Task 1.
5. **"Fechar" e "Encerrar"** funcionam como hoje nesta entrega (a 6.142 os substitui). O teste fica na Task 1.

---

### Task 1: A API — trava, retificação e o ciclo

**Files:**
- Modify: `apps/api/src/oficiais/rotas.ts` (as rotas que gravam ou apagam `alocacao`)
- Test: `apps/api/test/oficiais-ciclo.test.ts`

- [ ] **Step 1: Os testes que falham.** Review Focus 1 a 5.
- [ ] **Step 2:** Rode `npx vitest run test/oficiais-ciclo.test.ts` em `apps/api`. Esperado: FALHA (os focos 3 e 4).
- [ ] **Step 3: Implemente,** envolvendo as mudanças em `comPassado` com os `Tocado` das alocações. Use as mesmas funções de `passado.ts` que `escala/rotas.ts` usa.
- [ ] **Step 4:** Rode e rode `pnpm --filter api test`. Esperado: PASSA.
- [ ] **Step 5: Commit.** `6.141: a rodada dos oficiais com a trava do passado e a retificação`.

### Task 2: Os botões na tela dos oficiais

**Files:**
- Modify: `apps/web/src/routes/_app/oficiais.tsx`
- Test: `apps/web/src/__testes__/oficiais.test.tsx`

- [ ] **Step 1: Os testes que falham.**
  - `a tela dos oficiais mostra o estado e "Lançar prévia"`;
  - `o gestor vê "Publicar" e, publicada, "Republicar" quando em retificação`;
  - `o turno já começado pede justificativa ao gestor`, como na Escala do mês.
- [ ] **Step 2:** Rode. Esperado: FALHA.
- [ ] **Step 3: Implemente,** reaproveitando `EstadoDaEscala` e o pedido de justificativa da Escala do mês. Não crie desenho novo.
- [ ] **Step 4:** Rode e rode `pnpm --filter web test`. Esperado: PASSA.
- [ ] **Step 5: Commit.** `6.141: Lançar prévia e Publicar na escala dos oficiais`.

### Task 3: Fechamento

- [ ] **Step 1:** Ajuste a frase da spec e a RN-118 (Global Constraints). Rode `pnpm test && pnpm typecheck && pnpm build:vercel`. Esperado: tudo verde.
- [ ] **Step 2:** No site local com dados fictícios, lance um oficial, lance a prévia e confira a Minha escala dele.
- [ ] **Step 3:** Revisão pelo Opus medium. Envie a branch e o resumo à PLANEJAMENTO.
