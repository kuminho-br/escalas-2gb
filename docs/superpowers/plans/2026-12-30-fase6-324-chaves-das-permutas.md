# 6.324: as permutas com uma chave por restrição — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Sonnet (high) executa; Opus (medium) revisa, com o modelo explícito. A Tarefa 6 é tela: ativar a skill `frontend-design:frontend-design` antes dela.

**Goal:** A unidade pode desligar, uma a uma, as restrições que hoje barram a permuta. Cada chave fica numa janela "Regras das permutas", em Configurações da escala › Regras do processo, com vigência e herança. Com a chave ligada, a regra não barra: a permuta passa com um aviso ao gestor, guardado na permuta.

**Architecture:**
- As chaves são parâmetros comuns (`parametro`, herança e vigência), então não há migração.
- A conferência da permuta (`apps/api/src/permutas/permutas.ts`) lê as chaves uma vez e decide, regra a regra, entre barrar e avisar.
- As regras de quem assume vêm da elegibilidade (`avaliarFaixa`). Ela ganha uma opção que transforma uma regra escolhida em aviso e segue para as próximas regras.
- A permuta entre seções fica na unidade de cima que tem as duas seções.

**Tech Stack:** Hono + Postgres (API), React + TanStack Query (site), zod (contratos), vitest.

**Spec:** item 275 do pool da VALIDAÇÃO (artefato `e9316e2c-5119-4458-a903-41e91d69f9af`, documento `itens/275`, versão 3). A spec está nos campos `decidido` (as 4 decisões do usuário de 30/12) e `nota` (as propostas, aprovadas por ele, com o desenho da janela). Não há mockup: o usuário confere a janela na validação.

## Global Constraints

- Todas as chaves novas nascem **desligadas** (`padrao: false`). Sem nenhuma chave ligada, nenhum comportamento muda, e os testes de permuta que já existem continuam passando sem alteração.
- **Ficam fixos, sem chave:**
  - o choque de horário (o mesmo militar em dois lugares ao mesmo tempo, inclusive "já tem esse serviço neste turno");
  - o militar ativo (a situação no rastreio);
  - o aceite do colega no pedido do militar;
  - um serviço numa permuta por vez (`MSG_JA_NUMA_PERMUTA`);
  - o expediente (`MSG_EXPEDIENTE`) e a escala dos oficiais (`MSG_OFICIAIS`) fora de permuta;
  - o externo só em operações (`MSG_EXTERNO_SO_EM_OPERACOES`);
  - o oficial pelo quadro (`MOTIVO_OFICIAL`).
- O voluntariado do horário continua só avisando, como hoje (`SEM_VOLUNTARIADO`).
- O aviso de cada chave ligada vai para o mesmo `avisos` que já existe. Ele é guardado em `permuta.aviso` e aparece ao gestor como hoje. O texto nomeia o militar e o que foi relevado (frases fixas na Tarefa 2).
- Os rótulos das chaves são perguntas "Permitir …?" (Sim afrouxa), como as duas de hoje. Textos sem jargão (CLAUDE.md).
- Nada de dado pessoal real nos testes: nomes fictícios.
- Sem migração. Se aparecer a necessidade de uma, pare e avise a PLANEJAMENTO.

## Review Focus

1. **Chave desligada não muda nada.** Com todas as chaves no padrão, todo teste atual de `permutas*.test.ts`, `minhas-permutas.test.ts` e do mural passa sem edição. Se um teste antigo precisou mudar, é defeito.
2. **Regra relevada não esconde a próxima.** Com "afastamento" ligado, um militar afastado **e** com choque de horário continua recusado pelo choque. A elegibilidade avisa a regra relevada e segue conferindo.
3. **Desfazer com a chave desligada depois.** A permuta autorizada com uma chave ligada, e a chave desligada depois, faz o Desfazer ler a chave do dia do desfazer. A volta do dono original é conferida com as chaves em vigor no mês.
4. **Meses diferentes.** A permuta de 31/01 com 02/02 aparece na lista de permutas de janeiro **e** na de fevereiro, com o mesmo número.
5. **Seções diferentes sem a chave na unidade de cima.** A chave ligada só na seção, e não na unidade de cima, não basta: a permuta é recusada com a frase de hoje.

---

