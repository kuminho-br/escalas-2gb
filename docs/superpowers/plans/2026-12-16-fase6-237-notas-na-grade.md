# 6.237 — As notas do militar na Grade e onde se escolhe o militar

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task (a tarefa 2 é tela: ative também frontend-design:frontend-design). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** a bolinha antes da patente de quem tem nota aberta na Grade geral e nas listas onde se escolhe o militar, com o texto da primeira nota ao passar o mouse, e o quadro de notas no alto da janela do militar na Grade.

**Architecture:** uma rota nova e barata, `POST /api/notas/marcas`, recebe os militares que a tela mostra e devolve, de cada um com nota aberta que quem pergunta pode ver pelas Escalas, a contagem e a primeira nota. As telas pedem as marcas à parte (uma consulta por tela), sem mexer nos contratos da Grade, dos candidatos, das trocas nem do lote. Um componente só (`MarcaDeNota`) desenha a bolinha. A janela da Grade (`FichaNaGrade`) ganha o `NotasDoMilitar` que já existe, no módulo Escalas.

**Tech Stack:** Hono + Postgres (PGlite nos testes), zod em `pacotes/contratos`, React + TanStack Query, Vitest.

**Spec:** item 214 do pool da VALIDAÇÃO, decidido pelo usuário em 16/12 (opção B de onde a marca aparece; opção A do período). O texto está transcrito abaixo em "O que o usuário decidiu".

## O que o usuário decidiu (item 214, 16/12)

1. Grade geral: bolinha antes da patente de quem tem nota aberta. Ao passar o mouse, o texto da primeira nota e "+N notas" se houver mais. Ao clicar no nome, a janela do militar abre com as notas no alto e "Escrever nota"; a nota escrita ali é das Escalas, como na tela Militares. O resto da janela fica como está.
2. Escolher militar, Trocar, Em lote e Efetivo do dia: a mesma bolinha ao lado do nome na lista, com o mesmo texto ao passar o mouse. Nada bloqueia a escalação.
3. Quem vê: só quem pode abrir as notas pelas Escalas. O próprio militar nunca vê; a conta que só consulta, sem essa porta, não vê.
4. Cor: nem vermelho, verde, ciano ou âmbar (as cores do JES, Pronto, PE Seguro e CPRH). A cor de destaque do sistema com um anel claro; o tom exato fica para quem desenha.
5. Nota com prazo vencido: a bolinha fica até alguém encerrar a nota, e o texto diz "prazo vencido em dd/mm".
6. Tráfego do banco: a Grade e as listas trazem só a contagem de notas abertas por militar e o texto da primeira; o resto só ao abrir a janela.
7. Fora: o período da nota ("a partir de"), que é o item 215.

## Global Constraints

