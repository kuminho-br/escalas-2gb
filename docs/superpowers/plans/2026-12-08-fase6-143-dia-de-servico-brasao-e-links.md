# 6.143: o resumo pelo dia de serviço, o brasão com o menu escondido e os Links úteis — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Três retornos da VALIDAÇÃO decididos pelo usuário em 08/12 (itens 147, 148 e 156 do pool), todos só no site.

**Architecture:** sem migração e sem mudança na API. Três tarefas independentes, uma por item:
- `apps/web/src/lib/resumo-do-dia.ts` (item 147);
- `apps/web/src/componentes/Topo.tsx` (item 148);
- `apps/web/src/componentes/inicio/LinksUteis.tsx` (item 156).

**Tech Stack:** React, TanStack, Vitest + Testing Library.

**Spec:** as decisões do usuário, nas palavras dele, trazidas pela VALIDAÇÃO em 08/12:
- **Item 147:** "Queremos saber como o efetivo está distribuído no serviço do dia D, então temos que considerar o dia de serviço, e não o dia real." O dia de serviço vai das 08h de D às 08h de D+1. Na foto dele, o resumo de 6/12 listava um motorista num turno que começa às 00:00 do dia 6, que é a madrugada do serviço do dia 5.
- **Item 148:** "Quando o menu lateral está recolhido, o atalho para a tela inicial desaparece. [...] o brasão precisa ficar fora dele, no cabeçalho." A foto mostra o estado "Esconder": só sobra o botão "Menu". No estado "Recolher" o brasão continua visível no menu.
- **Item 156 (retorno da 6.128):** "Desative, para todos os usuários, a opção meus links por enquanto. Deixe apenas os links da unidade com o nome 'Links úteis'." E: "dê mais opções de edição de links, permita clicar nele e abrir o painel de edição, ao invés de ter apenas a exclusão."

## Global Constraints

- **Decisões leves da PLANEJAMENTO**, a confirmar pelo usuário na validação:
  1. **Corte da madrugada (item 147):** o turno que começa antes das **05:00** é a madrugada do dia de serviço anterior. É o mesmo corte que a escala dos oficiais já usa para "Dia" e "Noite" (`pacotes/dominio/src/oficiais.ts`). Por isso, um turno que começa às 06h ou às 07h continua no dia em que começa: ele é um turno do dia, não da madrugada. O corte literal das 08h tiraria do dia D um serviço das 07h às 19h, e isso confundiria o escalante.
  2. **Último dia do mês (item 147):** a Grade carrega só o mês aberto, então a madrugada do dia 1º seguinte não está nos dados. O resumo do último dia mostra a frase "A madrugada do dia 1º fica de fora: ela está no mês seguinte." e não busca o outro mês. Do mesmo jeito, a madrugada do dia 1º do mês aberto é do último dia do mês anterior e não entra no resumo do dia 1º.
  3. **Afastados (item 147):** o usuário não falou deles, e seguem contados pelo dia D do calendário.
  4. **Item 156:** "por enquanto" quer dizer esconder. Os links pessoais gravados não são apagados, e a API e o cadastro deles ficam como estão.
- Nomes fictícios em todo teste. Nenhuma foto do pool vai ao repositório: elas vêm da produção e têm dados reais.
- Textos sem jargão.

## Review Focus

1. **Turno das 20h de D:** continua no dia D. É o caso do teste "o turno que passa da meia-noite conta só no dia em que começa", que segue valendo.
2. **Militar com o turno das 08h de D e a madrugada de D+1:** conta 1 no total do dia D, e não 2.
3. **Motorista da madrugada:** entra na lista do dia D depois dos turnos da noite, porque a ordem começa às 08h. Se estiver afastado em D+1, a regra de hoje vale pelo dia do turno: o afastamento é olhado no dia em que o turno começa.
4. **Menu escondido no celular:** nada muda (o botão de abrir o menu continua). O brasão aparece no cabeçalho só no computador, e não duplica com o brasão do trilho nos estados largo e recolhido.
5. **Modo Editar dos Links úteis:** o link que a conta não altera continua apagado e sem abrir (como hoje). Fora do modo Editar, clicar continua abrindo o endereço em aba nova.