## As chaves (todas em `PARAM_SISTEMA_NOVO`, `grupo: 'Permutas'`, `tipo: 'simnao'`, `padrao: false`)

| Chave | Bloco | Rótulo | O que relaxa |
|---|---|---|---|
| `PERMUTA_SERVICOS_DIFERENTES` | par | (já existe) | serviço diferente |
| `PERMUTA_FUNCOES_DIFERENTES` | par | (já existe) | função diferente |
| `PERMUTA_DURACOES_DIFERENTES` | par | Permitir permutas entre serviços de durações diferentes? | "Os dois serviços precisam ter a mesma duração." |
| `PERMUTA_COM_ACUMULO` | par | Permitir permutas de serviços com acúmulo de funções? | `MSG_ACUMULOS`; o acúmulo vai junto para quem assume |
| `PERMUTA_MESES_DIFERENTES` | par | Permitir permutas entre meses diferentes? | "Não há permuta entre meses diferentes." |
| `PERMUTA_SECOES_DIFERENTES` | par | Permitir permutas entre seções diferentes? | "As duas alocações precisam ser da mesma seção." (lida na unidade de cima, Tarefa 5) |
| `PERMUTA_RELEVAR_AFASTAMENTO` | quem assume | Permitir que assuma o serviço quem está afastado? | `'Afastado'` |
| `PERMUTA_RELEVAR_CNH` | quem assume | Permitir que assuma a vaga quem não tem a CNH dela? | o motivo da CNH (`motivoDaCnh`) |
| `PERMUTA_RELEVAR_VOLUNTARIO_PJES` | quem assume | Permitir que assuma um PJES quem não é voluntário PJES? | `'Não é voluntário PJES'` |
| `PERMUTA_RELEVAR_DIARIA_UNICA` | quem assume | Permitir que assuma quem já tem uma diária no dia? | `'Já tem uma diária neste dia'` |
| `PERMUTA_RELEVAR_DESCANSO_PJES` | quem assume | Permitir que assuma quem fica sem o descanso depois do PJES ou passa de 24 h de PJES seguidas? | `DESCANSO_DO_PJES` e `BLOCO_DE_PJES` (só quando `conflito.descanso !== null`; a sobreposição de horário continua barrando) |
| `PERMUTA_RELEVAR_JORNADA` | quem assume | Permitir que assuma quem não é da jornada que tira o serviço? | o motivo de `motivoDaJornada` |
| `PERMUTA_PEDIDO_SERVICO_PASSADO` | pedido do militar | Permitir que o militar peça permuta de serviço que já passou? | `MSG_SERVICO_PASSADO` |
| `PERMUTA_PEDIDO_ESCALA_FECHADA` | pedido do militar | Permitir que o militar peça permuta em escala ainda não aberta? | `MSG_ESCALA_FECHADA` |

Cada chave nova tem uma `descricao` de uma ou duas frases, no tom das duas que já existem: o que acontece desligada e o que acontece ligada. O texto de "ligada" termina com "e o gestor recebe um aviso". `PERMUTA_SECOES_DIFERENTES` explica que vale quando está ligada na unidade que tem as duas seções abaixo.

**Decisões da PLANEJAMENTO (pequenas, para o usuário revisar na validação):**
- **G1.** Numa permuta entre meses, as chaves são lidas no mês do serviço mais cedo. Esse é também o mês e o ano do número da permuta, que é "o mês do primeiro serviço" da nota.
- **G2.** Numa permuta entre seções, todas as chaves são lidas na unidade de cima, a da permuta. Na permuta dentro da seção, são lidas na seção, como hoje.
- **G3.** Com `PERMUTA_RELEVAR_CNH` ligada, quem não tem a CNH fica **na vaga**, com aviso, mesmo com funções diferentes. Desligada, vale o que existe hoje: com funções diferentes ele entra sem função, e com a mesma função a permuta é recusada.
- **G4.** O pedido do militar e o mural seguem as chaves do par e as de quem assume, menos `PERMUTA_SECOES_DIFERENTES`. A permuta entre seções é só do gestor da unidade de cima, pela Grade (decisão 4 do usuário).
- **G5.** Com `PERMUTA_MESES_DIFERENTES` ligada, a lista do militar e do mural busca serviços no mês do serviço dele e no mês seguinte. A Grade já trabalha um mês por vez: lá a escolha do outro serviço também pode ir ao mês seguinte (Tarefa 5).

