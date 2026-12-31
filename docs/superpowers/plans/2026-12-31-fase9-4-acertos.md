# 9.4: acertos pequenos (o documento para o SEI, as permutas entre seções, a Árvore e a marca Nexus) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Sonnet (high) executa; Opus (medium) revisa (o modelo explícito em cada chamada). Tarefas de tela: ativar a skill frontend-design.

**Goal:** Fechar as sobras da 9.2 (o documento da permuta para o SEI), da 6.325.1 (as permutas entre seções), da 9.3 (a marca Nexus) e o texto do Extinguir da Árvore, com o item 279 da VALIDAÇÃO: o texto colado no SEI passa a seguir o modelo.

**Architecture:** Só API e site; sem migração. O documento para o SEI continua em funções puras (`apps/api/src/permutas/texto-do-sei.ts`); a rota do documento ganha um campo (`assinado`) para a janela avisar. O resto são textos, uma leitura de chave a mais na rota do outro mês e quatro ajustes de estilo.

**Tech Stack:** Hono + Postgres (API), React + Vitest (site), zod (contratos).

**Spec:** este plano (decisões do usuário de 31/12 abaixo); o item 279 do pool da VALIDAÇÃO; o plano da 9.2 (`2026-12-31-fase9-2-documento-da-permuta-para-o-sei.md`) para o que já existe.

## Decisões

Do usuário (31/12/2026):

- **D1 (item 279) Linhas em branco do modelo:** parágrafos vazios, nos mesmos lugares do formulário do SEI: 2 depois do título; 1 depois da abertura; 1 depois do motivo; 4 depois da tabela; 2 depois do despacho; 2 depois da linha de local e data; nenhum entre o nome de quem assina e o cargo.
- **D2 (item 279) Uma tabela só:** o cabeçalho (Posto/Grad., Matrícula, Nome Completo, "Assume o serviço no dia:") e uma linha para cada militar. A primeira linha é a do militar que deixa o serviço mais cedo (a ordem de hoje). A linha em branco que havia entre as duas tabelas some.
- **D3 (item 279) A tabela centralizada**, com as colunas do tamanho do que precisam (sem largura fixa nem porcentagens).
- **D4 (item 279) A fonte do modelo:** Calibri, 12 pt no texto e 11 pt na tabela e nas linhas de baixo (local e data, nome, cargo), como as classes do SEI. O despacho continua num parágrafo só, com uma linha por item. No texto puro, a tabela vira o cabeçalho e duas linhas.
- **D5 "(turnos seguidos)":** a janela do documento diz "Um documento só para as permutas nº 13/2026 e nº 14/2026 (turnos seguidos)." no lugar de "(as 24 h)".
- **D6 A linha do cargo:** sempre "Comandante da <seção> / <GB>": a palavra "Comandante" fixa, "da" fixo e as siglas da unidade da permuta e da de cima, como hoje ("Comandante da 1ª SB / 2º GB"). A função cadastrada de quem autorizou não entra mais. Continua saindo só depois da autorização, junto com o nome.

Pequenas, minhas (PLANEJAMENTO):

