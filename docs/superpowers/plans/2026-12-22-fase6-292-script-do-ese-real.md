# 6.292: o script do ESE como a tela real pede — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** o script gerado pela exportação para o ESE (6.264.2) passa a lançar a escala na tela real do ESE, no Firefox e no Chrome, sem ajuste à mão. O modo ensaio sai, e entra a escolha de lançar o mês inteiro ou um dia só.

**Architecture:**
- O corpo do script (`apps/api/src/ese/script.ts`) é reescrito sobre o que o primeiro uso real revelou: os dois quadros, os ids dos campos, o autocompletar do militar, os botões reais, a espera tolerante e os eventos criados pelo documento do campo.
- A exportação ganha o recorte por dia. O histórico guarda o dia na coluna nova `ese_exportacao.dia` (nula quando a exportação é do mês inteiro).
- O "esperado no ESE" passa a ser calculado por dia, contra a última exportação que cobriu aquele dia.

**Tech Stack:** TypeScript, Hono, Postgres (pglite nos testes), React, vitest e jsdom.

**Spec:**
- `docs/ideias/ese.md`, a partir de "O primeiro uso real (22/12/2026)", com as decisões 13 e 14. Está na branch `docs-ideia-ese-script-real`, commit 57c0a82. Leia com `git show origin/docs-ideia-ese-script-real:docs/ideias/ese.md` enquanto ela não estiver na main.
- RN-173, em `docs/negocio/regras/servicos-e-guarnicoes.md`.

## Global Constraints

- **Nomes e matrículas.** Só nomes e matrículas fictícios: nos testes, na página falsa e nos exemplos do texto. A matrícula de teste segue a faixa `100xxxx`. O script ajustado do uso real tem matrículas reais e **não entra no repositório**.
- **Exclusão.** O script nunca clica em nada que exclua, apague, remova ou delete. A função `clicar` continua sendo a única que clica, com a mesma trava de hoje.
- **Chaves de sessão.** O script não lê nem cita as chaves de sessão do ESE (`csrf_token` e semelhantes). Pode ler o campo interno do militar `id_sc_field_id_pess_fk`, porque ele só confirma que a escolha pegou.
- **Antes de confirmar.** A conferência de cada bloco na tela "CONFIRMAR INCLUSÃO" continua antes de cada clique em "Confirmar". Se faltar alguém, o script para sem confirmar.
- **O progresso** fica no `localStorage`, como na 6.264.2: com a marca do bloco em confirmação, a retomada do bloco seguinte e o `COMECAR_NO_BLOCO`. Ele só é guardado depois que a grade volta.
- **Sintaxe do script.** O corpo continua só com concatenação de texto, sem crase e sem `${}`.
- **Migração 0125.** É idempotente e não usa prefixo de esquema. Não aplicar no banco real: quem aplica é a PLANEJAMENTO, depois do deploy.
- **Texto da tela.** Sem jargão. Na tela, "Lançar" fala de "o mês inteiro" e "um dia só".
- **Documentação no mesmo PR:**
  - RN-173;
  - `docs/telas/exportar-para-o-ese.md`;
  - uma linha de 22/12/2026 em `docs/decisoes.md`, com 3 colunas;
  - a linha do plano em `docs/superpowers/plans/LEIAME.md`, no formato `| [2026-12-22-fase6-292-script-do-ese-real.md](2026-12-22-fase6-292-script-do-ese-real.md) | 6.292: o script do ESE como a tela real pede | PLANEJAMENTO | em produção (#) |`.

## Review Focus

1. **O quadro recarrega no meio de uma espera.** Entre o "Confirmar" e a volta da grade, o documento do quadro fica sem `body`, ou o quadro some. A espera não pode cair. Repete a cada 200 ms, engole o erro e só desiste em 30 s, dizendo o que esperava e qual foi o último erro. O teste está na Tarefa 3.
2. **A matrícula não aparece no autocompletar.** Pode ser militar fora do ESE ou matrícula errada. O script para antes de clicar em "Adicionar" e diz qual matrícula não foi achada. Nenhum bloco é confirmado pela metade. O teste está na Tarefa 3.
3. **Lançar um dia e depois exportar "só a diferença" do mês.** O dia já lançado não pode ser lançado de novo. A completa de um dia não pode zerar o que se espera dos outros dias. Os testes estão na Tarefa 1 (domínio) e na Tarefa 2 (rota).
4. **O dia escolhido fora do mês da escala, ou um dia sem nenhuma linha.** No primeiro caso, recusa com 400 e uma frase clara. No segundo, recusa com 409 e a frase de sempre, sem gravar a exportação. O teste está na Tarefa 2.
5. **Uma aba antiga que ainda mande `ensaio`.** O corpo é `strict`, então recusa com 400, e nada é gravado sem o escalante ver o novo campo "Lançar". O teste está na Tarefa 2.