---

### Tarefa 1: as chaves no cadastro

**Files:**
- Modify: `pacotes/dominio/src/parametros-sistema-novo.ts` (as 12 chaves novas, na ordem da tabela, depois das duas de hoje)
- Modify: `apps/api/src/cadastros/configuracoes.ts` (`CHAVES_SISTEMA` recebe as 12)
- Create: `apps/web/src/lib/regras-das-permutas.ts`
- Test: `apps/api/test/configuracoes.test.ts`

**Interfaces:**
- Produces: `export const CHAVES_DAS_PERMUTAS: { bloco: 'O par' | 'Quem assume o serviço' | 'O pedido do militar'; chaves: string[] }[]` em `apps/web/src/lib/regras-das-permutas.ts`, com as 14 chaves nos três blocos da tabela. O site agrupa por ela, e a API não muda de formato.
- Produces (para as Tarefas 2 a 5): as strings das chaves, exatamente como na tabela.

- [ ] **Step 1: o teste que falha.** Em `configuracoes.test.ts`, `as chaves das permutas aparecem desligadas por padrão`. A listagem dos parâmetros de uma unidade traz as 14 chaves `PERMUTA_*` da tabela (e não `PERMUTA_PRECISA_ACEITE`), cada uma com `valor: false` e `origem: 'padrao'`.
- [ ] **Step 2:** rodar `pnpm --filter api test configuracoes` e conferir que falha.
- [ ] **Step 3:** acrescentar as definições e as chaves em `CHAVES_SISTEMA`. Criar `CHAVES_DAS_PERMUTAS`.
- [ ] **Step 4:** rodar o mesmo teste e conferir que passa.
- [ ] **Step 5:** commit `6.324: as chaves das permutas no cadastro, todas desligadas`.

### Tarefa 2: a elegibilidade avisa a regra relevada e segue

**Files:**
- Modify: `apps/api/src/escala/elegibilidade.ts`
- Test: `apps/api/test/elegibilidade-relevar.test.ts` (novo)

**Interfaces:**
- Produces:
  - `export type RegraRelevavel = 'afastamento' | 'cnh' | 'voluntario_pjes' | 'diaria_unica' | 'descanso_pjes' | 'jornada' | 'lotacao'`.
  - Opção nova de `avaliarFaixa`: `relevar?: ReadonlySet<RegraRelevavel>`. Também `deQualquerLotacao?: boolean`, que só vale com `somenteMilitar`: o militar entra no pool pelo rastreio que cobre o dia, em qualquer unidade, com `origem: 'alcance'` e a sigla da lotação.
  - `Avaliado` ganha `relevados: string[]` (os motivos que a opção relevou no militar, como afastado ou CNH). Cada item de `porTurno` ganha `relevados: string[]` (os do turno: jornada, voluntário PJES, descanso, diária).
  - `export async function conferenciaDeFora(c, v: VagaConsultada & { militarId: string; turnoId: string }, opcoes: { doMes?: LeiturasDoMes; relevar?: ReadonlySet<RegraRelevavel>; deQualquerLotacao?: boolean }): Promise<{ motivo: string | null; relevados: string[] }>`. O `motivo` é o mesmo de `motivoDeFora`, já sem as regras relevadas. Os `relevados` juntam os do militar e os do turno pedido. O `motivoDeFora` que já existe passa a chamá-la e devolve só o `motivo`, com a mesma assinatura e o mesmo resultado.
- Regra: num item relevado, o `return pronto(motivo)` ou o `motivo = …` vira `relevados.push(motivo)` e a conferência **continua** para a próxima regra, na ordem de hoje. `NAO_LOTADO` com `'lotacao'` relevado também segue. Choque de sobreposição, `JA_ESCALADO`, militar inativo, oficial e externo no ordinário nunca são relevados.

