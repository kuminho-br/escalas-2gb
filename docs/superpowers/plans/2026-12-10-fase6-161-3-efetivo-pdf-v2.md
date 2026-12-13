# 6.161.3: o efetivo do dia em PDF, versão 2

> **Para quem executa:** use superpowers:executing-plans. Antes de enviar a branch: `pnpm test && pnpm typecheck && pnpm build:vercel`. **Começa depois da 6.161.2 mesclada:** as duas mexem em `folha.ts` e nos testes dos documentos.

**Objetivo:** refazer o PDF do Efetivo do dia pelo retorno do usuário ao documento em produção (6.161). O usuário aprovou o desenho da DESIGN em 10/12, com fidelidade de quase gabarito. **O PDF da escala do mês não muda.**

**Mockup (fonte da verdade):** `docs/telas/refatoracao/visualizacao/efetivo-em-pdf.html`, com `efetivo-em-pdf.css` e `efetivo-em-pdf.js`; a decisão de 10/12 está em `docs/decisoes.md`. Abrir o HTML no navegador e alternar "Alguma em prévia" e "Todas publicadas".

**Branch:** `fase6-161-3-efetivo-pdf-v2`. Sem migração. A tela do Efetivo do dia na Visualização (6.158) não muda.

**O que muda no PDF do dia (do retorno do usuário):**
1. **Dois grupos só, os turnos do dia de serviço:** "Turno A", 8h às 20h, e "Turno B", 20h às 8h. Sai o agrupamento pela letra de cada serviço (o PE Seguro chama de B o que o Pronto chama de A).
   - A guarnição com outro horário entra no turno em que começa e mostra o horário dela embaixo do nome, em vinho.
   - Ordem no turno: as guarnições da meta do dia primeiro, na ordem da meta; depois as outras, pela hora de início.
2. **Nada cortado.** Cada turno é uma tabela da largura da folha, com as colunas Guarnição, Função, Grad., Nome, Matrícula e Serviço. O texto quebra a linha, sem reticências. Saem as duas colunas lado a lado.
3. **Sem "Ativada" e "Não ativada".** A vaga continua na linha da função ("vaga", cinza, itálico).
4. **A permuta:** a linha mostra quem entrou, com "entrou por permuta" ao lado do nome. Logo abaixo vem a linha de quem saiu: o ícone de troca em vinho, a graduação, o nome riscado e a matrícula.
5. **Prévia:** saem a caixa de explicação e a linha "pode mudar até o dia do serviço". Ficam o carimbo "Prévia", que vale para o documento inteiro, e a marca d'água. A coluna Serviço não leva mais "· prévia".
6. **Título:** só o dia por extenso ("Sexta-feira, 11 de dezembro de 2026"), sem "das 8h às 8h de …".
7. **Guarnição:** o nome e a sigla da viatura numa plaquinha, sem o tipo da viatura ("Auto bomba tanque").
8. **O fim:** sem a linha "Escalas do dia" e sem a assinatura. O documento termina no último turno.

**Como funciona hoje:**
- `montarEfetivoComPrevias` (`apps/api/src/escala/efetivo-da-corporacao.ts`):
  - agrupa as ocupações em blocos pela chave `${instante}|${fim}|${letra}` (linha 116);
  - monta um cartão por guarnição em cada bloco, ordenado pela `prioridade` da versão e pelo nome;
  - calcula as vagas até o mínimo de cada função (linha 130).
- `documentoDoDia` (`apps/api/src/documentos/efetivo-do-dia.ts`) faz um bloco `turno` por bloco desses e acrescenta a `nota` "Escalas do dia" e a assinatura.
- A folha (`apps/api/src/documentos/folha.ts`) desenha o turno com as guarnições duas a duas (`turno()`, `guarnicao()` e `altoDaGuarnicao()`) e corta o texto com "…".
- `permutasAutorizadas` (`apps/api/src/permutas/permutas.ts:468`) devolve quem deixou o serviço sem a matrícula.
- `metaDoDia(c, unidadeId, data)` (`apps/api/src/efetivo/meta.ts:47`) dá a meta de ativação do dia, na ordem.

## Decisões da PLANEJAMENTO

- **A. Agrupar pelo horário, na fonte, só para o documento.** `montarEfetivoComPrevias` ganha a opção `agrupar: 'letra' | 'horario'`.
  - O padrão é `'letra'`, e a tela da 6.158 não muda.
  - Com `'horario'`, a chave do bloco é `${instante}|${fim}`, sem a letra. Assim a mesma guarnição no mesmo horário, com serviços de letras diferentes, vira um cartão só, com as vagas contadas sobre todos os ocupantes.
  - O `letra` do bloco fica sendo o da primeira ocupação, e o documento não o usa.
