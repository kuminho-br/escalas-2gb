# 6.287 — Efetivo do dia: as placas que não quebram, os atalhos do dia e o alto da tela mais enxuto

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (as telas também com frontend-design:frontend-design) to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** fazer quatro ajustes no Efetivo do dia (itens 245 a 248 do Pool da validação, decisões do usuário de 20/12/2026):
- a placa de outro dia tem no máximo uma linha a mais que a placa do dia;
- a placa do dia alarga para o nome de guerra e a etiqueta não quebrarem;
- as setas trocam o dia e o Espaço abre o calendário;
- o alto da tela fica enxuto, com o dia da semana no seletor, a meta num botão e as cotas com acabamento novo.

**Architecture:** só o site, sem API, sem contrato e sem migração.
- Os itens 245 e 247 mudam a conta de largura da 6.281 (`lib/paineis-do-efetivo.ts`). A largura mínima de cada placa deixa de ser fixa (118 e 80 px) e passa a ser medida pelo texto que a placa mostra. Quem mede é um medidor de texto injetável (`lib/medida-do-texto.ts`), com canvas no navegador e estimativa no jsdom. Quando a placa mais larga não cabe, vale a regra da 6.281: o painel ganha colunas e, se passar da tela, rola de lado.
- O item 246 é um hook de teclado (`lib/atalhos-do-dia.ts`) ligado na rota.
- O item 248 reescreve o alto da rota: seletor próprio, botão "Meta do dia" com painel e cotas com o acabamento novo.

**Tech Stack:** React 19, TanStack Router e Query, Tailwind v4 (tokens do projeto), Vitest com Testing Library (jsdom).

**Spec:** os itens 245, 246, 247 e 248 do Pool da validação (artefato e9316e2c…, banco `itens/245` a `itens/248`; as fotos têm dados reais e não entram em lugar nenhum). Também a 6.281 (`docs/superpowers/plans/2026-12-20-fase6-281-paineis-que-se-ajustam.md`) e a 6.280 (a ponta do dia seguinte).

## Global Constraints

- Só o site (`apps/web`). Sem migração, sem rota nova, sem mudança de contrato.
- Nenhuma informação da placa some, em largura nenhuma: vale a regra da 6.281, em que o painel cresce e rola de lado.
- Nomes fictícios em todo teste e exemplo, como SOUZA, JULIO CEZAR (JULIO) e CLAYTON (VAGNER CLAYTON). A matrícula de teste não usa o formato 990xxx-x.
- Textos exatos:
  - "Dia anterior (←)", "Dia seguinte (→)" e "Abrir o calendário (Espaço)" (dica e nome acessível);
  - "Meta do dia";
  - "{N guarnições}, {M ativadas}" (a frase de hoje, `plural`);
  - "Meta alterada neste dia" e "Voltar ao padrão".
- O seletor mostra a data no formato `26/01/2027 (terça-feira)`, com `diaDaSemanaPorExtenso` de `lib/meses.ts`.
- As cores das cotas continuam vindo do cadastro (`estiloDaCor`). A tela não redesenha a cor do serviço.
- Uma linha em `docs/decisoes.md`, com data de 21/12/2026, para os itens 245 a 248, apontando para este plano.

## Review Focus

1. **Placa do dia com permuta e etiqueta longa** (ex.: "Defensoria", "Incendio Florestal (Bioma)"). A 1ª linha (posto e selo) e a linha "⇄ Saiu" não quebram: a largura medida tem de incluir o selo com o quadradinho, as bordas e os espaços. O teste está na Tarefa 1.
2. **Nome de uma palavra só, mais largo que qualquer limite**, na placa apagada. A largura passa a ser a da palavra, porque nenhuma letra some. O teste está na Tarefa 1.
3. **Foco dentro da área que rola de lado** (`[data-rola-de-lado]`), num botão de menu aberto ou numa aba. As setas são dessa área e não trocam o dia. O teste está na Tarefa 2.
4. **Espaço com o foco num botão** (Gerar PDF, Meta do dia, uma placa pegável). O Espaço aciona o botão, como sempre, e não abre o calendário. O teste está na Tarefa 2.
5. **Cota acima da cota** (o anel `ring-pendencia` de hoje) e **cota de cor clara** (ciano, amarelo). As duas continuam legíveis e com o anel no acabamento novo. O teste está na Tarefa 4.

---

### Task 1: a largura da placa pelo texto (itens 247 e 245)