- **P1** O parágrafo vazio leva a classe do parágrafo de antes e o estilo inline dela, com `&nbsp;` dentro (como o SEI grava). Antes da autorização o documento termina na linha de local e data, sem as 2 linhas em branco depois dela.
- **P2** A pilha da fonte: `Calibri, Carlito, 'Segoe UI', Arial, sans-serif` (Carlito tem as medidas da Calibri; no SEI sai a Calibri). As margens inline seguem as classes do SEI: `margin:6pt` nos parágrafos de texto e `margin:0 3pt` nos de tabela e nas linhas de baixo.
- **P3** A tabela centralizada leva `align="center"` e `margin-left:auto;margin-right:auto` (o editor do SEI guarda um dos dois ao colar).
- **P4** O número SEI: a janela do documento mostra "Número SEI: <número>." quando há; e, ao registrar uma permuta que forma as 24 h com outra já registrada, o número passa de uma para a outra quando só uma tem (as duas com números diferentes ficam como estão).
- **P5** Antes de autorizada, a janela diz "Antes de autorizada, o documento sai sem o nome e o cargo de quem autoriza: complete no SEI."
- **P6** Na Grade da seção, a permuta entre seções diz "É do 2º GB: só a gestão dessa unidade autoriza ou desfaz." (sem gênero).
- **P7** O "Outro mês" (a faixa da Grade e o link do Registrar permuta) aparece quando a chave dos meses diferentes está ligada no mês do serviço que sai **ou no mês anterior** (um dia de mês anterior lê a chave do mês dele). Dias de dois meses antes ou mais continuam pela regra da rota.
- **P8** O Extinguir cita só o que existe, no singular e no plural: "Antes de extinguir, mova as 2 unidades e os 3 militares lotados.", "mova a unidade", "mova o militar lotado", "mova as 2 unidades e o militar lotado".
- **P10** (achados da DESIGN ao gravar o vídeo da Árvore, enviados pela UNIVERSIDADE, com o sim do usuário de 31/12) A janela das ações da Árvore (Mover, Extinguir, Nova unidade…) tem altura máxima e rola por dentro, com o título e os botões sempre à vista (no notebook de 1366 × 768, o "Mover <sigla> para…" passava da tela). E o "Ligado a esta unidade" ganha o rótulo da tabela `servico_do_papel`: "serviço do rodízio, do Administrativo ou do Operacional" / "serviços do rodízio, do Administrativo e do Operacional" (hoje sai "3 registros em servico_do_papel"); um teste falha quando uma tabela ligada à unidade fica sem rótulo.
- **P9** A altura dos campos do Primeiro acesso e do Esqueci minha senha é a do login em toda largura: campos `h-11` (44 px) e botão `h-11.5` (46 px).

## Global Constraints

- Nenhum dado pessoal real em teste: nomes e matrículas fictícios. O formulário de referência do SEI (com nomes e assinaturas reais) não entra no repositório, em teste nem em plano.
- Sem migração. Se alguma tarefa parecer pedir uma, parar e avisar a PLANEJAMENTO.
- Textos sem jargão; "ADM" em caixa alta (varredura textos-adm).
- Antes de enviar: `pnpm test && pnpm typecheck && pnpm build:vercel` (se a suíte travar, por arquivo, listando os rodados) e as varreduras guarda-de-estilo, tema-escuro, so-consulta e levantamento-heranca.
- Não commitar `.claude/` nem as cópias "(1)" do OneDrive.

## Review Focus

1. **Colar no SEI:** o HTML colado num editor rico (CKEditor) mantém os parágrafos vazios (`&nbsp;`, nunca `<p></p>` vazio, que o editor descarta) e a tabela centralizada.
2. **Nome muito comprido** na tabela de largura automática: a célula quebra a linha, a tabela não passa da largura da página na prévia (a prévia rola dentro da caixa, a janela não).
3. **O documento antes da autorização:** termina na linha de local e data, sem parágrafos vazios no fim, e sem a linha do cargo.
4. **O par das 24 h com o número SEI:** a segunda permuta registrada sem número herda o da primeira; registrada com número, a primeira sem número recebe; com números diferentes nas duas, nada muda.
5. **A chave dos meses ligada só no mês anterior** ao do serviço que sai: a faixa e o link aparecem, e um dia do mesmo mês anterior é aceito pela rota e pela conferência.

---

### Task 1: O documento para o SEI no molde do modelo (item 279, D1 a D4, D6)

**Files:**
- Modify: `apps/api/src/permutas/texto-do-sei.ts`
- Modify: `apps/api/src/permutas/documento-sei.ts` (o assinante sem a função; o campo `assinado`)
- Modify: `pacotes/contratos/src/permutas.ts` (`DocumentoParaOSei` ganha `assinado: boolean`)
- Test: `apps/api/test/texto-do-sei.test.ts`, `apps/api/test/permutas-documento-sei.test.ts`

**Interfaces:**
- Produces: `cargoSei(siglas: string[]): string` (sem a função); `AssinanteDoSei = { nome: string | null; nomeGuerra: string; posto: string; siglas: string[] }` (sai `funcao`); `DocumentoParaOSei = { html; texto; permutas; numeroSei; assinado: boolean }` (`assinado` = o documento saiu com o nome e o cargo).