- **B. O turno do dia pela hora de início do bloco:** `turnoDoDia(inicio)` dá `'A'` quando `'08:00' <= inicio < '20:00'`, e `'B'` nos outros casos. O dia de serviço já vai das 08h de D às 08h de D+1, então o bloco que começa antes das 08h é de D+1 e cai no B.
- **C. O horário próprio** é `null` quando o bloco é exatamente o do turno: A, `08:00` a `20:00`; B, `20:00` a `08:00`. Nos outros casos é `"${horaCurta(inicio)} às ${horaCurta(fim)}"`. A mesma guarnição em dois horários no mesmo turno aparece duas vezes, cada uma com o seu horário, como o PE-Seguro do mockup.
- **D. A ordem no turno:**
  1. a posição da guarnição na `metaDoDia` da unidade no dia de serviço, para as que estão na meta;
  2. a hora de início do bloco, contando que antes das 08h é o dia seguinte;
  3. a ordem que o cartão já tem (`prioridade` e nome).

  Observação: o PDF de hoje usa só a `prioridade`. O usuário aprovou "na ordem da meta", e a meta do dia é o que vale (RN-108).
- **E. A permuta:**
  - `permutasAutorizadas` passa a devolver `original.matricula`;
  - no contrato, a linha ocupada de `LinhaDaFuncaoNaCorporacao` ganha o campo opcional `saiu?: { posto: string; nomeGuerra: string; matricula: string }`, preenchido pelo `montarEfetivoComPrevias` quando a alocação está numa permuta autorizada;
  - o acúmulo é a mesma alocação e leva o mesmo `saiu`;
  - a tela da 6.158 ignora o campo.
