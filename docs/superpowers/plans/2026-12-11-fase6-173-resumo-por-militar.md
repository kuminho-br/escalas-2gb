# 6.173: o resumo por militar no PDF da escala do mês

> **Para quem executa:** use superpowers:executing-plans. Cada tarefa tem o seu ciclo de teste. Rode os testes por pacote, um de cada vez (a geração de PDF pesa). Antes de enviar a branch: `pnpm test && pnpm typecheck && pnpm build:vercel`. **Tela e PDF:** ative também a skill `frontend-design:frontend-design`. A fidelidade ao mockup é de quase gabarito: liste os desvios no resumo da entrega.

**Objetivo:** o PDF da escala do mês ganha, depois da tabela e antes da assinatura, o **"Resumo por militar"**: uma linha por militar com ao menos um serviço nesta escala no mês, por antiguidade, com os serviços dele. Um campo novo no cadastro da escala liga e desliga o resumo. O PDF do Efetivo do dia não muda.

**Origem:** item 173 do pool da VALIDAÇÃO. A DESIGN fez o design, o usuário o aprovou em 11/12/2026, e ele mandou enviar direto à PLANEJAMENTO.

**Spec e mockup:** `docs/telas/refatoracao/visualizacao/resumo-por-militar.html`, `.css` e `.js` (levados à main junto com este plano). O mockup abre na combinação aprovada (forma B, etiquetas).
- A classe `.rm-lin` e as seguintes do `.css` são o resumo.
- `montarDoc` do `.js` é a paginação.
- `montarForm` é o campo do cadastro.

**Depende da 6.161.4** (mexe em `folha.ts`). Começa da main com ela já mesclada.

**Branch:** `fase6-173-resumo-por-militar`. **Migração:** `0093_escala_resumo_por_militar.sql` (a próxima livre; a PLANEJAMENTO aplica depois do deploy).

## Global Constraints

- **Os textos, exatos:**
  - o campo, logo depois de "Dias no documento": `Resumo por militar no documento`, com os botões `Sim` / `Não` (`aria-pressed`, em grupo com `aria-label` igual ao rótulo);
  - a ajuda do campo: `Depois da tabela, uma linha por militar escalado, com os serviços dele no mês.`;
  - o título: `Resumo por militar`, e ao lado `N militares, por antiguidade` (com 1: `1 militar, por antiguidade`);
  - o título na folha seguinte: `Resumo por militar · continuação`;
  - o cabeçalho das colunas: `Militar`, `Matrícula`, `Total`, `Dias e turnos`;
  - um serviço: `02 1º turno`. O dia vai com dois algarismos e em negrito, e o turno pelo `ORDEM_DO_TURNO` da letra da faixa.
- **O campo começa em Sim** nas escalas que já existem e nas novas (decisão do usuário).
- **O resumo não depende de "Militares no documento"**, que fala das vagas da tabela.
- **A ordem é por antiguidade**, do mais antigo ao mais moderno, com `compararAntiguidade` do motor.
- **Os números da folha vêm do `.css` do mockup**, convertidos com `PX`:
  - **Título:** 16 px em negrito, com o texto ao lado em 11,5 px `#555`. Fio preto de 2 px embaixo.
  - **Cabeçalho das colunas:** 10 px `#777`, fio preto de 1 px embaixo.
  - **Linha de cada militar:** 7 px em cima e embaixo, 6 px dos lados, 8 px entre as colunas, fio `#DADADA` entre as linhas. A 1ª, a 3ª etc. têm fundo `#F5F5F6`.
  - **Militar:** posto em maiúsculas `#333`, nome de guerra em negrito, 11 px, ALINHADO À DIREITA e sem quebra. A coluna tem a largura do nome mais longo desta escala, medida com a fonte.
  - **Matrícula:** `#444`, justa.
  - **Total:** o número de serviços, 12 px, negrito, centralizado, coluna de 24 px.
  - **Dias e turnos:** o resto da largura.
  - **Etiqueta:** contorno `#BDBDBD` de 1 px, cantos de 3 px (`drawSvgPath` com o retângulo arredondado), fundo branco, 6 px dos lados, altura de 15 px. Entre etiquetas, 5 px na linha e 4 px entre as linhas. A etiqueta nunca se parte na quebra.
  - **Espaço antes do resumo:** 22 px.

