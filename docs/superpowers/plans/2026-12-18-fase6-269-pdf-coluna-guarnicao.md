# 6.269: a coluna Guarnição no PDF da escala do mês

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** no PDF da escala do mês (Escala do mês › PDF), uma coluna "Guarnição" entre Turno e Função, quando algum turno do documento tem mais de uma guarnição. A Função passa a ter só a função, sem o nome da guarnição grudado e sem corte.

**Architecture:**
- `linhasDaFaixa` (apps/api/src/documentos/escala-do-mes.ts) deixa de grudar "guarnição · função". Cada linha passa a levar a guarnição à parte.
- `documentoDaEscala` decide, para o documento inteiro, se a coluna sai, e passa isso no bloco `tabela-do-mes`.
- `tabelaDoMes` (apps/api/src/documentos/folha.ts) ganha a coluna:
  - a largura é a da maior palavra dos nomes;
  - o nome sai na primeira linha da guarnição e quebra pelas linhas dela;
  - a guarnição que precisa de mais linhas do que tem ganha linhas em branco;
  - um fio separa uma guarnição da seguinte.
- Sem a coluna, o PDF sai igual ao de hoje.

**Tech Stack:** TypeScript, pdf-lib (a classe da folha em folha.ts), Vitest (o teste lê o registro de textos e fios da folha).

**Spec:** item 233 do Pool da validação (decisão do usuário de 18/12/2026, confirmada em 19/12: a coluna vale para o PDF todo).

## Global Constraints

- Cabeçalho, exato: `Dia | Turno | Guarnição | Função | Grad. | Nome | Matrícula`. Sem a coluna, fica como hoje: `Dia | Turno | Função | Grad. | Nome | Matrícula`.
- A coluna sai quando, nos dias do documento (depois de `diasDoDocumento`), alguma faixa tem **mais de uma guarnição com linha**. "Sem posto" não conta como guarnição. Se sai, vale para todas as faixas, inclusive as de uma guarnição só.
- O nome da guarnição sai **uma vez**, a partir da primeira linha dela, como o Dia e o Turno. Ele quebra pelas palavras, uma linha de texto por linha da tabela. A palavra maior que a coluna se parte pelas letras (`quebrar` já faz isso). Nada é cortado com "…".
- Largura da coluna: a maior palavra dos nomes (inclusive "Sem posto"), mais `2 * PAD + 1`. No mínimo `60 * PX`, no máximo `140 * PX`. O Nome fica com o que sobra.
- "Sem posto" é o último grupo da faixa, com `Sem posto` na coluna Guarnição e a Função vazia.
- Com "só escalados", a guarnição sem ninguém não gera linha e não aparece.
- Os fios:
  - entre duas guarnições do mesmo turno, o fio fino (`C.fio`, 1 px) começa na coluna Guarnição;
  - entre as linhas da mesma guarnição, ele começa na coluna Função (como hoje);
  - entre turnos, continua o fio `C.entreTurnos` desde a coluna Turno.
- A Função quebra pelas palavras, se precisar, em vez de ser cortada. A coluna dela cresce até `160 * PX`, como hoje.
- Nomes fictícios nos testes. Antes do push: `pnpm test && pnpm typecheck && pnpm build:vercel`.

## Review Focus

- **Guarnição de uma linha só com nome de duas palavras** ("Apoio Aquartelado" com só o Adjunto): o grupo ganha uma linha em branco embaixo, só com "Aquartelado". O fio entre guarnições vem depois dela. Teste na Task 2.
- **Dia que se parte entre folhas no meio de uma guarnição:** a continuação repete o nome da guarnição na primeira linha da folha nova, como já se repete o turno. Teste na Task 2.
- **Faixa sem nenhuma linha** (a linha vazia única, com traço): a célula Guarnição fica vazia, sem quebrar o desenho. Teste na Task 2.
- **PDF sem nenhuma faixa com duas guarnições:** sai idêntico ao de hoje: mesmo cabeçalho, mesmas posições x das colunas. Teste na Task 1 (a decisão) e na Task 2 (o desenho).
- **Folha com muitas linhas:** a altura de cada linha passa a variar (a Função que quebra, as linhas em branco do grupo). A conta de quantas linhas cabem na folha precisa usar a altura de cada linha, não `linhaAlta` fixa. Teste na Task 2: 40 dias com duas guarnições em cada turno, sem texto passando do chão da folha.

---

### Task 1: as linhas levam a guarnição à parte