**Files:**
- Create: `apps/web/src/lib/medida-do-texto.ts`
- Modify: `apps/web/src/lib/paineis-do-efetivo.ts` (`larguraMinima`, `larguraQuePrecisa` e `arrumarPaineis`, que recebe o medidor)
- Modify: `apps/web/src/routes/_app/efetivo-por-dia.tsx` (passa o medidor a `arrumarPaineis`)
- Modify: `apps/web/src/componentes/efetivo-por-dia/ApagadoDeOntem.tsx` (`nome` sem forçar quebra além do necessário; nada muda no desenho)
- Test: `apps/web/src/__testes__/paineis-do-efetivo.test.tsx` (ajustar) e `apps/web/src/__testes__/medida-do-texto.test.ts` (novo)

**Interfaces:**
- Produces:
  - `type Medidor = (texto: string, estilo: 'patente' | 'nome' | 'selo') => number`, a largura em px;
  - `medidorDoNavegador(): Medidor`, com canvas 2d e `measureText`, usando a fonte computada de um elemento de amostra (`font-cond text-corpo font-semibold` para o nome, `text-apoio font-medium` para a patente e o selo); sem canvas, cai em `medidorEstimado`;
  - `medidorEstimado: Medidor`, com 0,6 × o tamanho da fonte × número de letras, que é o que o jsdom usa;
  - `larguraDaPlacaDoDia(o: OcupanteNoTrecho, medir: Medidor): number`;
  - `larguraDaApagada(o, linhasDoNome: number, medir: Medidor): number`;
  - `arrumarPaineis(gs, janela, largura, estreita, medir = medidorEstimado)`, com o mesmo retorno.

- [ ] **Step 1: Write the failing test** (`medida-do-texto.test.ts` e `paineis-do-efetivo.test.tsx`, com `medir = (t) => t.length * 8`):
  - `larguraDaPlacaDoDia` de SOUZA, posto "1º Sgt", serviço "Saldo", é o maior entre `8*len('SOUZA')` e `8*len('1º Sgt') + 6 + seloDe('Saldo')`, mais `PADS_DA_PLACA`. `seloDe(s) = 8*len(s) + 7 + 4 + 12 + 2`, e `PADS_DA_PLACA = 15 + 4 + 2 + 4` (o `pl` da faixa, o `pr-1`, a borda e o `mr-1` do selo). Escreva essas constantes nomeadas no arquivo.
  - Com permuta, conta também a linha de quem saiu: selo "Saiu" (`8*4 + 12 + 4 + 12`), 8 px de espaço e o nome riscado.
  - A placa do dia nunca fica abaixo de `PLACA_MIN` (118), nem com nome curto.
  - `larguraDaApagada` de JULIO CEZAR (JULIO) com `linhasDoNome = 2` dá a menor largura em que a quebra gulosa por palavras ocupa no máximo 2 linhas. Com `linhasDoNome = 3`, dá uma largura menor ou igual. Nunca fica abaixo de `APAGADA_MIN` (80).
  - Com uma palavra só mais larga que tudo, a largura é a da palavra mais `PADS_DA_APAGADA` (`8 + 11`).
  - `larguraQuePrecisa`:
    - a apagada usa, para o painel inteiro, a maior `larguraDaApagada` entre as apagadas dele (uma largura só, para alinhar);
    - `linhasDoNome` vale 3 quando alguma placa do dia da mesma função tem permuta, e 2 quando nenhuma tem (o limite segue a placa do dia mais alta da linha);
    - vale nas duas pontas, a de ontem e a do dia seguinte.
  - Os casos antigos da 6.281 continuam: a vaga com 56 px e a linha opcional, que não conta.

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter web exec vitest run src/__testes__/medida-do-texto.test.ts src/__testes__/paineis-do-efetivo.test.tsx`
Expected: FAIL, porque `larguraDaPlacaDoDia` não existe.

- [ ] **Step 3: Implement** em `medida-do-texto.ts` e `paineis-do-efetivo.ts`.
  - A largura da apagada sai de uma busca binária de px inteiros entre `APAGADA_MIN − PADS` e a largura do nome inteiro, com a quebra gulosa por espaço.
  - Na rota, `const medir = useMemo(medidorDoNavegador, [])` vai para `arrumarPaineis`.
  - O resto da 6.281 não muda: colunas, `span`, `rola` e `minWidth: precisa` na área que rola.

- [ ] **Step 4: Run test to verify it passes**

Run: o mesmo comando do Step 2. Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/lib/medida-do-texto.ts apps/web/src/lib/paineis-do-efetivo.ts apps/web/src/routes/_app/efetivo-por-dia.tsx apps/web/src/__testes__/medida-do-texto.test.ts apps/web/src/__testes__/paineis-do-efetivo.test.tsx
git commit -m "6.287: a placa do dia e a apagada medem o próprio texto (itens 247 e 245)"
```

### Task 2: os atalhos do dia (item 246)