- [ ] **Step 1: Testes que falham (texto-do-sei.test.ts)**, com dados fictícios:
  - `cargoSei(['1ª SB', '2º GB'])` → `'Comandante da 1ª SB / 2º GB'`; `cargoSei(['2º GB'])` → `'Comandante da 2º GB'`.
  - `htmlDoSei(d)` com assinante: tem **uma** `<table`; a tabela tem `align="center"`, `margin-left:auto` e nenhum `width:` (nem na tabela nem nas células); 3 linhas `<tr>` (cabeçalho e os dois militares, o primeiro é `militares[0]`).
  - Os parágrafos vazios: separando o HTML em parágrafos de topo, a sequência é: título, 2 vazios, abertura, 1 vazio, motivo, 1 vazio, tabela, 4 vazios, despacho, 2 vazios, local e data, 2 vazios, nome, cargo. Cada vazio é `<p class="…" style="…">&nbsp;</p>`.
  - Sem assinante: termina no parágrafo de local e data (nenhum vazio depois, sem nome nem cargo).
  - A fonte: nenhum `Times`; `font-family:Calibri` em todo parágrafo; `font-size:12pt` nos de texto e `11pt` nos de tabela e nas três linhas de baixo.
  - `textoDoSei(d)`: `TITULO\n\n\nabertura\n\nMotivo: …\n\n<cabeçalho>\n<militar 1>\n<militar 2>\n\n\n\n\n<despacho, uma linha por item>\n\n\n<local e data>\n\n\n<nome>\n<cargo>`; sem assinante, termina na linha de local e data.
  - Os testes antigos que esperam duas tabelas, Times New Roman, larguras em % ou "Subcomandante da …" mudam para o novo (dizer no resumo quais).
- [ ] **Step 2: Rodar e ver falhar:** `pnpm --filter api exec vitest run test/texto-do-sei.test.ts`.
- [ ] **Step 3: Implementar em `texto-do-sei.ts`:** `FONTE` pela pilha de P2; `ESTILO` com as margens de P2; `vazios(classe, n)` (P1); `tabelaHtml(militares: [MilitarNoSei, MilitarNoSei])` com o cabeçalho e as duas linhas, `border="1" cellspacing="0" cellpadding="3" align="center"`, `border-collapse:collapse;margin-left:auto;margin-right:auto;`, células com a borda e o padding de hoje e sem largura; o motivo com a classe `Texto_Justificado`; `htmlDoSei` e `textoDoSei` na ordem de D1; `cargoSei(siglas)` = `` `Comandante da ${siglas.join(' / ')}` ``. Atualizar o comentário do topo (o formato segue o modelo, com as linhas em branco).
- [ ] **Step 4: `documento-sei.ts`:** a consulta de quem autorizou não precisa mais da função (`fm.nome` e o `left join funcao_militar` saem); `assinado: dados.assinante !== null` na resposta. Teste em `permutas-documento-sei.test.ts`: autorizada → `assinado: true` e o HTML com "Comandante da 1ª SB / 2º GB"; aguardando → `assinado: false`.
- [ ] **Step 5: Rodar os dois arquivos e ver passar;** depois `pnpm --filter contratos test` e o typecheck da API.
- [ ] **Step 6: Commit** `9.4: o documento para o SEI no molde do modelo (linhas em branco, tabela única centralizada, Calibri) e o cargo "Comandante da"`.

### Task 2: A janela do documento e o número SEI das 24 h (D5, P4, P5)

**Files:**
- Modify: `apps/web/src/componentes/permutas/DocumentoParaOSei.tsx`
- Modify: `apps/api/src/permutas/permutas.ts` (`registrar`)
- Test: `apps/web/src/__testes__/documento-para-o-sei.test.tsx`, `apps/api/test/permutas-documento-sei.test.ts`

**Interfaces:**
- Consumes: `DocumentoParaOSei.assinado` e `.numeroSei` (Task 1); `juntadaDe(c, permutaId)` de `documento-sei.ts`.

