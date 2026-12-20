# 6.280 — Efetivo do dia: os militares do dia seguinte na ponta das 24h às 08h

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task (Sonnet high executa; Opus medium revisa, com model explícito). Telas: frontend-design:frontend-design. Steps use checkbox (`- [ ]`) syntax.

**Goal:** no Efetivo do dia, a ponta das 24h às 08h dos cartões cujo serviço termina à meia-noite mostra, apagados, os militares do dia seguinte que entram entre 00h e 08h. É o espelho da ponta "do dia 18, até 08h" (6.133), e tocar num deles abre o dia seguinte.

**Architecture:** a consulta das alocações do dia (`entradasDoDia`) já traz o dia anterior. Ela passa a trazer também o dia seguinte antes das 08h, **na mesma consulta**, com a marca `vaiParaODia`. O trecho do dia seguinte entra nas linhas em minutos 1440+ (cortado em 1920) e fica fora da ativação, das vagas, das faltas, da meta e da contagem, como o de ontem. No site, `amanhaDoCartao` espelha `madrugadaDoCartao`, e a placa reaproveita `ApagadoDeOntem`.

**Tech Stack:** Hono + Postgres (API), React + TanStack Query (site), zod (contratos), vitest.

**Spec:**
- Mockup da DESIGN, item 243 (19/12): `docs/telas/refatoracao/pedidos/dia-seguinte/index.html`, com `dia-seguinte.css` e `dia-seguinte.js`, na branch `docs-manual-visualizacao` (commit dcc4578). **Não está na main.** Leia com `git show origin/docs-manual-visualizacao:docs/telas/refatoracao/pedidos/dia-seguinte/index.html` e copie a pasta para a sua branch, junto com a linha de 19/12 do item 243 em `docs/decisoes.md`, que também não está na main.
- Decisões do usuário (19/12):
  - a linha vai da 00h às 08h do dia seguinte, e nos serviços de 00h–24h a ponta das 24h às 08h mostra o dia seguinte;
  - a placa usa o mesmo apagado listrado de `ApagadoDeOntem`;
  - tocar leva ao dia seguinte (`aoIrParaODia`).

## Global Constraints

- **Fidelidade máxima ao mockup aprovado** (memória da sessão): liste cada desvio no resumo.
- **Textos exatos:**
  - rótulo: `do dia 20, desde 00h`; com mais de um começo, `do dia 20, desde 00h e 04h`; no último dia do mês, `do dia 1º, desde 00h`;
  - à esquerda do rótulo: `o serviço de hoje`;
  - dica da faixa vazia: `Ninguém do dia 20 nesta função`;
  - dica da placa: `Sd CARDOSO, do dia 20, desde 00h. Toque para ver aquele dia.`;
  - leitor de tela: `Motorista: Sd CARDOSO, do dia 20, desde 00h`.
- **Provisórios (seguem a recomendação da DESIGN):**
  1. o rótulo vai acima das funções;
  2. entra só quem tem alocação na mesma guarnição e função, num turno que começa no dia seguinte entre 00h e 08h, e o trecho é cortado às 08h;
  3. a placa é só para ver: não se pega, não é alvo de soltar e não abre alocações. O toque leva ao dia, também na unidade só de consulta;
  4. a vaga do dia seguinte não aparece: no lugar dela fica a faixa vazia;
  5. a meta, as vagas, as faltas e a contagem da função sem limite não contam quem é do dia seguinte.
- **Banco e testes:** sem migração. Nenhuma consulta nova: o dia seguinte entra no `where` da consulta que já existe. Nomes fictícios nos testes.
- **Não tocar:** a lista "Sem escala" (`semEscala`, a consulta da linha ~173) e "Alocados sem função" ficam como estão, porque o item fala só de guarnição e função. Também não mexa no Efetivo da corporação (Visualização), nem em `efetivo-da-corporacao.ts` e `documentos/efetivo-do-dia.ts`.

## Review Focus

1. **Mesmo militar hoje (00h–24h) e amanhã (00h–08h) na mesma função.** Os dois trechos não podem virar um só, de 0 a 1920. A chave de `naLinha` precisa levar `vaiParaODia`.
2. **Guarnição de 08h às 08h.** O turno do dia seguinte começa às 08h, então não entra (`t.inicio < 08:00`). Nada muda no Incêndio do mockup.
3. **Turno do dia seguinte que passa das 08h ou da meia-noite.** O trecho termina às 08h (1920), nunca além.
4. **Contagens.** `alocados`, a ativação, as faltas, as opcionais, o `foraDaCota` e o `conta` da função sem limite ignoram o dia seguinte.
5. **Unidade só de consulta.** O toque leva ao dia seguinte (`aoIrParaODia` já vem em `soLeitura`, `efetivo-por-dia.tsx:257`).