**Files:**
- Create: `apps/web/src/lib/atalhos-do-dia.ts`
- Modify: `apps/web/src/routes/_app/efetivo-por-dia.tsx`. O componente `AtalhosDoDia` vai dentro do corpo, que fica dentro do `<DarFuncao>` quando há, e lê `useDarFuncao().pego`, que fora do provedor é `null`.
- Test: `apps/web/src/__testes__/efetivo-atalhos-do-dia.test.tsx` (novo)

**Interfaces:**
- Produces: `useAtalhosDoDia({ anterior, seguinte, abrirCalendario, desligado }: { anterior(): void; seguinte(): void; abrirCalendario(): void; desligado: boolean })`.
- O hook põe um `keydown` no `window`, que é tirado ao desmontar.
- Ele ignora o evento:
  - com `e.repeat`, e com Ctrl, Alt, Meta ou Shift;
  - com `desligado`, que é o caso de quem tem uma placa pega;
  - quando o alvo é `input`, `textarea`, `select` ou `[contenteditable]`;
  - com alguma janela aberta, ou seja, algum `[role=dialog]` ou `[aria-modal=true]` no documento;
  - para as setas, quando o alvo está dentro de `[data-rola-de-lado]`, `[role=menu]`, `[role=listbox]`, `[role=tablist]` ou `[role=radiogroup]`;
  - para o Espaço, quando o alvo é um `button`, `a[href]` ou `[role=button]`, ou qualquer elemento focável que não seja o `body` ou a área principal.
- Fora disso, ← chama `anterior`, → chama `seguinte` e Espaço chama `abrirCalendario`. Todos com `preventDefault`.

- [ ] **Step 1: Write the failing test**, montando a rota como os testes do Efetivo já montam:
  - ← muda o `search` para o dia anterior e → para o seguinte;
  - segurar a tecla (`repeat: true`) não muda nada;
  - Espaço com o foco no `body` foca o seletor do dia e chama `showPicker` (espião em `HTMLInputElement.prototype.showPicker`);
  - Espaço com o foco no botão "Meta do dia" não abre o calendário;
  - nada acontece com o foco num `input`, com a janela "Voltar ao padrão" aberta, com uma placa pega ou com o foco dentro de `[data-rola-de-lado]`;
  - os botões têm `title` e nome acessível "Dia anterior (←)" e "Dia seguinte (→)", e o seletor tem "Abrir o calendário (Espaço)".

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter web exec vitest run src/__testes__/efetivo-atalhos-do-dia.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implement** o hook e a ligação na rota.
  - `abrirCalendario` foca o seletor do dia (Tarefa 3) e chama `showPicker?.()` dentro de `try`. O navegador que não deixa abrir só foca o campo.