---

## A coluna `dia`: confirmada

A proposta da CONCEPÇÃO fica: a coluna `ese_exportacao.dia` é `date` e nula. Nula quer dizer que a exportação cobriu o mês inteiro. Ela é necessária por três motivos:
- Sem ela, a completa de um dia, que hoje se grava como `tipo = 'completa'`, **zeraria o esperado do mês inteiro** na regra atual de `esperadoNoEse`, e a próxima diferença do mês lançaria de novo todos os outros dias.
- A diferença de um dia precisa saber que só aquele dia foi tocado.
- O histórico precisa dizer "só o dia 05/01".

As linhas (`ese_exportacao_linha.dia`) já guardam o dia de cada linha. Por isso a regra pode ser **por dia**: para cada dia D, valem só as exportações que cobriram D, sejam do mês inteiro ou do próprio dia D. Uma completa que cobriu D recomeça o esperado de D. Uma diferença que cobriu D soma o que mandou incluir e tira o que mandou tirar.

---

### Tarefa 1: o domínio, o esperado e a diferença por dia

**Files:**
- Modify: `pacotes/dominio/src/ese.ts` (`ExportacaoParaOEsperado`, `esperadoNoEse`; nova `doDia`)
- Test: `pacotes/dominio/test/ese.test.ts`

**Interfaces:**
- Produces:
  - `type ExportacaoParaOEsperado = { tipo: 'completa' | 'diferenca'; dia: string | null; incluir: LinhaDoEse[]; tirar: LinhaDoEse[] }`
  - `esperadoNoEse(cadeia): Set<string>`, com a regra por dia.
  - `doDia(linhas: LinhaDoEse[], dia: string | null): LinhaDoEse[]`: com `null`, devolve todas as linhas.
  - `diferenca(esperado, atuais)` não muda.