## Review Focus

1. **O acúmulo:** o militar que ocupa duas funções no mesmo turno (a vaga e o acúmulo) tem um serviço só. Conta-se por alocação (`alocacaoId`), e não por linha da tabela. Teste na Tarefa 1.
2. **A permuta autorizada:** o serviço conta para quem entrou, e quem saiu não o tem. Teste na Tarefa 1.
3. **O nome muito longo:** a coluna Militar cresce até 45% da largura útil. Passou disso, o nome é cortado com "…", como a assinatura da 6.161.4. Teste na Tarefa 2.
4. **A escala sem ninguém escalado no mês** (só vagas vazias): o resumo não aparece, nem o título, e a assinatura vem logo depois da tabela. Teste na Tarefa 2.
5. **A linha que não cabe no resto da folha:**
   - vai inteira para a seguinte, com o título de continuação e o cabeçalho das colunas;
   - a assinatura vem depois do resumo e vai para a folha seguinte se não couber;
   - nenhum texto passa do pé.
   Teste na Tarefa 2.

---

### Tarefa 1: o campo no cadastro e as linhas do resumo

**Arquivos:**
- Criar: `apps/api/banco/migracoes/0093_escala_resumo_por_militar.sql`, `apps/api/src/documentos/resumo-por-militar.ts`, `apps/api/test/resumo-por-militar.test.ts`
- Modificar:
  - contrato: `pacotes/contratos/src/escalas.ts`;
  - API: `apps/api/src/cadastros/escalas.ts` (`carregarEscala` e o `PUT` da identificação) e `apps/api/src/cadastros/adaptacao.ts:60-61` (a cópia da escala);
  - site: `apps/web/src/routes/_app/escalas/$id.tsx` (o campo depois de "Dias no documento").
- Testes: `apps/api/test/escalas.test.ts` e os testes do site da ficha da escala. As fixtures de `Escala` ganham `resumoPorMilitar: true`.

**Interfaces:**
- Produz:
  - no banco, `escala.resumo_por_militar boolean not null default true`;
  - `DadosEscala.resumoPorMilitar: z.boolean().optional()`: sem o campo, a edição não muda;
  - `Escala.resumoPorMilitar: boolean`;
  - `type LinhaDoResumo = { posto: string; nome: string; matricula: string; servicos: { dia: number; turno: string }[] }`;
  - `resumoPorMilitar(dias: DiaDaEscala[], antiguidade: Map<string, { postoOrdem: number; antig: number | null }>): LinhaDoResumo[]`, função pura. `turno` é `'1º'`, `'2º'`…

- [ ] **Passo 1: escrever os testes que falham.**
  - **`resumo-por-militar.test.ts`**, com dias montados à mão e militares fictícios:
    - cada militar com ao menos um ocupante vira uma linha, na ordem de `compararAntiguidade`;
    - os serviços vêm por dia e, no mesmo dia, o 1º turno antes do 2º;
    - Review Focus 1: o acúmulo no mesmo turno (o mesmo `alocacaoId`, com `acumuloId`) conta um serviço;
    - quem está sem posto (`semPosto`) também conta;
    - a vaga vazia não cria linha;
    - sem ocupante nenhum, a lista é vazia.
  - **Review Focus 2, na API:** depois de uma permuta autorizada entre dois militares fictícios, a linha de quem entrou tem o serviço, e a de quem saiu não.
  - **O cadastro:**
    - a escala que já existia antes da migração fica com `resumoPorMilitar: true`, e a nova também;
    - o `PUT` com `resumoPorMilitar: false` grava, e sem o campo não muda;
    - a cópia da adaptação leva o valor.
  - **O site:**
    - o grupo `Sim` / `Não` aparece logo depois de "Dias no documento", com a ajuda exata;
    - `Não` e salvar mandam `resumoPorMilitar: false`.

- [ ] **Passo 2: rodar e ver falhar.**
  Comando: `pnpm --filter api exec vitest run test/resumo-por-militar.test.ts test/escalas.test.ts`. Esperado: FAIL.

- [ ] **Passo 3: implementar.**
  - A migração: `add column if not exists`.
  - `resumoPorMilitar` junta os ocupantes de `guarnicoes[].funcoes[].ocupantes` e de `semPosto`, por `militarId` e, dentro do militar, por `alocacaoId`.
  - O campo do site segue o `montarForm` do mockup: dois botões com `aria-pressed`.