- Sem migração. Sem regra nova (RN): é apoio de tela.
- Nenhum dado pessoal real nos testes: nomes fictícios; militar de teste com a marca `de_teste` onde o ajudante dos testes já põe.
- A cor da bolinha: **`tinta`** (`--color-tinta`, #1C2430) com anel claro `tinta` a 25% (decisão provisória da PLANEJAMENTO: a "cor de destaque" do tema é `passa`, #F3F5F8, clara demais para uma bolinha, e o `vinho` se confunde com o vermelho do JES). No tema escuro, o mesmo token (ele já muda com o tema).
- Textos exatos (a dica ao passar o mouse e o rótulo de leitor de tela):
  - dica: `<texto da primeira nota>`; se o prazo dela venceu: ` (prazo vencido em dd/mm)`; se há mais de uma aberta: ` · +N notas` (N = abertas − 1; "+1 nota" no singular).
  - `aria-label`: `Nota aberta: <dica>`.
- A marca nunca bloqueia nem muda a ordem das listas.
- Arquivos que a 6.237 **não** toca: `apps/api/src/escala/elegibilidade.ts`, `apps/api/src/escala/lote.ts`, `apps/api/src/grade/dia.ts`, `apps/api/src/grade/grade.ts` e os contratos `grade.ts`, `escala-do-mes.ts`, `lote.ts` (a marca vem pela rota nova, não pelos dados das listas).

## Review Focus

- **A conta do próprio militar:** o militar que é escalante e aparece na própria Grade não vê a bolinha nele (o `militar_id` da conta sai da resposta).
- **Muitos militares sem nota:** a Grade de um GB manda centenas de ids; sem nota nenhuma, a rota faz uma consulta só (sem conferir poder militar a militar).
- **Nota escrita ou encerrada na janela:** ao fechar a janela, a bolinha aparece ou some sem recarregar a página (invalidar `['notas-marcas']` junto com `['notas-do-militar', id]`).
- **Prazo vencido:** a nota de prazo vencido continua aberta e mantém a bolinha; a dica diz "prazo vencido em dd/mm" (prazo < hoje de Recife; no próprio dia do prazo ainda não venceu).
- **A rota falha:** se `/api/notas/marcas` der erro, as listas aparecem normalmente, sem bolinha e sem mensagem (a marca é apoio).

---

### Task 1: A rota das marcas

**Files:**
- Modify: `pacotes/contratos/src/notas.ts` (o pedido e a resposta)
- Modify: `apps/api/src/notas/notas.ts` (a função `marcasDeNota`)
- Modify: `apps/api/src/notas/rotas.ts` (a rota `POST /notas/marcas`; o `r.use('/notas/*', sessao)` já cobre)
- Test: `apps/api/test/notas-marcas.test.ts` (siga o arranjo dos testes de notas da 6.130 que já existem em `apps/api/test/`)

**Interfaces:**
- Produces (contratos):
  - `PedidoDeMarcasDeNota = z.object({ militarIds: z.array(Id).max(2000) })`
  - `type MarcaDeNota = { abertas: number; primeira: string; prazo: string | null }` (`prazo` em `YYYY-MM-DD`, o da primeira nota)
  - `type MarcasDeNota = Record<string, MarcaDeNota>` (só os militares com nota aberta que quem pergunta pode ver)
- Produces (API): `marcasDeNota(c: Consulta, usuarioId: string, militarIds: string[], hoje: string): Promise<MarcasDeNota>`; `POST /api/notas/marcas` → 200 `MarcasDeNota`, 400 no corpo inválido (o `lerCorpo` de sempre).

- [ ] **Step 1: os testes que falham**, com dois militares fictícios (QUIRINO e BARRETO) na unidade do escalante:
  - `traz a contagem e a primeira nota aberta`: QUIRINO com 3 abertas (uma de prazo 2026-12-20, uma sem prazo mais nova, uma sem prazo mais velha) e 1 encerrada → `{ abertas: 3, primeira: <a de prazo 2026-12-20>, prazo: '2026-12-20' }` (a ordem é a de `notasDoMilitar`: prazo mais perto primeiro, sem prazo no fim, da mais nova à mais velha).
  - `quem não tem nota aberta não vem`: BARRETO só com nota encerrada → sem chave `BARRETO.id`.
  - `nota do Pecúlio também marca`: a nota de módulo `peculio` conta (a lista é uma só nas duas fichas).
  - `o próprio militar não se vê`: a conta ligada a QUIRINO, com poder de Escalas na unidade, pede `[QUIRINO, BARRETO]` → só BARRETO.
  - `quem só consulta não vê`: uma conta sem nível CADASTRO e sem a competência Escalas → `{}`.
  - `a competência Escalas vê`: conta com a competência Escalas sobre a unidade, sem nível → vê.
  - `ids desconhecidos e repetidos não quebram`: `[QUIRINO, QUIRINO, <uuid que não existe>]` → só QUIRINO, uma vez.
  - `lista vazia`: `[]` → `{}`, 200.
  - `mais de 2000 ids`: 400.
  - `sem nota, uma consulta só`: 300 militares sem nota → a rota faz no máximo 3 consultas ao banco depois da sessão (use o contador de consultas que os testes de tráfego já usam; ver `apps/api/test/trafego-*.test.ts`).
- [ ] **Step 2: rodar e ver falhar** — `pnpm --filter api test notas-marcas` → FAIL (rota 404).
- [ ] **Step 3: implementar.** `marcasDeNota`: uma consulta com `distinct on (militar_id)` e `count(*) over (partition by militar_id)` em `nota_do_militar` onde `encerrada_em is null and militar_id = any($1::uuid[])`, ordenada por `militar_id, prazo nulls last, criada_em desc, id`; tira o `militar_id` da conta (`select militar_id from usuario where id = $1`, pode ir na mesma consulta); para cada militar que sobrou, `poderNoModulo(c, usuarioId, militarId, 'escalas', hoje)` — só esses entram. Os ids repetidos saem antes (`new Set`). A rota: `lerCorpo(c, PedidoDeMarcasDeNota)`, `hojeRecife(agora())`, `c.json(...)`.
- [ ] **Step 4: rodar e ver passar** — `pnpm --filter api test notas-marcas` → PASS; `pnpm --filter api test notas` → PASS (as rotas antigas seguem).
- [ ] **Step 5: commit** — `6.237: a rota das marcas de nota (a contagem e a primeira nota aberta, só para quem vê pelas Escalas)`.

### Task 2: A bolinha nas telas e as notas na janela da Grade

**Files:**
- Modify: `apps/web/src/api/notas.ts` (`consultaMarcasDeNota`)
- Create: `apps/web/src/componentes/militares/MarcaDeNota.tsx` (o componente, a dica e o gancho)
- Modify: `apps/web/src/componentes/militares/NotasDoMilitar.tsx` (o `aoMudar` invalida também `['notas-marcas']`)
- Modify: `apps/web/src/componentes/grade/FichaNaGrade.tsx` (o quadro de notas no alto)
- Modify: `apps/web/src/componentes/grade/TabelaDaGrade.tsx` (a bolinha antes da patente, na `PrimeiraLinha`)
- Modify: `apps/web/src/routes/_app/grade.tsx` (o gancho com os ids das linhas, passados à tabela)
- Modify: `apps/web/src/componentes/escala-do-mes/EscolherMilitar.tsx` (serve à Escala do mês e ao Efetivo do dia)
- Modify: `apps/web/src/componentes/grade/TrocarServico.tsx`
- Modify: a lista de militares do Em lote em `apps/web/src/componentes/grade/lote/` (onde `LinhaDoLote` vira item; `useLoteDaGrade.ts` tem os dados)
- Test: `apps/web/src/__testes__/marca-de-nota.test.tsx` e os testes que já existem dessas telas, onde precisarem do mock da rota nova

**Interfaces:**
- Consumes: `MarcasDeNota`, `MarcaDeNota`, `POST /api/notas/marcas` (tarefa 1).
- Produces:
  - `consultaMarcasDeNota(militarIds: string[])` → `queryOptions` com `queryKey: ['notas-marcas', <ids ordenados e juntados por vírgula>]`, `enabled: militarIds.length > 0`, `retry: false`, `staleTime: 60_000`.
  - `useMarcasDeNota(militarIds: string[]): MarcasDeNota` (vazio enquanto carrega ou se falhar).
  - `dicaDaNota(m: MarcaDeNota, hoje: string): string` (o texto da Global Constraints).
  - `<MarcaDeNota marca={MarcaDeNota | undefined} hoje={string} className? />` → nada se `marca` é indefinida; senão um `span` `role="img"` com `aria-label` e `title`, `data-marca-de-nota`, bolinha de 8 px `bg-tinta` com `ring-2 ring-tinta/25`, `shrink-0`.

- [ ] **Step 1: os testes que falham** em `marca-de-nota.test.tsx`:
  - `dicaDaNota`: `{abertas:1, primeira:'Entregar a CNH', prazo:null}` → `'Entregar a CNH'`; `{abertas:3, …}` → `'Entregar a CNH · +2 notas'`; `{abertas:2, …}` → `'… · +1 nota'`; prazo `'2026-12-10'` com hoje `'2026-12-16'` → `'Entregar a CNH (prazo vencido em 10/12)'`; prazo igual a hoje → sem o "vencido".
  - `MarcaDeNota` sem marca não desenha nada; com marca tem `aria-label` `Nota aberta: Entregar a CNH`.
  - Grade: com a rota mockada devolvendo marca para um militar, a linha dele tem `[data-marca-de-nota]` antes da patente e as outras não; com a rota respondendo 500, a Grade aparece sem marca e sem mensagem de erro.
  - `FichaNaGrade`: abre com o quadro "Notas" (o `NotasDoMilitar` de módulo `escalas`) antes do resto da ficha; com 403 em `/notas`, o quadro some e a ficha aparece.
  - `EscolherMilitar`, `TrocarServico` e o Em lote: o militar com marca mostra a bolinha ao lado do nome; o clique na linha continua escalando (nada bloqueia).
- [ ] **Step 2: rodar e ver falhar** — `pnpm --filter web test marca-de-nota` → FAIL.
- [ ] **Step 3: implementar.** Na Grade, os ids são os `militarId` das linhas visíveis no mês (todas as linhas da Grade, uma consulta por mês e unidade). Nas listas, os ids são os candidatos da lista aberta. Em `FichaNaGrade`, o `NotasDoMilitar` vai acima do `FichaEmJanela`, dentro de um `div` com o mesmo respiro da ficha (`p-4 pb-0`), com `nomeDoMilitar` vindo da `ficha` e `modulo="escalas"`; o resto da janela fica igual. A bolinha fica antes da patente (Grade) ou antes do nome (listas), alinhada ao meio da linha do texto.
- [ ] **Step 4: rodar e ver passar** — `pnpm --filter web test` → PASS.
- [ ] **Step 5: conferir tudo** — `pnpm test && pnpm typecheck && pnpm build:vercel` → verde. Se um teto de tráfego da Grade (`apps/api/test/trafego-grade-do-dia*.test.ts`) não mudar, não mexa nele: a rota nova é outra consulta.
- [ ] **Step 6: commit** — `6.237: a bolinha da nota na Grade e nas listas de escolha; as notas no alto da janela da Grade`.

### Task 3: A decisão e os documentos

**Files:**
- Modify: `docs/decisoes.md` (uma linha: `16/12/2026 | As notas do militar aparecem na Grade geral e nas listas de escolha (a bolinha antes da patente, a primeira nota ao passar o mouse) e no alto da janela do militar na Grade; só para quem vê pelas Escalas, nunca para o próprio militar (item 214) | apps/api/src/notas, componentes/militares/MarcaDeNota.tsx`)
- Modify: o texto que descreve as notas da 6.130 na documentação de telas, se houver (`grep -rn "6.130" docs/telas docs/negocio | head`), dizendo que a janela da Grade agora mostra as notas.

- [ ] **Step 1:** escrever a linha e o trecho.
- [ ] **Step 2: commit** — `6.237: a decisão do item 214 e o texto das notas na janela da Grade`.
