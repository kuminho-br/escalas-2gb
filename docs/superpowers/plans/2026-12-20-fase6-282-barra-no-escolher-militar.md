# 6.282 — Escolher militar: a barra de PJES ou diárias no lugar do "Escolher" — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Tela: ative também frontend-design:frontend-design. Sonnet high executa, Opus medium revisa (model explícito).

**Goal:** Na Escala do mês › Escolher militar, numa vaga de PJES ou de Diária, cada militar mostra a barra da Grade com quantos serviços desse tipo já tirou no mês (no lugar do texto "Escolher"), e quem tirou menos vem primeiro.

**Architecture:** A API conta, numa consulta só para todos os candidatos, os PJES e as diárias do mês de cada um (a mesma regra da Grade: todas as escalas e unidades) e manda `extrasDoMes` em cada candidato quando a faixa é toda de um tipo extra. A ordem por menor contagem é aplicada no servidor, dentro de cada grupo, antes da ordem de hoje. O site troca o texto "Escolher" pela `BarraComparativa`, com o máximo calculado entre os candidatos da lista.

**Tech Stack:** Hono + Postgres (API), React + TanStack Query (site), zod (contratos), vitest.

**Spec:** item 240 do Pool da validação (decisão do usuário de 19/12/2026; enviado pela VALIDAÇÃO em 20/12/2026). Não há spec à parte: o item é a especificação.

## Global Constraints

- Vale só nas vagas cujos turnos da faixa são todos `tipo = 'pjes'` ou todos `tipo = 'diaria'`. Nas vagas do ordinário (Pronto, Saldo, Expediente) e na faixa mista nada muda: segue o "Escolher" e a ordem de hoje.
- A conta é a do militar no mês inteiro, em qualquer escala e unidade, como `pjes`/`diarias` da linha da Grade (`apps/api/src/grade/grade.ts`, `extrasDoMes` e `doTipo`, ~290 e ~374).
- Uma consulta só para todos os candidatos do pedido (nada por candidato).
- Ordem nas vagas de PJES/Diária: menor contagem primeiro; no empate, a ordem de hoje (`ordem` em `avaliarCandidatos`: no turno, própria unidade antes do alcance, Pronto antes do Adm, posto e antiguidade).
- A ordem pela contagem vale dentro de cada grupo da janela: Da unidade, Externos, Acumulando, Em choque.
- Dica da barra: `Tirou 3 PJES em dezembro` / `Tirou 1 diária em dezembro` / `Tirou 2 diárias em dezembro` (mês por extenso, minúsculo). Nome acessível da linha: `Escolher SOUZA, tirou 3 PJES` (a parte do "Escalar mesmo assim" da 6.253 continua na frente quando já existe).
- A linha inteira continua sendo o botão: clique, Tab e Enter como hoje.
- Não tocar em `apps/web/src/componentes/efetivo-por-dia/`, `apps/web/src/componentes/Placa.tsx` nem `apps/web/src/routes/_app/efetivo-por-dia.tsx` (a DESENVOLVIMENTO 2 faz a 6.281 neles).
- `BarraComparativa` (`apps/web/src/componentes/grade/BarraComparativa.tsx`) não muda: já aceita `valor`, `maximo`, `className` e `dica`.
- Nomes fictícios nos testes (SOUZA, LIMA, COSTA). A foto do item tem dados reais: não usar.
- Sem migração.

## Review Focus

1. **Faixa mista** (um PJES e um ordinário no mesmo horário): nada de barra nem de reordenar. Teste na API.
2. **Contagem igual à da Grade**: o mesmo militar com 2 PJES em outra unidade e 1 aqui mostra 3 no Escolher e 3 na Grade. Teste na API comparando com a linha da Grade.
3. **Todos com zero**: a barra mostra `0` sem preenchimento (`maximo` 0 → 0%), e a ordem fica a de hoje. Teste no site.
4. **Quem já está no turno (`noTurno`)**: continua no topo do grupo dele? Não: a decisão é "quem tirou menos primeiro" e, no empate, a ordem de hoje (que põe o `noTurno` antes). O teste fixa isso.
5. **Acúmulo e Em choque**: a barra aparece e a ordem vale dentro de cada grupo. Teste no site com os quatro grupos.

