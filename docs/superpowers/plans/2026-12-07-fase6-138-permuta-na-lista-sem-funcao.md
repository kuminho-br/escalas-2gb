# 6.138: a permuta na placa de "Alocados sem função" — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Item 152 (decidido pelo usuário em 07/12, urgente): quem entrou por permuta aparece em "Alocados sem função" (Efetivo por dia) com o mesmo selo e o mesmo risco de quem saiu que a placa da guarnição já mostra desde a 6.125. Hoje a lista não mostra a permuta, e o escalante só a descobre depois de dar a função.

**Architecture:** sem migração.
- **API** (`apps/api/src/efetivo/efetivo-do-dia.ts`): `semFuncaoDoDia` passa a buscar a permuta autorizada dos alocados da lista, com `permutasAutorizadas` (já usado na linha 97), e devolve `permutaDe` por militar.
- **Contrato** (`pacotes/contratos/src/efetivo-do-dia.ts`, `SemFuncaoNoEfetivo.militares`): ganha `permutaDe?: { posto: string; nomeGuerra: string } | null`.
- **Site** (`apps/web/src/componentes/efetivo-por-dia/AlocadosSemFuncao.tsx`): a `Placa` recebe `permuta={{ deixou: ... }}`, com o mesmo desenho da placa da guarnição (`LinhaDoTempoDaGuarnicao.tsx`, linha 199, que já recebe a prop `permuta` da 6.85/6.97/6.112).

**Tech Stack:** Hono + Postgres (PGlite nos testes), React, Vitest.

**Spec:**
- **Item 152** do pool da VALIDAÇÃO, enviado em 07/12 com imagem (`itens/152`).
- **Plano da 6.125** (`docs/superpowers/plans/2026-12-06-fase6-125-escala-do-mes-ui.md`): o desenho da placa de permuta (selo "⇄ Saiu", nome riscado, linha tracejada, e quem assume abaixo; nos espaços estreitos, só o "⇄"). Reaproveitar, sem desenho novo.
- **Plano da 6.133** (`docs/superpowers/plans/2026-12-07-fase6-133-madrugada-no-efetivo.md`): a lista "Alocados sem função" foi mudada lá (só o dia).

## Global Constraints

- **Mesma regra da guarnição:** a permuta aparece quando o serviço está numa permuta autorizada (`permutasAutorizadas`). Sem permuta autorizada, nada muda.
- **Desenho:** o da 6.125, sem variação. Nos espaços estreitos, só o "⇄".
- **Sem regra nova:** a permuta não muda a alocação, nem a ativação, nem a contagem de alocados.
- **Dados:** nada pessoal nos testes; nomes fictícios.

## Review Focus

1. **Permuta autorizada de quem está sem função:** a placa mostra quem saiu (riscado, com o selo). O teste fica na Task 1.
2. **Militar sem permuta na mesma lista:** a placa não mostra selo nenhum. O teste fica na Task 1.
3. **Permuta de um dia para outro:** a lista do dia seguinte não traz o selo de ontem. O teste fica na Task 1.
4. **Placa estreita (celular, 390 px):** só o "⇄" aparece, sem rolagem para o lado. O teste fica na Task 2.
5. **Permuta de quem saiu e não está mais na lista:** nada aparece na lista. O teste fica na Task 2.

---

### Task 1: A API devolve a permuta da lista

**Files:**
- Modify: `apps/api/src/efetivo/efetivo-do-dia.ts` (`semFuncaoDoDia`), `pacotes/contratos/src/efetivo-do-dia.ts` (`SemFuncaoNoEfetivo`)
- Test: `apps/api/test/efetivo-do-dia.test.ts`

**Interfaces:**
- Produces: `SemFuncaoNoEfetivo.militares[i].permutaDe?: { posto: string; nomeGuerra: string } | null`.

- [ ] **Step 1: Os testes que falham.**
  - `o militar sem função de uma permuta autorizada traz permutaDe com o original` (Review Focus 1);
  - `o militar sem função sem permuta não traz permutaDe` (Review Focus 2);
  - `a permuta de ontem não aparece na lista de hoje` (Review Focus 3).
- [ ] **Step 2:** Rode `npx vitest run test/efetivo-do-dia.test.ts` dentro de `apps/api`. Esperado: FALHA.
- [ ] **Step 3: Implemente.** Em `semFuncaoDoDia`, depois da consulta, chame `permutasAutorizadas(c, ids)` com os ids das alocações da lista e acrescente `permutaDe` como faz a linha 100.
- [ ] **Step 4:** Rode. Esperado: PASSA.
- [ ] **Step 5: Commit.** `6.138: a API devolve a permuta de quem está sem função`.

### Task 2: A placa da lista com a permuta

**Files:**
- Modify: `apps/web/src/componentes/efetivo-por-dia/AlocadosSemFuncao.tsx`
- Test: `apps/web/src/__testes__/alocados-sem-funcao-permuta.test.tsx`

- [ ] **Step 1: Os testes que falham.**
  - `a placa de quem entrou por permuta mostra o selo "⇄ Saiu" e o nome de quem saiu riscado` (Review Focus 1);
  - `a placa sem permuta não mostra o selo` (Review Focus 2);
  - `em espaço estreito a placa mostra só o "⇄"` (Review Focus 4);
  - `quem saiu e não está na lista não aparece` (Review Focus 5).
- [ ] **Step 2:** Rode `pnpm --filter web test -- alocados-sem-funcao-permuta`. Esperado: FALHA.
- [ ] **Step 3: Implemente.** Passe `permuta={m.permutaDe ? { deixou: \`${m.permutaDe.posto} ${m.permutaDe.nomeGuerra}\` } : undefined}` à `Placa`, como `LinhaDoTempoDaGuarnicao.tsx` linha 199. Não crie desenho novo.
- [ ] **Step 4:** Rode e rode `pnpm --filter web test`. Esperado: PASSA.
- [ ] **Step 5: Commit.** `6.138: a placa de "Alocados sem função" mostra a permuta`.

### Task 3: Fechamento

- [ ] **Step 1:** Rode `pnpm test && pnpm typecheck && pnpm build:vercel`. Esperado: tudo verde.
- [ ] **Step 2:** No site local com dados fictícios, em 1440 e 390 px, faça uma permuta autorizada e confira a lista de "Alocados sem função" ao lado da imagem do item 152.
- [ ] **Step 3:** Revisão pelo Opus medium. Envie a branch e o resumo à PLANEJAMENTO, com os desvios da imagem, se houver.
