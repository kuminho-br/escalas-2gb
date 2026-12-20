# 6.285 — Coluna "Serviço" no PDF da escala: plano de implementação

> **Para quem executa:** use superpowers:executing-plans. O Sonnet high executa e o Opus medium revisa, com o model explícito. Os passos usam caixas (`- [ ]`).

**Objetivo:** o PDF da Escala do mês e o da Escala executada ganham uma coluna "Serviço" depois da Matrícula. Um campo novo da escala liga e desliga a coluna, e ele vem ligado.

**Arquitetura:**
- Uma coluna booleana nova em `escala`, `servico_no_pdf`, segue o precedente de `resumo_por_militar` (migração 0093).
- `LinhaDoMes` ganha `servico`.
- `linhasDaFaixa` preenche o campo com `o.servico.nome`. O ocupante já é quem assumiu, então a permuta sai certa sem código a mais.
- O bloco `tabela-do-mes` ganha `comServico`.
- `colunasDoMes` põe a coluna no fim e reparte a largura com as outras.

**Tecnologia:** API Hono com pdf-lib (`apps/api/src/documentos/`), contratos zod e o site React (`apps/web/src/routes/_app/escalas/$id.tsx`).

**Origem:** item 244 do Pool da validação, decisão do usuário de 20/12/2026, com prioridade.

## Restrições gerais

- O nome do campo na tela é "Informar o serviço do militar no PDF". A ajuda diz: "Acrescenta a coluna Serviço, depois da Matrícula, no PDF da escala e no da escala executada."
- O campo vem **ligado** nas escalas que já existem e nas novas: `default true`.
- Quem altera o campo é quem hoje altera a configuração da escala, pela mesma rota `PATCH /api/escalas/:id`.
- O texto da coluna é o nome do serviço, como na coluna Serviço do PDF do Efetivo do dia, sem a cor de cada serviço. Tamanho e cor: os mesmos de Grad. e Matrícula da tabela do mês (`{ tamanho: 11.5 * PX, cor: C.t333 }`). A vaga vazia sai com traço (`TEXTOS.traco`, cinza apagado), como as outras colunas da linha.
- Na permuta, vale o serviço de quem assumiu, que é o ocupante da vaga.
- Migração **0123**: idempotente e sem prefixo de esquema.
- Nomes fictícios nos testes.
- Não toque em `apps/web/src/componentes/efetivo-por-dia/`, `Placa.tsx` nem `routes/_app/efetivo-por-dia.tsx`.
- A 6.284 usa a 0122: não use esse número.

## Pontos a cobrir nos testes

1. **A folha não estoura com todas as colunas opcionais ligadas.** Com Guarnição a 140 px, Função a 160 px e Serviço, a coluna Nome não pode sumir. Regra:
   - o Nome fica com pelo menos 90 px;
   - para chegar a isso, a Função encolhe até 92 px, depois a Guarnição até 60 px, depois o Serviço até 56 px;
   - os três quebram em linhas, e nada sai cortado.
2. **Desligado, o PDF sai igual ao de hoje**: as mesmas posições x, as mesmas colunas e os mesmos fios.
3. **A Escala executada** sempre sai "só escalados" e também respeita o campo.
4. **"Sem posto"** com a coluna ligada mostra o serviço do militar.
5. **A linha em branco do nome da guarnição** (6.269) fica sem traço também na coluna Serviço.

---

### Tarefa 1: a migração, o contrato e o cadastro da escala

**Arquivos:**
- Criar: `apps/api/banco/migracoes/0123_escala_servico_no_pdf.sql`
- Alterar: `pacotes/contratos/src/escalas.ts` (o esquema de edição, ao lado de `resumoPorMilitar: z.boolean().optional()`, e o tipo `Escala`, ao lado de `resumoPorMilitar: boolean`)
- Alterar: `apps/api/src/cadastros/escalas.ts` (o select da linha 135 e seguintes, o mapeamento da linha 149 e o update das linhas 319 a 321, com `coalesce($n, servico_no_pdf)`)
- Alterar: `apps/api/src/cadastros/adaptacao.ts` (o insert da linha 63 também copia `servico_no_pdf`)
- Testar: o teste da escala na API que já confere `resumoPorMilitar` (procure com `git grep -n resumoPorMilitar apps/api/test`), mais `migrar-espelho` e `checagem-do-schema`

**Interfaces:**
- Produz: `escala.servico_no_pdf boolean not null default true`; `Escala.servicoNoPdf: boolean`; `DadosEscala.servicoNoPdf?: boolean` (sem ele, a edição não muda o campo).

- [ ] **Passo 1: escrever os testes que falham**
  - Uma escala nova nasce com `servicoNoPdf: true`.
  - `PATCH { servicoNoPdf: false }` grava false.
  - Um PATCH sem o campo mantém o valor.
  - A adaptação copia o valor da escala de cima.