---

### Task 1: A contagem do mês nos candidatos (API e contrato)

**Files:**
- Modify: `pacotes/contratos/src/escala-do-mes.ts` (`Candidato`, ~202; `Candidatos.acumular`, ~266)
- Create: `apps/api/src/escala/extras-do-mes.ts`
- Modify: `apps/api/src/escala/elegibilidade.ts` (`avaliarCandidatos`, ~432–480)
- Test: `apps/api/test/escolher-extras-do-mes.test.ts` (novo)

**Interfaces:**
- Produces:
  - contrato: `export type ExtrasDoMes = { tipo: 'pjes' | 'diaria'; quantidade: number }`; `Candidato.extrasDoMes?: ExtrasDoMes`; o mesmo campo opcional em cada item de `Candidatos.acumular`; `CandidatoEmChoque` herda pelo `Omit` (confira).
  - API: `export async function extrasDoMesDe(c: Consulta, militarIds: string[], mes: string, tipo: 'pjes' | 'diaria'): Promise<Map<string, number>>` em `extras-do-mes.ts`.
  - `export function tipoExtraDaFaixa(turnos: TurnoDaFaixa[]): 'pjes' | 'diaria' | null` no mesmo arquivo: `'pjes'` se todos os turnos são `pjes`, `'diaria'` se todos são `diaria`, senão `null`.

- [ ] **Step 1: Write the failing tests** em `apps/api/test/escolher-extras-do-mes.test.ts`, no padrão de `escala-candidatos.test.ts` (banco de teste, nomes fictícios):
  - `numa vaga de PJES cada candidato leva extrasDoMes com os PJES do mês, em qualquer unidade`: SOUZA com 3 PJES no mês (2 noutra unidade), LIMA com 1, COSTA com 0 → `extrasDoMes` `{ tipo: 'pjes', quantidade: 3 }`, `1` e `0`.
  - `a contagem é igual à da linha da Grade`: para os mesmos militares, `linha.pjes` da Grade do mês = `extrasDoMes.quantidade`.
  - `numa vaga de Diária conta as diárias`: mesmo desenho com `tipo: 'diaria'`.
  - `quem tirou menos vem primeiro e o empate segue a ordem de hoje`: `aptos.map(nomeGuerra)` = `['COSTA', 'LIMA', 'SOUZA']`; com LIMA e COSTA empatados em 1, a ordem dos dois é a da antiguidade (a de hoje).
  - `a ordem vale dentro de Em choque e de Acumulando`: um em choque com 2 e outro com 0 → o de 0 primeiro; `acumular` idem, cada item com `extrasDoMes`.
  - `vaga do ordinário e faixa mista não mudam`: nenhum candidato tem `extrasDoMes` e a ordem é a de hoje (compare com a resposta sem a mudança: mesma lista).
  - `uma consulta a mais, e só na vaga extra`: com o medidor de consultas usado nos testes de tráfego, o pedido de candidatos numa vaga de PJES faz exatamente 1 consulta a mais que numa vaga do Pronto com os mesmos militares, com 3 e com 30 candidatos (o número não cresce com a lista).
