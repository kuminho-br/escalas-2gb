# 6.175.1: quem manteve o serviço num afastamento aparece, com o tipo entre parênteses

> **Para quem executa:** use superpowers:executing-plans. Cada tarefa tem o seu ciclo de teste. Rode os testes por pacote, um de cada vez. Antes de enviar a branch: `pnpm test && pnpm typecheck && pnpm build:vercel`. **Tela (Tarefa 3):** ative também a skill `frontend-design:frontend-design`. Não há mockup: siga o padrão das telas de hoje.

**Objetivo:** o militar que manteve o serviço num afastamento (6.175) aparece na guarnição com o tipo do afastamento entre parênteses, por exemplo `3º Sgt FULANA (Curso)`. Ele aparece em três lugares:
- o PDF do Efetivo do dia;
- a tela do Efetivo do dia da Visualização;
- as Instruções.

Hoje os três deixam esse militar de fora, e o PDF mostra "vaga" na função dele sem motivo. O tipo passa a aparecer para todos os níveis de acesso, também na Escala do mês da Visualização.

**Origem:** itens 177 e 178 do pool da VALIDAÇÃO, decididos pelo usuário em 12/12/2026. São o retorno da 6.175 e respondem às perguntas (a) e (d) da revisão dela.
- **Caso real:** uma militar afastada por Curso manteve os serviços da Escala do mês, mas o PDF do Efetivo do dia mostra "vaga" na função dela. As fotos do caso têm dados reais e não vão a lugar nenhum.
- **Item 177, decisão A:** o militar que manteve o serviço aparece na guarnição com o nome e o tipo do afastamento entre parênteses, nos três lugares acima. Exemplo do usuário, com nome fictício: `Chefe · 3º Sgt FULANA (Curso) · matrícula · Pronto`.
- **Item 178:** o tipo aparece sempre, para todos os níveis de acesso: na Escala do mês, no Efetivo do dia (tela e PDF) e nas Instruções. Não há tipo reservado. Nas palavras do usuário: "o tipo só expõe a licença, mas não diz nada sobre a saúde da pessoa de forma pessoal". Isso desfaz a parte da revisão final da 6.175 que tirava o tipo da leitura da corporação.
- **Fica como está:** a Grade da Visualização e o painel do dia dela continuam mostrando "Afastado", sem o tipo (decisão de 09/12, item 159).

**Spec:** a mensagem da VALIDAÇÃO de 12/12, resumida acima, e a RN-142 em `docs/negocio/regras/sistema-e-interface.md`. Este plano é a referência.

**Branch:** `fase6-175-1-afastado-que-manteve-aparece`. Sem migração.

## Decisões da PLANEJAMENTO (leves, listadas para o usuário)

O usuário confirmou em 12/12, pela VALIDAÇÃO, três delas: a Escala do mês da Visualização com o tipo, a decisão B (quem manteve o serviço entra nas listas das Instruções, e a pré-marcação do adjunto continua pulando quem está afastado) e a decisão D (o PDF da Escala do mês sem o tipo).

- **A. Qual afastamento dá o tipo.** Desde a 6.175, todo serviço num dia coberto por um afastamento é um serviço mantido. Não existe tabela de "mantidos"; a marca vem da sobreposição. Com dois afastamentos no mesmo dia, vale o de início mais antigo (e, no empate, o de menor id). É a mesma regra da leitura da Escala do mês (`apps/api/src/escala/leitura.ts:137-148`).
- **B. Nas Instruções, quem manteve o serviço está de serviço.** Ele entra:
  - na lista de presença;
  - na lista de quem pode ser o adjunto;
  - em quem pode registrar a instrução;
  - em "de serviço hoje" da Gestão à vista;
  - no item "Registrar a instrução" do menu;
  - na sala do quiz.
  
  É a regra da RN-142: o serviço mantido conta como ocupado. Só **a pré-marcação do adjunto** e **o aviso do adjunto da 6.163** continuam pulando quem está afastado, porque quem está em curso não costuma estar no quartel para ser o adjunto de fato. Quem registra pode escolhê-lo à mão.