- [ ] **Step 1: escrever os testes que falham.**
  - `esperadoNoEse: a completa de um dia recomeça só aquele dia`: uma completa do mês com as linhas A (dia 05) e B (dia 06), depois uma completa do dia 05 com C (dia 05). O esperado é {B, C}.
  - `esperadoNoEse: a completa do mês recomeça todos os dias`: uma completa do dia 05 com A, depois uma completa do mês com B (dia 06). O esperado é {B}.
  - `diferença do mês depois de lançar um dia só não repete o dia`: a cadeia tem só a completa do dia 05 com A. As linhas atuais são A e B (dia 06). `diferenca(esperadoNoEse(cadeia), atuais)` dá `incluir = [B]` e `tirar = []`.
  - `a diferença de um dia compara só aquele dia`: o esperado é {A (dia 05), B (dia 06)} e as linhas atuais do dia 05 são A' (outra matrícula). Com `doDia(atuais, '2027-01-05')` e o esperado restrito ao dia 05, o resultado é `incluir = [A']` e `tirar = [A]`. B não aparece.
  - `doDia(linhas, null)` devolve todas, e `doDia(linhas, '2027-01-05')` devolve só as do dia 05.
- [ ] **Step 2:** rode `pnpm --filter dominio test -- ese`. Os testes novos falham.
- [ ] **Step 3: implementar.**
  - `esperadoNoEse` passa a ler o `dia` de cada exportação. Na completa com `dia === null`, o esperado inteiro recomeça. Na completa com `dia === D`, saem do esperado só as chaves cujo dia é D (a linha da chave já sabe o dia; use `linhaDaChave`). Depois, como hoje, tira o que foi mandado tirar e soma o que foi mandado incluir.
  - Exporte também `restringirAoDia(esperado: Set<string>, dia: string): Set<string>`, para a diferença de um dia.
- [ ] **Step 4:** rode `pnpm --filter dominio test`. Tudo verde.
- [ ] **Step 5:** commit `6.292: o esperado no ESE por dia`.

### Tarefa 2: a migração 0125, o contrato, a exportação e as rotas

**Files:**
- Create: `apps/api/banco/migracoes/0125_exportacao_do_ese_por_dia.sql`
- Create: `apps/api/test/migracao-0125.test.ts`
- Modify:
  - `pacotes/contratos/src/ese.ts`
  - `apps/api/src/ese/exportacao.ts`
  - `apps/api/src/ese/rotas-da-exportacao.ts`
- Test: `apps/api/test/ese-exportacao.test.ts`

**Interfaces:**
- Consumes: Tarefa 1.
- Produces, no contrato:
  - `NovaExportacaoDoEse = z.object({ tipo: TipoDeExportacaoDoEse, dia: Data.nullable() }).strict()`. O `ensaio` sai.
  - `ConferenciaDoEse.dia: string | null`.
  - `ConferenciaDoEse.anterior` passa a levar também `dia`.
  - `ExportacaoDoEse = { id; tipo; dia: string | null; em; script; incluir; tirar }`. O `gravada` sai, porque toda exportação agora é gravada.
  - `ItemDoHistoricoDoEse.dia: string | null`.
  - `MSG_DIA_FORA_DO_MES = 'Escolha um dia do mês da escala.'`.
- Produces, na API:
  - `GET .../ese/conferencia?tipo=&dia=aaaa-mm-dd`. Sem `dia`, é o mês inteiro.
  - `POST .../ese/exportacoes` com `{ tipo, dia }`.
  - `GET /api/ese/exportacoes/:id`, sem `?ensaio=`.
  - `gravarExportacao(tx, escalaId, unidadeId, mes, tipo, dia, usuarioId)`.

- [ ] **Step 1: a migração.**
  - `alter table ese_exportacao add column if not exists dia date;`
  - A restrição `ese_exportacao_dia_no_mes`: `check (dia is null or date_trunc('month', dia)::date = mes)`. Ela entra num bloco `do $$ … $$` que só a cria se não existir, porque assim a migração pode rodar duas vezes.
  - Linhas antigas ficam com `dia` nulo, isto é, mês inteiro.
  - O teste da migração:
    - roda todas as migrações e reexecuta o 0125 sem erro;
    - grava uma exportação com `dia` do mês;
    - recusa um `dia` de outro mês (violação de check);
    - aceita `dia` nulo.
- [ ] **Step 2: os testes que falham, em `ese-exportacao.test.ts`.**
  - `POST com dia grava a exportação só daquele dia`: o `incluir` só tem linhas do dia pedido, o histórico mostra `dia`, e a exportação gravada tem `dia`.
  - `lançar o dia 05 e depois a diferença do mês não repete o dia 05`.
  - `a completa de um dia não zera os outros dias na próxima diferença`.
  - `dia fora do mês recusa com 400 e MSG_DIA_FORA_DO_MES`.
  - `dia sem nenhuma linha recusa com 409 e não grava`.
  - `corpo com ensaio recusa com 400`.
  - `GET /api/ese/exportacoes/:id devolve o script sem modo ensaio`: o script não tem `ENSAIO`.
  - `a conferência com ?dia= conta só o dia`.
  - Os testes antigos que mandavam `ensaio` são reescritos sem ele. O ensaio sai inteiro, inclusive `ID_DO_ENSAIO`.
- [ ] **Step 3:** rode `pnpm --filter api exec vitest run test/ese-exportacao.test.ts test/migracao-0125.test.ts`. Os testes falham.
- [ ] **Step 4: implementar em `exportacao.ts`.**
  - **`cadeiaDeExportacoes`:**
    - lê também `e.dia`;
    - a cadeia começa na última completa **do mês inteiro** (`dia is null`), e não na última completa de qualquer tipo;
    - cada item da cadeia leva `dia`.
  - **`calcularExportacao(c, escalaId, unidadeId, mes, tipo, dia)`:**
    - as linhas atuais são `doDia(atuais, dia)`;
    - na completa, `incluir` são as atuais do recorte e `tirar` fica vazio;
    - na diferença, o esperado é `restringirAoDia(esperadoNoEse(cadeia), dia)` quando há dia, ou o esperado inteiro quando não há;
    - o resultado é `diferenca(esperado, atuaisDoRecorte)`.
  - **`foraPorMotivo` e `faltando`** também ficam restritos ao dia escolhido. As alocações fora do recorte não contam.
  - **`gravarExportacao`:**
    - recusa o `dia` que não é do mês (`Recusa` com `MSG_DIA_FORA_DO_MES`; a rota responde 400);
    - grava `dia` em `ese_exportacao`;
    - sai o parâmetro `ensaio`.
  - **`avisoDaCompleta`:** passa a falar do recorte. Com dia, diz "O dia dd/mm já foi exportado em …: a completa lança o dia todo de novo." Sem dia, a frase é a de hoje. Só aparece quando houve exportação anterior que cobriu o recorte.
  - **`historicoDaEscala` e `exportacaoGravada`** leem `dia`.
- [ ] **Step 5: implementar nas rotas.**
  - A conferência valida `dia` com `Data.safeParse`. Inválido é 400; fora do mês também é 400, com a mesma frase.
  - O POST passa `dia` e monta o script sem `ensaio`.
  - O GET da exportação gravada ignora `ensaio`.
- [ ] **Step 6:** rode os testes da API: `ese-exportacao`, `migracao-0125`, `ese-catalogo`, `so-consulta`, `isolamento-entre-unidades`, `acesso-rotas`, `migrar-espelho`, `checagem-do-schema` e todos os `migracao-*` e `trafego-*`. Tudo verde.
- [ ] **Step 7:** commit `6.292: a exportação por dia e o fim do modo ensaio (migração 0125)`.

### Tarefa 3: o script sobre a tela real do ESE

**Files:**
- Modify: `apps/api/src/ese/script.ts`, com o corpo reescrito.
- Delete: `apps/api/test/fixtures/ese-inclusao.html`.
- Create: `apps/api/test/fixtures/ese-tela-real.ts`, que monta, no jsdom, a página principal com os dois quadros.
- Test: `apps/api/test/ese-script.test.ts`, reescrito.

**Interfaces:**
- Consumes: Tarefa 2 (`dia` e o fim do `ensaio`).
- Produces:
  - `OpcoesDoScript = { geradoEm: string; escala: string; exportacaoId: string; dia: string | null; esperaMs?: number; cascataMs?: number }`. O `esperaMs` vale 30 000 por padrão e o `cascataMs` vale 700. Os testes encurtam os dois.
  - `gerarScript(linhas, opcoes): string`.
  - `blocosDoEse` não muda.

**A tela real.** Copie esta tabela para o objeto `TELA` do script. Ela deixa de ser provisória, mas continua num lugar só.

| O quê | Onde |
|---|---|
| Quadro de tudo (relido a cada passo) | `#iframe_sgo_escala_menu` da página principal |
| Quadro da grade, dentro do primeiro | `#id-iframe-1` |
| Abrir o formulário do bloco | `#sc_adicionar_escala_xp_top`, no documento da grade |
| OME | `id_sc_field_id_ome_fk` |
| Ponto Base | `id_sc_field_id_posto_fk` |
| Grupo | `id_sc_field_id_natur_servi_fk` |
| Lançamento | `id_sc_field_id_tipo_servi_fk` |
| Turno | `id_sc_field_id_turn_servi_fk` |
| Dt. Escala (texto `dd/mm/aaaa`) | `id_sc_field_dt_escal_servi` |
| Categoria | `id_sc_field_id_categoria_servico_fk` |
| Função Operacional | `id_sc_field_id_func_oper_fk` |
| Militar: busca (autocompletar do jQuery UI) | `id_ac_id_pess_fk` |
| Militar: campo interno do escolhido | `id_sc_field_id_pess_fk` |
| Botões | "Adicionar", "Finalizar Escala" e "Confirmar" |
| Tela de confirmação | o texto "CONFIRMAR INCLUSÃO", em qualquer lugar da tela |

