# 6.139: o Painel do mês das escalas e "Efetivo do dia" — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Duas coisas, pedidas pelo usuário em 07/12 com urgência:
- **O Painel do mês:** uma tela nova no módulo de escalas que responde de relance em que dias de serviço há muito trabalho lançado e em que dias há pouco. É um gráfico de barras empilhadas por dia de serviço, em horas, em três modos: Serviços, Guarnições e Cotas.
- **"Efetivo do dia":** a tela "Efetivo por dia" passa a se chamar "Efetivo do dia".

**Architecture:** sem tabela nova e sem migração.
- **API:** uma rota nova, `GET /api/unidades/:u/painel-do-mes/:mes`, num módulo novo `apps/api/src/painel-do-mes/`. Ela devolve, numa resposta só, o mês inteiro agregado por dia de serviço: horas e militares distintos por serviço, por modelo de guarnição (com "sem função") e por cota, mais os dados das cotas e os feriados. A consulta é agregada no banco: não chama a Grade dia a dia.
- **Contrato:** `pacotes/contratos/src/painel-do-mes.ts`.
- **Site:**
  - a rota `apps/web/src/routes/_app/painel-do-mes.tsx`;
  - os componentes em `apps/web/src/componentes/painel-do-mes/`;
  - as contas puras em `apps/web/src/lib/painel-do-mes.ts`;
  - o item no menu em `apps/web/src/lib/modulos.ts`.
- **O gráfico é desenhado à mão, em HTML e CSS** (caixas próprias), como no mockup, sem biblioteca de gráficos.

**Tech Stack:** Hono + Postgres (PGlite nos testes), React + TanStack Router, zod, Vitest, CSS.

**Spec:**
- **A ideia:** `docs/ideias/painel-do-mes.md` (CONCEPÇÃO, 07/12), com as decisões 1 a 14 do usuário. Entra na main neste mesmo PR.
- **O mockup aprovado (quase gabarito):** `docs/telas/refatoracao/painel-do-mes/` (`index.html`, `painel-do-mes.css`, `painel-do-mes.js`), pranchas 1 e 2 (DESIGN, 07/12). Entra na main neste mesmo PR.
- **A linha de 07/12** em `docs/decisoes.md`.
- **O plano da 6.110** (Resumo do dia), para a regra do que conta, e o da **6.111/6.121** ("Unidades subordinadas").

## Global Constraints

**Fidelidade:** o mockup é quase um gabarito, por pedido do usuário. Layout, textos, ordem, estados, paletas e o que responde ao toque ficam iguais ao mockup. Todo desvio é listado ao fim, com o motivo, e nunca decidido em silêncio. Ative a skill de design front-end e confira por foto, lado a lado com o mockup, em 1440 e 390 px.

**O dia de serviço** vai das 08h às 08h. O turno que passa da meia-noite conta no dia em que começa, como na Grade e na 6.106.
- O turno do último dia do mês que passa da meia-noite conta inteiro nesse último dia.
- O que começou no último dia do mês anterior não entra no dia 1.

**O que conta** é a regra do Resumo do dia (6.110):
- o que a unidade lançou nas escalas dela e, com "Unidades subordinadas" ligado, o que as unidades de baixo lançaram;
- o serviço que um militar da unidade faz na escala de outra unidade não conta;
- a alocação removida não conta;
- a alocação de uma permuta autorizada conta para quem faz o serviço (os "militares distintos" contam quem faz, e as horas são as do turno);
- o militar afastado com serviço lançado conta nas horas;
- as horas vêm do horário do turno (`horarios.ts`).

**O filtro de estado da escala:** rascunho, prévia, publicada e retificada.
- O padrão são todos os estados que a pessoa pode ver ligados (decisão 13 do usuário).
- Quem não vê a escala em rascunho na Grade também não a vê aqui. A API garante isso, não só a tela. Use a mesma regra da Grade (ache-a em `apps/api/src/grade/grade.ts` e em `apps/api/src/visao/`).

**Quem vê:** quem lê a Grade, pelo nível de acesso ou pela competência Escalas (decisão 14 do usuário), com `exigirLeituraDaEscala` (o mesmo guarda da rota da Grade em `apps/api/src/grade/rotas.ts`).