- [ ] **Step 1: os testes que falham**, com militares fictícios, usando o mesmo banco de teste dos testes de elegibilidade que já existem:
  - `relevar afastamento: o afastado passa e o motivo vai para relevados` → `{ motivo: null, relevados: ['Afastado'] }`.
  - `relevar afastamento não esconde o choque` (afastado e já escalado num turno sobreposto de outra escala) → `motivo` é o do choque, e `relevados` contém `'Afastado'`.
  - `relevar descanso_pjes só releva o descanso, não a sobreposição`: um PJES que termina às 07:00 e uma vaga às 08:00 → `motivo: null` e relevados `[DESCANSO_DO_PJES]`; uma vaga sobreposta continua com o motivo do choque.
  - `relevar cnh, voluntario_pjes, diaria_unica e jornada`: um caso de cada, cada um com `motivo: null` e o motivo de hoje em `relevados`.
  - `deQualquerLotacao com lotacao relevada: o militar de outra seção é avaliado` → `motivo: null` e relevados `['Não está lotado na seção neste dia']`. Sem a opção, o motivo continua `NAO_LOTADO`.
  - `sem relevar, motivoDeFora não muda`: os casos acima sem a opção devolvem o motivo de hoje.
- [ ] **Step 2:** rodar `pnpm --filter api test elegibilidade-relevar` e conferir que falha.
- [ ] **Step 3:** implementar as opções em `avaliarFaixa`: uma consulta a mais em `union all` para `deQualquerLotacao`, e os pontos de relevar na ordem atual. Implementar `conferenciaDeFora` e fazer `motivoDeFora` usá-la.
- [ ] **Step 4:** rodar o teste novo e os vizinhos: `pnpm --filter api test elegibilidade escala-do-mes lote permutas`. Tudo deve passar.
- [ ] **Step 5:** commit `6.324: a elegibilidade releva uma regra escolhida e segue conferindo`.

### Tarefa 3: as chaves na conferência da permuta (o par e quem assume)

**Files:**
- Modify: `apps/api/src/permutas/permutas.ts`
- Test: `apps/api/test/permutas-chaves.test.ts` (novo)

**Interfaces:**
- Consumes: as chaves da Tarefa 1; `conferenciaDeFora` e `RegraRelevavel` da Tarefa 2.
- Produces:
  - `type ChavesDaPermuta = { servicos: boolean; funcoes: boolean; duracoes: boolean; acumulo: boolean; meses: boolean; secoes: boolean; relevar: Set<RegraRelevavel>; pedidoPassado: boolean; pedidoFechada: boolean }`.
  - `async function chavesDaPermuta(ler: Leituras, unidadeId: string, mes: string): Promise<ChavesDaPermuta>`, que lê as 14 com `ler.parametro` (memória na lista, como hoje).
  - `Leituras.motivo` passa a devolver `{ motivo, relevados }` (chama `conferenciaDeFora` com `relevar`). O `deUmaVez` lembra a resposta pela mesma chave de hoje mais as regras relevadas.
- Regras, em `regrasDoPar`, `conferirParametros` e `aplicar`:
  - Duração diferente com `duracoes` → passa, com o aviso `Os serviços têm durações diferentes (X h e Y h).`
  - Acúmulo com `acumulo` → passa, com o aviso `O acúmulo de funções vai junto para quem assume.` Na troca do `militar_id`, o `alocacao_acumulo` fica na alocação, então o acúmulo vai junto sem código a mais. Confirme isso no teste.
  - Mês diferente com `meses` → passa, com o aviso `Serviços de meses diferentes (janeiro e fevereiro).` O `par.mes` é o do serviço mais cedo (G1).
  - O `resumo` deixa de dizer "Mesmo mês" ou "mesma duração" quando eles diferem: diz o que é.
  - Quem assume: `aplicar` passa `relevar` a `ler.motivo` e põe cada relevado em `avisos` com a frase `${novo.nome} assume o serviço ${servico} mesmo assim: ${minuscula(relevado)}.`
  - Com `relevar` tendo `'cnh'`, o trecho das funções diferentes não tira o militar da vaga (G3), e o motivo da CNH vem pelos relevados.
  - `voltar` (Desfazer) lê as chaves no mês e na unidade da permuta. Ele aceita o acúmulo quando `acumulo` está ligado e passa `relevar` a `conferenciaDeFora`. Os relevados do Desfazer não são guardados (a permuta já está desfeita), e a recusa continua como hoje para o que não está relevado.
- O `aviso` da permuta continua sendo `avisos.join('\n')`, recalculado no aceite e na autorização como hoje.

