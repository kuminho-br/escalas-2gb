# 6.161: o documento em PDF gerado pelo servidor — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. A folha e a tela: ativar também a skill `frontend-design:frontend-design`.

**Goal:** o servidor gera o PDF de dois documentos, a escala do mês (uma escala, um mês) e o efetivo do dia (as escalas da unidade num dia de serviço). Guarda cada documento gerado e mostra, num painel, o histórico dos documentos da unidade.

**Architecture:**
- Um módulo novo, `apps/api/src/documentos/`, separa as responsabilidades:
  - montar os dados de cada documento, a partir da Escala do mês (6.160) e do Efetivo do dia (6.158);
  - desenhar a folha A4 em retrato com `pdf-lib`;
  - guardar o resultado na tabela `documento_gerado`, que existe desde a migração 0005 e nunca foi usada.
- No site, o botão "Gerar PDF" entra no Efetivo do dia e na escala aberta, e abre o painel do documento, com o histórico.
- Uma migração adapta a `documento_gerado`.

**Tech Stack:** Hono, Postgres, `pdf-lib` 1.17.1 (nova dependência da API), React, Vitest.

**Spec:** o mockup aprovado em 09/12/2026, seção "O documento em PDF (161)" de `docs/telas/refatoracao/visualizacao/`, na branch `docs-manual-visualizacao`. A seção está nas funções `cabFolha`, `docMes`, `docDia` e `painelDoc` do `visualizacao.js` e nas classes `vz-folha*`, `vz-tab`, `vz-doc*` e `vz-roster` do `visualizacao.css`. A decisão está em `docs/decisoes.md`, 09/12/2026, item 161.

## Pendente antes da Task 5

**O nome e o posto do comandante** ainda não têm lugar no cadastro da unidade. É uma decisão de estrutura, a avaliar com a DOMÍNIO, e a Task 5 só começa depois dela.

As Tasks 1 a 4 e a 6 não dependem dessa decisão. Elas usam `comandanteDaUnidade`, que, até a Task 5, devolve `null`. Com `null`, a folha sai com a linha da assinatura e "Comandante da {sigla}", sem o nome.

## Global Constraints

- **Ordem:** começar depois da 6.158 e da 6.160 estarem na `main`. Esta entrega usa a montagem do Efetivo do dia e a função `diasDoDocumento` dos contratos.
- **Folha:**
  - A4 em retrato (595,28 × 841,89 pt), margens de 40 pt;
  - fontes Helvetica e Helvetica-Bold do `pdf-lib` (`StandardFonts`), sem arquivo de fonte;
  - preto e branco, com o vinho `#8E1B1B` como única cor de acento. O âmbar fica só no aviso da prévia, como no mockup.
- **Cabeçalho, em toda folha:**
  - o brasão à esquerda: `apps/web/public/brasao-cbmpe.png`, copiado como base64 para `apps/api/src/documentos/brasao.ts`, para não depender de ler arquivo no Vercel;
  - "Estado de Pernambuco", "Secretaria de Defesa Social" e "Corpo de Bombeiros Militar de Pernambuco" (em negrito);
  - a linha da unidade: as duas siglas de `unidadesDoCabecalho` (`apps/api/src/permutas/texto-do-documento.ts`) unidas por " / ", depois " · {cidade}" (`enderecoEmVigor`) e " · {sigla da Diretoria Integrada de cima}". A cidade ou a DInter que faltar sai da linha.
  - à direita: "Publicada" em negrito e "em dd/mm/aaaa" (o `em` do estado); na prévia, o carimbo "Prévia" e "pode mudar até o dia do serviço".
- **Título:** a barra vinho à esquerda e o texto grande.
  - Na escala do mês, o título é o `titulo` do cadastro. Embaixo: "{Mês} de {aaaa} · {n} dias com escalados", ou "· todos os dias do mês".
  - No efetivo do dia, o título é "Efetivo do dia · {sigla}". Embaixo: "{dia por extenso} · das 8h às 8h de {dia seguinte}".
  - Da segunda folha em diante, o título leva "· continuação".
