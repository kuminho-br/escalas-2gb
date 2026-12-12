# 6.179: exportar as cotas do mês em planilha

> **Para quem executa:** use superpowers:executing-plans. Cada tarefa tem o seu ciclo de teste. Rode os testes por pacote, um de cada vez. Antes de enviar a branch: `pnpm test && pnpm typecheck && pnpm build:vercel`. **Tela (Tarefa 2):** ative também a skill `frontend-design:frontend-design`. Não há mockup: siga a janela de exportação do Pecúlio (`apps/web/src/componentes/peculio/ExportarMilitares.tsx`).

**Objetivo:** a tela Cotas ganha o botão "Exportar". Ele baixa uma planilha .xlsx com os serviços prestados nas cotas do mês. Ela serve para montar os relatórios de pagamento do PJES e das diárias, que hoje são feitos à mão.

**Origem:** item 189 do pool da VALIDAÇÃO, modelado com o usuário e aprovado por ele em 12/12/2026. **É urgente:** o usuário mandou que fosse a próxima entrega da fila. Os exemplos que ele mandou têm nomes, matrículas e CPFs reais e não entram em lugar nenhum. Nenhum teste, foto ou mockup os usa.

**Spec (a modelagem aprovada):**
1. **O botão "Exportar"** fica na tela Cotas (`apps/web/src/routes/_app/cotas.tsx`). Ele abre uma janela como a da exportação do Pecúlio (6.54), e a planilha é feita com ExcelJS.
2. **No alto da janela, a forma da linha:**
   - (a) uma linha por serviço prestado, isto é, por alocação no serviço da cota;
   - (b) uma linha por militar e por cota, com as somas. Quem tirou PJES e diária fica com duas linhas.
3. **Abaixo, as cotas do mês**, com caixas de marcar. Todas vêm marcadas.
4. **Os campos ficam em grupos recolhíveis**, um por tabela ligada, cada um com caixas de marcar:
   - **Militar:** os campos da exportação do Pecúlio, com os mesmos rótulos;
   - **Serviço:** nome, tipo (PJES ou diária) e rótulo da impressão;
   - **Turno:** letra, início, término e horas;
   - **Dia:** data, quantidade de cotas e "afastado no dia" (o tipo do afastamento, se houver).
5. **Na forma (b),** os grupos Turno e Dia ficam desligados, porque a data e o turno variam. Saem o total de cotas e a contagem de serviços.
6. **A quantidade de cotas** segue a regra da planilha oficial do PJES: 1 para o serviço de 12 h e 2 para o de 24 h. O contador da tela (RN-114) conta 1 por alocação, e os dois números podem divergir no serviço de 24 h. Essa diferença é esperada.
7. **"Afastado no dia":** a planilha oficial avisa que quem tem afastamento lançado não recebe o PJES. Desde a 6.175 dá para manter o serviço durante um afastamento, e o campo deixa isso visível a quem confere.
8. **O CPF e os dados pessoais seguem a visão da ficha** (as camadas da 6.11), como no Pecúlio: o que a pessoa não vê sai vazio.
9. **Ficam de fora** as colunas que o sistema ainda não tem: NUM_VINC, código e título do PJES, valor da cota por posto, OBM do serviço e tipo de serviço.

**Branch:** `fase6-179-exportar-cotas`. Sem migração.

## Decisões da PLANEJAMENTO (leves, listadas para o usuário)

- **A. Quem exporta:** quem vê a tela Cotas. A regra é a do `GET /unidades/:u/cotas`, `exigirLeituraDaEscala`. As células do militar seguem a visão da ficha, pela lotação dele.
- **B. As linhas:** as mesmas alocações que a tela Cotas conta em "Distribuídas". São as alocações da unidade no serviço da cota, no mês, pelo serviço em vigor (6.98.6), em qualquer escala e em qualquer estado.
  - O número de linhas da forma (a) bate com "Distribuídas".
  - Uma alocação com acúmulo é um serviço só, e uma linha só.
- **C. A quantidade de cotas de uma linha:** as horas do turno divididas por 12, arredondadas para cima, com mínimo de 1. Os turnos de 8 h e de 12 h valem 1, e o de 24 h vale 2. A mesma regra vale para PJES e diária.
- **D. A lotação** é a do militar no dia do serviço, pelo rastreio vigente na data. Na forma (b), vale a do último serviço dele no mês. Ela sai com o rótulo da exportação do Pecúlio (o caminho de siglas, 6.57).
- **E. A ordem das linhas:**
  - na forma (a): pela prioridade da cota, depois pela data e pela hora de início, depois por posto, antiguidade e nome de guerra;
  - na forma (b): pela prioridade da cota, depois por posto, antiguidade e nome de guerra.