- **C. O painel da instrução não muda.** Quem conta como leitor continua sendo quem está lotado na unidade, e o afastado o período todo continua fora da conta (`apps/api/src/instrucoes/painel.ts:31`). Isso é sobre quem lê, e não sobre quem está de serviço.
- **D. O PDF da Escala do mês não muda.** A 6.175 deixou o PDF sem o tipo, e o item 178 fala só do PDF do Efetivo do dia.
- **E. A pré-escala não muda.** Ela nunca escala quem está afastado (`apps/api/src/escala/pre-escala.ts`).

## Global Constraints

- Nenhum dado real: testes só com nomes e matrículas fictícios.
- **O texto, exato:** o nome, um espaço e o tipo entre parênteses, com o nome do tipo como está no cadastro: `FULANA (Curso)`. Na Escala do mês da Visualização e nas Instruções, o posto vem antes, como hoje: `3º Sgt FULANA (Curso)`.
- Um helper só monta o texto, em `contratos`. Não monte a string na mão em cada tela.
- Sem afastamento no dia, o campo `afastamento` nem vai na resposta, e o nome sai como hoje.

## Review Focus

1. **O dia fora do afastamento não leva o tipo.** No Efetivo do dia, um serviço do mesmo militar num dia que o afastamento não cobre sai sem parênteses. Nas Instruções vale o dia da instrução. Teste na Tarefa 1 e na Tarefa 2.
2. **A guarnição conta o militar mantido.** Com ele, a vaga não abre e a guarnição ativada continua ativada. O resumo da tela conta o militar e não conta vaga. Teste na Tarefa 1.
3. **O turno que vira o dia, nas Instruções.** Às 03:00 do dia D aparece quem está no turno das 19h às 7h que começou em D−1. Se o afastamento cobre D, ele aparece com o tipo de D. Hoje esse militar fica de fora pelo dia D, e o teste fixa o novo comportamento. Teste na Tarefa 2.
4. **A lista de presença já enviada.** Ao reabrir um registro guardado, o militar mantido continua com o tipo ao lado do nome. O tipo é lido na hora pelo dia da instrução, e não fica guardado. Teste na Tarefa 2.
5. **O nome longo na tela do Efetivo do dia.** O nome pode ser cortado com reticências, mas o tipo entre parênteses aparece sempre inteiro. Teste na Tarefa 3.

---

### Tarefa 1: o Efetivo do dia (tela e PDF) e a leitura da corporação trazem o tipo

**Arquivos:**
- Contratos:
  - `pacotes/contratos/src/escala-do-mes.ts`: o helper, perto de `OcupanteDaVaga.afastamento`;
  - `pacotes/contratos/src/visualizacao.ts:51-53`: `LinhaDaFuncaoNaCorporacao`.
- API:
  - `apps/api/src/escala/efetivo-da-corporacao.ts`: sai o `not exists` da linha 29, entra o tipo, e os comentários das linhas 1-2 e 22-25 mudam;
  - `apps/api/src/documentos/efetivo-do-dia.ts:26-38`: `paraAFolha` passa a ser exportada e põe o tipo no nome;
  - `apps/api/src/escala/visualizacao-rotas.ts:31-34`: `paraACorporacao` deixa de tirar `afastamento`.
- Regras: a RN-142 em `docs/negocio/regras/sistema-e-interface.md:31`.
- Testes: `apps/api/test/efetivo-da-corporacao.test.ts`, `apps/api/test/visualizacao-leitura.test.ts:151-170`, e um teste novo de `paraAFolha` em `apps/api/test/documentos-folha.test.ts` (ou num arquivo novo `documentos-efetivo-do-dia.test.ts`).