- **A prévia leva três marcas:**
  1. o carimbo no cabeçalho;
  2. a marca d'água "PRÉVIA", atravessada a 35°, com opacidade de 0,08, em toda folha;
  3. o aviso embaixo do título: "**Prévia.** Esta escala ainda pode mudar até o dia do serviço. Só quem é da {sigla} ou das unidades de baixo recebe esta versão."
  O efetivo do dia é prévia quando alguma escala dele está em prévia.
- **A tabela da escala do mês** tem as colunas Dia, Turno, Função, Grad., Nome e Matrícula, com uma linha por função ocupada.
  - O dia vai grande à esquerda, com o dia da semana (e o nome do feriado, quando houver), ocupando as linhas daquele dia.
  - Cada dia começa com um fio preto.
  - O fim de semana e o feriado ficam em cinza claro.
  - O turno sai como "{ordem}º turno · {início} às {fim}" (`ORDEM_DO_TURNO`).
  - Os dias seguem `diasDoDocumento(dias, dias_doc)`. Com `todos`, o dia vazio mostra as funções da composição com um traço.
  - O nome é o nome de guerra.
- **O efetivo do dia** tem um bloco por turno ("Turno A", com "8h às 20h") e uma tabela por guarnição:
  - no cabeçalho da tabela, o nome, a descrição e a viatura, com "Ativada" ou "Não ativada";
  - nas colunas, Função, Grad., Nome, Matrícula e Serviço (com " · prévia" quando a escala do cartão está em prévia). A vaga sai como "vaga", em cinza.
  - **Decisão da PLANEJAMENTO:** cada cartão obedece ao `dias_doc` da escala dele. Com `com_escalados`, só a guarnição ativada entra no documento. Para isso, a 6.161 acrescenta `escalaId` em `GuarnicaoNaCorporacao.escala`.
  - No fim: "Escalas do dia: {nome} ({publicada em dd/mm | prévia}), …".
- **"Militares no documento: todos"** (só na escala do mês) acrescenta, depois da tabela, a seção "Militares da escala", em grade de três colunas com a patente, o nome e a matrícula. Quem não foi escalado no mês fica em cinza. Com "escalados", a seção não existe.
  - **Decisão da PLANEJAMENTO, para o usuário confirmar:** os "militares da escala" são os candidatos do mês na Escala do mês, isto é, os lotados na unidade do mês, QBMG ou sem quadro e em situação escalável (`SO_QBMG_OU_SEM_QUADRO` e `PODE_SER_ESCALADO`), em ordem de antiguidade. Quem foi escalado e não está entre eles entra também.
- **A assinatura** vem no fim do último conteúdo: a linha, "{NOME} · {posto}" em negrito e, embaixo, "Comandante da {sigla}". Sem o nome, só a linha e o cargo.
- **O rodapé, em toda folha:** "Gerado pelo Sistema de Escalas em dd/mm/aaaa às hh:mm, por {posto} {nome de guerra}" à esquerda (hora de Recife; a conta sem militar usa o nome da conta) e "Página p de n" à direita. O rodapé é desenhado depois de todas as folhas existirem.
- **Quem gera e quem abre:**
  - a escala do mês: quem a vê (`podeVerEscala`), porque a prévia só quem a vê;
  - o efetivo do dia: toda conta, com o que ela vê (`montarEfetivoDaCorporacao`, que já filtra);
  - abrir um documento do histórico segue a mesma regra. A prévia de outra unidade não aparece no histórico de quem não a vê.
- **Textos:** os fixos ficam num arquivo só (`apps/api/src/documentos/textos.ts`), como em `permutas/texto-do-documento.ts`.
- **Fidelidade:** máxima ao mockup. Todo desvio vai na lista do resumo.
- **Testes:** só com nomes fictícios e militares com a marca `de_teste`. O modelo enviado pelo usuário, com nomes reais, nunca entra no repositório.

## Review Focus

