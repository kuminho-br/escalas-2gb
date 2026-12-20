# 6.281 — Efetivo do dia: os painéis que se ajustam à largura e a placa que não esconde nada (item 242)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (com frontend-design:frontend-design nas telas) para implementar este plano tarefa por tarefa. Os passos usam caixas (`- [ ]`). Sonnet high executa e Opus medium revisa, com o model explícito.

**Goal:** Os painéis das guarnições do Efetivo do dia ficam lado a lado, quantos couberem. O painel que tem uma faixa de horário curta demais cresce para mais colunas e, se nem a largura toda bastar, rola de lado. A placa de alocação não esconde mais nenhuma informação, e o nome da função quebra em vez de ser cortado.

**Architecture:** Só o site. Uma função pura calcula, para a largura medida da grade de cartões, quantas colunas a grade tem e quantas colunas cada painel ocupa (`grid-column: span N`, com `grid-auto-flow: row dense`), e diz quais painéis rolam de lado. A rota mede a grade com um `ResizeObserver`. A `Placa` perde o modo que escondia a etiqueta, o "Saiu" e o acúmulo.

**Tech Stack:** React + Tailwind (apps/web), Vitest + Testing Library.

**Spec:** a decisão do usuário de 19/12 no item 242 do Pool da validação e a prancha da DESIGN aprovada por ele em 19/12, parte "Várias guarnições". Hoje a prancha está em `origin/docs-manual-visualizacao:docs/telas/refatoracao/dia-seguinte/index.html` (com `dia-seguinte.js` e `dia-seguinte.css`), commit 3d5e726. Na main ainda existe a versão anterior, em `docs/telas/refatoracao/pedidos/dia-seguinte/`, trazida pela 6.280. Leia a nova com `git show origin/docs-manual-visualizacao:docs/telas/refatoracao/dia-seguinte/dia-seguinte.js`: a função `precisa()` e a `vp()` (linhas 234 a 256) são o algoritmo que este plano porta.

## Decisões do usuário (19/12/2026)

Do item 242 e da prancha aprovada, com a linha 139 do `docs/decisoes.md` da branch da DESIGN:

- A placa de alocação tem um padrão fixo:
  - à esquerda, a faixa na cor do serviço;
  - na 1ª linha, o posto ou a graduação e, à direita na mesma linha, a etiqueta do serviço (nome e cor);
  - na 2ª linha, o nome em maiúsculas e negrito;
  - na 3ª linha, a matrícula.
  - A permuta (⇄ "Saiu" e o nome riscado) e o acúmulo continuam como estão.
- Nenhuma informação da placa desaparece, em largura nenhuma.
- Os painéis das guarnições são responsivos: cabem quantos couberem por linha.
  - A coluna mínima é de 420 px, o que dá três painéis em 1440 px e quatro em 1920 px.
  - A placa mínima tem 118 px, e a apagada, 80 px.
  - O painel ocupa o menor número de colunas em que todas as placas cabem, e os outros painéis preenchem os buracos da linha.
  - Se nem a largura toda basta, o painel rola de lado.
  - No celular, uma coluna.
- Na linha do tempo, a proporção das horas continua.
- O nome da função quebra em mais de uma linha, em vez de ser cortado.

## Como está hoje (origin/main 36471e1)

- `apps/web/src/routes/_app/efetivo-por-dia.tsx:251`: `<div data-cards-do-efetivo className="grid grid-cols-1 items-start gap-3 lg:grid-cols-2">`. São sempre 1 ou 2 colunas.
- `apps/web/src/componentes/Placa.tsx`: a prop `servicoSoSeAmplo` liga o `@container` e esconde abaixo de 14 rem o selo do serviço (linha 128), a palavra "Saiu" (98) e o selo do acúmulo (113).
- `apps/web/src/componentes/efetivo-por-dia/LinhaDoTempoDaGuarnicao.tsx`:
  - o `TrechoOcupado` (por volta da linha 207) é o único que passa `servicoSoSeAmplo`;
  - o nome da função tem `truncate` (por volta da linha 305);
  - a linha é `sm:grid-cols-[6rem_1fr]`: abaixo de 640 px de tela, a função vai em cima da barra.
- `CardDoEfetivo.tsx` desenha o cabeçalho e, abaixo dele, a `LinhaDoTempoDaGuarnicao`.

## Global Constraints