**Interfaces:**
- Produz:
  - `nomeComAfastamento(nome: string, afastamento?: string): string`, em `contratos`. Devolve `` `${nome} (${afastamento})` `` ou só `nome`;
  - `LinhaDaFuncaoNaCorporacao`: o ramo `vaga: false` ganha `afastamento?: string`;
  - `export const paraAFolha` em `documentos/efetivo-do-dia.ts`.

- [ ] **Passo 1: os testes que falham**
  - **`efetivo-da-corporacao.test.ts:178`** muda de lado. O nome passa a ser "o afastamento lançado depois da alocação mantém o militar no cartão, com o tipo, e não abre vaga". A linha do ALMEIDA vem com `{ vaga: false, nomeGuerra: 'ALMEIDA', afastamento: 'Férias' }`, nenhuma linha `vaga: true` entra no lugar, e o `ativada` do cartão é o mesmo de sem afastamento (Review Focus 2).
  - **Mesmo arquivo:** o serviço do ALMEIDA num dia fora do afastamento não tem a propriedade `afastamento` (`not.toHaveProperty('afastamento')`, Review Focus 1).
  - **Mesmo arquivo:** com dois afastamentos que cobrem o dia, vem o tipo do de início mais antigo (decisão A).
  - **`paraAFolha`:** a linha ocupada com `afastamento: 'Curso'` sai com `nome: 'FULANA (Curso)'`; sem o campo, `nome: 'FULANA'`. O `saiu` da permuta não leva tipo.
  - **`visualizacao-leitura.test.ts:152`** muda de lado. O nome passa a ser "a leitura da corporação traz o tipo do afastamento no ocupante do dia coberto (item 178)". A corporação recebe `afastamento: 'Curso'`, e a matrícula continua `''` e os saldos continuam fora.
  - **`nomeComAfastamento`:** `('3º Sgt FULANA', 'Curso')` dá `'3º Sgt FULANA (Curso)'`, e `('3º Sgt FULANA')` dá `'3º Sgt FULANA'`. Teste em `pacotes/contratos/test`.
- [ ] **Passo 2:** rode e veja falhar pelo motivo certo.
- [ ] **Passo 3: a implementação**
  - **No `ocupacoesDoDia`,** o `not exists` sai do `DO_DIA_DE_SERVICO`. A consulta ganha uma subconsulta pelo `a.data`, com a regra da decisão A:
    ```sql
    (select t.nome from afastamento f join tipo_afastamento t on t.id = f.tipo_afastamento_id
      where f.militar_id = a.militar_id and f.inicio <= a.data and f.fim >= a.data order by f.inicio, f.id limit 1) as afastamento
    ```
    O tipo vai na `Ocupacao`, e o acúmulo da mesma alocação o leva junto. A linha só ganha `afastamento` quando há tipo.
  - **`paraAFolha`** usa `nome: nomeComAfastamento(l.nomeGuerra, l.afastamento)`.
  - **`paraACorporacao`** tira só `saldos` e põe a matrícula vazia, como hoje. O comentário da linha 30 deixa de citar o tipo do afastamento.
  - **A RN-142:** o trecho "(só quem monta a escala vê o tipo)" vira "(o tipo aparece para todos os níveis de acesso: na Escala do mês, no Efetivo do dia, na tela e no PDF, e nas Instruções, ao lado do nome, entre parênteses; a Grade da Visualização mostra só "Afastado")". A coluna do que funciona fica "Funciona (6.175 e 6.175.1), menos a importação: hoje nenhuma traz afastamento".
- [ ] **Passo 4:** rode os testes da api e de contratos, um pacote por vez. Tudo verde.
- [ ] **Passo 5:** commit.
  `git commit -m "6.175.1: o Efetivo do dia e a leitura da corporação trazem quem manteve o serviço, com o tipo"`

### Tarefa 2: as Instruções contam quem manteve o serviço