---

### Task 1: API — o dia seguinte na consulta do dia

**Files:**
- Modify: `apps/api/src/efetivo/efetivo-do-dia.ts`, nas constantes da linha ~73, em `entradasDoDia` e em `montar` (linhas ~279–330).
- Modify: `pacotes/contratos/src/efetivo-do-dia.ts`: `vaiParaODia?: string` ao lado dos dois `vemDoDia` (linhas ~23 e ~110).
- Test: `apps/api/test/efetivo-do-dia.test.ts` e `apps/api/test/trafego-efetivo-do-dia.test.ts`.

**Interfaces:**
- Produces: `AlocacaoNoTrecho.vaiParaODia?: string` ('aaaa-mm-dd', o dia seguinte). O trecho tem `inicio` e `fim` em minutos de 1440 a 1920, e `alocacoes[i].inicio` e `fim` ficam no relógio ('00:00' e '08:00').

- [ ] **Step 1: testes que falham**, em `efetivo-do-dia.test.ts`, num cenário com a guarnição "Florestal" (turno 00:00–00:00 de 24h, o "00h às 24h") e "Sd CARDOSO" escalado no dia D+1 como Motorista:
  - `dia seguinte entra na ponta`: o trecho de CARDOSO no dia D tem `inicio: 1440`, `fim: 1920` e `alocacoes[0].vaiParaODia === D+1`.
  - `turno do dia seguinte que começa às 08h não entra`: na guarnição 08:00–08:00, nada de D+1 aparece no dia D.
  - `turno do dia seguinte das 04h às 12h é cortado às 08h`: `inicio: 1680`, `fim: 1920`.
  - `o mesmo militar hoje e amanhã fica em dois trechos`: SOUZA 00h–24h em D e 00h–24h em D+1 na mesma função dá dois trechos, `[0,1440]` e `[1440,1920]`.
  - `dia seguinte não conta`: `alocados`, `ativada` e `faltas` são iguais com e sem a alocação de D+1, e uma guarnição só com gente de D+1 continua `foraDaCota` quando as escalas dela estão fora da cota.
- [ ] **Step 2:** rode `pnpm --filter api exec vitest run test/efetivo-do-dia.test.ts`. Esperado: os testes novos falham.
- [ ] **Step 3: implemente.**
  - O `where` passa a ser `(a.data = $2 or (ontem, como hoje) or (a.data = $2::date + 1 and t.inicio < time '08:00'))`, numa constante renomeada (`DO_DIA_ONTEM_OU_AMANHA`), só em `entradasDoDia`. A consulta de `semEscala` continua com a antiga.
  - Entram duas colunas: `vai`, que é a data quando `a.data > $2`; e o `fim` do dia seguinte, que é `'08:00'` quando `t.fim <= t.inicio or t.fim > time '08:00'`.
  - Na `Entrada` entra `vaiParaODia`. O `intervalo` do dia seguinte é `{ inicio: 1440 + min(inicio), fim: 1440 + min(fim) }`, e não `intervaloDoTurno`.
  - Em `montar`:
    - `doDia` exclui também `vaiParaODia`;
    - a chave de `naLinha` fica `${vemDoDia ?? ''}|${vaiParaODia ?? ''}|...`;
    - o `foraDaCota` usa as entradas sem o dia seguinte, no lugar de `dela`;
    - `escalasForaDaCota` recebe as entradas sem o dia seguinte;
    - o `AlocacaoNoTrecho` leva `vaiParaODia`.
- [ ] **Step 4:** rode `efetivo-do-dia.test.ts`, `efetivo-do-dia-arvore.test.ts`, `trafego-efetivo-do-dia.test.ts` e `trafego-efetivo-e-permutas.test.ts`. O número de consultas não muda. Se os bytes ou o gabarito mudarem, meça, suba o teto com a margem de sempre e diga no resumo quanto foi.
- [ ] **Step 5: commit** com `6.280: o dia seguinte antes das 08h na consulta do Efetivo do dia, fora das contagens`.

### Task 2: Site — a ponta do dia seguinte

**Files:**
- Modify: `apps/web/src/lib/efetivo.ts`:
  - entram `vaiParaAmanha` e `amanhaDoCartao`;
  - em `madrugadaDoCartao`, o `deHoje` passa a excluir também o dia seguinte.