**Files:**
- Modify: `apps/api/src/documentos/folha.ts:20`
  - `LinhaDoMes` ganha `guarnicao: string`, vazio na linha vazia única da faixa.
  - O bloco `{ tipo: 'tabela-do-mes'; dias: DiaNaFolha[] }` ganha `comGuarnicao?: boolean` (falso por padrão).
- Modify: `apps/api/src/documentos/escala-do-mes.ts`
  - `linhasDaFaixa(f, militares)`:
    - `funcao` é só `fn.funcao`;
    - cada linha leva `guarnicao: g.nome`;
    - quem está sem posto leva `guarnicao: 'Sem posto'` e `funcao: ''`;
    - some a função `rotulo` e o comentário dela muda.
  - Nova `export function temVariasGuarnicoes(dias: DiaNaFolha[]): boolean`. Ela é verdadeira se, em algum turno, as linhas com `guarnicao` diferente de `''` e de `'Sem posto'` têm mais de um nome distinto. Assim ela já respeita o "só escalados", porque olha as linhas geradas.
  - `documentoDaEscala` monta `const diasNaFolha = dias.map(paraAFolha(...))` e passa `{ tipo: 'tabela-do-mes', dias: diasNaFolha, comGuarnicao: temVariasGuarnicoes(diasNaFolha) }`.
- Test: `apps/api/test/documentos-rotas.test.ts` (onde `linhasDaFaixa` já é testada; ajuste as expectativas de "guarnição · função").

**Interfaces:**
- Produces:
  - `LinhaDoMes = { guarnicao: string; funcao: string; posto: string; nome: string; matricula: string }`;
  - `temVariasGuarnicoes(dias: DiaNaFolha[]): boolean`;
  - o bloco `tabela-do-mes` com `comGuarnicao`.

- [ ] **Step 1:** escrever os testes.
  - `'a linha leva a guarnição à parte e a função sozinha'`: numa faixa com "Incêndio" (Chefe: 3º SGT SILVA) e "Apoio Aquartelado" (Adjunto: ST LIMA), as linhas têm `{ guarnicao: 'Incêndio', funcao: 'Chefe' }` e `{ guarnicao: 'Apoio Aquartelado', funcao: 'Adjunto' }`.
  - `'sem posto é o último grupo, com a função vazia'`.
  - `'com só escalados, a guarnição vazia não gera linha e não conta em temVariasGuarnicoes'`: as duas guarnições existem, mas só uma tem ocupante; o resultado é `false`.
  - `'temVariasGuarnicoes: uma faixa com duas guarnições em um dia basta'`: é `true`, mesmo com os outros dias de uma guarnição só.
- [ ] **Step 2:** rodar `pnpm --filter api exec vitest run test/documentos-rotas.test.ts`. Esperado: FAIL.
- [ ] **Step 3:** implementar. A Task 2 ainda não desenha a coluna. Até lá, `tabelaDoMes` só ignora `guarnicao` e `comGuarnicao`, e o typecheck passa.
- [ ] **Step 4:** rodar o mesmo comando e `test/documentos-folha.test.ts`. Esperado: PASS. Para o folha, ajuste a fábrica `linha()` para levar `guarnicao: ''`.
- [ ] **Step 5:** commit `6.269: as linhas do PDF do mês levam a guarnição à parte da função`.

### Task 2: a folha desenha a coluna Guarnição

**Files:**
- Modify: `apps/api/src/documentos/textos.ts:19`: entra `colunasDoMesComGuarnicao: ['Dia', 'Turno', 'Guarnição', 'Função', 'Grad.', 'Nome', 'Matrícula'] as const`. A atual fica como está.
- Modify: `apps/api/src/documentos/folha.ts`
  - `colunasDoMes(funcao = 92 * PX, guarnicao = 0)`:
    - com `guarnicao > 0`, devolve 7 colunas, com a Guarnição entre Turno e Função, e o Nome com o resto;
    - com `0`, devolve as 6 de hoje, nas mesmas posições.
    - A classe passa a guardar também os **índices** das colunas (`{ dia, turno, guarnicao?, funcao, posto, nome, matricula }`), e quem desenha usa esses índices, não mais os números 2 a 5.
  - `cabecalhoDaTabela()` usa `colunasDoMesComGuarnicao` quando a coluna existe.
  - `tabelaDoMes(dias, comGuarnicao = false)`:
    - `LinhaDoDia` ganha `primeiraDaGuarnicao: boolean`, `fimDaGuarnicao: boolean`, `textoDaGuarnicao: string[]` (as linhas de texto do nome, só na primeira linha do grupo) e `altura: number`.
    - As linhas de cada turno se agrupam pelas que seguem com a mesma `guarnicao`.
    - Um grupo de `k` linhas cujo nome quebra em `n > k` linhas de texto ganha `n − k` linhas em branco no fim. Elas são linhas com `l` vazia, sem traço nas células e sem fio entre elas e a anterior do grupo.
    - A Função que não cabe em `160 * PX` quebra com `quebrar`, e a linha ganha `altura = linhas * linhaAlta`. As outras têm `altura = linhaAlta`.
    - `alturaDe` soma as alturas. A conta de "quantas cabem" na folha (o laço do fim) soma as alturas até o chão, em vez de dividir por `linhaAlta`.
    - Na continuação de um dia em outra folha, a primeira linha repete o nome da guarnição se o grupo começou na folha anterior (como o turno).
    - Os fios seguem os Global Constraints.
  - `this.desenharFolhas` passa `bloco.comGuarnicao` a `tabelaDoMes`.