1. **Mês longo:** uma escala com todos os dias e quatro funções por dia passa de uma folha.
   - O dia não pode ser partido entre duas folhas: as linhas de um dia ficam juntas.
   - O cabeçalho, o título com "· continuação" e o cabeçalho da tabela se repetem.
   - O "Página p de n" fica certo.
2. **Acentos e símbolos:** "º", "ª", "·", "ç" e "ã" saem certos com a Helvetica do `pdf-lib`. Os caracteres fora do WinAnsi (o emoji, por exemplo) são trocados por "?" antes de desenhar, e o documento não quebra.
3. **Nome comprido:** o nome que não cabe na coluna é cortado com "…", sem invadir a coluna da matrícula.
4. **Prévia de outra unidade:** a conta de fora recebe 404 ao gerar e ao abrir, e o histórico dela não a lista.
5. **Dia sem nada visível:** o efetivo do dia sem escala aberta para a pessoa não gera documento vazio. A API responde 400 com "Nenhuma escala está aberta para você neste dia.", e o botão fica desligado na tela.

---

### Task 1: a migração e o histórico

**Files:**
- Create: `apps/api/banco/migracoes/0091_documento_gerado_pdf.sql`. Conferir o último número na `main` antes de criar.
  - `modelo_id` e `xlsx` passam a aceitar nulo;
  - `previa boolean not null default false` e `titulo text not null default ''`;
  - o índice `(unidade_id, gerado_em desc)`.
  - O `documento` continua com os valores que já existem: `'escala_publicada'` para a escala do mês (prévia ou não) e `'efetivo_dia'`. A `referencia` guarda o dia 1 do mês ou o dia de serviço.
- Create: `apps/api/src/documentos/historico.ts`, com:
  - `guardarDocumento(c, d: { documento: 'escala_publicada' | 'efetivo_dia'; unidadeId: string; escalaId: string | null; referencia: string; previa: boolean; titulo: string; pdf: Uint8Array; geradoPor: string }): Promise<{ id: string; geradoEm: string }>`
  - `historicoDaUnidade(c, usuarioId, unidadeId): Promise<DocumentoNoHistorico[]>`, com os 20 mais novos que a conta pode ver.
- Modify: `pacotes/contratos/src/visualizacao.ts`:
  - `export type DocumentoNoHistorico = { id: string; tipo: 'escala_do_mes' | 'efetivo_do_dia'; titulo: string; referencia: string; previa: boolean; geradoEm: string; por: string }`
  - `export const PedidoDeDocumento = z.discriminatedUnion('tipo', [z.object({ tipo: z.literal('escala_do_mes'), escalaId: Id, mes: Mes, unidadeId: Id.optional() }), z.object({ tipo: z.literal('efetivo_do_dia'), unidadeId: Id, dia: Data })])`
- Modify: o DER — rodar `node docs/ferramentas/der/gerar-der.mjs` depois da migração (a página pública do DER é a PLANEJAMENTO que republica).
- Test: `apps/api/test/documentos-historico.test.ts`

- [ ] **Step 1: os testes falhando.**
  - Guardar e listar devolve o mais novo primeiro.
  - A prévia de A não aparece para a conta da unidade irmã B.
  - O `por` sai como "2º Sgt FICTICIO".
- [ ] **Step 2:** rodar os testes. Esperado: FAIL.
- [ ] **Step 3:** implementar.
- [ ] **Step 4:** rodar os testes. Esperado: PASS.
- [ ] **Step 5:** commit `6.161: o histórico dos documentos gerados`.

### Task 2: a folha (desenho)

**Files:**
- Create: `apps/api/src/documentos/folha.ts`. Usa `pdf-lib` e não acessa o banco.
- Create: `apps/api/src/documentos/brasao.ts`
- Create: `apps/api/src/documentos/textos.ts`
- Modify: `apps/api/package.json`, com `"pdf-lib": "1.17.1"`.
- Test: `apps/api/test/documentos-folha.test.ts`