- Medidas, num lugar só (`apps/web/src/lib/paineis-do-efetivo.ts`):
  - `COLUNA_MIN = 420`, `PLACA_MIN = 118`, `APAGADA_MIN = 80`, `VAGA_MIN = 56`, `VAO = 16`;
  - `ROTULO = 108` (os 6 rem da função mais 12 px de `gap-x-3`);
  - `MOLDURA_DO_CARTAO = 30` (os acolchoamentos e a borda do cartão);
  - `TELA_ESTREITA = 640` (o `sm` do Tailwind).
  - Todos esses valores vêm da prancha.
- A grade de cartões usa `gap-4` (16 px), como a prancha. Hoje usa `gap-3`.
- Sem migração, sem API, sem mudança de contrato.
- Nomes fictícios nos testes.
- A placa apagada (`ApagadoDeOntem`) não segue o padrão fixo da placa: ela não tem etiqueta nem cor (prancha, regra "Com o item 242").
- Escalante nunca bloqueado: nada desta entrega tira um botão ou uma ação.

## Review Focus

1. Uma janela de 08h a 08h com uma faixa de 1 hora (60 min): o painel precisa de 118 × 1440 / 60 + 138 = 2970 px. Ele ocupa todas as colunas e rola de lado, sem estourar a página (a página nunca rola na horizontal).
2. A largura ainda não medida (primeiro desenho, jsdom sem layout): a grade cai no que é hoje (`grid-cols-1 lg:grid-cols-2`) e nada fica com largura 0.
3. A tela estreita (< 640 px): uma coluna, a função em cima, e o `ROTULO` fora da conta. O painel que não cabe rola dentro do cartão.
4. A placa estreita com permuta, acúmulo e etiqueta longa ("Incendio Florestal (Bioma)"): tudo aparece, e a etiqueta quebra dentro do selo em vez de sumir.
5. O nome da função longo ("Motorista da viatura de resgate") quebra em duas linhas, sem "…".

---

### Task 1: a arrumação dos painéis (função pura)

**Files:**
- Create: `apps/web/src/lib/paineis-do-efetivo.ts`
- Test: `apps/web/src/__testes__/paineis-do-efetivo.test.ts`

**Interfaces:**
- Consumes: `GuarnicaoNoEfetivo` e `TrechoNoEfetivo` de `contratos`; `Janela` de `@/lib/efetivo`; `vemDeOntem(t)` e `vaiParaAmanha(t)`, os mesmos que a linha do tempo usa para saber se o trecho é da placa apagada (confira onde ficam em `lib/efetivo.ts`).
- Produces:
  - `export function larguraQuePrecisa(g: GuarnicaoNoEfetivo, janela: Janela, estreita: boolean): number`
  - `export function colunasDaGrade(largura: number, estreita: boolean): number`
  - `export type ArrumacaoDoPainel = { span: number; rola: boolean; precisa: number }`
  - `export function arrumarPaineis(gs: GuarnicaoNoEfetivo[], janela: Janela | null, largura: number | null, estreita: boolean): { colunas: number; paineis: Map<string, ArrumacaoDoPainel> } | null`. Devolve null quando `largura` ou `janela` é null. A chave é `guarnicaoId`.

- [ ] **Step 1: Write the failing tests** (`paineis-do-efetivo.test.ts`)