**Como o corpo novo funciona**, uma função por item:

1. **`quadro()`** devolve o `contentDocument` de `#iframe_sgo_escala_menu`, lido de novo a cada chamada. **`grade()`** faz o mesmo com `#id-iframe-1` dentro dele. **`docDoFormulario()`** procura o documento que tem o campo da OME, primeiro no quadro e depois nos quadros dentro dele. Nenhuma referência a documento é guardada entre passos.
2. **`esperar(descricao, condicao, ms = ESPERA_MS)`:**
   - repete a cada 200 ms, dentro de `try`;
   - guarda o último erro;
   - devolve o valor quando é verdadeiro;
   - quando o tempo acaba, chama `parar(onde + ': esperei ' + descricao + ' e não veio' + (ultimoErro ? ' (último erro: ' + msg + ')' : '') + '.')`.
3. **`disparar(el, tipo)`** cria o evento com `el.ownerDocument.createEvent('HTMLEvents')`, chama `initEvent(tipo, true, false)` e depois `el.dispatchEvent(ev)`. Não use `new Event` em lugar nenhum.
4. **`escolher(id, texto, onde)`:**
   - espera o campo no documento do formulário;
   - espera a opção cujo texto bate em `norm` (sem acento, em maiúsculas), desprezando a opção de valor vazio;
   - põe o valor, dispara `change`, dorme `CASCATA_MS` e confere que `el.value === opcao.value`;
   - se o valor não ficou, para.
