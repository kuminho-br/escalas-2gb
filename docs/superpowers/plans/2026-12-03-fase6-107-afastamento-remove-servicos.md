# 6.107: o afastamento lançado depois da escala tira o militar dos serviços — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Lançar ou estender um afastamento tira o militar dos serviços do período (dos dias de hoje em diante), depois de a janela mostrar quais são; a vaga fica aberta, o escalante da unidade recebe a pendência, e a escala publicada entra em retificação. A importação do Pecúlio faz o mesmo e mostra quem perdeu serviço.

**Architecture:**
- **API:** uma função só, `removerServicosDoAfastamento`, usada pelo POST e pelo PATCH do afastamento e pela importação do Pecúlio. Ela usa o `remover` de `escala/alocacoes.ts` (a remoção devolvível de hoje), acende a retificação pelo caminho de `escala/estado.ts` e cria a pendência como uma missão (6.102.4) para os escalantes da unidade que lançou o serviço.
- **Prévia:** uma rota de leitura lista os serviços que sairiam, para a janela mostrar antes de gravar.
- **Site:** a janela do afastamento (`Afastamentos.tsx`) mostra a lista e troca o botão por "Lançar e remover"; o resultado da importação ganha a lista de quem perdeu serviço.
- **Banco:** sem migração.

**Tech Stack:** Hono + Postgres (PGlite nos testes), React + TanStack Query, zod em `pacotes/contratos`, Vitest.

**Spec:** item 3 do pool da VALIDAÇÃO (grupo M) e a decisão do usuário de 3/12/2026 em `docs/decisoes.md`; linha 6.107 do roadmap.

## Global Constraints

**A regra (decisão de 3/12):**
- Ao lançar ou estender o afastamento, a janela lista os serviços do período, por dia ("05/12 Pronto A e B, 09/12 …"), diz que serão removidos e oferece o botão "Lançar e remover". Sem serviço no período, a janela é a de hoje, com "Lançar".
- Escala em prévia: só remove, e a vaga fica aberta para o escalante.
- Escala publicada: remove, e a escala entra em retificação, como em qualquer mudança dela.
- O escalante recebe a pendência da vaga aberta.
- Dias que já passaram não são removidos: ficam com o contorno de choque, e o escalante decide. "Já passou" = antes de hoje (`hojeRecife()`); o dia de hoje é removido.
- Encurtar o afastamento não devolve os serviços.
- O afastamento vindo da importação do Pecúlio também remove, e o resultado mostra quem perdeu serviço.

**Escolhas da PLANEJAMENTO (leves):**
- Entram todos os serviços do militar no período, em qualquer unidade e escala, inclusive o expediente lançado sem escala e a rodada dos oficiais. A remoção é a devolvível de hoje (`remover`), então o "Desfazer" do escalante continua funcionando.
- A pendência é uma missão da 6.102.4, `modo 'uma_vez'`, `destino 'nivel'`, `destino_papel 'escalante'`, na unidade que lançou o serviço, com prazo no dia do serviço e o texto "Vaga aberta: {posto} {nome de guerra} saiu do {serviço} {turno} de {dd/mm} por afastamento ({tipo}). Escale outro militar." Uma missão por militar e unidade, com os dias juntos, se couber nos 200 caracteres; senão, uma por dia. O autor é quem lançou o afastamento. O expediente sem escala não gera pendência.
- Quem lança o afastamento é quem cuida do Pecúlio do militar (como hoje). A remoção vale mesmo sem nível de acesso de escala na unidade do serviço: é efeito do afastamento, decidido pelo usuário.
- Trava do passado: os dias de hoje em diante estão fora da trava do passado, então não pedem motivo.

**Dados:** nenhum dado pessoal real; matrículas de teste no padrão de cada arquivo, nunca `990xxx-x`.

## Review Focus

1. **Afastamento que começa no passado e termina no futuro:** só os dias de hoje em diante saem; os dias passados ficam e aparecem com o contorno de choque na Grade. O teste fica na Task 1.
2. **Serviço de 24 h que começa na véspera do afastamento e entra no primeiro dia:** não sai (o serviço é do dia em que começa). O teste fica na Task 1.
3. **Estender o fim de um afastamento:** só os dias novos entram na lista; encurtar não devolve nada. O teste fica na Task 1.
4. **Importação do Pecúlio com 50 afastamentos:** uma transação por planilha, como hoje, e o resultado lista quem perdeu serviço; nenhuma consulta por dia. O teste fica na Task 3.
5. **Permuta autorizada no período:** a alocação com permuta sai como qualquer outra, e a pendência cita o serviço; a permuta continua no histórico. O teste fica na Task 1.

---

### Task 1: A remoção pelo afastamento, na API

**Files:**
- Create: `apps/api/src/cadastros/afastamento-e-escala.ts`
- Modify: `apps/api/src/cadastros/militares.ts` (POST `/militares/:id/afastamentos` e PATCH `/afastamentos/:id`), `pacotes/contratos/src/militares.ts`
- Test: `apps/api/test/afastamento-remove-servicos.test.ts`

**Interfaces:**
- Produces:
  - `servicosNoAfastamento(c: Consulta, militarId: string, inicio: string, fim: string, hoje: string): Promise<ServicoQueSai[]>`, com `ServicoQueSai = { alocacaoId: string; data: string; servico: string; turno: string; unidade: string; escalaId: string | null; estado: 'rascunho' | 'previa' | 'publicada' | 'retificada' | 'remessada' | null }`;
  - `removerServicosDoAfastamento(tx: Consulta, militarId: string, inicio: string, fim: string, usuarioId: string, hoje: string): Promise<ServicoQueSai[]>`;
  - `GET /militares/:id/afastamentos/servicos?inicio=&fim=` devolve `ServicoQueSai[]` (para o PATCH, o site manda só o período novo).
  - O POST e o PATCH devolvem também `removidos: ServicoQueSai[]`.