```ts
const J = { inicio: 0, fim: 1920 }; // 00h às 08h do dia seguinte
// guarnição fictícia com uma função e os trechos dados (helper do teste: g(trechos))
it('colunasDaGrade: 1408 px dá 3 colunas; 1888 dá 4; 900 dá 2; 600 na tela estreita dá 1', () => {
  expect(colunasDaGrade(1408, false)).toBe(3);
  expect(colunasDaGrade(1888, false)).toBe(4);
  expect(colunasDaGrade(900, false)).toBe(2);
  expect(colunasDaGrade(600, true)).toBe(1);
  expect(colunasDaGrade(300, false)).toBe(1);
});
it('larguraQuePrecisa: a placa de 118 px no trecho mais curto, em proporção à janela, mais o rótulo e a moldura', () => {
  // ocupado de 1440 a 1680 (04h–08h): 118 * 1920 / 240 = 944; + 108 + 30
  expect(larguraQuePrecisa(g([ocupado(1440, 1680)]), J, false)).toBe(1082);
  expect(larguraQuePrecisa(g([ocupado(1440, 1680)]), J, true)).toBe(974);
  // a placa apagada usa 80 px e a vaga 56 px
  expect(larguraQuePrecisa(g([apagadoDeAmanha(1440, 1920)]), J, false)).toBe(Math.ceil(80 * 1920 / 480 + 138));
  expect(larguraQuePrecisa(g([vaga(0, 480)]), J, false)).toBe(Math.ceil(56 * 1920 / 480 + 138));
});
it('arrumarPaineis: o menor span em que cabe; rola só quando nem todas as colunas bastam', () => {
  const curto = g([ocupado(1440, 1680)], 'curto'), largo = g([ocupado(480, 1920)], 'largo');
  const a = arrumarPaineis([largo, curto], J, 1408, false)!;
  expect(a.colunas).toBe(3);
  expect(a.paineis.get('largo')).toEqual({ span: 1, rola: false, precisa: expect.any(Number) });
  expect(a.paineis.get('curto')).toMatchObject({ span: 3, rola: false });
  const b = arrumarPaineis([curto], J, 900, false)!;
  expect(b.paineis.get('curto')).toMatchObject({ span: 2, rola: true, precisa: 1082 });
});
it('arrumarPaineis: sem largura ou sem janela devolve null', () => {
  expect(arrumarPaineis([], J, null, false)).toBeNull();
  expect(arrumarPaineis([], null, 1408, false)).toBeNull();
});
```

- [ ] **Step 2:** `pnpm --filter web exec vitest run src/__testes__/paineis-do-efetivo.test.ts`. Esperado: FAIL (o módulo não existe).
- [ ] **Step 3: Implementar**, portando a `precisa()` e a `vp()` da prancha.
  - `larguraQuePrecisa`: o máximo, sobre todos os trechos de todas as linhas de todas as funções, de `min × (janela.fim − janela.inicio) / max(t.fim − t.inicio, 1)`. O `min` é `VAGA_MIN` para a vaga (sem ocupante, opcional ou não; a linha fina `opcional === 'linha'` não entra), `APAGADA_MIN` para quem vem de ontem ou vai para amanhã, e `PLACA_MIN` para o resto. Ao máximo somam-se `ROTULO` (fora na tela estreita) e `MOLDURA_DO_CARTAO`, e o total é arredondado para cima.
  - `colunasDaGrade`: 1 na tela estreita; senão `max(1, floor((largura + VAO) / (COLUNA_MIN + VAO)))`.
  - `arrumarPaineis`: `colW = (largura − (colunas − 1) × VAO) / colunas`; `span = min(colunas, max(1, ceil((precisa + VAO) / (colW + VAO))))`; `rola = precisa > span × colW + (span − 1) × VAO`. A largura aqui é a da própria grade de cartões, que já não inclui o menu nem o acolchoamento da página. Por isso não há o `2 × PAD` da prancha (desvio 1).
- [ ] **Step 4:** rode o mesmo comando. Esperado: PASS.
- [ ] **Step 5: Commit** `6.281: a arrumação dos painéis do Efetivo do dia (função pura)`.

### Task 2: a grade de cartões mede a largura e arruma os painéis

**Files:**
- Create: `apps/web/src/lib/use-largura.ts`, com `export function useLarguraDe<T extends HTMLElement>(): [RefCallback<T>, number | null]`. Um `ResizeObserver` no elemento devolve `contentRect.width`. Sem `ResizeObserver` (jsdom), devolve null. Desliga ao desmontar.
- Modify: `apps/web/src/routes/_app/efetivo-por-dia.tsx` (a grade da linha 251)
- Modify: `apps/web/src/componentes/efetivo-por-dia/CardDoEfetivo.tsx` (a prop `arrumacao?: ArrumacaoDoPainel`)
- Test: `apps/web/src/__testes__/efetivo-paineis-responsivos.test.tsx` (novo)

**Interfaces:**
- Consumes: `arrumarPaineis` e `ArrumacaoDoPainel` (Task 1); `useLarguraDe`.
- Produces: o `CardDoEfetivo` aceita `arrumacao?: ArrumacaoDoPainel`.