- [ ] **Step 1: Testes que falham (site):** com duas permutas, a descrição é `'Um documento só para as permutas nº 13/2026 e nº 14/2026 (turnos seguidos).'` (o teste da linha 109 muda); com `numeroSei: '0001.2026.000123'`, aparece `Número SEI: 0001.2026.000123.`; sem número, não aparece; com `assinado: false`, aparece `Antes de autorizada, o documento sai sem o nome e o cargo de quem autoriza: complete no SEI.`; com `assinado: true`, não.
- [ ] **Step 2: Testes que falham (API, permutas-documento-sei.test.ts):** registrar a permuta do turno A com número SEI e depois a do turno B (o par das 24 h) sem número → as duas com o número de A; o inverso (A sem, B com) → as duas com o de B; as duas com números diferentes → cada uma com o seu; uma permuta sem par → nada muda nas outras.
- [ ] **Step 3: Rodar e ver falhar.**
- [ ] **Step 4: Implementar:** na janela, as três frases (o número e o aviso logo abaixo da descrição, em `text-sm text-apagado`); em `registrar`, depois do insert e na mesma transação, `juntadaDe(tx, nova.id)`: se só uma das duas tem número, gravar o número na outra.
- [ ] **Step 5: Rodar e ver passar** (com os vizinhos: `permutas.test.ts`, `permutas-quem-decide`, `permutas-entre-secoes`).
- [ ] **Step 6: Commit** `9.4: a janela do documento diz o número SEI e o aviso antes da autorização; o número passa à outra das 24 h`.

### Task 3: As permutas entre seções e o "Outro mês" com a chave do mês anterior (P6, P7)

**Files:**
- Modify: `apps/web/src/componentes/permutas/PainelDaPermuta.tsx:168`
- Modify: `apps/api/src/permutas/permutas.ts` (`servicosDeOutroDia`)
- Test: `apps/web/src/__testes__/permutas-quem-decide.test.tsx`, `apps/api/test/permutas-outro-mes.test.ts`

- [ ] **Step 1: Testes que falham:**
  - site: o texto vira `'É do 2º GB: só a gestão dessa unidade autoriza ou desfaz.'` (as linhas 86 e 94).
  - API, sem `data`: chave dos meses ligada só em janeiro, serviço que sai em 05/02 → `ligada: true`; ligada só em dezembro (dois meses antes) → `ligada: false`; ligada em fevereiro → `ligada: true` (como hoje).
  - API, **entre seções** (o teste que faltava): a chave ligada só a partir de fevereiro na unidade de cima, o serviço que sai em 05/02 numa seção e o dia 28/01 na outra → a rota dá 400 com `MSG_MESES_DESLIGADA` e a conferência recusa "Não há permuta entre meses diferentes."; o inverso (ligada até janeiro, desligada em fevereiro) → a rota e a conferência aceitam.
- [ ] **Step 2: Rodar e ver falhar.**
- [ ] **Step 3: Implementar:** a frase do painel; em `servicosDeOutroDia`, com `data === null`, `ligada` = `comMeses` do mês do serviço que sai **ou** o `comMeses` lido com `doServicoQueSai(c, alocacaoId, unidadeDaGrade, somarMeses(mes, -1))`. Atualizar o comentário da função. O site não muda (ele já obedece a `ligada`).
- [ ] **Step 4: Rodar e ver passar** (com `permutas-acertos-6-325`, `permutas-chaves`, `permutas-outro-mes` do site).
- [ ] **Step 5: Commit** `9.4: "É do <sigla>" sem gênero e o "Outro mês" com a chave do mês anterior`.

### Task 4: O Extinguir da Árvore cita só o que existe, a janela que rola e o rótulo que faltava (P8, P10)

**Files:**
- Modify: `apps/web/src/componentes/configuracoes/AcoesDaEstrutura.tsx:269` e a função `Janela` (linhas 44 a 56)
- Modify: `apps/api/src/cadastros/estrutura.ts` (o mapa `ROTULOS` e `tabelasQueApontamParaUnidade`, exportados para o teste)
- Test: `apps/api/test/estrutura-rotulos.test.ts` (novo)
- Test: o teste do Extinguir que já existe na Estrutura (procurar por `Antes de extinguir`); se não houver, `apps/web/src/__testes__/estrutura-extinguir.test.tsx`