- [ ] **Step 2: Run to verify they fail** — `pnpm --filter api exec vitest run test/escolher-extras-do-mes.test.ts` → FAIL (`extrasDoMes` indefinido).
- [ ] **Step 3: Implement**
  - `extrasDoMesDe`: uma consulta agrupada — `select a.militar_id, count(*)::int as n from alocacao a join servico s on s.id = a.servico_id where a.militar_id = any($1) and a.data >= $2::date and a.data < ($2::date + interval '1 month') and s.tipo = $3 group by a.militar_id`. Antes de escrever, confira em `apps/api/src/grade/grade.ts` (`extrasDoMes`, a janela de onde vem) se a Grade conta alguma alocação que esta consulta não contaria (acúmulo, alocação sem escala, `escala_estado` em rascunho, serviço com `tira`), e reproduza o mesmo filtro. O teste "igual à da Grade" é a guarda.
  - Em `avaliarCandidatos`: `const tipoExtra = tipoExtraDaFaixa(turnos)`; se não nulo, lê o mapa com os ids de `avaliados` e de `acumulando` (uma chamada), e:
    - a ordem passa a ser `(x, y) => (conta(x) - conta(y)) || ordem(x, y)` nos `aptos`, no `emChoque` e no `acumular`;
    - cada candidato ganha `extrasDoMes: { tipo: tipoExtra, quantidade: conta ?? 0 }`.
  - Sem `tipoExtra`, nada muda (nenhuma consulta nova).
- [ ] **Step 4: Run to verify they pass** — o mesmo comando → PASS; rode também `escala-candidatos`, `enquete-ordem-dos-candidatos`, os `trafego-*` e os `migracao-*`. Se algum teto de consultas ou de bytes de `trafego-*` cobrir o pedido de candidatos numa vaga extra, suba com a margem de sempre e diga quanto no resumo.
- [ ] **Step 5: Commit** — `git add pacotes/contratos/src/escala-do-mes.ts apps/api/src/escala/extras-do-mes.ts apps/api/src/escala/elegibilidade.ts apps/api/test/escolher-extras-do-mes.test.ts && git commit -m "6.282: os candidatos de uma vaga de PJES ou Diária levam a contagem do mês e vêm por quem tirou menos"`

### Task 2: A barra no lugar do "Escolher" (site) e a documentação

**Files:**
- Modify: `apps/web/src/componentes/escala-do-mes/EscolherMilitar.tsx` (~126–151: o `Escolher` à direita; o bloco do Acumular ~207–214)
- Create: `apps/web/src/lib/extras-do-mes.ts`
- Test: `apps/web/src/__testes__/escolher-militar-extras.test.tsx` (novo); confira `escolher-militar-grupos.test.tsx`
- Modify: `docs/decisoes.md` (linha de 20/12/2026, 3 colunas, no fim da tabela)

**Interfaces:**
- Consumes: `Candidato.extrasDoMes?: ExtrasDoMes` (Task 1).
- Produces: `export function dicaDosExtras(e: ExtrasDoMes, mes: string): string` e `export function falaDosExtras(e: ExtrasDoMes): string` em `apps/web/src/lib/extras-do-mes.ts`.

- [ ] **Step 1: Write the failing tests** em `escolher-militar-extras.test.tsx`, montando o `EscolherMilitar` com candidatos de mentira (o padrão de `escolher-militar-grupos.test.tsx`):
  - `numa vaga de PJES a linha mostra a barra com o número e não mostra "Escolher"`: SOUZA 3, LIMA 1, COSTA 0 → `queryByText('Escolher')` nulo dentro das linhas; cada linha tem o número; a barra de SOUZA tem `data-barra` com `width: 100%`, a de LIMA `33.33…%`, a de COSTA `0%`.
  - `a dica diz quantos e o mês`: `getByRole('img', { name: 'Tirou 3 PJES em dezembro' })`; numa vaga de Diária, `'Tirou 1 diária em dezembro'` e `'Tirou 2 diárias em dezembro'`.
  - `o nome acessível da linha diz quem e quantos`: `getByRole('button', { name: /^Escolher SOUZA, tirou 3 PJES/ })`.
  - `o máximo é o maior entre todos os candidatos da janela` (os quatro grupos juntos).
  - `todos com zero: barras vazias, número 0`.
  - `sem extrasDoMes a linha é a de hoje`: aparece "Escolher" e nenhuma barra.
  - `clicar na linha e Enter continuam escolhendo` (o mesmo `aoFechar(true)`/pedido de hoje).
  - Funções puras: `dicaDosExtras({ tipo: 'pjes', quantidade: 1 }, '2026-12')` = `'Tirou 1 PJES em dezembro'`; `{ tipo: 'diaria', quantidade: 0 }` = `'Tirou 0 diárias em dezembro'`; `falaDosExtras({ tipo: 'diaria', quantidade: 1 })` = `'tirou 1 diária'`.