- Test: `apps/api/test/documentos-folha.test.ts`

- [ ] **Step 1:** escrever os testes, todos lendo o `registro`, os `fios` e o desenho de `desenhar(...)`.
  - `'com comGuarnicao, o cabeçalho tem Guarnição entre Turno e Função'`: os textos do cabeçalho, em ordem de x, são exatamente os 7 dos Global Constraints.
  - `'sem comGuarnicao, o cabeçalho e as posições x são as de hoje'`: compara com um desenho de referência das mesmas linhas, o `x` de 'Função' e de um nome.
  - `'o nome da guarnição sai uma vez e quebra pelas linhas do grupo'`: o grupo "Apoio Aquartelado" com Adjunto e Despachante tem 'Apoio' e 'Aquartelado' como textos separados, o segundo mais abaixo que o primeiro, ambos no `x` da coluna Guarnição. 'Apoio Aquartelado' não aparece em texto algum.
  - `'a guarnição de uma linha com nome de duas palavras ganha a linha em branco'`: só Adjunto; 'Aquartelado' fica abaixo da linha do Adjunto e acima do fio para a guarnição seguinte.
  - `'o fio entre guarnições começa na coluna Guarnição; entre linhas da mesma, na Função'`: confere o `x` inicial dos `fios`.
  - `'a função não é cortada'`: uma função com 40 letras não tem '…' em texto algum.
  - `'o dia que se parte entre folhas repete o nome da guarnição na continuação'`.
  - `'40 dias com duas guarnições por turno: nenhum texto abaixo do chão da folha'`: todo `t.y` maior que o chão, com a mesma conta do teste de 40 dias que já existe.
- [ ] **Step 2:** rodar `pnpm --filter api exec vitest run test/documentos-folha.test.ts`. Esperado: FAIL.
- [ ] **Step 3:** implementar.
- [ ] **Step 4:** rodar `pnpm --filter api exec vitest run test/documentos-folha.test.ts test/documentos-rotas.test.ts test/documentos-efetivo-do-dia.test.ts test/pdf-na-confeccao.test.ts`. Esperado: PASS. O efetivo do dia não pode mudar.
- [ ] **Step 5:** gerar um PDF de exemplo com dados fictícios (o mesmo `desenhar` do teste, gravado em arquivo temporário fora do repositório) e conferir à vista:
  - a coluna e as quebras;
  - os fios;
  - um mês com uma guarnição por turno, igual ao de hoje.
- [ ] **Step 6:** commit `6.269: a coluna Guarnição no PDF da escala do mês`.

### Task 3: a documentação

**Files:**
- Modify: a descrição do documento da escala do mês em `docs/telas/`. Ache com `grep -rln "PDF" docs/telas | xargs grep -ln "escala do mês"`. Ela diz quando sai a coluna Guarnição, como o nome quebra e o "Sem posto" como último grupo.
- Modify: `docs/decisoes.md`. Linha nova, de 3 colunas:
  - Data: `19/12/2026`.
  - Decisão: `No PDF da escala do mês, uma coluna Guarnição entre Turno e Função, no documento inteiro, quando algum turno tem mais de uma guarnição; a largura é a da maior palavra, o nome sai uma vez e quebra pelas linhas da guarnição, um fio separa uma guarnição da seguinte e a Função não leva mais o nome da guarnição (item 233)`.
  - Onde está: `apps/api/src/documentos/escala-do-mes.ts; apps/api/src/documentos/folha.ts; telas/<o arquivo achado>`.

- [ ] **Step 1:** editar.
- [ ] **Step 2:** rodar `pnpm test && pnpm typecheck && pnpm build:vercel`. Esperado: saída 0.
- [ ] **Step 3:** commit `6.269: documentação da coluna Guarnição`. Depois o push e o resumo nas 8 partes à PLANEJAMENTO.