**Os três modos:**
- **Serviços:** a fatia é o serviço, na cor do cadastro. Expediente e os serviços "Não usa escala nem guarnição" (`servico.sem_escala`) vêm desligados por padrão, depois de um traço na legenda.
- **Guarnições:** a fatia é o modelo de guarnição (`alocacao.guarnicao_id`). Quem está no turno sem vaga entra em "Sem função", listrado, por último. Expediente e os `sem_escala` ficam de fora, e a legenda avisa isso.
- **Cotas:** a fatia é cada cota do mês da unidade (`cota`, com os serviços PJES e diária).
  - O seletor Horas | Cotas começa em horas. Em Cotas, uma vaga preenchida é uma cota (RN-33).
  - A linha de referência vira o ritmo: a quantidade do mês dividida pelos dias do mês.
  - Os dias com meta da cota (`cota_dia`) ganham um tracinho escuro na coluna.
  - O detalhe do dia ganha o atalho "Cotas do mês" (para `/cotas`).

**As paletas:**
- A dos serviços é a do cadastro, e nada a redesenha.
- Guarnições e cotas têm paleta própria, numa constante do site, com os valores copiados de `painel-do-mes.js`.
- A cor é dada pela ordem. A guarnição segue a posição na meta padrão e, depois dela, o nome. A cota segue a prioridade.

**A tela:**
- a frase do alto muda com o modo, com os textos do mockup;
- a linha da média (no modo Cotas, a do ritmo);
- o detalhe do dia num painel ao lado (no celular, numa folha que sobe);
- sábado, domingo e feriado marcados no eixo;
- os marcadores "mais cheio" e "mais vazio";
- no celular, as barras deitadas, uma linha por dia.

**O que responde ao toque:** tudo o que a seção "O que responde ao toque" do mockup descreve. Nada roda com `prefers-reduced-motion: reduce`, e não há som.

**O menu:** "Painel do mês" é o primeiro item do segundo grupo do menu de escalas, antes de Voluntariado e Cotas.
- A tela entra em `TELAS_DE_LEITURA` e em `DA_CONFECCAO` (`modulos.ts`).
- O mês acompanha o da Grade, do mesmo jeito que a Escala do mês acompanha. Ache como em `apps/web/src/routes/_app/escala-do-mes.tsx`.

**As preferências** ficam no aparelho, por pessoa, como os filtros da Grade: o modo, a medida do modo Cotas, os itens ligados em cada modo e os estados. Trocar de mês não zera. A chave leva o id da pessoa.

**"Efetivo do dia":** muda o nome visível em todos os lugares: o título da tela, o menu, os links (como o "Abrir o Efetivo por dia" do Resumo do dia), a ajuda e os testes. Ache tudo com `git grep -n "Efetivo por dia" apps/web/src apps/api/src`.

**Decisões leves minhas (PLANEJAMENTO):**
- **O endereço da tela não muda:** continua `/efetivo-por-dia`, e o antigo `/efetivo-do-dia` continua levando a ele. Só o nome visível muda. Assim nenhum link guardado quebra e a entrega fica menor. Se o usuário quiser o endereço novo, é uma troca pequena.
- **Acúmulo** (`alocacao_acumulo`): conta as horas uma vez só, na guarnição principal da alocação.
- **O tracinho da meta** fica na altura do `minimo` do `cota_dia`.

**Dados:** nada pessoal nos testes; nomes fictícios; nunca matrícula `990xxx-x`.

## Review Focus

1. **O turno das 20h às 08h no último dia do mês** conta inteiro no último dia. O turno que começou no último dia do mês anterior não aparece no dia 1. O teste fica na Task 1.
2. **Permuta autorizada no dia:** as horas contam uma vez, e os militares distintos contam quem faz o serviço. O teste fica na Task 1.
3. **Uma pessoa que não vê rascunho na Grade** pede `estados=rascunho`: a API não devolve as horas das escalas em rascunho. O teste fica na Task 1.
4. **O mês sem nada lançado:** a tela mostra o gráfico vazio com uma frase de mês vazio, sem quebrar, e a média é zero. O teste fica na Task 2.
5. **Desligar todos os itens do modo:** as colunas somem, a linha da média vai a zero, e a escolha volta igual depois de recarregar a página. O teste fica na Task 2.

---

### Task 1: A consulta do mês

