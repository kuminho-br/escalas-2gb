# 6.110: resumo do dia e filtro da legenda na Grade — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Clicar no número do dia na Grade marca a coluna e abre o resumo do dia (militares distintos escalados, por tipo e por serviço, motoristas e afastados), contando o que a Grade mostra; e clicar num item da legenda filtra a Grade por ele.

**Architecture:**
- **Site:** quase tudo. O resumo é calculado no navegador, a partir da Grade já carregada (`GradeDoMes`), com uma função pura `resumoDoDia` em `apps/web/src/lib/resumo-do-dia.ts`. O filtro da legenda é um estado da tela da Grade, que apaga os quadrados que não passam e entra no resumo.
- **API:** a linha da Grade ganha `motorista` e `cnh` (`apps/api/src/grade/grade.ts`, contrato `LinhaDaGrade`), lidos na consulta que já existe.
- **Banco:** sem migração.

**Tech Stack:** React + TanStack Query, zod em `pacotes/contratos`, Vitest.

**Spec:** itens 131 e 127 do pool da VALIDAÇÃO (grupo I), decisões do usuário de 3/12/2026 em `docs/decisoes.md`; linha 6.110 do roadmap.

## Global Constraints

**O resumo (131):**
- O clique no número do dia (6.89, `TabelaDaGrade.tsx` linha ~151, `aoMarcarDia`; `diaMarcado` em `routes/_app/grade.tsx`) passa a marcar a coluna e abrir o resumo, preso ao cabeçalho. Clicar de novo, Esc ou clicar fora fecha e desmarca. ‹ › e ←/→ trocam de dia com o resumo aberto. No celular, abre como folha de baixo.
- No alto: "{dia da semana}, {d} de {mês}" e "{N} militares escalados" (militares distintos com ao menos um serviço no dia).
- Por tipo, nesta ordem: Ordinário, PJES, Diária. Cada militar conta uma vez em cada tipo em que tem serviço. Embaixo de cada tipo, o detalhe por serviço, com a cor do cadastro ("Pronto 8, Saldo 2, Expediente 4"). O Expediente conta em Ordinário, separado no detalhe. Tipo sem serviço no dia não aparece. (O rótulo do tipo é "PJES", e não "JES": a 6.105 separou o serviço JES do tipo PJES. Escolha da PLANEJAMENTO.)
- O serviço que passa da meia-noite conta no dia em que começa (é o dia em que o bloco está na Grade).
- Motoristas: posto e nome, as categorias da CNH, o serviço com a letra e o início do turno, em ordem de início. Motorista é quem tem a marca de motorista no cadastro e está escalado no dia por esta unidade. O afastado no dia não entra.
- No fim: "{N} afastados no dia" (as linhas mostradas com afastamento que cobre o dia) e o link "Abrir o Efetivo por dia" (para a data).
- **Conta o que a Grade mostra naquele momento:** os grupos abertos (os recolhidos não contam), as unidades de baixo quando ligadas (6.111), o "Efetivo da [alcance]" da 6.95, os externos e o filtro de equipe ou da legenda.
- **Só conta o serviço lançado pela unidade da Grade:** o bloco `deOutraUnidade` não conta, nem na lista de motoristas. É diferente das colunas PJES/Diárias da 6.95, que somam todas as unidades.
- A escala em prévia conta. Vê o resumo quem vê a Grade. O resumo só lê.

**O filtro da legenda (127):**
- Os itens que filtram: cada serviço, "Afastado" e "Permuta". Os outros itens da legenda ("Escalado em outra unidade", "Choque de horário") não filtram.
- Clicar num item mostra só os registros dele e deixa os outros quadrados claros (opacidade baixa), sem tirar linhas. Um filtro por vez: clicar em outro troca; clicar no mesmo tira. O item ativo fica marcado (`aria-pressed`).
- "Permuta" e "Afastado" filtram pelo mesmo critério da marca deles na Grade (`bloco.permuta`; o traço do afastado).
- O resumo conta o que o filtro deixa à mostra.

**Dados:** nenhum dado pessoal real nos testes.

## Review Focus

1. **Militar com Pronto e Saldo no mesmo dia:** conta 1 no total e 1 em Ordinário, e aparece nos dois serviços do detalhe. O teste fica na Task 1.
2. **Grupo recolhido:** os militares dele somem do resumo. O teste fica na Task 1.
3. **Externo com serviço em outra unidade e na nossa no mesmo dia:** só o da nossa conta. O teste fica na Task 1.
4. **Filtro "Afastado" com o resumo aberto:** o resumo mostra 0 escalados e os afastados. O teste fica na Task 3.
5. **←/→ no último dia do mês:** não sai do mês; a seta da direita fica desligada. O teste fica na Task 2.