- [ ] **Step 1: os testes que falham**, em `permutas-chaves.test.ts`, com o banco de teste e os ajudantes de `permutas.test.ts`:
  - `chaves desligadas: as recusas de hoje` (duração, acúmulo, mês, afastado, CNH, voluntário PJES, diária, descanso e jornada). Cada uma recusa com a frase atual.
  - Um teste por chave ligada (`PERMUTA_DURACOES_DIFERENTES`, `PERMUTA_COM_ACUMULO`, `PERMUTA_MESES_DIFERENTES` e as seis `PERMUTA_RELEVAR_*`): registrar e autorizar dá certo, e `permuta.avisos` contém a frase da chave.
  - `com acúmulo: o acúmulo fica com quem assume`: depois de autorizar, o `alocacao_acumulo` da alocação continua lá, e a alocação é do militar novo.
  - `CNH relevada: quem assume fica na vaga mesmo com funções diferentes` (G3).
  - `a chave só vale a partir do mês da vigência`: com a chave ligada a partir de fevereiro, o par de janeiro é recusado.
  - `chave herdada da unidade de cima vale na seção`.
  - `Desfazer com a chave desligada depois da autorização`: autorizar com `PERMUTA_RELEVAR_AFASTAMENTO` ligada (o afastado assumiu), desligar a chave e mudar a afastada para voltar: o Desfazer recusa quem volta afastado. Com a chave ligada, desfaz.
- [ ] **Step 2:** rodar `pnpm --filter api test permutas-chaves` e conferir que falha.
- [ ] **Step 3:** implementar.
- [ ] **Step 4:** rodar `pnpm --filter api test permutas minhas-permutas mural trafego-efetivo-e-permutas guarnicao-sem-limite migracao-0055 elegibilidade`. Tudo deve passar **sem editar os testes antigos** (Review Focus 1).
- [ ] **Step 5:** commit `6.324: as chaves do par e de quem assume na conferência da permuta`.

### Tarefa 4: o pedido do militar, o mural e as listas

**Files:**
- Modify: `apps/api/src/permutas/permutas.ts` (`registrar`, `servicoQuePodeSair`, `servicosQuePodemTrocar`, `opcoesDaPermuta`, `listar`)
- Modify: `apps/api/src/permutas/mural.ts` (só se ele repete alguma regra que agora tem chave; hoje ele usa `servicoQuePodeSair` e `conferir`)
- Test: `apps/api/test/permutas-chaves.test.ts` (acrescentar), `apps/api/test/permutas-pedido-do-militar.test.ts` (só ler; não editar)

**Interfaces:**
- Consumes: `chavesDaPermuta` da Tarefa 3.
- Regras:
  - `registrar` com `papel === 'militar'`:
    - o serviço que já passou só barra com `pedidoPassado` desligada; ligada, passa com o aviso `O serviço de ${data} já passou.`;
    - a escala ainda não aberta só barra com `pedidoFechada` desligada; ligada, passa com o aviso `A escala de um dos serviços ainda não foi aberta.`
  - `servicoQuePodeSair` e o filtro de `servicosQuePodemTrocar` seguem as mesmas chaves e mais estas:
    - `duracoes` e `acumulo` (deixam de filtrar);
    - `meses`, que busca também o mês seguinte (G5; `alocacoesDoMes` chamado para os dois meses);
    - `pedidoPassado` (deixa de filtrar `data >= hoje`) e `pedidoFechada` (deixa de filtrar `aberta`).
  - O `porQueNenhum` monta a lista de acordo com as chaves: só lista o que ainda filtra.
  - `opcoesDaPermuta` (a Grade): os motivos "Duração diferente." e o de acúmulo somem com a chave ligada.
  - `listar(unidadeId, mes)` traz também as permutas da unidade com algum item de data no mês (`exists` em `permuta_item`), mesmo que `permuta.mes` seja outro. Assim cada mês mostra a sua parte, com o mesmo número (Review Focus 4).
- G4: nada disso abre a permuta entre seções para o militar.