---

### Task 1: o resumo do dia pelo dia de serviço (item 147)

**Files:**
- Modify: `apps/web/src/lib/resumo-do-dia.ts`
- Modify: `apps/web/src/componentes/grade/ResumoDoDia.tsx` (a frase do último dia)
- Test: `apps/web/src/__testes__/resumo-do-dia.test.tsx`

**Interfaces:**
- Produces: `export const CORTE_DA_MADRUGADA = '05:00'`; `resumoDoDia(grupos, data, filtro)` keeps its signature. `ResumoDoDia` gains `madrugadaDeFora: boolean`, which is true when D+1 is not among the dates in the Grade (the last day of the month).

- [ ] **Step 1: Write the failing tests** in `resumo-do-dia.test.tsx` (usar os construtores de linha e bloco que o arquivo já tem):
  - `'o turno que começa às 00:00 de D+1 conta no dia D, e o das 00:00 de D não conta em D (item 147)'`: o militar A tem `dias['2026-12-07'] = [{ inicio: '00:00', ... }]`, e o militar B tem `dias['2026-12-06'] = [{ inicio: '08:00' }]`. Então `resumoDoDia(grupos, '2026-12-06', null).total === 2`, e `resumoDoDia(grupos, '2026-12-07', null).total === 0` para o A.
  - `'o turno das 07:00 fica no dia em que começa (o corte da madrugada é 05:00)'`: o bloco das 07:00 em 06/12 conta em 06/12.
  - `'quem tem o turno das 08h de D e a madrugada de D+1 conta uma vez'`: total 1, e o serviço conta 1 militar.
  - `'motoristas em ordem a partir das 08h: 08:00, 20:00, 00:00 de D+1'`: a lista sai nessa ordem.
  - `'no último dia do mês, madrugadaDeFora é true; nos outros, false'`.

- [ ] **Step 2: Run** `pnpm --filter web test resumo-do-dia`. Expected: FAIL nos casos novos.

- [ ] **Step 3: Implement.** Para cada linha, os blocos do dia de serviço são `(l.dias[data] ?? []).filter(b => b.inicio >= CORTE_DA_MADRUGADA)` mais `(l.dias[amanha] ?? []).filter(b => b.inicio < CORTE_DA_MADRUGADA)`, onde `amanha` é a data seguinte em 'aaaa-mm-dd'.
  - O resto da conta (filtro, de outra unidade, tipos e serviços) não muda.
  - A chave de ordem do motorista soma 24h à madrugada, por exemplo um prefixo `'1'` para D+1 e `'0'` para D.
  - O afastamento do motorista é olhado no dia em que o turno começa.
  - `madrugadaDeFora` é true quando nenhuma linha tem a chave `amanha` e `amanha` cai em outro mês.

- [ ] **Step 4: In `ResumoDoDia.tsx` (`Corpo`),** quando `r.madrugadaDeFora`, mostrar sob o total, em `text-apoio text-apagado`: "A madrugada do dia 1º fica de fora: ela está no mês seguinte."

- [ ] **Step 5: Run** `pnpm --filter web test resumo-do-dia grade`. Expected: PASS, com os testes antigos inclusive.

- [ ] **Step 6: Commit** `6.143: o resumo do dia pelo dia de serviço (item 147)`.

### Task 2: o brasão no cabeçalho com o menu escondido (item 148)

**Files:**
- Modify: `apps/web/src/componentes/Topo.tsx`
- Test: `apps/web/src/__testes__/menu.test.tsx`

**Interfaces:**
- Consumes: a prop `menuEscondido`, que já existe (vem de `_app.tsx`).