---

### Task 1: A conta do resumo e a CNH na linha da Grade

**Files:**
- Create: `apps/web/src/lib/resumo-do-dia.ts`
- Modify: `apps/api/src/grade/grade.ts`, `pacotes/contratos/src/grade.ts`
- Test: `apps/web/src/__testes__/resumo-do-dia.test.ts`, `apps/api/test/grade-*.test.ts` (a linha com `motorista` e `cnh`)

**Interfaces:**
- Produces:
  - `LinhaDaGrade.motorista: boolean` e `LinhaDaGrade.cnh: string[] | null` (as categorias, como no Efetivo do dia);
  - `resumoDoDia(grupos: GrupoDaGrade[], data: string, filtro: FiltroDaLegenda | null): ResumoDoDia`, com `FiltroDaLegenda = { tipo: 'servico'; servicoId: string } | { tipo: 'afastado' } | { tipo: 'permuta' }` e `ResumoDoDia = { total: number; porTipo: { tipo: 'ordinario' | 'pjes' | 'diaria'; total: number; servicos: { id: string; nome: string; cor: string; total: number }[] }[]; motoristas: { nome: string; cnh: string; servico: string; inicio: string }[]; afastados: number }`. `grupos` já é o que a Grade mostra (sem os recolhidos).

- [ ] **Step 1:** Testes que falham, um para cada regra das Global Constraints e da Review Focus 1 a 3 (com `GrupoDaGrade` montados à mão), e o da API: a linha traz `motorista` e `cnh` sem consulta nova (o número de consultas da Grade não muda).
- [ ] **Step 2:** Rode e confira que falham. Run: `pnpm --filter web test -- resumo-do-dia` e `pnpm --filter api test -- grade`.
- [ ] **Step 3:** Implemente.
- [ ] **Step 4:** Rode de novo. Expected: PASS.
- [ ] **Step 5:** Commit. `git commit -am "6.110: a conta do resumo do dia e a CNH na linha da Grade"`

### Task 2: O resumo na tela

**Files:**
- Create: `apps/web/src/componentes/grade/ResumoDoDia.tsx`
- Modify: `apps/web/src/componentes/grade/TabelaDaGrade.tsx`, `apps/web/src/routes/_app/grade.tsx`
- Test: `apps/web/src/__testes__/grade-resumo-do-dia.test.tsx`

- [ ] **Step 1:** Testes que falham: clicar no dia 3 marca a coluna e abre o resumo com o título e os números; clicar de novo, Esc e clicar fora fecham e desmarcam; ‹ › e ←/→ trocam o dia; no último dia, a seta da direita fica desligada; em 390 px abre como folha de baixo; "Abrir o Efetivo por dia" leva à data.
- [ ] **Step 2:** Rode e confira que falham.
- [ ] **Step 3:** Implemente, seguindo o esboço do pool (o título, o total, as barras por tipo com o detalhe, os motoristas, os afastados e o link). Ative a skill de design front-end; o esboço é guia.
- [ ] **Step 4:** Rode de novo e `pnpm --filter web test -- grade`. Expected: PASS.
- [ ] **Step 5:** Commit. `git commit -am "6.110: o resumo do dia na Grade"`

### Task 3: O filtro da legenda

**Files:**
- Modify: `apps/web/src/componentes/grade/LegendaDaGrade.tsx`, `TabelaDaGrade.tsx`, `CelulaDaGrade.tsx`, `routes/_app/grade.tsx`
- Test: `apps/web/src/__testes__/grade-legenda-filtro.test.tsx`

- [ ] **Step 1:** Testes que falham: clicar em "Pronto" deixa claros os quadrados que não são Pronto e marca o item; clicar em "Saldo" troca; clicar de novo em "Saldo" tira; "Afastado" e "Permuta" filtram pelo critério da marca; "Choque de horário" não é botão; com o resumo aberto, o resumo segue o filtro.
- [ ] **Step 2:** Rode e confira que falham.
- [ ] **Step 3:** Implemente.
- [ ] **Step 4:** Rode de novo. Expected: PASS.
- [ ] **Step 5:** Commit. `git commit -am "6.110: a legenda filtra a Grade"`

### Task 4: Verificação e revisão

- [ ] **Step 1:** `pnpm test && pnpm typecheck && pnpm build:vercel`. Expected: saída 0.
- [ ] **Step 2:** No site local, com dados fictícios, em 1440, 768 e 390 px: abrir o resumo, trocar de dia, filtrar pela legenda.
- [ ] **Step 3:** Revisão final no Opus medium; corrija os críticos e importantes, cada um com um teste.
- [ ] **Step 4:** Envie a branch `fase6-110-resumo-do-dia` à PLANEJAMENTO, com o resumo e as escolhas.