5. **`preencherData(texto, onde)`** põe o valor e dispara `input` e `change`.
6. **`escolherMilitar(matricula, onde)`:**
   - `var c = campo('id_ac_id_pess_fk'); var jq = c.ownerDocument.defaultView.jQuery;`;
   - a instância vem de `jq(c).autocomplete('instance')`, ou de `jq(c).data('ui-autocomplete')` se a primeira faltar;
   - chama `inst.options.source({ term: matricula }, function (res) { … })` e espera a resposta;
   - escolhe o item cujo `label` contém a matrícula. Se não houver nenhum, chama `parar(onde + ': a matrícula ' + matricula + ' não foi achada no ESE.')`;
   - chama `inst.options.select.call(c, jq.Event('autocompleteselect'), { item: item })`;
   - espera `campo('id_sc_field_id_pess_fk').value` ficar igual a `String(item.value)`.
7. **`lancarBloco(i)`:**
   - abre o formulário: se o campo da OME não está na tela, clica em `#sc_adicionar_escala_xp_top` na grade (com `clicar`) e espera o campo da OME;
   - escolhe OME, Ponto Base, Grupo, Lançamento e Turno, e preenche a data;
   - para cada militar: escolhe o militar, a Categoria e a Função, clica em "Adicionar" e espera o texto da tela conter a matrícula;
   - clica em "Finalizar Escala" e espera "CONFIRMAR INCLUSÃO";
   - **confere**: cada militar do bloco tem a matrícula, a categoria e a função no texto da tela, comparados com `norm`. Falta alguém: `console.table` com o que falta e para, sem confirmar;
   - se a tela tiver uma tabela com a coluna "Matrícula", confere também que nada sobra. Sem tabela, avisa no Console que não conferiu a sobra e segue. Essa conferência é provisória: o uso real ainda não mostrou a tabela;
   - grava `CHAVE_CONFIRMANDO`, clica em "Confirmar", espera a grade voltar (o `#sc_adicionar_escala_xp_top` aparecer de novo, com a espera tolerante) e só então grava `CHAVE_DO_PROGRESSO`. Se a grade não volta, a mensagem pede a conferência no ESE, como hoje.
8. **No começo:** com "CONFIRMAR INCLUSÃO" já na tela, o script para e diz: "Estou na tela de confirmação. Volte à grade de escalas do ESE e cole o script de novo." Depois vêm a retomada e a trava do bloco em confirmação, iguais às da 6.264.2.
9. **O alto do script:**
   - "Cole no Console da página principal do ESE, com a grade de escalas aberta e já logado.";
   - "Na primeira vez, o navegador pede que se digite allow pasting (Firefox) ou permitir colar (Chrome) no Console antes de colar.";
   - a linha do recorte, "Lança: o mês inteiro" ou "Lança: só o dia dd/mm/aaaa";
   - as constantes `COMECAR_NO_BLOCO`, `ESPERA_MS`, `CASCATA_MS` e `DIA`. `ENSAIO` sai, e o marcador `//<GRAVAR>` também.