- [ ] **Step 1: Write the failing test** `'escondido, o brasão vai para o cabeçalho e leva ao início (item 148)'`.
  - Montar o menu no estado `escondido`. O `banner` deve ter `getByRole('link', { name: 'Ir para o início' })` com `href="/"`.
  - No estado `largo`, o `banner` não tem esse link: o brasão fica só no trilho.

- [ ] **Step 2: Run** `pnpm --filter web test menu`. Expected: FAIL.

- [ ] **Step 3: Implement.** Extrair o bloco do brasão (o `Link` com a imagem, o nome do sistema e o separador) para um componente local `Brasao`.
  - `semTrilho`: como hoje.
  - `menuEscondido`: o botão do menu do celular continua (`md:hidden`), e logo depois vem o `Brasao` com `max-md:hidden`.
  - O `md:pl-31` continua, para abrir espaço para o botão "Menu" flutuante.

- [ ] **Step 4: Run** `pnpm --filter web test menu`. Expected: PASS.

- [ ] **Step 5: Commit** `6.143: o brasão no cabeçalho com o menu escondido (item 148)`.

### Task 3: só "Links úteis", com o link que abre a edição (item 156)

**Files:**
- Modify: `apps/web/src/componentes/inicio/LinksUteis.tsx`
- Test: `apps/web/src/__testes__/links-da-unidade.test.tsx`, `links-uteis.test.tsx` e `janela-do-link.test.tsx`

**Interfaces:**
- `LinksUteis` deixa de consultar `consultaLinks`. `PainelDosMeus` sai do arquivo, e as funções de `@/api/links-uteis` ficam, sem uso na tela.

- [ ] **Step 1: Rewrite the tests.**
  - **Em `links-da-unidade.test.tsx`:**
    - A região e o título passam a ser "Links úteis".
    - Não existe região "Meus links", mesmo com links pessoais na resposta da API.
    - Sem link da unidade e sem poder cadastrar, a faixa some: `queryByRole('region', { name: 'Links úteis' })` é null.
    - No modo Editar, clicar no próprio link alterável (`getByRole('button', { name: 'Editar <nome>' })`) abre a janela já preenchida com o nome e o endereço.
    - O "×" continua tirando o link.
    - O link que a conta não altera continua sem botão.
    - Fora do modo Editar, o link é um `link` com `target="_blank"`.
  - **Os testes dos pessoais:** em `links-uteis.test.tsx` e `janela-do-link.test.tsx`, os que montam a faixa por "Meus links" passam a testar a `JanelaDoLink` direto. Se não fizer sentido sem a faixa, o teste sai, com uma linha no commit dizendo qual.

- [ ] **Step 2: Run** `pnpm --filter web test links janela-do-link`. Expected: FAIL.

- [ ] **Step 3: Implement.**
  - `PainelDaUnidade` com `titulo="Links úteis"`; o apoio continua: "Da sua unidade e das de cima".
  - `LinksUteis` mostra só ele, quando `mostraUnidade`; se não, `null`.
  - No modo Editar, o atalho do link alterável vira `<button data-editar-link aria-label="Editar {nome}" onClick={() => abrirJanela(l)}>`, com o ícone tremendo e o lápis pequeno dentro, como enfeite (`aria-hidden`).
  - O botão do lápis separado sai.
  - O "×" fica onde está, com o alvo de 44 px.
  - Atualizar o comentário do topo do arquivo.

- [ ] **Step 4: Run** `pnpm --filter web test links janela-do-link`. Expected: PASS.

- [ ] **Step 5: Commit** `6.143: só os Links úteis, e o link abre a edição (item 156)`.

### Task 4: verificação

- [ ] Run `pnpm test && pnpm typecheck && pnpm build:vercel`. Expected: tudo verde.
- [ ] Enviar a branch `fase6-143-dia-de-servico-brasao-e-links` e o resumo à PLANEJAMENTO.