- [ ] **Step 1: os testes que falham:**
  - `pedido do militar: serviço passado com a chave ligada passa, com aviso`.
  - `pedido do militar: escala em rascunho com a chave ligada passa, com aviso`.
  - `a lista de troca do militar traz o mês seguinte com PERMUTA_MESES_DIFERENTES`.
  - `a lista de troca mostra serviço de outra duração com PERMUTA_DURACOES_DIFERENTES`.
  - `porQueNenhum sem "de mesma duração" com a chave ligada`.
  - `a permuta de 31/01 com 02/02 aparece em listar de janeiro e de fevereiro, com o mesmo número`.
  - `o mural segue as chaves`: uma resposta de duração diferente é aceita só com a chave ligada.
- [ ] **Step 2:** rodar o teste e conferir que falha.
- [ ] **Step 3:** implementar.
- [ ] **Step 4:** rodar `pnpm --filter api test permutas minhas-permutas mural`. Tudo deve passar.
- [ ] **Step 5:** commit `6.324: o pedido do militar, o mural e as listas seguem as chaves`.

### Tarefa 5: a permuta entre seções, pela unidade de cima

**Files:**
- Modify: `apps/api/src/permutas/permutas.ts`, `apps/api/src/permutas/rotas.ts`
- Modify: o site, onde a Grade escolhe o outro serviço da permuta (`apps/web/src/componentes/permutas/PainelDaPermuta.tsx`, `apps/web/src/api/permutas.ts` e quem chama `GET /permutas/opcoes` na Grade; confira com `grep`)
- Test: `apps/api/test/permutas-entre-secoes.test.ts` (novo); o teste do site da Grade com permuta que já existe (acrescentar um caso)

**Interfaces:**
- Produces:
  - `async function unidadeDaPermuta(c: Consulta, a: Aloc, b: Aloc): Promise<string>`: a mesma seção devolve `a.unidade_id`. Seções diferentes devolvem a unidade mais baixa que tem as duas abaixo dela, pelo `caminho` (ltree) de `unidade`, com o maior `nlevel` entre os ancestrais comuns.
  - `GET /permutas/opcoes?alocacao=…&unidade=<id da Grade>`: o `unidade` é opcional. Com ele, se a unidade da Grade está acima da seção do serviço e `PERMUTA_SECOES_DIFERENTES` está ligada **nessa unidade**, as opções trazem também os serviços das outras unidades abaixo dela no mês. A chave é lida nela, com a herança de cima.
- Regras:
  - Em `regrasDoPar`, com seções diferentes:
    - calcula a unidade da permuta;
    - lê `secoes` **nela** (G2, Review Focus 5);
    - desligada, recusa com a frase de hoje; ligada, segue com o aviso `Serviços de seções diferentes (2ª SB e 3ª SB).`
  - Todas as outras chaves desse par são lidas na unidade da permuta. `par.unidadeId` = a unidade da permuta, e é ela que vai em `permuta.unidade_id` e no número.
  - Quem assume o serviço da outra seção é conferido com `deQualquerLotacao: true` e `'lotacao'` em `relevar`, só nesse caso. A lotação deixa de barrar, como na decisão 4, e **não** gera aviso: é o próprio sentido da chave.
  - `rotas.ts`, em `POST /permutas` e `POST /permutas/conferir`:
    - quando as duas alocações são de seções diferentes, o papel exigido é `GESTAO` na unidade da permuta, e não `CADASTRO` na seção de `alocacaoA`;
    - autorizar, recusar e desfazer já usam `unidadeDoRegistro('permuta', id)`, que passa a ser a unidade de cima.
  - Os pedidos do militar com serviços de seções diferentes continuam recusados (G4).
  - O site: a Grade aberta com "Unidades subordinadas" manda `unidade` ao pedir as opções e mostra os serviços das outras seções na mesma lista, com a sigla da seção ao lado do militar.

- [ ] **Step 1: os testes que falham** (`permutas-entre-secoes.test.ts`), numa árvore fictícia com uma unidade de cima e duas seções:
  - `sem a chave: recusa com "As duas alocações precisam ser da mesma seção."`.
  - `chave ligada só na seção não basta` (Review Focus 5).
  - `chave ligada na unidade de cima: o gestor dela registra e autoriza`. A permuta fica com `unidade_id` da unidade de cima, e o aviso das seções está lá. Cada militar fica com o serviço da outra seção, sem recusa de lotação.
  - `o escalante da seção não registra entre seções` → 403.
  - `as opções da Grade de cima trazem os serviços das duas seções`.
  - No site: `a Grade com Unidades subordinadas pede as opções com a unidade`.