- Modify: `apps/web/src/componentes/efetivo-por-dia/LinhaDoTempoDaGuarnicao.tsx`:
  - o trecho do dia seguinte usa `ApagadoDeOntem`;
  - o pontilhado às 24h e a faixa vazia na `LinhaDaRegua`;
  - o rótulo do dia seguinte;
  - o `quem` e o `conta` excluem o dia seguinte.
- Copy: a pasta `docs/telas/refatoracao/pedidos/dia-seguinte/` e a linha de 19/12 (item 243) de `docs/decisoes.md`, as duas da branch `docs-manual-visualizacao`.
- Test: `apps/web/src/__testes__/efetivo-dia-seguinte.test.tsx` (novo). Ajuste `efetivo-madrugada.test.tsx` se precisar.

**Interfaces:**
- Consumes: `AlocacaoNoTrecho.vaiParaODia` (Task 1).
- Produces:
  - `vaiParaAmanha(t: TrechoNoEfetivo): string | undefined`;
  - `amanhaDoCartao(g: GuarnicaoNoEfetivo): Amanha | null`, com `type Amanha = { rotulo: string; semNinguem: string; amanhaComeca: number }`. O `amanhaComeca` é 1440, e é onde vai o pontilhado.

- [ ] **Step 1: testes que falham**, com nomes fictícios. Hoje é 19/12, e o dia seguinte é 20.
  - `amanhaDoCartao`:
    - com um trecho de amanhã às 00h, o rótulo é `do dia 20, desde 00h`;
    - com começos às 00h e às 04h, é `do dia 20, desde 00h e 04h`;
    - quando hoje é 31/12, é `do dia 1º, desde 00h`;
    - `semNinguem` é `Ninguém do dia 20 nesta função`;
    - sem ninguém amanhã, a função devolve `null`.
  - A placa de CARDOSO renderiza com `data-ontem`:
    - o nome acessível é `Motorista: Sd CARDOSO, do dia 20, desde 00h`;
    - o `title` é `Sd CARDOSO, do dia 20, desde 00h. Toque para ver aquele dia.`;
    - o clique chama `aoIrParaODia('2026-12-20')`, inclusive com `soLeitura`.
  - A placa não é pegável e não é alvo: não há `data-pegavel` nem `AlvoDaVaga` nela.
  - Função com ninguém amanhã num cartão que tem amanhã: aparece `[data-ninguem-de-amanha]` com o `title` `Ninguém do dia 20 nesta função`, da posição de 1440 até o fim da janela. A linha que só tem vagas opcionais não ganha a faixa.
  - O pontilhado `[data-comeca-amanha]` fica em `posicao(janela, 1440)`.
  - O rótulo acima das funções tem `o serviço de hoje` à esquerda e `do dia 20, desde 00h` à direita.
  - O `conta` da função sem limite não conta CARDOSO.
- [ ] **Step 2:** rode `pnpm --filter web exec vitest run src/__testes__/efetivo-dia-seguinte.test.tsx`. Esperado: os testes falham.
- [ ] **Step 3: implemente fiel ao mockup.**
  - O rótulo, o pontilhado e a faixa vazia são o espelho do `RotuloDaMadrugada`, do `data-comeca-hoje` e do `data-ninguem-de-ontem`, com as classes `hachura-ontem-vazia`, `border-dotted border-encaixe` e `text-ontem`.
  - Com ontem e amanhã no mesmo cartão (raro), o rótulo vem numa linha só, com três colunas: ontem, hoje e amanhã.
  - A faixa vazia vai de `max(1440, maior fim de hoje na linha)` até `janela.fim`, quando `janela.fim > esse ponto`.
  - No celular, o rótulo quebra em duas linhas, como o de ontem (mockup, seção "No celular").
  - A ponta conta as suas 8 horas na proporção, como os outros trechos (item 242).
- [ ] **Step 4:** rode `efetivo-dia-seguinte`, `efetivo-madrugada`, `efetivo-por-dia`, `efetivo-vaga-opcional` e `efetivo-por-dia-arrastar`, e depois a suíte do site.
- [ ] **Step 5: commit** com `6.280: a ponta do dia seguinte no Efetivo do dia (mockup do item 243)`.

### Task 3: verificação e documentação

- [ ] `pnpm test && pnpm typecheck && pnpm build:vercel`, mais todos os `apps/api/test/migracao-*` e `trafego-*`.
- [ ] Docs:
  - a regra do Efetivo do dia que fala de quem vem de ontem (6.106 e 6.133, em `docs/negocio/regras/`) ganha a frase do dia seguinte, com os 5 provisórios;
  - entre a linha de `docs/decisoes.md` do item 243, copiada da branch da DESIGN se ainda não estiver na main.
- [ ] Push e resumo nas 8 partes, com os desvios do mockup.