- [ ] **Passo 2:** rodar os testes e ver que falham porque o campo não existe.
- [ ] **Passo 3: escrever a migração.**
  ```sql
  -- Entrega 6.285: a coluna "Serviço" no PDF da escala do mês e da escala executada. Começa ligada nas escalas que já existem e nas novas (decisão do usuário, 20/12/2026).
  -- Roda numa transação só (a do migrador), é idempotente e não usa `public.` (vale para o real e para o espelho).
  alter table escala add column if not exists servico_no_pdf boolean not null default true;
  ```
  Ligar o campo no contrato, no select, no update e na adaptação.
- [ ] **Passo 4:** rodar os testes da escala, `migrar-espelho`, `checagem-do-schema` e todos os `migracao-*`. Devem passar.
- [ ] **Passo 5: commit**, com a mensagem `6.285: o campo da escala "Informar o serviço do militar no PDF" (migração 0123)`.

### Tarefa 2: a coluna na tabela do mês

**Arquivos:**
- Alterar: `apps/api/src/documentos/folha.ts`
  - `LinhaDoMes` (linha 21) ganha `servico: string`.
  - O bloco `tabela-do-mes` (linha 38) ganha `comServico?: boolean`.
  - `colunasDoMes`, nas linhas 86 a 94.
  - `cabecalhoDaTabela`, na linha 405.
  - `tabelaDoMes`, das linhas 413 a 529, mais a linha em branco (que ganha `servico: ''`) e as células.
- Alterar: `apps/api/src/documentos/textos.ts`. As colunas do cabeçalho passam a ser montadas a partir dos dois booleanos. Pode ser a função `colunasDoMes(comGuarnicao, comServico)`, que devolve a lista, ou mais duas listas.
- Alterar: `apps/api/src/documentos/escala-do-mes.ts`
  - `VAZIA` ganha `servico: ''`.
  - `linhasDaFaixa` passa a pôr `servico: o.servico.nome` nos ocupantes e no "Sem posto".
  - O select do cadastro (linhas 114 e 115) lê `e.servico_no_pdf`.
  - O bloco passa a levar `comServico: cadastro.servico_no_pdf`. Isso vale para a executada também.
- Testar: `apps/api/test/documentos-folha.test.ts`, `documentos-rotas.test.ts`, `documentos-executada.test.ts` e `pdf-na-confeccao.test.ts`.

**Interfaces:**
- Consome: `servico_no_pdf`, da Tarefa 1.
- Produz: `colunasDoMes(funcao, guarnicao, servico)`, que devolve `{ x, larguras, i }`, onde `i.servico` é um número ou null. Quando `servico > 0`, a coluna fica depois de `matricula`.

- [ ] **Passo 1: escrever os testes que falham**, em `documentos-folha.test.ts`, pelo `registro` de textos que já existe.
  - `'a coluna Serviço vem depois da Matrícula com comServico'`
    - O cabeçalho termina em `['…', 'Matrícula', 'Serviço']`.
    - O texto `'JES'` da linha de SOUZA tem `x` maior que o `x` da matrícula dele.
  - `'sem comServico o PDF sai como antes'`
    - Os mesmos `x` de cada coluna e os mesmos fios do teste atual de 6 colunas.
  - `'a vaga vazia leva traço no Serviço'`
    - A linha vazia tem `TEXTOS.traco` na posição x da coluna Serviço.
  - `'com Guarnição, Função e Serviço no máximo, o Nome fica com 90 px no mínimo'`
    - Use uma função de 40 letras, uma guarnição de duas palavras longas e um serviço "Incêndio Florestal (Bioma)".
    - `larguras[i.nome] >= 90 * PX`.
    - Nenhum texto passa de `DIREITA`, e nenhum texto leva "…".
  - `'a linha em branco do nome da guarnição não tem traço no Serviço'`
- [ ] **Passo 2: escrever os testes que falham**, em `documentos-rotas.test.ts`.
  - O PDF de uma escala com o campo ligado tem "Serviço" e o nome do serviço.
  - Com o campo desligado, o PDF não tem a coluna.
  - Na permuta, a linha mostra o serviço de quem assumiu. Use a fixture de permuta que já existe nos testes de documentos ou na `documento-da-permuta`.