- [ ] **Step 2:** rodar os testes e conferir que falham.
- [ ] **Step 3:** implementar.
- [ ] **Step 4:** rodar `pnpm --filter api test permutas` e o teste do site tocado.
- [ ] **Step 5:** commit `6.324: a permuta entre seções pela unidade de cima`.

### Tarefa 6: a janela "Regras das permutas"

> Antes de começar: ativar a skill `frontend-design:frontend-design`. Sem mockup: siga a linguagem da tabela de Regras do processo que já existe (tokens do tema, sem cor escrita à mão, sem bloco escuro novo). O usuário confere na validação.

**Files:**
- Modify: `apps/web/src/routes/_app/configuracoes-da-escala.tsx`
- Create: `apps/web/src/componentes/configuracoes/RegrasDasPermutas.tsx`
- Test: `apps/web/src/__testes__/regras-das-permutas.test.tsx` (novo); rodar também `configuracoes.test.tsx`, `configuracoes-gerais.test.tsx` e `travas-nas-telas.test.tsx`

**Interfaces:**
- Consumes: `CHAVES_DAS_PERMUTAS` (Tarefa 1); `consultaParametros`; o `MudarParametro` que já existe. Exporte-o do arquivo da rota ou mova-o para `componentes/configuracoes/MudarParametro.tsx`, sem mudar o comportamento.
- O que a tela faz:
  - A tabela de Regras do processo deixa de listar as chaves `PERMUTA_*`. No lugar delas entra **uma linha**: na coluna Regra, "Permutas" e a frase "Quais restrições das permutas esta unidade relaxa."; na coluna Valor, quantas estão ligadas ("Nenhuma relaxada", "2 relaxadas"); na de ações, o botão **"Regras das permutas"**. O botão aparece para todos, porque quem só consulta também abre a janela para ver.
  - A janela (`Dialog`) tem o título "Regras das permutas" e uma frase: "Ligada, a regra não barra: a permuta passa com um aviso ao gestor."
  - Na janela há três blocos, com os títulos de `CHAVES_DAS_PERMUTAS`. Cada chave é uma linha com:
    - o rótulo;
    - a descrição em letra apagada;
    - o valor (Sim ou Não);
    - "desde" (o mês da vigência, ou "padrão do sistema", ou "vem do X" na herança, como a tabela faz hoje);
    - o botão "Mudar a partir de…" (só com `podeMudar`), que abre o `MudarParametro` por cima da janela.
  - A janela rola por dentro quando não cabe na altura, e no celular os blocos ficam em uma coluna.
  - A trava por assunto (`useTravadoPor`) e o aviso de trava valem na janela como na tabela.

- [ ] **Step 1: os testes que falham** (`regras-das-permutas.test.tsx`, com `simularApi`):
  - `a tabela de Regras do processo não lista as chaves das permutas e mostra o botão Regras das permutas`.
  - `a linha diz quantas estão relaxadas`: com duas chaves `true`, mostra "2 relaxadas".
  - `a janela mostra os três blocos com as 14 chaves`.
  - `quem pode mudar vê Mudar a partir de… e salva pela mesma rota`: um `POST` de parâmetro com a chave certa.
  - `quem só consulta abre a janela sem os botões de mudar`.
- [ ] **Step 2:** rodar `pnpm --filter web test regras-das-permutas` e conferir que falha.
- [ ] **Step 3:** implementar.
- [ ] **Step 4:** rodar o teste novo, os três vizinhos e as varreduras `guarda-de-estilo`, `tema-escuro`, `so-consulta` e `levantamento-heranca`.
- [ ] **Step 5:** commit `6.324: a janela Regras das permutas`.

### Tarefa 7: fechamento

- [ ] `pnpm test && pnpm typecheck && pnpm build:vercel`, tudo verde.
- [ ] Envie à PLANEJAMENTO a branch `fase6-324-chaves-das-permutas` e o resumo com:
  - o que foi feito por tarefa;
  - os desvios do plano, se houver;
  - as decisões pequenas tomadas na execução;
  - os testes rodados, com os números.