- **F. A primeira coluna é sempre `Nº`** (1, 2, 3…), como nas duas planilhas oficiais. O resto sai na ordem dos grupos e dos campos.
- **G. Os campos que vêm marcados** imitam a planilha do PJES:
  - Militar: `POSTO/GRAD`, `MATRÍCULA`, `NOME COMPLETO` e `LOTAÇÃO`;
  - Serviço: `SERVIÇO`;
  - Turno: `INÍCIO` e `TÉRMINO`;
  - Dia: `QT. COTAS` e `AFASTADO NO DIA`;
  - Soma, na forma (b): `TOTAL DE COTAS` e `SERVIÇOS`.
- **H. O arquivo:**
  - o nome é `cotas-<aaaa-mm>.xlsx`, e a aba se chama `COTAS`;
  - o limite é de 5.000 linhas, o mesmo do Pecúlio. Acima dele, a frase é `Mais de 5000 linhas. Marque menos cotas.`;
  - sem nenhuma linha, a planilha sai só com o cabeçalho.
- **I. "Afastado no dia"** traz o nome do tipo do afastamento que cobre a data do serviço, com a regra da 6.175.1: com dois, vale o de início mais antigo. Na forma (b) o campo não existe; para conferir, use a forma (a).
- **J. Depois da 6.178** (a sobra da cota), a linha só da sobra também entra na lista das cotas da janela. O plano da 6.178 traz isso.

## Global Constraints

- Nenhum dado real: testes só com nomes, matrículas e CPFs fictícios, e a marca `de_teste` na API.
- **Os textos, exatos:**
  - o botão: `Exportar`;
  - o título da janela: `Exportar as cotas de <mês por extenso>`, por exemplo `Exportar as cotas de dezembro de 2026`;
  - as formas: `Uma linha por serviço prestado` e `Uma linha por militar em cada cota`;
  - os grupos: `Militar`, `Serviço`, `Turno`, `Dia` e `Soma`;
  - a nota da forma (b), embaixo dos grupos desligados: `Na linha por militar, a data e o turno variam: saem o total de cotas e o número de serviços.`;
  - o botão da janela: `Baixar planilha`;
  - sem cota no mês, o botão "Exportar" fica desligado, com a dica `Não há cotas neste mês.`.
- **Os rótulos das colunas**, em maiúsculas, como na exportação do Pecúlio:
  - Militar: os de `COLUNAS_DA_EXPORTACAO` (contratos), iguais;
  - Serviço: `SERVIÇO`, `TIPO DO SERVIÇO` (`PJES` ou `DIÁRIA`) e `RÓTULO DA IMPRESSÃO`;
  - Turno: `TURNO` (a letra), `INÍCIO` e `TÉRMINO` (`dd/mm/aaaa hh:mm`; o término cai no dia seguinte quando o turno passa da meia-noite) e `HORAS`;
  - Dia: `DATA` (`dd/mm/aaaa`), `QT. COTAS` e `AFASTADO NO DIA`;
  - Soma: `TOTAL DE COTAS` e `SERVIÇOS`.

## Review Focus

1. **O serviço de 24 h:** a linha sai com `QT. COTAS` igual a 2, e o número de linhas continua igual a "Distribuídas". Teste na Tarefa 1.
2. **O turno que passa da meia-noite:** um turno das 19h às 07h, no dia 10, sai com `INÍCIO` `10/12/2026 19:00` e `TÉRMINO` `11/12/2026 07:00`. Teste na Tarefa 1.
3. **O CPF que a pessoa não vê:** o militar de outra unidade, escalado aqui, sai com o CPF vazio para quem não vê o bloco dele. Para quem vê, o CPF sai. Teste na Tarefa 1.
4. **O serviço mantido num afastamento:** sai com `AFASTADO NO DIA` igual ao tipo (`Curso`). O mesmo militar num dia sem afastamento sai vazio. Teste na Tarefa 1.
5. **A forma (b) com PJES e diária:** o militar fica com duas linhas, cada uma com o total e a contagem da cota dela. Um pedido da forma (b) com um campo de Turno ou de Dia responde 400. Teste na Tarefa 1.

---

### Tarefa 1: o pedido e a planilha (contratos e API)

**Arquivos:**
- Criar: `pacotes/contratos/src/exportacao-das-cotas.ts`, exportado no `index.ts`.
- Criar: `apps/api/src/cadastros/exportar-cotas.ts`.
- Modificar: `apps/api/src/cadastros/cotas.ts`, com a rota `POST /unidades/:u/cotas/exportar`. Ela já está sob o `exigirSessao` de `/unidades/:u/cotas/*`.
- Modificar: `apps/api/src/visao/exportar.ts`. A conta da visão por lotação (`visaoDe` e `vê`, linhas 73-81 e 118-119) vira uma função exportada, usada pelas duas exportações sem mudar o comportamento do Pecúlio.
- Criar: `apps/api/test/exportar-cotas.test.ts`, que lê a planilha com ExcelJS, como os testes da 6.54.