- [ ] **Step 2: Run to verify they fail** — `pnpm --filter web exec vitest run src/__testes__/escolher-militar-extras.test.tsx` → FAIL.
- [ ] **Step 3: Implement**
  - Em `EscolherMilitar.tsx`, o `maximo` sai de todos os candidatos da resposta (aptos, emChoque, acumular) com `extrasDoMes`. Onde hoje está `<span … aria-hidden>Escolher</span>`, com `extrasDoMes` entra `<BarraComparativa valor={…} maximo={maximo} dica={dicaDosExtras(…)} className="ml-auto w-20 shrink-0" />` (largura fixa para as barras alinharem; confira na tela). Sem o campo, fica o "Escolher".
  - O nome acessível do botão ganha `, tirou N PJES` (ou diárias) depois do nome, preservando o "Escalar mesmo assim" da 6.253 na frente quando existe.
  - O mesmo no botão do Acumular (lá o texto é "Acumular": ele continua, a barra vai ao lado; se a linha ficar apertada, a barra substitui o texto, e o desvio vai ao resumo).
  - A ordem vem pronta do servidor: o site não reordena.
- [ ] **Step 4: Run to verify they pass** — o mesmo comando → PASS; rode também `escolher-militar-grupos`, os `escala-do-mes*`, `guarda-de-estilo`, `tema-escuro`, `foco` e `tabela-com-rolagem`.
- [ ] **Step 5:** `docs/decisoes.md`, no fim da tabela: `| 20/12/2026 | No Escolher militar das vagas de PJES e de Diária, o "Escolher" dá lugar à barra da Grade com quantos serviços daquele tipo o militar tirou no mês (em qualquer escala e unidade), e quem tirou menos vem primeiro em cada grupo; no empate, a ordem de antes (item 240, 6.282). Nas vagas do ordinário nada muda. | [Plano 6.282](superpowers/plans/2026-12-20-fase6-282-barra-no-escolher-militar.md) |` — e copie este plano para `docs/superpowers/plans/` com a linha no `docs/superpowers/plans/LEIAME.md` (se o LEIAME já tiver a tabela dos planos da 6.234 em diante; se não, só a cópia).
- [ ] **Step 6: Verificação final** — `pnpm test && pnpm typecheck && pnpm build:vercel`, mais `migracao-*` e `trafego-*` da API.
- [ ] **Step 7: Commit** — `git add apps/web/src/componentes/escala-do-mes/EscolherMilitar.tsx apps/web/src/lib/extras-do-mes.ts apps/web/src/__testes__/escolher-militar-extras.test.tsx docs/decisoes.md docs/superpowers/plans/ && git commit -m "6.282: a barra de PJES ou diárias no lugar do Escolher"`

## Roteiro para a VALIDAÇÃO (no resumo)

1. Vaga de PJES: cada linha mostra a barra com o número de PJES do mês; quem tirou menos no topo de cada grupo; parar o mouse: "Tirou 3 PJES em dezembro".
2. Vaga de Diária: o mesmo, com as diárias.
3. Vaga do Pronto ou do Saldo: segue o "Escolher" e a ordem de antes.
4. O número bate com a barra da linha do militar na Grade.
5. Clique e teclado continuam escolhendo; o leitor de tela lê "Escolher SOUZA, tirou 3 PJES".