- [ ] **Step 4: Run test to verify it passes.** Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/lib/atalhos-do-dia.ts apps/web/src/routes/_app/efetivo-por-dia.tsx apps/web/src/__testes__/efetivo-atalhos-do-dia.test.tsx
git commit -m "6.287: as setas trocam o dia e o Espaço abre o calendário (item 246)"
```

### Task 3: o seletor do dia com o dia da semana e o botão "Meta do dia" (item 248)

**Files:**
- Create: `apps/web/src/componentes/efetivo-por-dia/SeletorDoDia.tsx`
- Create: `apps/web/src/componentes/efetivo-por-dia/MetaDoDia.tsx`
- Modify: `apps/web/src/routes/_app/efetivo-por-dia.tsx` (troca o bloco das linhas ~209-246: o rótulo "Dia", o `<p>` do dia da semana e a linha da meta)
- Test: `apps/web/src/__testes__/efetivo-alto-da-tela.test.tsx` (novo) e os testes do Efetivo que procuram `Label "Dia"` ou o texto "Meta do dia: …" na tela (ajustar)

**Interfaces:**
- `SeletorDoDia({ data, aoMudar, campoRef })`:
  - um botão visível, com o texto `dd/mm/aaaa (dia-da-semana)`, ícone de calendário e a altura de controle;
  - por baixo, um `<input type="date" id="ed-data">` sem aparência própria (`sr-only`), preso ao botão;
  - clicar no botão chama `showPicker()`; mudar o input chama `aoMudar`;
  - `campoRef` expõe o input para os atalhos.
- `MetaDoDia({ meta, soConsulta, salvando, aoVoltarAoPadrao })`:
  - o botão "Meta do dia", com uma marca discreta (ponto na cor `pendencia`) quando `meta.origem === 'dia'`;
  - ao clicar, abre um painel preso ao botão, com:
    - a frase "{N guarnições}, {M ativadas}" (ou "nenhuma guarnição");
    - "Meta alterada neste dia", quando a meta foi alterada;
    - o botão "Voltar ao padrão", só para quem pode, e ligado só quando a meta foi alterada, como hoje.
  - O painel fecha com Esc, com clique fora e ao trocar de dia.
  - Faça o painel com `radix-ui` Popover, que o projeto já importa do pacote `radix-ui` como no `dialog.tsx`. Se o Popover não estiver no pacote instalado, use um `div` posicionado com fechar por Esc e clique fora, sem dependência nova.

- [ ] **Step 1: Write the failing test**:
  - o alto mostra `[‹] [26/01/2027 (terça-feira)] [›] [Meta do dia]`, nesta ordem, e não mostra o rótulo "Dia";
  - a frase da meta não aparece até o clique; depois do clique aparece "7 guarnições, 5 ativadas" (dados fictícios);
  - "Voltar ao padrão" abre a mesma confirmação de antes (`ConfirmarVoltarAoPadrao`);
  - Esc fecha o painel;
  - com a meta alterada, o botão tem a marca, e o nome acessível passa a ser "Meta do dia, alterada neste dia";
  - para quem só consulta, o painel tem a frase sem o botão;
  - no celular (`useTelaLarga` falso), a meta e as cotas descem para baixo do seletor, nessa ordem, por `flex-wrap` com `order`.

- [ ] **Step 2: Run test to verify it fails.**
- [ ] **Step 3: Implement.** O `irPara` da rota segue o mesmo. Abrir a confirmação fecha o painel.
- [ ] **Step 4: Run tests to verify they pass**: o teste novo e `pnpm --filter web exec vitest run src/__testes__/efetivo` (todos os do Efetivo).
- [ ] **Step 5: Commit**

```bash
git commit -am "6.287: o dia da semana no seletor e a meta num botão (item 248)"
```

### Task 4: o acabamento das cotas (item 248)

**Files:**
- Modify: `apps/web/src/componentes/CotasRestantes.tsx`. A Escala do mês usa o mesmo componente e ganha o mesmo acabamento, o que é coerente. Registre isso na decisão.
- Test: `apps/web/src/__testes__/cotas-restantes.test.tsx` (novo, ou o existente, se houver)

**Interfaces:** a assinatura não muda (`{ cotas: CotaRestante[] }`), e `textoDaCota` não muda.

- [ ] **Step 1: Write the failing test**:
  - cada cota é um `li` com `inline-flex items-center`, a mesma altura mínima (`min-h-6`), `rounded-sm` (o raio das outras etiquetas, como o selo do serviço da Placa), `px-2` e `leading-none`;
  - a lista tem `gap-2` igual nos dois eixos e `items-center`;
  - a cor continua de `estiloDaCor(c.cor)`, que já escolhe o texto escuro ou claro pela cor (`corLegivel`), e o teste confere o `color` calculado para um ciano e um amarelo fictícios;
  - acima da cota, continua o anel (`ring-2 ring-pendencia`) com `ring-offset-1`.
- [ ] **Step 2: Run test to verify it fails.**
- [ ] **Step 3: Implement** só as classes. O texto e a ordem não mudam.
- [ ] **Step 4: Run test to verify it passes.** Rode também os testes da Escala do mês (`pnpm --filter web exec vitest run src/__testes__/escala-do-mes`).
- [ ] **Step 5: Commit**

```bash
git commit -am "6.287: as cotas com o acabamento novo (item 248)"
```

### Task 5: a decisão, a verificação e a conferência visual

**Files:**
- Modify: `docs/decisoes.md`. A linha de 21/12/2026 registra:
  - os itens 245 a 248;
  - as propostas da VALIDAÇÃO adotadas: a largura única da apagada no painel, o Espaço que não rola a página fora das exceções, um dia por toque e o painel da meta com Esc e clique fora;
  - o acabamento das cotas, que vale também para a Escala do mês.
  - A coluna "Onde está" aponta para este plano.
- Copy: este plano em `docs/superpowers/plans/`.

- [ ] **Step 1:** `pnpm test && pnpm typecheck && pnpm build:vercel`. Expected: saída 0.
- [ ] **Step 2:** a conferência visual no site local com dados fictícios, em 1440, 1024 e 390 px e nos temas Claro e escuro:
  - a placa com etiqueta longa;
  - a placa com permuta;
  - a apagada com nome de três palavras;
  - o alto da tela;
  - as cotas ciano e amarela.
  - A foto fica fora do repositório.
- [ ] **Step 3: Commit** a decisão e o plano. Depois, push e o resumo nas 8 partes.

**Fora desta entrega**, como o item 246 diz:
- a mesma convenção de teclado na Escala do mês e na Grade;
- a linha dos atalhos na ajuda da tela. O texto inicial da ajuda fica no banco, e mudar `textos-iniciais.ts` não chega à produção: a linha entra quando o usuário editar a ajuda.
