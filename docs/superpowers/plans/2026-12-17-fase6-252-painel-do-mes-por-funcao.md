# 6.252 — O Painel do mês ganha o modo "Funções" (item 227)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task, com frontend-design:frontend-design (é tela). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** no Painel do mês, um quarto modo, "Funções", com um seletor de guarnição, para ver em que dias uma função ainda não foi escalada.

**Architecture:**
- **API:** o dia do painel (`DiaDoPainel`, em `pacotes/contratos/src/painel-do-mes.ts`) ganha `porFuncao`, as horas por função dentro de cada guarnição, montadas onde hoje se monta `porGuarnicao` (`apps/api/src/painel-do-mes/painel.ts`, ~linha 204). O painel ganha a lista das funções (`FuncaoDoPainel`).
- **Site:** o `Modo` de `apps/web/src/lib/painel-do-mes.ts` ganha `'funcoes'`, com `itensDoModo` e `colunasDoModo` para ele. O seletor de guarnição entra em `Filtros.tsx`.
- Sem migração.

**Tech Stack:** Hono + PGlite, React, Vitest.

**Spec:** item 227 do pool da VALIDAÇÃO, decidido pelo usuário em 17/12.

Decisões do usuário:
1. O modo "Funções" fica ao lado de Serviços, Guarnições e Cotas.
2. O seletor de guarnição fica no alto, com "Todas" e cada guarnição da unidade. Com "Todas", a função soma todas as guarnições; com uma, conta só a dela.
3. A legenda lista as funções, cada uma com o total de horas no mês. Cada função liga e desliga como as chaves de hoje.
4. A tela mostra só a situação atual da escalação: as horas já escaladas por dia, divididas pelas funções ligadas. Não compara com o mínimo da composição nem com nada. O dia sem ninguém fica sem barra.

Propostas da VALIDAÇÃO, aprovadas junto:
- O seletor abre em "Todas". O Painel lembra as funções ligadas e a guarnição escolhida, como já lembra as outras escolhas (`PreferenciasDoPainel`).
- Tocar num dia abre o detalhe com as horas e os militares de cada função (`DetalheDoDia.tsx`).
- O expediente fica de fora, como no modo Guarnições. Quem foi escalado sem função aparece como "Sem função".
- No celular, barras deitadas e o detalhe numa folha, como hoje.

## Global Constraints

- **A identidade da função** é a função cadastrada (`funcao_id`), e o rótulo é o nome dela. Com "Todas", a mesma função em guarnições diferentes soma numa só. Com uma guarnição, conta só a dela.
- **"Sem função":** a alocação do serviço que tem guarnição mas não tem função, ou que não tem nenhuma das duas. Exclua o expediente, pela mesma regra do modo Guarnições.
- **As horas** seguem a mesma conta do `porGuarnicao`: o recorte do dia, a parte que passa da meia-noite e o "quem".
- **Sem referência nem mínimo:** o modo Funções não desenha linha de referência nem frase de comparação. A frase do mês (`fraseDoMes`) descreve só o que está escalado. Se ela não couber no modo, ele fica sem frase, e você diz isso no resumo.
- **O tráfego:** nenhuma consulta nova por dia nem por função. A leitura das alocações que já existe traz a função. Meça com o teste de tráfego do painel, se houver; senão, com `noPedido`, e diga a medida.
- As preferências antigas sem o modo `'funcoes'` continuam abrindo, com o padrão: "Todas" e todas as funções ligadas.
- Não toque nas telas da Grade (6.249 e 6.251) nem em `apps/web/src/api/escala-do-mes.ts`.

## Review Focus

- **Uma função em duas guarnições:** com "Todas", soma; com uma guarnição, só a dela.
- **Trocar de guarnição** com funções desligadas: as funções que não existem na guarnição nova somem da legenda, e a escolha guardada não quebra.
- **Mês sem nenhuma escalação:** a legenda fica com zero horas, e nenhuma barra aparece.
- **O turno que passa da meia-noite:** as horas caem nos dois dias, como no modo Guarnições.
- **O detalhe do dia:** lista os militares de cada função ligada.

---

### Task 1: A API

**Files:**
- Modify: `pacotes/contratos/src/painel-do-mes.ts`:
  - `FuncaoDoPainel = { id: string | null; nome: string; ordem: number }`, com `id: null` = "Sem função";
  - `DiaDoPainel.porFuncao: (ParteDoDia & { guarnicaoId: string | null; funcaoId: string | null })[]`;
  - `PainelDoMes.funcoes: FuncaoDoPainel[]`.
- Modify: `apps/api/src/painel-do-mes/painel.ts`
- Test: o teste do painel que já existe (`grep -rln "painel-do-mes" apps/api/test`) mais `apps/api/test/painel-do-mes-por-funcao.test.ts`

- [ ] **Step 1:** os testes que falham.
  - Horas por função e guarnição num dia.
  - A função em duas guarnições.
  - "Sem função".
  - O expediente fora.
  - O turno que vira a meia-noite.
  - O número de consultas igual ao de hoje.
- [ ] **Step 2:** rodar, implementar, rodar.
- [ ] **Step 3:** commit `6.252: as horas por função no Painel do mês (API)`.

### Task 2: A tela

**Files:**
- Modify: `apps/web/src/lib/painel-do-mes.ts` (`Modo`, `MODOS`, `itensDoModo`, `colunasDoModo`, `PreferenciasDoPainel` com `guarnicaoDasFuncoes: string | null`)
- Modify: `apps/web/src/componentes/painel-do-mes/Filtros.tsx`, `Grafico.tsx`, `Lista.tsx`, `DetalheDoDia.tsx`, `Frase.tsx` e a rota do Painel
- Test: o teste do painel no site (`grep -rln "Painel do mês\|painel-do-mes" apps/web/src/__testes__`)

- [ ] **Step 1:** os testes que falham.
  - O modo "Funções" aparece depois de Cotas.
  - O seletor aparece só nesse modo e abre em "Todas".
  - A legenda mostra o total de horas por função, e ligar e desligar muda as barras.
  - Uma guarnição escolhida conta só a dela.
  - O dia sem ninguém não tem barra.
  - O detalhe do dia lista os militares por função.
  - As preferências antigas abrem.
  - No celular, as barras ficam deitadas.
- [ ] **Step 2:** rodar, implementar, rodar.
- [ ] **Step 3:** a linha em `docs/decisoes.md` (17/12, item 227).
- [ ] **Step 4:** `pnpm test && pnpm typecheck && pnpm build:vercel` → verde.
- [ ] **Step 5:** commit `6.252: o modo Funções no Painel do mês, com o seletor de guarnição`.