**Arquivos:**
- Contratos, `pacotes/contratos/src/instrucoes.ts:90-92`: `PessoaDeServico` e `ItemDaPresenca`.
- API, `apps/api/src/instrucoes/aplicacao.ts`:
  - `SEM_AFASTADO` (linha 18) continua só no `adjuntoComFuncao` (linhas 76 e 78);
  - `deServicoNoHorario` (linha 28) e `deServicoNoDia` (linha 52) passam a trazer o tipo;
  - a lista guardada do `lerAplicacao` (linhas 117-123) também traz o tipo;
  - os comentários das linhas 21 e 47 mudam.
- Testes:
  - `apps/api/test/instrucoes-aplicacao.test.ts`, nas linhas 89 e 313, mais os novos;
  - `apps/api/test/quiz-sessao.test.ts:79`: o FERIAS tem alocação no horário e afastamento hoje, então passa a entrar na sala (decisão B);
  - os testes da Gestão à vista que contam "de serviço hoje", se algum usa um afastado.

**Interfaces:**
- Usa: nada da Tarefa 1. O texto com o tipo é montado na tela (Tarefa 3).
- Produz:
  - `PessoaDeServico = { militarId: string; nome: string; afastamento?: string }`;
  - `ItemDaPresenca` ganha `afastamento?: string`;
  - `DeServico` (aplicacao.ts:14) ganha `afastamento?: string`.

  O `nome` continua sendo o posto e o nome de guerra, como hoje, sem o tipo.

- [ ] **Passo 1: os testes que falham**
  - **Linha 89 do `instrucoes-aplicacao.test.ts`** muda de lado. A lista das 10:00 de DATA traz o LIMA com `afastamento` igual ao nome do tipo do cenário.
  - **Mesmo arquivo:** `deServicoNoDia` traz o LIMA com o tipo, e enviar o registro com o LIMA na participação responde 200.
  - **Mesmo arquivo:** "o adjunto afastado no dia não vem pré-marcado" (por volta da linha 193) **continua** verde, sem mudança (decisão B).
  - **Linha 313** muda de lado: `minhas('LIMA').deServicoHoje` é `{ unidadeId: api.ids.secao }`.
  - **Review Focus 3:** um militar no turno que começou em D−1 e passa da meia-noite, afastado em D, aparece na lista das 03:00 de D com o tipo.
  - **Review Focus 4:** depois de enviar o registro com o LIMA, reler o registro guardado traz o LIMA com o tipo.
  - **Review Focus 1:** um afastamento que não cobre o dia da instrução não põe o tipo.
  - **`quiz-sessao.test.ts:79`** muda de lado: o FERIAS entra na sala.
- [ ] **Passo 2:** rode e veja falhar pelo motivo certo.
- [ ] **Passo 3: a implementação**
  - Em `deServicoNoHorario` e `deServicoNoDia`, o `${SEM_AFASTADO}` sai do `where`. A consulta ganha o tipo pelo dia da instrução (`$2::date`), com a regra da decisão A:
    ```sql
    (select t.nome from afastamento f join tipo_afastamento t on t.id = f.tipo_afastamento_id
      where f.militar_id = m.id and f.inicio <= $2::date and f.fim >= $2::date order by f.inicio, f.id limit 1) as afastamento
    ```
    Em `deServicoNoHorario`, a consulta usa `distinct on (m.id)`: a subconsulta vai no `select` e não muda o `distinct`.
  - A lista guardada (`salvos`) ganha a mesma subconsulta, pelo dia do registro.
  - O item só ganha `afastamento` quando há tipo.
- [ ] **Passo 4:** rode os testes da api, arquivo por arquivo nos de instruções e quiz, e depois o pacote inteiro. Tudo verde.
- [ ] **Passo 5:** commit.
  `git commit -m "6.175.1: nas Instruções, quem manteve o serviço está de serviço, com o tipo"`