**Interfaces:**
- Produz, em contratos:
  - `type GrupoDaExportacaoDasCotas = 'militar' | 'servico' | 'turno' | 'dia' | 'soma'`;
  - `CAMPOS_DA_EXPORTACAO_DAS_COTAS: readonly { rotulo: string; grupo: GrupoDaExportacaoDasCotas; bloco?: BlocoDaExportacao; padrao: boolean }[]`. O grupo `militar` repete os rótulos e os blocos de `COLUNAS_DA_EXPORTACAO`, e `padrao` segue a decisão G;
  - `LIMITE_DA_EXPORTACAO_DAS_COTAS = 5000`;
  - `PedidoDeExportacaoDasCotas = z.object({ mes: Mes, forma: z.enum(['servico', 'militar']), servicoIds: z.array(Id).min(1, 'Marque ao menos uma cota.'), colunas: z.array(z.enum(<rótulos>)).min(1, 'Marque ao menos um campo.') })`;
  - `quantidadeDeCotas(horas: number): number`, que dá `Math.max(1, Math.ceil(horas / 12))`.
- Produz, na API:
  - `exportarCotas(c: Consulta, usuarioId: string, unidadeId: string, pedido: PedidoDeExportacaoDasCotas, hoje: string): Promise<RespostaDaExportacao>`. `RespostaDaExportacao` é o tipo de `visao/exportar.ts`;
  - a visão extraída de `visao/exportar.ts`: `visaoDaExportacao(c: Consulta, usuarioId: string, hoje: string): (unidadeId: string | null, bloco: BlocoDaExportacao) => Promise<boolean>`.

- [ ] **Passo 1: os testes que falham.** O cenário é fictício: uma seção com uma cota de PJES (turnos de 12 h e de 24 h) e uma de diária, militares de nomes fictícios e um militar de outra unidade escalado aqui.
  - **A forma (a):**
    - o número de linhas é igual a "Distribuídas" de cada cota marcada;
    - a primeira coluna é `Nº`, de 1 a N;
    - os cabeçalhos são os rótulos pedidos, na ordem dos grupos;
    - a ordem das linhas segue a decisão E;
    - a cota não marcada não entra.
  - **Review Focus 1:** o serviço de 24 h sai com `QT. COTAS` 2, e o de 12 h com 1.
  - **Review Focus 2:** `INÍCIO` e `TÉRMINO` do turno que passa da meia-noite.
  - **Review Focus 3:** o CPF vazio para quem não vê o bloco e preenchido para quem vê, como no teste da 6.54.
  - **Review Focus 4:** `AFASTADO NO DIA` com o tipo, ou vazio.
  - **Review Focus 5:**
    - a forma (b) dá uma linha por militar e por cota, com `TOTAL DE COTAS` igual à soma de `QT. COTAS` e `SERVIÇOS` igual à contagem;
    - o pedido da forma (b) com `DATA` ou `INÍCIO` responde 400 com `Na linha por militar, a data e o turno variam: saem o total de cotas e o número de serviços.`;
    - o da forma (a) com `TOTAL DE COTAS` também responde 400, com `O total de cotas e o número de serviços só saem na linha por militar.`.
  - **O acesso:** quem não lê a escala da unidade recebe 403, e um `servicoIds` que não é de cota do mês da unidade recebe 400 com `Escolha cotas deste mês.`.
  - **A quantidade de cotas:** `quantidadeDeCotas(8)` é 1, `(12)` é 1 e `(24)` é 2. Teste em `pacotes/contratos/test`.
  - **O Pecúlio não muda:** os testes da exportação de militares continuam verdes, sem mudança.
- [ ] **Passo 2:** rode e veja falhar.
- [ ] **Passo 3: a implementação.**
  - **As linhas** usam o filtro de `escaladosDosServicos` (`cota-do-servico.ts:38-43`): `a.unidade_id = $1 and a.servico_id = any(<os serviços em vigor das cotas marcadas>)` no mês. Cada linha traz:
    - a alocação, com a data e o turno (letra, início e fim);
    - o serviço (nome, tipo e `rotulo_impressao`);
    - o militar com os campos da exportação do Pecúlio;
    - a lotação no dia, por um `left join lateral` no `rastreio` vigente na data, como a lotação da 6.54, mas pela data do serviço;
    - o tipo do afastamento, pela subconsulta da 6.175.1 (`efetivo-da-corporacao.ts`), pelo `a.data`.
  - **As horas do turno:** `(fim − início)`; quando o fim é menor ou igual ao início, soma 24 h.
  - **A forma (b)** agrupa em memória por militar e cota, a partir das linhas da forma (a).
  - **O cabeçalho** usa o `cabecalho` de `importacao/modelo.ts`, como a 6.54. `MATRÍCULA` e `CPF` saem como texto.
  - **A rota:** valida com `PedidoDeExportacaoDasCotas` e confere `exigirLeituraDaEscala`. Ela responde como a de `/api/consulta/militares/exportar`: o mesmo `Content-Type` e o arquivo no corpo.