- **F. O desenho na folha** segue o CSS do mockup, de px para pt por `PX`:
  - **Larguras das colunas:** Guarnição 112, Função 118, Grad. 50, Matrícula 72 e Serviço 76; o Nome fica com o resto da `LARGURA`.
  - **Células:** padding de 3 px em cima e embaixo, 6 px à direita e 8 px à esquerda; linha de 14 px; texto de 11 px.
  - **Cabeçalho da tabela:** 10 px em negrito, cor #777, com fio preto de 1 px embaixo.
  - **Linhas:** fio #E4E4E4 de 1 px entre as linhas; fio preto (#111) de 2 px entre uma guarnição e outra, de ponta a ponta (não antes da primeira).
  - **Coluna da guarnição:** fundo #F4F4F5 da altura da guarnição, sem fio vertical. Dentro dela:
    - o nome em negrito de 13 px;
    - a plaquinha da viatura: contorno preto de 1 px, fundo branco, 9,5 px em negrito, 4 px dos lados;
    - o horário próprio em vinho, negrito de 10,5 px.
  - **Título do turno:** "Turno A" em vinho, negrito de 20 px; o horário ao lado em 13 px, cor #333; fio vinho de 2 px embaixo, 5 px abaixo do texto. Entre um turno e outro, 18 px.
  - **Vaga:** "vaga" em Helvetica-Oblique, cor #9A9A9A, na coluna Nome. Grad., Matrícula e Serviço ficam vazias.
  - **Permuta:**
    - a linha de quem entrou não leva o fio de baixo, e o nome é seguido de "entrou por permuta" (9,5 px, cor #555, 6 px depois do nome);
    - a linha de quem saiu, em 10,5 px com linha de 13 px e sem padding em cima, tem: a graduação; na coluna Nome, o ícone de troca (12 px, traço vinho de 2 px) e "saiu" seguido do nome riscado (fio de 1 px, cor #666, na altura do meio das minúsculas); a matrícula.
  - **Quebra:** todo texto de célula quebra com o `quebrar()` que já existe, e nada usa o `cortar()`. A altura da linha é a da célula mais alta. A altura da guarnição é o maior entre a soma das linhas e a altura da coluna da guarnição.
- **G. A paginação** da versão 2:
  - o turno inteiro vai para a folha seguinte quando não cabe no que resta, se couber numa folha inteira;
  - o turno maior que uma folha começa onde está e se parte entre as guarnições, nunca dentro de uma, e repete o título do turno e o cabeçalho da tabela na folha seguinte;
  - a folha seguinte tem o cabeçalho institucional e "· continuação" no título, como já é hoje.
- **H. A folha passa a ter opções que só o documento do dia usa:**
  - `assinatura: Assinatura | null`: o dia passa `null`, e a folha não desenha nada;
  - no cabeçalho, `estado: { previa: true; sigla: string; aviso: boolean } | { previa: false; em: string }`. Com `aviso: false`, saem a caixa da prévia e a linha "pode mudar até o dia do serviço", e ficam o carimbo e a marca d'água. A escala do mês passa `aviso: true` e não muda.
- **I. O que sai** sem dono: o bloco `nota`, se nada mais o usar; `descricao` e `ativada` de `GuarnicaoNaFolha`; o `cortar()` do efetivo; e no `efetivo-do-dia.ts`, as importações que sobrarem (`comandanteDaUnidade`, `listaComE`, `diaEMesDoInstante`, `diaComSemana`…).

**Desvios do mockup (já aceitos aqui; listar de novo no resumo se houver outros):**
- O nome do turno e o da guarnição saem em Helvetica-Bold, e não na fonte estreita do mockup. O PDF só usa as fontes padrão do pdf-lib; a estreita pediria uma dependência nova (`@pdf-lib/fontkit`) e o arquivo da fonte.
- A plaquinha da viatura tem canto reto, e não o arredondado de 2 px.

## Review Focus

1. **A guarnição no mesmo horário com serviços de letras diferentes** (o Pronto chama de A, o PE Seguro de B) vira uma entrada só no Turno A, com as vagas contadas sobre todos os ocupantes (decisão A).
2. **O bloco que começa às 06h do dia seguinte** (a Madrugada da virada do mês nos testes) cai no Turno B, com "6h às 8h" embaixo do nome.
3. **O nome de guerra e a função longos** ("AUXILIAR DE LINHA", "LUIZ FERNANDO DE ALBUQUERQUE") quebram a linha e nunca saem com "…". A linha cresce, e a coluna da guarnição acompanha.
4. **A permuta de um militar que acumula** em outra função: as duas linhas levam o "entrou por permuta" e a linha de quem saiu.
5. **Um turno com mais guarnições do que cabem numa folha** se parte entre guarnições, com o título do turno e o cabeçalho da tabela repetidos, e nada passa do pé da folha (`y >= CHAO`).

---

### Task 1: quem saiu, no efetivo do dia

**Arquivos:**
- Modificar:
  - `apps/api/src/permutas/permutas.ts` (`permutasAutorizadas`: `mo.matricula` no select e `original.matricula`);
  - `pacotes/contratos/src/visualizacao.ts` (o `saiu?` da decisão E);
  - `apps/api/src/escala/efetivo-da-corporacao.ts` (o `alocacaoId` na `Ocupacao` e o `saiu` nas linhas; a opção `agrupar` da decisão A).
- Teste: `apps/api/test/efetivo-da-corporacao.test.ts`. Para montar a permuta autorizada, copiar o jeito dos testes da 6.97 (achar com `grep -rln "permuta_item" apps/api/test`).

**Interfaces:**
- Produz:
  - `montarEfetivoComPrevias(c, usuarioId, unidadeId, dia, opcoes?: { agrupar?: 'letra' | 'horario' })`, com a mesma saída;
  - a linha ocupada com `saiu?: { posto; nomeGuerra; matricula }`.

- [ ] **Step 1: os testes falhando:**
  - `'a alocação numa permuta autorizada leva quem saiu, com a matrícula (6.161.3)'`: a linha de quem entrou tem `saiu: { posto, nomeGuerra, matricula }` do militar original; a linha sem permuta não tem o campo.
  - `'com agrupar: horario, a mesma guarnição no mesmo horário com letras diferentes é um cartão só, com as vagas sobre todos (6.161.3)'`: dois serviços com o turno 08:00–20:00, um de letra A e outro de letra B; a ABT tem Chefe e Motorista com mínimo 1; o Chefe está num serviço e o Motorista no outro. Esperado: `turnos.length === 1` e um cartão sem vaga. Sem a opção, continuam os dois blocos de hoje.
- [ ] **Step 2:** `pnpm --filter api exec vitest run test/efetivo-da-corporacao.test.ts` e ver falhar.
- [ ] **Step 3: implementar** as decisões A e E.
- [ ] **Step 4:** ver passar. Depois, `pnpm --filter api exec vitest run test/efetivo test/permutas test/grade` verdes (os outros que usam `permutasAutorizadas`).
- [ ] **Step 5: commit** `6.161.3: o efetivo do dia diz quem saiu pela permuta e agrupa pelo horário`.

### Task 2: a folha do turno, versão 2

**Arquivos:**
- Modificar: `apps/api/src/documentos/folha.ts` e `apps/api/src/documentos/textos.ts` (`entrouPorPermuta: 'entrou por permuta'`, `saiu: 'saiu'`).
- Teste: `apps/api/test/documentos-folha.test.ts`.

**Interfaces:**
- Produz:
  ```ts
  export type LinhaDaGuarnicao =
    | { funcao: string; vaga: true }
    | { funcao: string; vaga: false; posto: string; nome: string; matricula: string; servico: string; saiu: { posto: string; nome: string; matricula: string } | null };
  export type GuarnicaoNaFolha = { nome: string; viatura: string | null; horario: string | null; linhas: LinhaDaGuarnicao[] };
  // BlocoDaFolha: { tipo: 'turno'; titulo: string; horario: string; guarnicoes: GuarnicaoNaFolha[] } (mesma forma, GuarnicaoNaFolha nova)
  // Documento.assinatura: Assinatura | null; Cabecalho.estado com `aviso` na prévia (decisão H)
  ```
  As fontes ganham `italico` (`StandardFonts.HelveticaOblique`), e o `Estilo` ganha `italico?: boolean`.

- [ ] **Step 1: os testes falhando** (com o `registro` de textos e, da 6.161.2, o de `fios`):
  - `'o turno é uma tabela da largura da folha: os títulos das colunas, a guarnição com a plaquinha e o horário próprio (6.161.3)'`:
    - aparecem `Guarnição`, `Função`, `Grad.`, `Nome`, `Matrícula` e `Serviço`;
    - o texto da sigla (`ABT`) fica dentro da coluna da guarnição (com `x` menor que o do texto da coluna Função) e abaixo do nome dela;
    - `8h às 16h` aparece;
    - não aparecem `ATIVADA` nem `NÃO ATIVADA`.
  - `'nada é cortado: o nome e a função longos quebram a linha (6.161.3)'`: com a função `'Auxiliar de Linha de Combate a Incêndio'` e o nome `'LUIZ FERNANDO DE ALBUQUERQUE CAVALCANTI'`, nenhum texto termina com `…`, e a soma dos pedaços desenhados dá o texto inteiro (Review Focus 3).
  - `'a permuta: entrou por permuta ao lado do nome e, embaixo, saiu com o nome riscado (6.161.3)'`:
    - aparecem `entrou por permuta`, `saiu` e o nome de quem saiu;
    - existe um fio de 0,75 pt (1 px) que cruza o nome de quem saiu: `x1` no começo do nome e `x2` no fim;
    - o nome de quem saiu fica abaixo do de quem entrou.
  - `'o fio de 2 px entre as guarnições, e não antes da primeira (6.161.3)'`: com três guarnições, há dois fios de `2 * 0.75` pt da cor preta (#111) entre as linhas da tabela.
  - `'a vaga sai em itálico cinza (6.161.3)'`: o registro passa a guardar `italico` em cada texto, e `vaga` sai com `italico: true`.
  - `'sem assinatura, o documento termina no último turno (6.161.3)'`: com `assinatura: null`, não aparece `Comandante da 1ª SB`.
  - `'a prévia sem aviso: o carimbo e a marca d'água, sem a caixa nem "pode mudar…" (6.161.3)'`:
    - com `{ previa: true, sigla: '1ª SB', aviso: false }`, aparecem `Prévia` e `PRÉVIA`, e não aparecem `pode mudar até o dia do serviço` nem o texto do aviso;
    - com `aviso: true`, aparecem os dois (o comportamento da escala do mês).
  - `'um turno que não cabe no resto da folha vai inteiro para a seguinte; o maior que uma folha se parte entre guarnições, com o título e o cabeçalho repetidos (6.161.3)'`: as linhas de uma guarnição ficam todas na mesma página, e todo texto fica com `y >= 50` (Review Focus 5).
  - Os testes antigos do turno (`ATIVADA`, as duas colunas) passam para a forma nova ou saem. O da escala do mês fica com `aviso: true`.
- [ ] **Step 2:** `pnpm --filter api exec vitest run test/documentos-folha.test.ts` e ver falhar.
- [ ] **Step 3: implementar** as decisões F, G, H e I na folha: `turno()` novo; saem `guarnicao()`, `altoDaGuarnicao()` e o par de colunas; o `assinatura()` só com assinatura; o `cabecalho()` e o `aviso()` pela flag. Para o ícone de troca, `drawSvgPath` com os quatro traços do SVG do mockup (`M7 4 3 8l4 4`, `M3 8h14`, `m17 20 4-4-4-4`, `M21 16H7`) na escala de 12 px sobre 24, sem preenchimento.
- [ ] **Step 4:** ver passar. `pnpm typecheck`.
- [ ] **Step 5: commit** `6.161.3: a folha do turno do dia, sem nada cortado, com a permuta e sem a assinatura`.

### Task 3: o documento do dia nos dois turnos

**Arquivos:**
- Modificar: `apps/api/src/documentos/efetivo-do-dia.ts`. A escala do mês (`escala-do-mes.ts`) só passa a mandar `aviso: true`.
- Teste: `apps/api/test/documentos-rotas.test.ts`, no `describe('o PDF do efetivo do dia')`.

**Interfaces:**
- Consome: `montarEfetivoComPrevias(…, { agrupar: 'horario' })` e o `saiu` (Task 1); `GuarnicaoNaFolha` e o cabeçalho (Task 2); `metaDoDia` (`efetivo/meta.ts`).
- Produz: `turnoDoDia(inicio: string): 'A' | 'B'` e `horarioProprio(inicio: string, fim: string, turno: 'A' | 'B'): string | null`, exportadas para teste.

- [ ] **Step 1: os testes falhando:**
  - Em `'cada cartão obedece aos "Dias no documento"…'`:
    - `guarnicoes14.map((g) => [g.nome, g.viatura, g.horario])` passa a ser `[['ABT', 'ABT 01', null]]`;
    - as linhas passam a ser `[['Chefe', 'SOUSA', 'Pronto'], ['Motorista', 'ROCHA', 'Pronto']]` (o serviço sem "· prévia");
    - `d14.blocos.map((b) => b.tipo)` é `['turno']`, sem a `nota`;
    - o bloco é `{ titulo: 'Turno A', horario: '8h às 20h' }`;
    - `d14.subtitulo` é `diaPorExtenso(dia(14))`, e `d14.assinatura` é `null`.
  - Em `'no último dia do mês…'`:
    - acrescentar: o bloco `Turno B` (`'20h às 8h'`) tem a guarnição da Madrugada com `horario: '6h às 8h'` (Review Focus 2);
    - o cabeçalho passa a ser `{ previa: true, sigla: '1ª SB', aviso: false }`.
  - Teste novo: `'a ordem no turno: a meta do dia primeiro, depois a hora de início (6.161.3)'`.
    - Duas guarnições no Turno A: uma às 08h e fora da meta, outra às 10h e na meta do dia (`gravarMetaDoDia`).
    - A da meta vem primeiro. Sem meta, vem a das 08h.
  - Teste novo de unidade: `turnoDoDia('08:00') === 'A'`, `('19:59') === 'A'`, `('20:00') === 'B'`, `('06:00') === 'B'`; `horarioProprio('08:00', '20:00', 'A') === null`, `('20:00', '08:00', 'B') === null`, `('08:00', '16:00', 'A') === '8h às 16h'`.
- [ ] **Step 2:** `pnpm --filter api exec vitest run test/documentos-rotas.test.ts` e ver falhar.
- [ ] **Step 3: implementar** as decisões B, C e D e os pontos 5 a 8 do retorno do usuário. A regra dos "Dias no documento" por cartão (`g.ativada || regra === 'todos'`) e o cálculo da prévia (`previas`) não mudam. O turno sem nenhuma guarnição no documento não aparece.
- [ ] **Step 4:** ver passar. `pnpm --filter api test` inteiro e `pnpm typecheck`.
- [ ] **Step 5: commit** `6.161.3: o efetivo do dia em dois turnos, na ordem da meta`.

### Fim

- [ ] `pnpm test && pnpm typecheck && pnpm build:vercel` verdes.
- [ ] No site local, com dados fictícios parecidos com os do mockup, gerar três PDFs e comparar lado a lado com `efetivo-em-pdf.html`:
  - um dia com Turno A e Turno B, uma guarnição de horário próprio, uma vaga, uma permuta e nomes longos;
  - o mesmo dia em prévia e publicado;
  - um turno que não cabe numa folha.
- [ ] Listar no resumo os desvios do mockup: os dois de cima e qualquer outro.
- [ ] Enviar a branch e o resumo à PLANEJAMENTO.