**Files:**
- Create: `apps/api/src/painel-do-mes/painel.ts`, `apps/api/src/painel-do-mes/rotas.ts`, `pacotes/contratos/src/painel-do-mes.ts`
- Modify: `apps/api/src/app.ts` (monta a rota), `pacotes/contratos/src/index.ts`
- Test: `apps/api/test/painel-do-mes.test.ts`

**Interfaces:**
- Produces:
  - `GET /api/unidades/:u/painel-do-mes/:mes?abaixo=1&estados=rascunho,previa,publicada,retificada`;
  - `montarPainelDoMes(c: Consulta, unidadeId: string, mes: string, opcoes: { abaixo: boolean; estados: EstadoDaEscala[] }, usuarioId: string): Promise<PainelDoMes>`;
  - o tipo `PainelDoMes`:
    ```ts
    type PainelDoMes = {
      mes: string;
      estadosVisiveis: EstadoDaEscala[];            // o que a pessoa pode ligar no filtro
      feriados: string[];                            // datas aaaa-mm-dd
      servicos: { id: string; nome: string; cor: string; expediente: boolean; semEscala: boolean }[];
      guarnicoes: { id: string; nome: string; ordem: number }[];   // a ordem da meta padrão, depois o nome
      cotas: { id: string; servicoId: string; nome: string; quantidade: number; prioridade: number; metas: { data: string; minimo: number }[] }[];
      dias: { data: string;
        porServico: { id: string; horas: number; militares: number }[];
        porGuarnicao: { id: string | null; horas: number; militares: number }[];   // null = "Sem função"
        porCota: { id: string; horas: number; vagas: number }[] }[];
    };
    ```

- [ ] **Step 1: Os testes que falham.**
  - `soma as horas por serviço em cada dia de serviço, das 08h às 08h`;
  - `o expediente e os sem_escala vêm marcados`;
  - `o alocado sem guarnição entra em "Sem função"`;
  - `a cota conta as horas e as vagas, com as metas do cota_dia`;
  - `"abaixo=1" soma as unidades de baixo; sem ele, só a unidade`;
  - `o serviço de um militar da unidade numa escala de outra unidade não conta`;
  - `o acúmulo não dobra as horas`;
  - `quem não lê a Grade recebe 403`;
  - Review Focus 1, 2 e 3.
- [ ] **Step 2:** Rode `npx vitest run test/painel-do-mes.test.ts` dentro de `apps/api`. Esperado: FALHA.
- [ ] **Step 3: Implemente** a consulta agregada no banco, com as horas pelo horário do turno, e use `permutasAutorizadas` para os militares distintos. Reaproveite o alcance "abaixo" e a regra de estados da Grade, sem copiar a regra.
- [ ] **Step 4:** Rode e rode `pnpm --filter api test`. Esperado: PASSA.
- [ ] **Step 5: Commit.** `6.139: a consulta do Painel do mês`.

### Task 2: A tela no modo Serviços

**Files:**
- Create: `apps/web/src/routes/_app/painel-do-mes.tsx`, `apps/web/src/componentes/painel-do-mes/` (o gráfico, a legenda, o detalhe do dia, a frase), `apps/web/src/lib/painel-do-mes.ts`
- Modify: `apps/web/src/lib/modulos.ts`
- Test: `apps/web/src/__testes__/painel-do-mes.test.tsx` e `apps/web/src/lib/painel-do-mes.test.ts`

**Interfaces:**
- Consumes: `PainelDoMes` (Task 1).
- Produces, em `lib/painel-do-mes.ts`:
  - `colunasDoModo(p: PainelDoMes, modo: 'servicos' | 'guarnicoes' | 'cotas', ligados: Set<string>, medida: 'horas' | 'cotas'): Coluna[]`;
  - `mediaDoMes(colunas: Coluna[]): number`;
  - `fraseDoMes(...)`;
  - `lerPreferencias(usuarioId: string)` e `guardarPreferencias(usuarioId: string, p: PreferenciasDoPainel)`.

- [ ] **Step 1: Os testes que falham.**
  - `"Painel do mês" é o primeiro item do segundo grupo do menu de escalas`;
  - `uma coluna por dia, com a altura em horas e uma fatia por serviço na cor do cadastro`;
  - `Expediente e os "Não usa escala nem guarnição" começam desligados`;
  - `ligar e desligar um item muda a coluna e a média`;
  - `clicar numa coluna abre o detalhe do dia`;
  - `sábado, domingo e feriado marcados no eixo`;
  - `"mais cheio" e "mais vazio"`;
  - `o filtro de estado e "Unidades subordinadas" refazem o pedido`;
  - `o mês acompanha o da Grade`;
  - Review Focus 4 e 5.