- [ ] **Step 1: Write the failing tests.** Mocke `@/lib/use-largura` para devolver uma largura fixa (`vi.mock`) e `matchMedia('(min-width: 640px)')`. Monte a rota como os testes de `efetivo-por-dia-arrastar.test.tsx` já montam.
  - `'com 1408 px, a grade tem 3 colunas e o fluxo dense'`: `[data-cards-do-efetivo]` tem `style.gridTemplateColumns === 'repeat(3, minmax(0, 1fr))'` e `style.gridAutoFlow === 'row dense'`.
  - `'o painel com faixa curta ocupa mais colunas'`: o `article` da guarnição com o trecho de 04h às 08h tem `style.gridColumn === 'span 3'`. O outro não tem `gridColumn` ou tem `'span 1'`.
  - `'com 900 px, o painel que não cabe rola de lado'`: dentro dele existe `[data-rola-de-lado]` com a classe `overflow-x-auto`, e o filho tem `style.minWidth === '1082px'`. O cabeçalho do cartão fica fora da área que rola.
  - `'sem largura medida, fica como hoje'`: com o mock devolvendo null, a grade tem as classes `grid-cols-1` e `lg:grid-cols-2` e nenhum `gridColumn`.
  - `'na tela estreita, uma coluna'`: com `matchMedia` falso e 600 px, `repeat(1, minmax(0, 1fr))`.
- [ ] **Step 2:** rode o arquivo. Esperado: FAIL.
- [ ] **Step 3: Implementar.**
  - Na rota: `const [refDaGrade, largura] = useLarguraDe<HTMLDivElement>()`. `estreita` vem de `matchMedia('(min-width: 640px)')`, com escuta. `const arrumacao = arrumarPaineis(visiveis, janela, largura, estreita)`, sendo `visiveis` as guarnições sem `foraDaCota`.
  - Com `arrumacao`: `className="grid items-start gap-4"` e `style={{ gridTemplateColumns: \`repeat(${arrumacao.colunas}, minmax(0, 1fr))\`, gridAutoFlow: 'row dense' }}`. Sem ela: `grid grid-cols-1 items-start gap-4 lg:grid-cols-2`.
  - Passe `arrumacao={arrumacao?.paineis.get(g.guarnicaoId)}` a cada `CardDoEfetivo`.
  - No `CardDoEfetivo`:
    - o elemento de fora recebe `style={{ gridColumn: a && a.span > 1 ? \`span ${a.span}\` : undefined }}`;
    - com `a?.rola`, a `LinhaDoTempoDaGuarnicao` vai dentro de `<div data-rola-de-lado className="overflow-x-auto"><div style={{ minWidth: a.precisa }}>…</div></div>`;
    - o cabeçalho, com os botões da meta, fica fora da área que rola;
    - o cartão mantém `min-w-0`, para nunca empurrar a página.
- [ ] **Step 4:** rode o arquivo e os testes do Efetivo por dia que já existem (`efetivo-por-dia-*`, `efetivo-dia-seguinte`, `efetivo-madrugada`). Esperado: PASS.
- [ ] **Step 5: Commit** `6.281: os painéis do Efetivo do dia se ajustam à largura`.

### Task 3: a placa não esconde nada e a função quebra

**Files:**
- Modify: `apps/web/src/componentes/Placa.tsx`. Sai a prop `servicoSoSeAmplo` e as três classes `hidden @min-[14rem]:…` (as linhas 76, 98, 113 e 128). O selo do serviço, o "Saiu" e o selo do acúmulo ficam sempre visíveis. O selo continua `ml-auto` na linha da patente e desce uma linha só quando não cabe (6.112). Ele não some, e o texto quebra dentro dele (`break-words`, que já existe).
- Modify: `apps/web/src/componentes/efetivo-por-dia/LinhaDoTempoDaGuarnicao.tsx`:
  - tirar `servicoSoSeAmplo` do `TrechoOcupado`;
  - no nome da função, trocar `block truncate` por `block break-words [overflow-wrap:anywhere]`;
  - nas palavras "vaga", "Vaga opcional" e "solte aqui para pôr mais um", trocar o `truncate` por quebra (`break-words`), conforme a prancha, que também mostra a faixa do horário embaixo da vaga;
  - atualizar o comentário da linha 68 (o trecho mede a própria largura: isso deixa de valer para a etiqueta).
- Modify: os testes que conferem o esconder:
  - `apps/web/src/__testes__/placa-indicadores.test.tsx`, o teste "na placa estreita (servicoSoSeAmplo) os dois selos só aparecem a partir de 14 rem";
  - `alocados-sem-funcao-permuta.test.tsx:57`;
  - qualquer outro encontrado com `git grep servicoSoSeAmplo -- apps/web/src`.