### Tarefa 3: as telas mostram o tipo entre parênteses

**Arquivos:**
- `apps/web/src/componentes/visualizacao/CartaoDaGuarnicaoDoDia.tsx:31`: a linha da função no Efetivo do dia;
- `apps/web/src/componentes/visualizacao/DiaCompacto.tsx:10`: `quem(o)` na Escala do mês da Visualização;
- `apps/web/src/componentes/instrucoes/RegistrarInstrucao.tsx`, na linha 129 (as opções do adjunto) e na linha 150 (a lista de presença).
- Testes: `apps/web/src/__testes__/efetivo-da-corporacao.test.tsx`, `apps/web/src/__testes__/escalas-da-corporacao.test.tsx` e `apps/web/src/__testes__/instrucoes.test.tsx`.

**Interfaces:**
- Usa: `nomeComAfastamento` e `LinhaDaFuncaoNaCorporacao.afastamento` (Tarefa 1), e `PessoaDeServico.afastamento` e `ItemDaPresenca.afastamento` (Tarefa 2).

- [ ] **Passo 1: os testes que falham**
  - **Efetivo do dia:** a linha com `afastamento: 'Curso'` tem o texto `FULANA (Curso)`. A linha sem o campo continua só `FULANA`.
  - **Review Focus 5:** o tipo fica num elemento próprio, que não leva `truncate` e não encolhe (`shrink-0`). O nome continua com `truncate`. Para o leitor de tela e para o `toHaveTextContent`, o texto é `FULANA (Curso)`, com o espaço.
  - **Escala do mês da Visualização:** o ocupante com `afastamento: 'Curso'` aparece como `3º Sgt FULANA (Curso)`.
  - **Instruções:** na lista de presença, o nome do item com `afastamento: 'Curso'` aparece como `3º Sgt FULANA (Curso)`, e o rótulo do motivo continua `Motivo da ausência de 3º Sgt FULANA`. Na lista do adjunto, a opção aparece como `3º Sgt FULANA (Curso)`.
- [ ] **Passo 2:** rode e veja falhar.
- [ ] **Passo 3: a implementação**
  - Use `nomeComAfastamento` onde o texto é uma string só: `quem(o)`, as opções do `select` e o `<b>` da lista de presença.
  - No cartão do Efetivo do dia, use o nome e, logo depois, o tipo em `({afastamento})`, cada um no seu elemento, com o espaço entre eles.
  - O estilo do tipo segue o do nome: a mesma fonte, sem cor nova. É texto e não é selo; o selo da Escala do mês da Confecção (6.175) não muda.
- [ ] **Passo 4:** rode os testes do web e depois `pnpm typecheck`.
- [ ] **Passo 5:** commit.
  `git commit -m "6.175.1: o tipo do afastamento entre parênteses no Efetivo do dia, na Escala do mês da Visualização e nas Instruções"`

## Para a VALIDAÇÃO

O cenário: um militar (nome fictício) com serviço no mês e um afastamento do tipo Curso lançado com "Lançar e manter serviços".

1. **O PDF do Efetivo do dia** de um dia coberto mostra o militar na função dele com `(Curso)` depois do nome. A função não mostra mais "vaga".
2. **O Efetivo do dia da Visualização**, no mesmo dia, mostra o militar no cartão com `(Curso)`. A guarnição continua ativada.
3. **A Escala do mês da Visualização**, nesse dia, mostra `3º Sgt NOME (Curso)`. Num dia fora do afastamento, só o nome.
4. **Nas Instruções**, o registro de um dia coberto mostra o militar na lista de presença e na lista do adjunto com `(Curso)`. Ele não vem pré-marcado como adjunto.
5. **A Grade da Visualização** continua mostrando só "Afastado", sem o tipo.
6. **Com um nível de acesso baixo**, de quem só vê a Visualização, os passos 1 a 3 mostram o mesmo tipo.
