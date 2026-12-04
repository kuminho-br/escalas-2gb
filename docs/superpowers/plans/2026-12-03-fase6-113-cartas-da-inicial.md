# 6.113: tela inicial — um só Pecúlio e Meu voluntariado como carta — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A tela inicial passa a ter uma carta só de Pecúlio, "Pecúlio Digital" (com Pecúlio da unidade, Pecúlio Geral e Aniversários), somando os acessos das duas cartas de hoje; e "Meu voluntariado" vira carta própria para todo militar, saindo de "Visualização de escalas".

**Architecture:**
- **Site:** `apps/web/src/lib/modulos.ts` (o módulo `peculio` passa a se chamar "Pecúlio Digital" e o módulo `peculio-digital` sai; nasce o módulo `meu-voluntariado`), `apps/web/src/lib/cartas-da-inicial.ts`, `cartaDoEndereco` e `moduloDoEndereco`, e o link da busca da tela inicial (`BuscaDaInicial.tsx`).
- **Contrato:** `CARTAS_CONTADAS` (`pacotes/contratos/src/inicio.ts`) perde `'peculio-digital'` e ganha `'meu-voluntariado'`.
- **Banco:** a migração `0078_cartas_da_inicial.sql` (use o próximo número livre) soma os acessos de `'peculio-digital'` em `'peculio'` (por pessoa e dia), apaga as linhas de `'peculio-digital'` e troca o check da coluna `carta` de `acesso_a_modulo` para a lista nova.

**Tech Stack:** React, TanStack Router, zod, Postgres, Vitest.

**Spec:** itens 126 e 132 do pool da VALIDAÇÃO (grupo O), decisões do usuário de 3/12/2026 em `docs/decisoes.md`; linha 6.113 do roadmap; spec `docs/superpowers/specs/2026-12-02-tela-inicial-v4-design.md`.

## Global Constraints

**Um só Pecúlio (126):**
- Uma carta só, "Pecúlio Digital", para todos. O id do módulo continua `peculio` (a barreira e os endereços dependem dele); só o nome muda.
- Dentro, o trilho: "Pecúlio da unidade" (só para quem cuida do Pecúlio, como hoje), "Pecúlio Geral" (a pesquisa de todos os militares, `/peculio/pesquisar`) e "Aniversários" (como hoje).
- Quem cuida do Pecúlio entra pelo Pecúlio da unidade, e a carta leva a marca "Sua função". Os outros entram direto no Pecúlio Geral, sem a marca.
- Os acessos já contados das duas cartas de hoje se somam (a migração).
- O link da busca da tela inicial passa a dizer "Ver todos no Pecúlio Geral".
- Os textos que dizem "Pecúlio Digital" para a pesquisa passam a dizer "Pecúlio Geral" (título da tela de pesquisa e trilho); confira com `git grep -n "Pecúlio Digital" apps/web/src`.

**Meu voluntariado (132):**
- Carta própria na tela inicial, para todo usuário que é militar (`Boolean(eu.militar)`), com a situação de hoje do voluntariado ("O voluntariado de dezembro está aberto" quando há coleta aberta; senão "Marque os dias em que pode trabalhar").
- O endereço continua `/meu-voluntariado`.
- Sai de dentro de "Visualização de escalas" (não fica nos dois lugares). A situação da carta de Visualização deixa de falar do voluntariado: "Sua escala e as da corporação".
- A carta conta acessos (`'meu-voluntariado'`).

**Dados:** nada pessoal nos testes.

## Review Focus

1. **Pessoa com 7 acessos em "peculio" e 5 em "peculio-digital" no mesmo dia:** depois da migração, 12 em "peculio" nesse dia; a migração roda duas vezes sem somar de novo. O teste fica na Task 1.
2. **Endereços antigos:** `/consulta` e `/peculio/militar/:id?de=pesquisa` continuam abrindo, e contam na carta `peculio`. O teste fica na Task 2.
3. **Conta sem militar (o administrador de instalação):** não vê a carta Meu voluntariado. O teste fica na Task 2.
4. **O tamanho das cartas:** com os acessos somados, a carta do Pecúlio cresce como a soma; nenhuma carta sumiu do mosaico por causa da troca. O teste fica na Task 2.
5. **Quem cuida do Pecúlio e clica na carta:** cai no Pecúlio da unidade; quem não cuida, no Pecúlio Geral. O teste fica na Task 2.

---

### Task 1: O contrato e a migração dos acessos

**Files:** Create `apps/api/banco/migracoes/0078_cartas_da_inicial.sql`. Modify `pacotes/contratos/src/inicio.ts`. Test `apps/api/test/acesso-a-modulo.test.ts` (ou o teste da 6.102.2 que já existe).

- [ ] **Step 1:** Testes que falham: a soma da Review Focus 1; `POST` com `carta: 'peculio-digital'` dá 400; com `'meu-voluntariado'`, 201.
- [ ] **Step 2:** Rode e confira que falham.
- [ ] **Step 3:** Implemente a migração (idempotente, sem o prefixo do esquema: vale para o real e para o espelho) e o contrato.
- [ ] **Step 4:** Rode de novo. Expected: PASS.
- [ ] **Step 5:** Commit. `git commit -am "6.113: os acessos do Pecúlio somados e a carta Meu voluntariado"`

### Task 2: Os módulos e as cartas no site

**Files:** Modify `apps/web/src/lib/modulos.ts`, `apps/web/src/lib/cartas-da-inicial.ts`, `apps/web/src/componentes/inicio/BuscaDaInicial.tsx`, a tela de pesquisa do Pecúlio (o título). Test `apps/web/src/__testes__/inicio*.test.tsx`, `acabamento-navegacao.test.tsx`, `casca.test.tsx` e os que citam as cartas.

- [ ] **Step 1:** Testes que falham, um para cada regra das Global Constraints e da Review Focus 2 a 5.
- [ ] **Step 2:** Rode e confira que falham.
- [ ] **Step 3:** Implemente.
- [ ] **Step 4:** Rode `pnpm --filter web test`. Expected: PASS.
- [ ] **Step 5:** Commit. `git commit -am "6.113: uma carta de Pecúlio e Meu voluntariado na tela inicial"`

### Task 3: Verificação e revisão

- [ ] **Step 1:** `pnpm test && pnpm typecheck && pnpm build:vercel`. Expected: saída 0.
- [ ] **Step 2:** No site local, com dados fictícios: a tela inicial como gestor, como quem cuida do Pecúlio e como militar comum, em 1440 e 390 px.
- [ ] **Step 3:** Revisão final no Opus medium; corrija os críticos e importantes, cada um com um teste.
- [ ] **Step 4:** Envie a branch `fase6-113-cartas-da-inicial` à PLANEJAMENTO, com o resumo. Não aplique a migração no banco real.