**Interfaces:**
- Produces:
  - `export type Cabecalho = { linhaDaUnidade: string; estado: { previa: true; sigla: string } | { previa: false; em: string } }`
  - `export type Rodape = { geradoEm: string; por: string }`
  - `export type Assinatura = { nome: string | null; posto: string | null; cargo: string }`
  - `export type BlocoDaFolha = { tipo: 'tabela-do-mes'; dias: DiaNaFolha[] } | { tipo: 'turno'; titulo: string; horario: string; guarnicoes: GuarnicaoNaFolha[] } | { tipo: 'militares'; militares: { posto: string; nome: string; matricula: string; escalado: boolean }[] } | { tipo: 'nota'; texto: string }`
  - `DiaNaFolha = { dia: number; semana: string; feriado: string | null; cinza: boolean; turnos: { turno: string; linhas: { funcao: string; posto: string; nome: string; matricula: string }[] }[] }`. Linha vazia tem `posto`, `nome` e `matricula` com `''`, que saem como traço.
  - `GuarnicaoNaFolha = { nome: string; descricao: string; ativada: boolean; linhas: { funcao: string; posto: string; nome: string; matricula: string; servico: string; vaga: boolean }[] }`
  - `export async function desenharFolhas(d: { cabecalho: Cabecalho; titulo: string; subtitulo: string; blocos: BlocoDaFolha[]; assinatura: Assinatura; rodape: Rodape }): Promise<Uint8Array>`

- [ ] **Step 1: os testes falhando.** Ler o PDF com `PDFDocument.load` e extrair o texto com o `pdf-lib`, ou guardar os textos desenhados num registro de teste.
  - A página tem 595,28 × 841,89 pt.
  - 40 dias com 4 linhas cada geram 2 ou mais páginas, e nenhum dia fica partido.
  - O rodapé "Página 1 de N" está em toda página.
  - A prévia desenha "PRÉVIA" e o aviso; a publicada, não.
  - O nome com emoji não quebra o desenho.
- [ ] **Step 2:** rodar os testes. Esperado: FAIL.
- [ ] **Step 3:** implementar, com as medidas e os pesos do `visualizacao.css` (classes `vz-folha*`), convertidos de px para pt na proporção da folha do mockup.
- [ ] **Step 4:** rodar os testes. Esperado: PASS.
- [ ] **Step 5:** commit `6.161: a folha A4 do documento`.

### Task 3: os dois documentos e as rotas

**Files:**
- Create: `apps/api/src/documentos/escala-do-mes.ts`, com `documentoDaEscala(c, usuarioId, escalaId, mes, unidadeId?): Promise<{ pdf: Uint8Array; previa: boolean; titulo: string; unidadeId: string } | null>`. Devolve `null` quando a conta não vê a escala.
- Create: `apps/api/src/documentos/efetivo-do-dia.ts`, com `documentoDoDia(c, usuarioId, unidadeId, dia): Promise<{ pdf: Uint8Array; previa: boolean; titulo: string } | 'vazio'>`
- Create: `apps/api/src/documentos/comandante.ts`, com `export async function comandanteDaUnidade(c: Consulta, unidadeId: string): Promise<{ nome: string; posto: string } | null>`. Até a Task 5, a função devolve `null`.
- Modify: `apps/api/src/escala/efetivo-da-corporacao.ts` e `pacotes/contratos/src/efetivo-do-dia.ts`, com `escalaId` em `GuarnicaoNaCorporacao.escala`.
- Modify: `apps/api/src/escala/visualizacao-rotas.ts`, com três rotas:
  - `POST /visualizacao/documentos`: corpo `PedidoDeDocumento`; responde 201 com `DocumentoNoHistorico`, 404 quando a conta não vê, 400 no dia vazio;
  - `GET /visualizacao/unidades/:u/documentos`, que devolve `DocumentoNoHistorico[]`;
  - `GET /visualizacao/documentos/:id/pdf`, que devolve `application/pdf` com `Content-Disposition: attachment; filename="escala-{nome}-{aaaa-mm}.pdf"` ou `"efetivo-{sigla}-{aaaa-mm-dd}.pdf"` (sem acento nem espaço), ou 404 quando a conta não vê.
- Test: `apps/api/test/documentos-rotas.test.ts`