- [ ] **Step 1: Write the failing tests.**
  - Em `placa-indicadores.test.tsx`, troque o teste de 14 rem por `'nenhum selo se esconde: serviço, acúmulo e "Saiu" aparecem sem classe hidden'`. Renderize a placa com serviço JES, `acumulaCom="Chefe ABT"` e `permuta={{ deixou: 'SD LIMA' }}`, e confira que `[data-selo-servico]`, `[data-selo-acumulo]` e o texto "Saiu" não têm ancestral com a classe `hidden`.
  - Em `efetivo-paineis-responsivos.test.tsx`: `'o nome da função quebra, sem truncate'` (`[data-funcao]` sem a classe `truncate`, com `break-words`) e `'a placa do trecho mostra a etiqueta do serviço'` (o trecho ocupado tem `[data-selo-servico]` com o nome do serviço).
- [ ] **Step 2:** rode os dois arquivos. Esperado: FAIL.
- [ ] **Step 3: Implementar** o que os Files acima descrevem.
- [ ] **Step 4:** rode `pnpm --filter web test` (a suíte do site). Esperado: PASS. Ajuste os testes antigos que conferiam o esconder, e só esses.
- [ ] **Step 5: Commit** `6.281: a placa não esconde nada e o nome da função quebra`.

### Task 4: documentos e verificação

**Files:**
- Modify: `docs/decisoes.md`. Uma linha no fim da tabela, em 3 colunas:
  `| 20/12/2026 | Efetivo do dia, item 242 (decisão do usuário de 19/12, prancha da DESIGN aprovada): os painéis das guarnições ficam lado a lado, quantos couberem (coluna mínima de 420 px), o painel com uma faixa curta ocupa o menor número de colunas em que as placas cabem (placa mínima de 118 px, apagada de 80 px) e rola de lado quando nem a largura toda basta; a placa de alocação não esconde mais a etiqueta do serviço, o "Saiu" nem o acúmulo em largura nenhuma; o nome da função quebra em vez de ser cortado (6.281). | [Plano](superpowers/plans/2026-12-20-fase6-281-paineis-que-se-ajustam.md) |`
  A linha 139 da branch da DESIGN, que registra a aprovação da prancha, entra quando essa branch for mesclada. Não a copie.
- Create: `docs/superpowers/plans/2026-12-20-fase6-281-paineis-que-se-ajustam.md` (este plano). Ponha a linha dele em `docs/superpowers/plans/LEIAME.md`, se a tabela de lá já listar os planos de dezembro.

- [ ] **Step 1:** `pnpm test && pnpm typecheck && pnpm build:vercel`. Esperado: saída 0. A API não muda, mas a suíte roda inteira.
- [ ] **Step 2:** confira à vista, com o site local e dados fictícios (memória "site local para fotografar telas"), em 1440 px, 1920 px, 1024 px e 390 px:
  - quantos painéis por linha;
  - o painel do PE-Seguro ou do Bioma, com faixas de 8 horas, ocupando mais colunas;
  - a rolagem lateral;
  - a etiqueta presente nas placas estreitas.
  Se não der para subir o site, diga no resumo, e a conferência visual fica com a VALIDAÇÃO.
- [ ] **Step 3: Commit** `6.281: documentos`, push e resumo nas 8 partes para a PLANEJAMENTO.

## Desvios em relação à prancha (registrar no resumo)

1. **A largura medida.** Na prancha, a largura é a da tela menos 2 × 16 px. Aqui é a largura real da grade de cartões, que já desconta o menu e o acolchoamento da página. Assim a conta não depende da largura do menu.
2. **A tela estreita.** A prancha a define como a largura < 640 px da própria moldura. Aqui é o `sm` da janela (`matchMedia('(min-width: 640px)')`), o mesmo ponto em que a função passa para cima da barra. Isso mantém a conta e o desenho no mesmo critério.
3. **Os tamanhos de texto** seguem os do site (`text-apoio`, `text-corpo`). Não passam a 12 e 15 px.

## O que fica para quem constrói

- Onde ficam `vemDeOntem` e `vaiParaAmanha`, se não estiverem exportados de `lib/efetivo.ts`: exporte-os de lá, sem duplicar a regra.
- O nome exato das classes da área que rola, que segue `lib/tabela-com-rolagem.ts` se lá houver um padrão de rolagem com sombra nas pontas.
- Os blocos das unidades de baixo (`BlocosDasSubordinadas`) não usam o `CardDoEfetivo` com a mesma grade. Confira e, se usarem, aplique a mesma arrumação, com a largura do bloco.