- [ ] **Passo 3:** rodar os testes e ver que falham porque a coluna não existe.
- [ ] **Passo 4: implementar.**
  - Largura do Serviço: `Math.min(Math.max(56 * PX, maiorPalavraDoServico + 2 * PAD + 1), 96 * PX)`, que é a regra da Guarnição com outros limites. O texto quebra pelas palavras, com `this.quebrar`, como a Função.
  - Altura da linha: o maior número de linhas entre a Função e o Serviço.
  - Para o Nome ficar com 90 px:
    1. calcule as larguras pedidas;
    2. se o Nome ficar com menos de 90 px, tire primeiro da Função (até 92 px), depois da Guarnição (até 60 px) e depois do Serviço (até 56 px);
    3. os textos dessas três colunas voltam a ser quebrados com a largura final.
  - Com o Serviço ligado, os fios entre as linhas vão da coluna de onde já partem até `DIREITA`, como hoje. Não muda nada.
- [ ] **Passo 5:** rodar todos os `documentos-*`, mais `pdf-na-confeccao`, `documentos-executada` e `efetivo-do-dia-motoristas`. Devem passar. O PDF do Efetivo do dia não pode mudar.
- [ ] **Passo 6: commit**, com a mensagem `6.285: a coluna Serviço no PDF da escala do mês e da executada`.

### Tarefa 3: o campo na tela da escala

Use frontend-design:frontend-design.

**Arquivos:**
- Alterar: `apps/web/src/routes/_app/escalas/$id.tsx`
  - Criar o estado `servicoNoPdf`, ao lado de `resumoPorMilitar` (linha 87).
  - Incluir o campo em `assinatura`, `salvo` e `doServidor` (linhas 92 a 97), no reset (linha 103) e no `editarEscala` (linha 115).
  - Criar o grupo Sim/Não, igual ao de "Resumo por militar no documento" (linhas 152 a 160), logo depois dele.
- Alterar as fixtures do site que montam `Escala` (procure com `git grep -n "resumoPorMilitar: true" apps/web/src/__testes__`). Elas ganham `servicoNoPdf: true`.
- Testar: `apps/web/src/__testes__/escalas.test.tsx`

- [ ] **Passo 1: escrever o teste que falha.** Copie o teste `'"Resumo por militar no documento" (6.173)…'`, que está nas linhas 223 a 241:
  - o grupo `'Informar o serviço do militar no PDF'`, com Sim marcado;
  - a ajuda exata;
  - o grupo vem depois do "Resumo por militar" e antes de "Jeito de distribuir";
  - clicar em Não e depois em Salvar manda `{ servicoNoPdf: false }`.
- [ ] **Passo 2:** rodar e ver que falha.
- [ ] **Passo 3:** implementar.
- [ ] **Passo 4:** rodar `escalas`, `adaptacao`, `cadastros-descem`, `descartar-digitado`, `ordem-de-escalacao`, `pendentes` e as guardas de estilo. Devem passar.
- [ ] **Passo 5: commit**, com a mensagem `6.285: o campo na configuração da escala`.

### Tarefa 4: documentação

**Arquivos:**
- Alterar: `docs/decisoes.md`. Ponha uma linha no fim da tabela, nas três colunas: `| 20/12/2026 | O PDF da Escala do mês e o da Escala executada ganham a coluna "Serviço", depois da Matrícula, com o serviço de cada linha (o de quem assume, na permuta; traço na vaga vazia); o campo "Informar o serviço do militar no PDF", na configuração da escala, liga ou desliga, e vem ligado (item 244). | [Plano](superpowers/plans/2026-12-20-fase6-285-coluna-servico-no-pdf.md) |`
- Alterar: a regra do documento da escala que fala de "Resumo por militar" (procure com `git grep -n "Resumo por militar" docs/negocio/regras`). Acrescente a coluna e o campo no mesmo texto, sem "Adendo".
- Alterar: a descrição do documento em `docs/telas/refatoracao/visualizacao/index.html`, a mesma que a 6.269 mudou.
- Copiar: este plano para `docs/superpowers/plans/` e pôr uma linha em `docs/superpowers/plans/LEIAME.md`.

- [ ] **Passo 1:** escrever.
- [ ] **Passo 2:** `pnpm test && pnpm typecheck && pnpm build:vercel`, mais os `migracao-*` e `trafego-*`.
- [ ] **Passo 3: commit**, com a mensagem `6.285: documentação`.

## Roteiro para a VALIDAÇÃO

1. Configurações de uma escala: o campo "Informar o serviço do militar no PDF" vem em Sim, com a ajuda.
2. Escala do mês › PDF: a coluna "Serviço" vem depois da Matrícula, com Pronto, JES e os outros. A vaga vazia tem traço.
3. Uma linha com permuta mostra o serviço de quem assumiu.
4. Com o campo em Não, o PDF sai como antes.
5. Escala com várias guarnições e uma função de nome longo: o Nome continua legível, e nada sai cortado.
6. Remessar uma escala: o PDF da Escala executada também tem a coluna, ou não tem, conforme o campo.