- [ ] **Step 1: os testes falhando.**
  - Gerar a escala publicada: 201, e o histórico a lista.
  - O PDF baixado começa com `%PDF`.
  - A prévia gerada pela conta da unidade vem com `previa: true`; a conta irmã recebe 404 ao gerar e ao baixar.
  - Com `dias_doc 'com_escalados'`, o documento tem só os dias com escalados. Conferir pelos dias passados a `desenharFolhas`, com um espião.
  - Com `militares_doc 'todos'`, há o bloco `militares`, com o não escalado marcado `escalado: false`.
  - O efetivo de um dia sem nada visível responde 400 com a frase do Review Focus 5.
- [ ] **Step 2:** rodar os testes. Esperado: FAIL.
- [ ] **Step 3:** implementar.
- [ ] **Step 4:** rodar os testes. Esperado: PASS.
- [ ] **Step 5:** commit `6.161: o PDF da escala do mês e do efetivo do dia`.

### Task 4: o botão e o painel do documento

**Files:**
- Create: `apps/web/src/componentes/visualizacao/PainelDoDocumento.tsx`
  - O título é "Documento em PDF".
  - O cartão "gerado agora" mostra "{tipo} · {referência}", "Gerado agora, por você. Fica guardado aqui e na unidade." e o botão "Baixar o PDF".
  - A lista "Já gerados da {sigla}" tem "Abrir" em cada item.
  - O painel entra pela direita; no celular, sobe como folha.
- Modify: `apps/web/src/api/visualizacao.ts`, com:
  - `gerarDocumento(p: PedidoDeDocumento)`;
  - `consultaHistoricoDeDocumentos(unidadeId)`;
  - `baixarDocumento(id, nome)`, que usa o `baixarPorGet` de `api/cliente`, como `baixarDocumentoDaPermuta`.
- Modify: `apps/web/src/routes/_app/efetivo-da-corporacao.tsx` (6.158) e `apps/web/src/routes/_app/escalas-da-corporacao_.$id.tsx` (6.160): o botão "Gerar PDF" (principal, com o ícone do documento), no lugar do mockup.
  - Enquanto gera, o botão mostra "Gerando…" e o ícone gira.
  - No efetivo do dia, o botão fica desligado quando o dia não tem nada.
- Test: `apps/web/src/__testes__/documento-pdf.test.tsx`

- [ ] **Step 1: os testes falhando.**
  - O clique em "Gerar PDF" faz o POST com o pedido certo nas duas telas.
  - O botão mostra "Gerando…" durante o pedido.
  - O painel mostra o cartão "gerado agora" e a lista do histórico.
  - "Baixar o PDF" chama o download do id gerado.
  - O botão fica desligado no dia vazio.
- [ ] **Step 2:** rodar os testes. Esperado: FAIL.
- [ ] **Step 3:** implementar, fiel ao mockup (`painelDoc` e as classes `vz-doc`, `vz-pronto` e `vz-hist`).
- [ ] **Step 4:** rodar os testes. Esperado: PASS.
- [ ] **Step 5:** commit `6.161: Gerar PDF no Efetivo do dia e na escala aberta`.

### Task 5: o comandante no cadastro da unidade (espera a DOMÍNIO)

A estrutura será a que a DOMÍNIO e o usuário decidirem; a PLANEJAMENTO completa esta Task antes de enviá-la. Até lá, `comandanteDaUnidade` devolve `null`, e a folha sai sem o nome. Isso vai como pendência no resumo.

### Task 6: conferência

- [ ] `pnpm test && pnpm typecheck && pnpm build:vercel` verdes.
- [ ] Rodar o site local com dados fictícios e gerar quatro documentos: a escala publicada com "todos os militares" e "todos os dias", a mesma em prévia, o efetivo de um dia com uma prévia e o efetivo só com as guarnições ativadas. Abrir cada PDF e comparar com as folhas do mockup.
- [ ] Resumo à PLANEJAMENTO: a branch `fase6-161-pdf-servidor`, a migração (número e o que muda), o que foi feito, os desvios do mockup e a pendência da Task 5.