**A página falsa (`ese-tela-real.ts`).** É uma função `abrirTelaDoEse(opcoes)` que monta no jsdom:
- a página principal com o quadro `#iframe_sgo_escala_menu`;
- dentro dele, a grade `#id-iframe-1` com o botão "Adicionar Escala", e o formulário com os ids da tabela;
- as listas em cascata, que se enchem 100 ms depois do `change` anterior;
- um jQuery falso mínimo, só com `autocomplete('instance')` e `data`, cujo `source` responde com os militares fictícios da página (`{ label: 'SD FULANO - 1000011', value: '77' }`) e cujo `select` grava o `value` em `id_sc_field_id_pess_fk`;
- os botões "Adicionar", "Finalizar Escala" e "Confirmar", com a tela "CONFIRMAR INCLUSÃO" mostrando os militares do bloco;
- um campo `csrf_token` escondido;
- depois de "Confirmar", **o quadro recarrega**: tira o `body` por 300 ms e depois volta à grade;
- um botão "Excluir Escala", para o teste da trava.

A função devolve os blocos gravados, os `console.*` e um contador de leituras do `csrf_token`. O contador é um `Object.defineProperty` no `value` do campo.

- [ ] **Step 1: escrever os testes, todos sobre `abrirTelaDoEse`.**
  - `lança os dois blocos e confirma cada um, na ordem; o localStorage guarda o último`;
  - `abre o formulário pelo Adicionar Escala quando ele não está na tela`;
  - `o militar entra pelo autocompletar e o campo interno recebe o escolhido`;
  - `matrícula que o autocompletar não acha para o script com a matrícula na mensagem, e nada é confirmado`;
  - `a espera tolera o quadro sem body durante o recarregamento depois de confirmar`;
  - `quadro que não volta: para com a descrição do que esperava e o último erro; o bloco seguinte fica travado até a conferência`, com `esperaMs` curto;
  - `a confirmação sem um militar do bloco não clica em Confirmar e mostra o que falta`;
  - `a opção que não ficou depois do change para o script` (a página falsa desfaz o valor);
  - `o texto da lista se compara sem acento e em maiúsculas, desprezando a opção vazia`;
  - `com a tela de confirmação aberta, o script não começa`;
  - `rodado de novo, continua do bloco seguinte; COMECAR_NO_BLOCO manda começar do bloco pedido`;
  - `nunca clica em Excluir Escala`, com a mesma trava de hoje, por texto, id, onclick e href;
  - `não lê o csrf_token`: o contador fica em 0 depois de lançar tudo;
  - `o texto gerado não cita as chaves de sessão nem usa new Event`: `expect(script).not.toMatch(/csrf|token|FormData|\.elements|new Event\(/i)` e `expect(script).toMatch(/createEvent\('HTMLEvents'\)/)`;
  - `o script de um dia leva só os blocos daquele dia e diz o recorte no Console`;
  - `não há modo ensaio`: o script não contém `ENSAIO` e confirma direto;
  - os dois que já existem: `mil linhas geram um script com menos de 300 KB` e `o script é uma função que se executa sozinha, com as constantes no alto`.
- [ ] **Step 2:** rode `pnpm --filter api exec vitest run test/ese-script.test.ts`. Os testes falham.
- [ ] **Step 3:** reescreva o `CORPO` e o `gerarScript` como descrito acima. Os comentários do alto do arquivo passam a dizer a tela real, e não mais "PROVISÓRIO".
- [ ] **Step 4:** rode `ese-script`, `ese-exportacao` e `ese-catalogo`. Tudo verde. Faça a mutação: tire o `try` da `esperar`, e o teste do recarregamento tem de cair. Depois desfaça.
- [ ] **Step 5:** commit `6.292: o script sobre a tela real do ESE`.

### Tarefa 4: a tela "Exportar para o ESE"

**Files:**
- Modify: `apps/web/src/componentes/escala-do-mes/ExportarParaOEse.tsx` e `apps/web/src/api/` (a função da conferência e a do `gerarExportacaoDoEse`, onde estiverem).
- Test: `apps/web/src/__testes__/ese-exportacao.test.tsx`

**Interfaces:** consome os contratos da Tarefa 2.

Use também a skill **frontend-design:frontend-design**.

- [ ] **Step 1: os testes que falham.**
  - `não há modo ensaio`: nem a caixa nem o texto.
  - `Lançar: o mês inteiro vem marcado; Um dia só mostra o campo do dia, limitado ao mês da escala`.
  - `com um dia escolhido, a conferência e o gerar mandam o dia`: confira a URL `?dia=` e o corpo `{ tipo, dia }`.
  - `o script gerado diz o recorte`, com o texto "Exportação só a diferença gravada: 4 militares a incluir, só o dia 05/01.".
  - `o histórico mostra o dia de cada exportação`, como "só o dia 05/01" ou "mês inteiro", e `Copiar o script` não oferece mais o ensaio.
  - `os passos curtos falam da página principal do ESE e do allow pasting no Firefox`.