- [ ] **Passo 4:** rode os testes de contratos e da api, um pacote por vez. Tudo verde.
- [ ] **Passo 5:** commit.
  `git commit -m "6.179: a planilha das cotas do mês, por serviço prestado ou por militar"`

### Tarefa 2: o botão e a janela (site)

**Arquivos:**
- Criar: `apps/web/src/componentes/cotas/ExportarCotas.tsx`.
- Modificar: `apps/web/src/routes/_app/cotas.tsx`. O botão `Exportar` entra ao lado de `Copiar do mês anterior` (linha 89). Ele aparece também para quem só consulta.
- Criar: `apps/web/src/__testes__/exportar-cotas.test.tsx`.

**Interfaces:**
- Usa:
  - `CAMPOS_DA_EXPORTACAO_DAS_COTAS`, `PedidoDeExportacaoDasCotas` e a rota `POST /api/unidades/:u/cotas/exportar` (Tarefa 1);
  - `baixarArquivo` de `@/api/cliente`;
  - as cotas do mês, que a tela já tem (`consultaCotas`).

- [ ] **Passo 1: os testes que falham.**
  - **O botão:** sem cotas no mês, fica desligado com a dica `Não há cotas neste mês.`.
  - **A janela:**
    - abre com o título `Exportar as cotas de dezembro de 2026`;
    - a forma `Uma linha por serviço prestado` vem marcada;
    - todas as cotas vêm marcadas;
    - os campos da decisão G vêm marcados.
  - **Os grupos:** "Militar" abre e fecha, e marcar `CPF` o acrescenta ao pedido.
  - **A forma (b):**
    - escolher `Uma linha por militar em cada cota` desliga as caixas de Turno e de Dia e mostra a nota;
    - o grupo Soma fica ligado;
    - o pedido não leva campos de Turno nem de Dia.
  - **Baixar planilha:**
    - manda `{ mes, forma, servicoIds, colunas }` e baixa `cotas-2026-12.xlsx`;
    - sem nenhuma cota ou nenhum campo marcado, o botão fica desligado;
    - o erro da API aparece na janela, como na exportação do Pecúlio.
- [ ] **Passo 2:** rode e veja falhar.
- [ ] **Passo 3: a implementação.** Siga `ExportarMilitares.tsx`: o diálogo, o `Radio` da forma, o `Checkbox` e o aviso de erro. Os grupos recolhíveis seguem o padrão que a interface já usa em outras telas (`PlanilhaDaEstrutura.tsx` ou `NotasDoMilitar.tsx`). Cada grupo mostra no título quantos campos estão marcados.
- [ ] **Passo 4:** rode os testes do web, depois `pnpm typecheck` e `pnpm build:vercel`.
- [ ] **Passo 5:** commit.
  `git commit -m "6.179: o botão Exportar da tela Cotas"`

## Para a VALIDAÇÃO

**Antes de testar:** use o Laboratório ou uma seção de teste, com uma cota de PJES e uma de diária no mês e alguns militares fictícios escalados nelas.

1. **A planilha por serviço prestado.**
   - Em Cotas, toque em `Exportar` e depois em `Baixar planilha`, sem mudar nada.
   - A planilha `cotas-<aaaa-mm>.xlsx` tem uma linha por serviço, com Nº, posto, matrícula, nome completo, lotação, serviço, início, término, quantidade de cotas e "afastado no dia".
   - O número de linhas de cada cota é igual a "Distribuídas" na tela.
2. **O serviço de 24 h** sai com quantidade de cotas 2.
3. **O turno da noite**, das 19h às 7h, sai com o término no dia seguinte.
4. **A planilha por militar.**
   - Escolha `Uma linha por militar em cada cota`. Os grupos Turno e Dia ficam desligados.
   - A planilha tem uma linha por militar em cada cota, com o total de cotas e o número de serviços.
   - Quem tirou PJES e diária aparece duas vezes.
5. **Os campos.** Abra o grupo "Militar" e marque o CPF. O CPF sai na planilha, e sai vazio para o militar cuja ficha você não pode ver.
6. **O afastamento.** Um militar que manteve o serviço num afastamento sai com o tipo (por exemplo, `Curso`) em "afastado no dia".
7. **Só uma cota.** Desmarque uma das cotas: só a outra sai.