- [ ] **Step 1: Testes que falham** (todos com hoje fixado e dados fictícios):
  - Afastamento de 05/12 a 10/12 com Pronto A em 05/12 e Saldo em 09/12, escala em prévia: as duas alocações saem, ficam remoções devolvíveis, e a escala continua em prévia.
  - O mesmo com a escala publicada: a escala passa a `em_retificacao`.
  - Hoje 07/12 e afastamento de 05/12 a 10/12: o serviço de 05/12 fica; o de 09/12 sai.
  - Pronto 07h–07h de 04/12 com afastamento a partir de 05/12: fica.
  - PATCH que estende o fim de 10/12 para 15/12 com serviço em 12/12: sai o de 12/12. PATCH que encurta: nada volta.
  - Uma missão `uma_vez` para os escalantes da unidade do serviço, com o texto combinado; nenhuma para o expediente sem escala.
  - A alocação com permuta autorizada sai, e a permuta continua consultável.
- [ ] **Step 2:** Rode e confira que falham. Run: `pnpm --filter api test -- afastamento-remove-servicos`.
- [ ] **Step 3: Implemente** a função, a rota de leitura e a chamada no POST e no PATCH, na mesma transação do afastamento. Para a retificação, use o mesmo caminho que a remoção da Grade usa hoje em `escala/estado.ts`; para a missão, a gravação de `missoes/` (com a lista de destinatários gravada no cadastro, como na 6.102.4).
- [ ] **Step 4:** Rode `pnpm --filter api test -- afastamento militares missoes escala-estado`. Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -am "6.107: o afastamento tira o militar dos serviços do período"`

### Task 2: A janela do afastamento

**Files:**
- Modify: `apps/web/src/componentes/militares/Afastamentos.tsx`, `apps/web/src/api/militares.ts`
- Test: `apps/web/src/__testes__/afastamentos-remove-servicos.test.tsx`

**Interfaces:**
- Consumes: `GET /militares/:id/afastamentos/servicos` e o `removidos` da resposta (Task 1).

- [ ] **Step 1: Testes que falham.**
  - Com serviços no período, a janela mostra "Estes serviços serão removidos:" e a lista por dia ("05/12 Pronto A e B"), e o botão diz "Lançar e remover".
  - Sem serviço, o botão continua "Lançar" e não há lista.
  - Ao estender, a lista traz só os dias novos; ao encurtar, nenhuma lista.
  - Dia que já passou não aparece na lista, e uma linha avisa: "Os dias que já passaram ficam como estão; o escalante decide."
- [ ] **Step 2:** Rode e confira que falham. Run: `pnpm --filter web test -- afastamentos-remove-servicos`.
- [ ] **Step 3:** Implemente: a lista é lida quando o período fica completo e válido (com o debounce de quem digita a data).
- [ ] **Step 4:** Rode `pnpm --filter web test -- afastamento`. Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -am "6.107: a janela do afastamento mostra os serviços que saem"`

### Task 3: A importação do Pecúlio e o contorno de choque

**Files:**
- Modify: `apps/api/src/importacao/peculio.ts`, o resultado da importação no site (`apps/web/src/componentes/peculio/`)
- Modify (se preciso): `apps/api/src/grade/grade.ts` e `apps/web/src/componentes/grade/CelulaDaGrade.tsx`
- Test: `apps/api/test/importacao-peculio.test.ts`, `apps/api/test/grade-*.test.ts`, o teste web do resultado da importação

- [ ] **Step 1: Testes que falham.**
  - A importação com um afastamento novo de um militar escalado tira o serviço (pela mesma função da Task 1) e devolve, no resultado, `perderamServico: { militar: string; servicos: string[] }[]`. O site mostra "Perderam serviço pelo afastamento" com a lista.
  - Com 50 afastamentos na planilha, o número de consultas da remoção não depende do número de dias (uma leitura das alocações do período por militar, no máximo).
  - Na Grade, a alocação em dia de afastamento (o dia que já passou) tem o contorno de choque. Se já tem hoje, o teste só confirma; se não tem, implemente.
- [ ] **Step 2:** Rode e confira que falham.
- [ ] **Step 3:** Implemente.
- [ ] **Step 4:** Rode `pnpm --filter api test -- importacao-peculio grade` e o teste web. Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -am "6.107: a importação do Pecúlio também tira dos serviços e mostra quem perdeu"`

### Task 4: Verificação e revisão

- [ ] **Step 1:** `pnpm test && pnpm typecheck && pnpm build:vercel`. Expected: saída 0.
- [ ] **Step 2:** No site local, com dados fictícios: lançar férias para um militar escalado na prévia e na publicada; ver a vaga aberta na Grade, a escala em retificação e a missão do escalante na tela inicial.
- [ ] **Step 3:** Revisão final no Opus medium; corrija os críticos e importantes, cada um com um teste.
- [ ] **Step 4:** Envie a branch `fase6-107-afastamento-remove-servicos` à PLANEJAMENTO, com o resumo e as escolhas.

## Fora desta entrega

- Devolver os serviços ao encurtar o afastamento (decisão: não devolve).
- Tirar dos dias que já passaram (decisão: ficam, com o contorno de choque).