- [ ] **Step 2:** Rode `pnpm --filter web test -- painel-do-mes`. Esperado: FALHA.
- [ ] **Step 3: Implemente pelo mockup** (prancha 1 e o modo Serviços da prancha 2), com os textos do mockup.
- [ ] **Step 4:** Rode e rode `pnpm --filter web test`. Esperado: PASSA.
- [ ] **Step 5: Commit.** `6.139: o Painel do mês no modo Serviços`.

### Task 3: Os modos Guarnições e Cotas

**Files:**
- Modify: os componentes e a lib da Task 2; crie a constante das duas paletas.
- Test: `apps/web/src/__testes__/painel-do-mes-modos.test.tsx`

- [ ] **Step 1: Os testes que falham.**
  - `no modo Guarnições, "Sem função" vem listrado e por último, e a legenda avisa que Expediente e Sobreaviso ficam de fora`;
  - `a cor da guarnição segue a ordem da meta padrão`;
  - `no modo Cotas, Horas | Cotas começa em horas e troca a medida`;
  - `a linha vira o ritmo (quantidade ÷ dias do mês)`;
  - `os dias com meta ganham o tracinho`;
  - `o detalhe do dia tem o atalho "Cotas do mês"`;
  - `a frase muda com o modo`;
  - `trocar de modo guarda a escolha de cada modo no aparelho`.
- [ ] **Step 2:** Rode. Esperado: FALHA.
- [ ] **Step 3: Implemente pelo mockup.**
- [ ] **Step 4:** Rode. Esperado: PASSA.
- [ ] **Step 5: Commit.** `6.139: os modos Guarnições e Cotas do Painel do mês`.

### Task 4: O celular e o que responde ao toque

**Files:**
- Modify: os componentes do Painel e o CSS deles
- Test: `apps/web/src/__testes__/painel-do-mes-toque.test.tsx`

- [ ] **Step 1: Os testes que falham.**
  - `no celular, uma linha por dia (barras deitadas) e o detalhe numa folha`;
  - `com "menos movimento", nenhuma animação nova roda`;
  - `passar o mouse num item da legenda esmaece os outros`;
  - `trocar de mês desliza pelo lado da seta`.
- [ ] **Step 2:** Rode. Esperado: FALHA.
- [ ] **Step 3: Implemente** pela seção "O que responde ao toque" do mockup, com animações em CSS e menos de meio segundo.
- [ ] **Step 4:** Rode. Esperado: PASSA.
- [ ] **Step 5: Commit.** `6.139: o Painel do mês no celular e ao toque`.

### Task 5: "Efetivo do dia"

**Files:**
- Modify: os textos achados por `git grep -n "Efetivo por dia" apps/web/src apps/api/src` (o menu em `modulos.ts`, o título da tela, o link do Resumo do dia, a ajuda em `apps/api/src/ajuda/textos-iniciais.ts`) e os testes que procuram o nome antigo.

- [ ] **Step 1: O teste que falha.** `o menu e o título dizem "Efetivo do dia"`.
- [ ] **Step 2:** Rode. Esperado: FALHA.
- [ ] **Step 3:** Troque o nome visível. O endereço `/efetivo-por-dia` e o redirecionamento de `/efetivo-do-dia` ficam como estão. Comentários do código podem ficar.
- [ ] **Step 4:** Rode `pnpm --filter web test` e `pnpm --filter api test`. Esperado: PASSA.
- [ ] **Step 5: Commit.** `6.139: "Efetivo do dia" no lugar de "Efetivo por dia"`.

### Task 6: Fechamento

- [ ] **Step 1:** Rode `pnpm test && pnpm typecheck && pnpm build:vercel`. Esperado: tudo verde.
- [ ] **Step 2:** No site local com dados fictícios, em 1440 e 390 px, abra o Painel de um mês com dados nos três modos e fotografe ao lado do mockup, sem rolagem lateral.
- [ ] **Step 3:** Revisão pelo Opus medium. Envie a branch e o resumo à PLANEJAMENTO, com cada desvio do mockup e o motivo, e com o tempo de resposta da rota num mês cheio.