- [ ] **Passo 4: rodar e ver passar.**
  Comando: `pnpm --filter contratos test`, `pnpm --filter api test` e `pnpm --filter web test`, um de cada vez. Esperado: PASS.

- [ ] **Passo 5: commit.**
  `git commit -m "6.173: o campo do resumo por militar e as linhas do resumo"`

### Tarefa 2: o resumo desenhado no PDF

**Arquivos:**
- Modificar: `apps/api/src/documentos/folha.ts` (o bloco novo e a paginação) e `apps/api/src/documentos/escala-do-mes.ts` (`documentoDaEscala` lê o campo e a antiguidade e põe o bloco).
- Testes: os testes do PDF da escala do mês na API (os que usam `registro` e `fios` de `desenharFolhas`).

**Interfaces:**
- Usa: `LinhaDoResumo` e `resumoPorMilitar` (Tarefa 1).
- Produz: `BlocoDaFolha` ganha `{ tipo: 'resumo'; linhas: LinhaDoResumo[] }`, desenhado depois da tabela do mês e antes da assinatura.

- [ ] **Passo 1: escrever os testes que falham** (pelo `registro` de textos e fios).
  - **Com o campo em Sim:**
    - depois da tabela, aparece `Resumo por militar` com `N militares, por antiguidade`, os quatro títulos das colunas e uma linha por militar;
    - o texto de cada militar termina no mesmo `x`, porque é alinhado à direita;
    - `Total` diz o número de serviços.
  - **Com o campo em Não:** nada do resumo.
  - **Review Focus 4:** sem ninguém escalado, nada do resumo, e a assinatura logo depois da tabela.
  - **Review Focus 5:** com militares fictícios suficientes para passar da folha:
    - a folha seguinte começa com `Resumo por militar · continuação` e o cabeçalho das colunas;
    - nenhuma linha de militar tem textos em duas folhas;
    - nenhum texto passa do pé;
    - a assinatura vem depois da última linha.
  - **Review Focus 3:** com um nome que passa de 45% da largura, o texto termina em "…" e cabe na coluna.
  - **A prévia:** o resumo aparece com o carimbo e a marca d'água de sempre.

- [ ] **Passo 2: rodar e ver falhar.** Esperado: FAIL.

- [ ] **Passo 3: implementar.**
  - **A coluna Militar:** a largura é a do maior `widthOfTextAtSize` do posto e do nome, com o limite da Review Focus 3.
  - **As etiquetas:** o algoritmo que a assinatura e os tamanhos não determinam é a quebra. As etiquetas vão da esquerda para a direita. Quando a próxima não cabe no que resta da linha, ela começa a linha seguinte. A altura da linha do militar é a das linhas de etiquetas mais os 7 px de cima e de baixo. Essa altura decide se a linha cabe na folha.
  - **A assinatura:** segue a regra de hoje (vai para a folha seguinte se não couber).

- [ ] **Passo 4: rodar e ver passar.**
  Comando: `pnpm --filter api test`. Depois, `pnpm typecheck` e `pnpm build:vercel`. Esperado: PASS e exit 0.

- [ ] **Passo 5: conferir à vista.**
  - Gere o PDF de uma escala fictícia com uns 20 militares, um deles com 25 serviços e outro com o nome longo.
  - Compare com o mockup aberto na forma B, com etiquetas.
  - Liste os desvios. Já se sabe de um: a fonte é a Helvetica, e não a estreita, como na 6.161.

- [ ] **Passo 6: commit.**
  `git commit -m "6.173: o resumo por militar no PDF da escala do mês"`

## Para a VALIDAÇÃO

- **Configurações › Escalas › Identificação e publicação:** o campo `Resumo por militar no documento` aparece em Sim.
- **O PDF de uma escala publicada:** o resumo depois da tabela, por antiguidade, com as etiquetas `02 1º turno`. O total bate com a contagem da tabela.
- **Um militar com muitos serviços:** as etiquetas quebram dentro da coluna, e a linha não se parte entre as folhas.
- **Com o campo em Não:** o PDF fica como antes.
- **A prévia:** o resumo aparece com o carimbo.