- [ ] **Step 2: implementar.**
  - Sai o `ensaio` do estado e das props.
  - Abaixo da escolha do tipo, entra o grupo "Lançar", com dois `Radio`: "O mês inteiro" e "Um dia só". O segundo mostra um campo de data com `min` e `max` no mês.
  - A conferência é refeita quando o dia muda.
  - O texto do `ScriptGerado` e o do histórico seguem os testes.
  - Os passos curtos ficam assim: "1. No ESE, abra a grade de escalas. 2. Abra o Console (F12). 3. Na primeira vez, digite allow pasting (Firefox) ou permitir colar (Chrome). 4. Cole o script e aperte Enter."
- [ ] **Step 3:** rode `pnpm --filter web test -- ese-exportacao`, depois a suíte inteira do site, `pnpm typecheck` e `pnpm build:vercel`.
- [ ] **Step 4:** commit `6.292: a tela de exportar com o dia e sem o ensaio`.

### Tarefa 5: a documentação

**Files:**
- Modify:
  - `docs/negocio/regras/servicos-e-guarnicoes.md` (RN-173)
  - `docs/telas/exportar-para-o-ese.md`
  - `docs/decisoes.md`
  - `docs/superpowers/plans/LEIAME.md`
- Copy: este plano para `docs/superpowers/plans/2026-12-22-fase6-292-script-do-ese-real.md`.

- [ ] **Step 1: RN-173.**
  - Sai o modo ensaio.
  - Entra "Lançar: o mês inteiro ou um dia só", nas duas exportações.
  - O script é colado na página principal do ESE, com a grade aberta, e confirma direto, depois de conferir cada bloco.
  - O histórico guarda o dia. A diferença de cada dia é calculada contra a última exportação que cobriu aquele dia.
  - O script lê o campo interno do militar e nunca as chaves de sessão.
- [ ] **Step 2:** `docs/telas/exportar-para-o-ese.md` segue a tela da Tarefa 4.
- [ ] **Step 3:** a linha de 22/12/2026 no `decisoes.md`. A decisão diz: as decisões 13 e 14 do usuário (o ensaio sai e entra "Lançar um dia específico"; o script lança e confirma direto, conferindo cada bloco) e a coluna `dia` no histórico. A coluna "Onde está" aponta a RN-173.
- [ ] **Step 4:** a linha do plano no `LEIAME.md` dos planos, no formato das Global Constraints.
- [ ] **Step 5:** commit `6.292: a documentação`.

### Verificação final

- [ ] `pnpm test && pnpm typecheck && pnpm build:vercel`, e todos os `apps/api/test/migracao-*` e `trafego-*`, por arquivo, se a suíte inteira da API não subir.
- [ ] Push da branch `fase6-292-script-do-ese-real` e o resumo nas 8 partes, com o roteiro da VALIDAÇÃO.

**Roteiro para a VALIDAÇÃO.** Ele é feito no ESE real, de preferência com um dia de teste combinado com a TI do ESE.

1. Na Escala do mês, em "Exportar para o ESE":
   - não há mais o modo ensaio;
   - "Lançar" tem "O mês inteiro" (marcado) e "Um dia só";
   - escolha um dia: a conferência conta só aquele dia.
2. Gere a exportação de um dia e copie o script.
3. No ESE, abra a grade de escalas, abra o Console (F12), digite allow pasting no Firefox e cole o script. Ele deve:
   - abrir o formulário;
   - lançar e confirmar cada bloco daquele dia;
   - mostrar "Pronto: N blocos lançados.".
4. Gere "só a diferença" do mês inteiro: o dia já lançado não entra de novo.
5. O histórico mostra "só o dia dd/mm" na exportação do dia e "mês inteiro" na do mês.

**Sobreposição.** A 6.268 (o acúmulo só na função principal, que espera a decisão do usuário) mexe nos mesmos arquivos: `exportacao.ts`, `contratos/ese.ts` e `ExportarParaOEse.tsx`. Ela vem depois desta e parte da main já com a 6.292.