- [ ] **Step 1: Testes que falham:** `{unidades: 2, militaresHoje: 3}` → `Antes de extinguir, mova as 2 unidades e os 3 militares lotados.`; `{1, 0}` → `Antes de extinguir, mova a unidade.`; `{0, 1}` → `Antes de extinguir, mova o militar lotado.`; `{0, 3}` → `Antes de extinguir, mova os 3 militares lotados.`; `{2, 1}` → `Antes de extinguir, mova as 2 unidades e o militar lotado.`
- [ ] **Step 2: Rodar e ver falhar.**
- [ ] **Step 3: Implementar** `oQueMover(unidades: number, militares: number): string` no mesmo arquivo (as partes com valor maior que zero, juntadas por " e ").
- [ ] **Step 4: Rodar e ver passar.**
- [ ] **Step 5: A janela que rola:** na `Janela`, o `DialogContent` com `max-h-[90dvh]` e o miolo com `overflow-y-auto`, com o título e os botões fora da rolagem (o molde da `RegrasDasPermutas`). Teste: a janela do Mover tem a classe de altura máxima e o miolo rolável; foto a 1366 × 768 com o quadro "O que muda ao mover" grande (dados fictícios: 9 irmãs, 2 + 2 pessoas), mostrando o título e os botões.
- [ ] **Step 6: O rótulo:** `servico_do_papel: ['serviço do rodízio, do Administrativo ou do Operacional', 'serviços do rodízio, do Administrativo e do Operacional']` no `ROTULOS`. Teste novo (`estrutura-rotulos.test.ts`, no banco de teste): toda tabela que `tabelasQueApontamParaUnidade` devolve tem entrada no `ROTULOS` (a mensagem do erro diz qual falta). Se faltar outra além da `servico_do_papel`, dar o rótulo e dizer no resumo.
- [ ] **Step 7: Rodar e ver passar** (com `estrutura.test.tsx`, `estrutura-planilha.test.tsx` e os testes da API da estrutura).
- [ ] **Step 8: Commit** `9.4: o Extinguir cita só o que existe, a janela da Árvore rola e o rótulo do serviço do papel`.

### Task 5: As sobras da marca Nexus (9.3) (P9)

**Files:**
- Modify: `apps/web/src/componentes/Topo.tsx:36` (o fio)
- Modify: `apps/web/public/icone.svg`
- Modify: `apps/web/src/componentes/acesso/MoldeDoAcesso.tsx` (ou o CSS da coluna em `apps/web/src/estilo.css`)
- Modify: `apps/web/src/componentes/acesso/CodigoPorEmail.tsx` (linhas 110, 113, 139, 143, 146 e 151)
- Test: os testes do Topo e da tela de entrar que já existem; `guarda-de-estilo` e `tema-escuro`

- [ ] **Step 1:** o fio entre o Nexus e o brasão (`h-6 w-px … max-md:hidden`) passa a aparecer no celular: sai o `max-md:hidden` dele. Conferir a 320 px (nada vaza nem empurra o seletor da unidade); se não couber a 320 px, o fio fica a partir de 360 px e dizer no resumo.
- [ ] **Step 2:** `icone.svg` ganha um `<style>` com `@media (prefers-color-scheme: dark)`: o cabo em `#FF8A3D` e o mosquetão e a trava em `#C9CED4` (os tokens `--color-marca-escuro-*`); no claro, como hoje. Trocar os `stroke`/`fill` literais por classes para o `<style>` valer.
- [ ] **Step 3:** os campos da coluna da tela de entrar (o login, o Primeiro acesso e o Esqueci minha senha) ficam sempre claros: `color-scheme: light` na coluna (uma classe no `MoldeDoAcesso`), para o preenchimento automático do navegador não sair escuro em aparelho com tema escuro.
- [ ] **Step 4:** em `CodigoPorEmail.tsx`, os campos com `h-11` e os botões com `h-11.5`, sem o `lg:h-10` (P9). Teste: os campos do Primeiro acesso têm a classe `h-11` e o botão `h-11.5`.
- [ ] **Step 5:** fotos (dados fictícios): o topo no celular com o fio, a aba nos dois temas, a tela de entrar com o tema escuro do sistema. Rodar `guarda-de-estilo` e `tema-escuro`.
- [ ] **Step 6: Commit** `9.4: o fio do topo no celular, o ícone da aba no tema escuro e os campos da tela de entrar`.

### Task 6: Verificação e resumo

- [ ] `pnpm test && pnpm typecheck && pnpm build:vercel` (ou por arquivo, listando) e as varreduras do Global Constraints.
- [ ] Revisão do Opus (medium) do branch inteiro, com o Review Focus.
- [ ] Resumo à PLANEJAMENTO (branch, HEAD, commits, testes, o que a revisão achou e o que ficou para decidir), sem PR e sem aviso à VALIDAÇÃO.
