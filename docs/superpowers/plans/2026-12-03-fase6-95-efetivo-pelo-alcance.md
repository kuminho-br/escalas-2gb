# 6.95: o efetivo pelo alcance e a Grade geral (grupo H) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** a unidade escala e enxerga na Grade todo o efetivo do alcance da competência Escalas dela (o "Efetivo da DA" na 1ª SB), com a cota de Saldo, o PJES e as Diárias contados pelo militar e não pela Grade, e os dias fora do vínculo abertos para leitura.

**Architecture:** um módulo novo, `escala/alcance-de-escalas.ts`, diz quais unidades a competência Escalas da unidade alcança num período. A elegibilidade (`avaliarFaixa`), a Grade (`montarGradeDoMes`), o painel do dia e os externos passam a usá-lo. A pré-escala do Pronto continua só com a própria unidade. O expediente do Adm do alcance cuja unidade não tem pré-escala passa a sair na pré-escala de quem tem a competência. No site, a Grade ganha o grupo do alcance, a célula fora do vínculo deixa de travar e a busca acha quem não está no mês.

**Tech Stack:** Hono + Postgres (PGlite nos testes), zod em `pacotes/contratos`, React + TanStack Query, Vitest.

**Spec:**
- `docs/superpowers/specs/2026-11-30-estrutura-e-competencias-design.md`, seções "Escalas" e "Acoplamentos a eliminar".
- Decisões do usuário de 3/12/2026 nos itens 128, 129, 130 e 123 do pool da VALIDAÇÃO, transcritas em "Decisões" abaixo.
- A decisão de 3/12/2026 de juntar a 6.95 ao grupo H numa entrega só.

## Decisões (do usuário, 3/12/2026)

- **128. Grupo próprio para o efetivo recebido por competência.**
  - A Grade ganha o grupo "Efetivo da {sigla do alcance}" (ex.: "Efetivo da DA").
  - O grupo lista todo o efetivo do alcance da competência, inclusive quem não tem serviço no mês, como o efetivo da própria unidade.
  - Cada militar mantém a jornada e a equipe dele.
  - "Externos" (hoje "Outras seções") fica só para quem vem de fora do alcance.
- **129. Barra de cotas do Adm em qualquer Grade.**
  - A linha usa a jornada real do militar no mês, a da lotação.
  - O total vem do parâmetro `SALDOS_ADM_POR_MILITAR` da unidade onde ele está lotado.
  - A contagem de Saldos já soma todas as unidades.
- **130. As colunas PJES e Diárias somam todas as unidades,** para todos: lotados, efetivo da competência e externos.
- **123. Dia fora do vínculo não esconde os serviços.**
  - (1) A célula abre normal, sem hachura e sem a dica "Fora do período em que este militar está nesta unidade.".
  - Lançar serviço novo nesse dia continua recusado, com o motivo dentro do painel do dia.
  - (2) Nos meses anteriores ao vínculo, a busca da Grade acha o militar e mostra a linha dele só para leitura.
  - Motivo do usuário: a alocação de militar em serviço e guarnição é informação pública.
- **6.95 entra nesta entrega:** o efetivo do alcance pode ser escalado em toda parte: painel do dia, Escala do mês e o "Escolher militar", inclusive no Saldo e no JES.
- **O expediente do Adm da DA fica com a 1ª SB,** ou seja, com quem ficou com a competência de escala.

## Global Constraints

- O alcance vem só da competência `escalas` cadastrada. Nada de sigla, nome ou tipo de unidade no código (anti-objetivo da spec).
- Quais competências valem para a unidade U: as do assunto `escalas` cuja unidade é U ou está acima de U (`uk.caminho @> u.caminho`). O alcance é `alcance_unidade_id`, com as de baixo quando `inclui_abaixo`. É a mesma leitura de `podeNoAssunto`.
- O efetivo da própria unidade continua sendo quem está lotado exatamente nela (`rastreio.unidade_id = U`). Quem está lotado em U em algum dia do mês nunca aparece no grupo do alcance.
- **Pré-escala:** o Pronto continua só com a própria unidade (spec: "a pré-escala do Pronto continua usando só os da própria árvore"). O efetivo do alcance entra no Pronto pela mão do escalante, nas vagas.
- **Expediente** (decisão do usuário, 3/12):
  - o expediente do Adm do alcance fica com a unidade que tem a competência Escalas sobre ele (o da DA, com a 1ª SB);
  - a pré-escala lança o expediente dos Adm lotados na própria unidade e, além deles, dos Adm do alcance cuja unidade de lotação não tem escala ativa com pré-escala;
  - quem tem pré-escala própria continua com o expediente lá;
  - se dois alcances cobrirem o mesmo Adm, vale a pré-escala que gerar primeiro: a outra não repete, pela regra de hoje, que pula o dia que já tem expediente em qualquer unidade.
- **Externo:** quem está no alcance não é externo, mesmo com vínculo, e a regra da 6.64 ("Militar externo só entra em operações.") não vale para ele.
- Só praças nas telas de praça: o filtro `SO_QBMG_OU_SEM_QUADRO` e `ehOficial` continuam valendo para o efetivo do alcance.
- **Textos exatos:**
  - O grupo do alcance se chama `Efetivo do {sigla}` quando a sigla começa com número seguido de "º" (`/^\d+º/`, ex.: "Efetivo do 2º GB") e `Efetivo da {sigla}` nos outros casos (ex.: "Efetivo da DA").
  - O grupo dos de fora se chama `Externos`.
  - O grupo da busca se chama `Achados pela busca`.
  - O motivo no painel é `Fora do período em que este militar está nesta unidade.`.
  - A recusa ao trazer quem está no alcance: `Este militar já pode ser escalado aqui: ele está no alcance da competência de Escalas desta unidade.`.
- Nenhum dado pessoal real e nenhuma matrícula 990 nos testes: os militares de teste são fictícios, com matrícula `100xxx-x`.
- Sem migração.

## Review Focus

1. **Nome de equipe igual:** um militar do alcance numa equipe que tem o mesmo nome de uma equipe da unidade ("Alfa" na DA e na 1ª SB) não entra na pré-escala do Pronto da 1ª SB. Teste na Task 3.
2. **Militar que mudou de lotação no mês:** quem esteve lotado na unidade da Grade em parte do mês e no alcance no resto tem só a linha da própria unidade, como hoje, e nenhuma no grupo do alcance. Teste na Task 2.
3. **Trazido que está no alcance:** o militar com vínculo externo que também está no alcance vai para o grupo do alcance, e não para "Externos". Na escala, entra no ordinário, sem o "só em operações". Testes nas Tasks 2 e 3.
4. **Competência que acaba no meio do mês:**
   - na Grade, os dias depois do fim ficam em `foraDoVinculo`;
   - no painel desses dias aparece o motivo, e não há opções;
   - a vaga desses dias não lista o militar.

   Testes nas Tasks 2, 3 e 4.
5. **Alcance grande (o GB inteiro):** o "Escolher militar" com uns 300 militares no alcance precisa responder em menos de 2 s. A medição fica na Task 6.

---

### Task 1: o alcance de Escalas e a cota pela lotação

**Files:**
- Create: `apps/api/src/escala/alcance-de-escalas.ts`
- Modify: `apps/api/src/escala/cota-de-saldo.ts`
- Test: `apps/api/test/alcance-de-escalas.test.ts` (novo), `apps/api/test/cota-de-saldo.test.ts`

**Interfaces:**
- Produces:
  - `type AlcanceDeEscalas = { unidadeId: string; sigla: string; incluiAbaixo: boolean; desde: string; ate: string | null }`. As datas são as da competência.
  - `alcancesDeEscalas(c: Consulta, unidadeId: string, de: string, ate: string): Promise<AlcanceDeEscalas[]>`. Devolve as competências `escalas` que valem para a unidade e que se sobrepõem a `[de, ate]`. Sem repetir a unidade do alcance: duas competências com o mesmo alcance viram um item, com `incluiAbaixo` somado (ou) e o período que cobre as duas. A ordem é pela sigla.
  - `noAlcance(colunaUnidade: string, pIds: number, pAbaixo: number): string`. É o trecho SQL que diz se a unidade de `colunaUnidade` está em algum alcance. Os ids e as marcas chegam como `$pIds::uuid[]` e `$pAbaixo::boolean[]`. Escrever no mesmo jeito de `militaresForaDoAlcance` (`unnest` + `caminho @>`).
  - `nomeDoGrupoDoAlcance(sigla: string): string`. Segue a regra do artigo de Global Constraints.
  - `cotasDeSaldo(c, unidadePadrao, militarIds, mes)` mantém a assinatura. O `total` de cada militar passa a ser o `SALDOS_ADM_POR_MILITAR` em vigor na unidade da lotação dele no mês: a lotação que cobre o 1º dia ou, sem ela, a mais recente que começa até o último dia. Sem lotação, vale `unidadePadrao`.

- [ ] **Step 1: testes que falham**

  Em `alcance-de-escalas.test.ts`:
  - `a competência da unidade de cima vale para a de baixo`:
    - montar a Divisão com a 1ª SB embaixo e a DA ao lado;
    - cadastrar na Divisão a competência `escalas` com alcance DA e `incluiAbaixo: true`;
    - `alcancesDeEscalas(c, sb1, '2026-12-01', '2026-12-31')` devolve `[{ unidadeId: da, sigla: 'DA', incluiAbaixo: true, ... }]`.
  - `competência de Pecúlio não conta`: na mesma árvore, só uma competência `peculio` dá `[]`.
  - `competência fora do período não conta`: com `ate: '2026-11-30'`, a consulta de dezembro dá `[]`.
  - `nome do grupo`: `nomeDoGrupoDoAlcance('DA')` dá `'Efetivo da DA'`, e `nomeDoGrupoDoAlcance('2º GB')` dá `'Efetivo do 2º GB'`.

  Em `cota-de-saldo.test.ts`:
  - `o total vem da unidade da lotação`:
    - a DA tem `SALDOS_ADM_POR_MILITAR` igual a 6 e a 1ª SB tem 4;
    - para um Adm lotado na DA, `cotasDeSaldo(c, sb1, [adm], '2026-12')` dá `total: 6`;
    - para um Adm lotado na 1ª SB, dá `total: 4`.

- [ ] **Step 2:** `pnpm --filter api test alcance-de-escalas cota-de-saldo` falha (o módulo não existe e o total vem 4).
- [ ] **Step 3:** implementar `alcance-de-escalas.ts` e o total por lotação em `cota-de-saldo.ts`. Um `parametroEmVigor` por unidade distinta.
- [ ] **Step 4:** os mesmos testes passam, e `pnpm --filter api test` continua verde.
- [ ] **Step 5:** commit `6.95: o alcance de Escalas e a cota de Saldo pela lotação`.

### Task 2: a Grade com o grupo do alcance, os Externos e as contas de todas as unidades

**Files:**
- Modify: `pacotes/contratos/src/grade.ts`, `apps/api/src/grade/grade.ts`
- Test: `apps/api/test/grade-alcance.test.ts` (novo), `apps/api/test/grade-outras-unidades.test.ts` e `apps/api/test/grade.test.ts`, onde o nome "Outras seções" e a jornada forçada aparecem

**Interfaces:**
- Consumes: `alcancesDeEscalas`, `noAlcance`, `nomeDoGrupoDoAlcance` e `cotasDeSaldo` (Task 1).
- Produces, no contrato:
  - `LinhaDaGrade.origem?: string`. Vai só nas linhas do grupo do alcance e de "Externos": `"{sigla da lotação} · {equipe}"`, `"{sigla} · ADM"` ou `"{sigla} · Sem equipe"`. A lotação é a que cobre o 1º dia do mês ou a mais recente.
  - `GrupoDaGrade.chave`: `'alcance:{unidadeId do alcance}'`, `'outras'` (nome "Externos") e `'busca'` (Task 4), além das que já existem.
  - `montarGradeDoMes(c, unidadeId, mes, opcoes?: { extras?: string[] })`. Os `extras` servem à Task 4: entram no grupo `busca`, com todos os dias em `foraDoVinculo`.

**O que muda em `montarGradeDoMes`:**
1. **O efetivo do alcance.**
   - Uma consulta como a dos lotados, com `noAlcance('l.unidade_id', …)` no lugar de `l.unidade_id = $1`, o mesmo filtro de quadro e as lotações que tocam o mês. Ficam de fora os ids já em `idsLotados`.
   - Cada militar ganha uma linha só, no grupo do primeiro alcance que cobre a lotação dele: `poe('alcance:'+id, nomeDoGrupoDoAlcance(sigla), 1_500_000 + índice, …)`. Fica entre "Sem equipe" (999 999) e "Externos" (2 000 000).
   - A jornada é a da lotação que cobre o 1º dia do mês ou a mais recente.
   - A linha fica se ele pode ser escalado num dos períodos ou se já tem alocação no mês, como nos lotados.
   - `foraDoVinculo` são os dias do mês sem lotação no alcance ou sem uma competência que valha no dia.
   - Dentro do grupo, a ordem é pela antiguidade, como nos outros.
2. **Externos.**
   - O grupo `outras` passa a se chamar `Externos`.
   - Quem tem vínculo externo e também está no alcance sai de `vinculos` e fica só no grupo do alcance.
   - A linha do externo usa a jornada real (a da lotação dele, como no item 1), e não mais `'pronto'`.
3. **A barra de cota.** `saldos` vai em toda linha cuja jornada é `adm`, em qualquer grupo. `cotasDeSaldo` recebe todos os ids, os do alcance inclusive.
4. **PJES, Diárias e horas tiradas.**
   - Contam pela `janela` (`alocacoesDaJanela`, que já traz todas as unidades): as alocações do militar no mês de tipo `pjes` e `diaria`.
   - O filtro `dentro()` continua para quem tem mais de um período.
   - Não contam mais por `dele`.

- [ ] **Step 1: testes que falham, em `grade-alcance.test.ts`**

  A montagem tem:
  - a Divisão, com a 1ª SB e a DA embaixo;
  - a competência `escalas` da Divisão, com alcance DA;
  - na DA, um Adm sem serviço no mês (SD ALFA) e um Pronto da equipe "Alfa" (SD BRAVO);
  - na 1ª SB, uma equipe também chamada "Alfa".

  Os testes:
  - `o efetivo do alcance aparece sem serviço`:
    - a Grade de 2026-12 da 1ª SB tem o grupo `{ chave: 'alcance:'+da, nome: 'Efetivo da DA' }`, com as linhas de SD ALFA e SD BRAVO;
    - SD ALFA vem com `jornada: 'adm'` e `origem: 'DA · ADM'`;
    - SD BRAVO vem com `origem: 'DA · Alfa'`.
  - `o Adm do alcance tem a barra com o total da DA`: com `SALDOS_ADM_POR_MILITAR` igual a 6 na DA, a linha de SD ALFA tem `saldos: { feitos: 0, total: 6 }`.
  - `PJES de outra unidade conta`:
    - um PJES de SD BRAVO lançado numa escala da DA e um na 1ª SB dão `pjes: 2` e `horasTiradas` com a soma dos dois;
    - um lotado da 1ª SB com Diária numa terceira unidade tem `diarias: 1`.
  - `quem esteve lotado aqui no mês não repete no alcance` (Review Focus 2):
    - um militar lotado na 1ª SB até 15/12 e na DA a partir de 16/12 aparece só no grupo da própria equipe;
    - `'alcance:'+da` não tem a linha dele.
  - `trazido que está no alcance não é externo` (Review Focus 3): um vínculo externo de SD ALFA com a 1ª SB não cria a linha em `outras`, e ela continua só no alcance.
  - `o externo de verdade fica em Externos com a jornada real`:
    - um Adm de uma unidade fora do alcance, trazido por vínculo, aparece no grupo `outras` de nome `Externos`;
    - vem com `jornada: 'adm'` e `saldos` presente.
  - `competência que acaba no meio do mês` (Review Focus 4): com a competência até 2026-12-20, a linha de SD ALFA tem `foraDoVinculo` com os dias 21 a 31.

- [ ] **Step 2:** `pnpm --filter api test grade-alcance` falha.
- [ ] **Step 3:** implementar no contrato e em `grade.ts`. Ajustar os testes antigos que esperam `'Outras seções'` ou `jornada: 'pronto'` no externo para os valores novos. Essa mudança é a decisão, não uma regressão.
- [ ] **Step 4:** `pnpm --filter api test grade` fica verde.
- [ ] **Step 5:** commit `6.95: a Grade mostra o efetivo do alcance e conta PJES e Diárias de todas as unidades`.

### Task 3: escalar o efetivo do alcance (elegibilidade, Escolher militar, pré-escala e externos)

**Files:**
- Modify:
  - `apps/api/src/escala/elegibilidade.ts`: a consulta do `pool`, `Avaliado` e a ordem em `avaliarCandidatos`;
  - `apps/api/src/escala/pre-escala.ts`: o filtro dos candidatos do Pronto;
  - `apps/api/src/cadastros/externos.ts`: o `POST /unidades/:u/externos`;
  - `pacotes/contratos/src/escala-do-mes.ts` (`Candidato`);
  - `apps/web/src/componentes/escala-do-mes/EscolherMilitar.tsx`.
- Test:
  - `apps/api/test/escala-alcance.test.ts` (novo);
  - `apps/api/test/pre-escala.test.ts`, `apps/api/test/pre-escala-expediente.test.ts`, `apps/api/test/externos.test.ts`;
  - `apps/web/src/__testes__/escolher-militar-alcance.test.tsx` (novo).

**Interfaces:**
- Consumes: `alcancesDeEscalas` e `noAlcance` (Task 1).
- Produces:
  - `Avaliado.origem: 'unidade' | 'alcance' | 'externo'`. O campo `externo` continua igual a `origem === 'externo'`, para não mexer nos usos.
  - `avaliarFaixa(c, v, somenteMilitar?, opcoes?: { soDaUnidade?: boolean })`. Com `soDaUnidade`, o pool é o de hoje, sem o alcance. A pré-escala passa `soDaUnidade: true`.
  - `Candidato.unidade?: string`. É a sigla da lotação, só quando `origem` é `'alcance'`, e o "Escolher militar" a mostra ao lado do nome.

**O que muda:**
1. **O `pool` de `avaliarFaixa`.**
   - Entra um terceiro ramo no `union all`: os lotados no alcance que vale no dia da vaga (`alcancesDeEscalas(c, unidadeId, v.data, v.data)`), fora da própria unidade.
   - Ele traz as mesmas colunas, com `origem 'alcance'`, a equipe real e `lotado_no_dia` pela lotação.
   - Quem aparece em dois ramos vale nesta ordem: unidade, depois alcance, depois externo. O vínculo de quem está no alcance é ignorado.
2. **A ordem dos candidatos.** Quem já está no turno vem primeiro, depois a própria unidade antes do alcance, depois o Pronto antes do Adm, depois a antiguidade. O "Escolher militar" mostra a sigla em `unidade` (ex.: "SD ALFA · DA").
3. **A pré-escala do Pronto.** Chama `avaliarFaixa` com `soDaUnidade: true`.
4. **O expediente** (`planejarExpediente`).
   - A consulta dos `periodos` ganha os períodos Adm lotados no alcance que vale no mês (`alcancesDeEscalas(c, unidadeId, 1º dia, último dia)` e `noAlcance('l.unidade_id', …)`).
   - Eles valem só quando a unidade da lotação não tem escala `ativa` com `distribuicao = 'pre_escala'` (`not exists (select 1 from escala e where e.unidade_id = l.unidade_id and e.ativa and e.distribuicao = 'pre_escala')`).
   - O resto da função não muda: os dias que a competência não cobre ficam sem expediente, e os feriados são os da unidade que gera.
   - A prévia conta esses expedientes em `entramNoExpediente`, como os outros.
5. **Trazer externo.** `POST /unidades/:u/externos` de um militar cuja lotação de hoje está no alcance responde 409 com o texto exato de Global Constraints.

- [ ] **Step 1: testes que falham**

  Em `escala-alcance.test.ts` (montagem da Task 2, com uma escala da 1ª SB que tem Pronto, Saldo e um JES):
  - `o Adm do alcance é candidato ao Saldo`:
    - os candidatos da vaga de Saldo de 2026-12-10 incluem SD ALFA, com `unidade: 'DA'`;
    - ele vem depois dos Adm da 1ª SB.
  - `o alcance entra no ordinário`: SD BRAVO é apto no Pronto da vaga, e o motivo não é `MSG_EXTERNO_SO_EM_OPERACOES`.
  - `lançar o efetivo do alcance pela vaga grava`: o `POST` da alocação de SD ALFA no Saldo de 2026-12-10 responde 201.
  - `competência vencida não deixa escalar` (Review Focus 4): com a competência até 2026-12-20, SD ALFA não está entre os candidatos da vaga de 2026-12-22.
  - `trazido que está no alcance entra no ordinário` (Review Focus 3): SD ALFA com vínculo externo é apto no Saldo.

  Em `pre-escala.test.ts`:
  - `a pré-escala do Pronto não põe o alcance` (Review Focus 1):
    - SD BRAVO (DA, equipe "Alfa") não entra no Pronto da 1ª SB no dia da equipe "Alfa" da 1ª SB;
    - os da 1ª SB entram.

  Em `pre-escala-expediente.test.ts`:
  - `o expediente do Adm do alcance sai na pré-escala de quem tem a competência`: com a DA sem escala, a pré-escala de 2026-12 da 1ª SB lança o Expediente de SD ALFA nos dias úteis.
  - `quem tem pré-escala própria não ganha expediente de fora`:
    - um Adm da 2ª SB (com escala ativa de pré-escala), coberto também pelo alcance, não recebe expediente da pré-escala da 1ª SB;
    - o Adm da 1ª SB recebe, como hoje.
  - `o expediente já lançado não repete`: o dia de SD ALFA que já tem Expediente lançado por outra unidade não ganha outro.

  Em `externos.test.ts`:
  - `não traz quem está no alcance`: trazer SD ALFA para a 1ª SB responde 409 com o texto exato.

  Em `escolher-militar-alcance.test.tsx`:
  - `mostra a unidade de quem é do alcance`: um candidato com `unidade: 'DA'` aparece com "DA" ao lado do nome;
  - o candidato sem o campo aparece como hoje.

- [ ] **Step 2:** os testes novos falham.
- [ ] **Step 3:** implementar.
- [ ] **Step 4:** `pnpm --filter api test escala pre-escala externos` e `pnpm --filter web test escolher-militar` ficam verdes.
- [ ] **Step 5:** commit `6.95: o efetivo do alcance pode ser escalado, e o expediente do Adm do alcance sai na pré-escala de quem tem a competência`.

### Task 4: o painel do dia e a busca de quem não está no mês (API)

**Files:**
- Modify:
  - `apps/api/src/grade/dia.ts`: `dadosDoMilitar` e `montarPainelDoDia`;
  - `apps/api/src/grade/rotas.ts`;
  - `pacotes/contratos/src/grade.ts` (`PainelDoDia`).
- Test: `apps/api/test/grade-dia.test.ts`, `apps/api/test/grade-busca.test.ts` (novo).

**Interfaces:**
- Consumes: `alcancesDeEscalas`, `noAlcance` e `montarGradeDoMes(…, { extras })` (Tasks 1 e 2).
- Produces:
  - `PainelDoDia.semLancar: string | null`. Traz o texto exato do motivo quando o militar não está, naquele dia, nem lotado na unidade, nem no alcance que vale no dia, nem com vínculo externo. Nesse caso, `opcoes` vem `[]`. Nos outros casos, vem `null`.
  - `GET /api/unidades/:u/grade/:mes/busca?texto=` devolve `LinhaDaGrade[]`, com a mesma permissão da Grade (`exigirLeituraDaEscala`).
    - A rota procura até 20 militares que combinam com o texto e não estão na Grade do mês.
    - "Combinar": o nome de guerra sem acento contém o texto, ou os dígitos da matrícula contêm os dígitos do texto.
    - Precisa de pelo menos 3 letras, ou de 4 dígitos. Com menos, devolve `[]`.
    - Quem pode ser achado: quem teve lotação na unidade, vínculo externo com ela ou lotação no alcance de hoje, em qualquer data.
    - Cada linha vem de `montarGradeDoMes(c, u, mes, { extras: ids })`, no grupo `busca`, com todos os dias em `foraDoVinculo`.

**O que muda em `dadosDoMilitar`:** além do que já aceita (lotado no mês, escalado no mês ou com vínculo no mês), aceita quem está lotado no alcance no mês e quem a busca acharia. Para o resto, continua `null` e 404.

- [ ] **Step 1: testes que falham**

  Em `grade-dia.test.ts`:
  - `o painel abre para o efetivo do alcance`:
    - o painel de SD ALFA na 1ª SB em 2026-12-10 responde 200;
    - vem com `semLancar: null` e opções que incluem o Saldo;
    - `unidadeDeOrigem` traz o rótulo da DA.
  - `dia fora do vínculo mostra o motivo` (123.1):
    - um externo com vínculo de 1 a 15/12 abre o painel de 2026-12-20;
    - os serviços dele aparecem;
    - vem com `opcoes: []` e `semLancar: 'Fora do período em que este militar está nesta unidade.'`.
  - `competência vencida mostra o motivo` (Review Focus 4): com a competência até 2026-12-20, o painel de SD ALFA em 2026-12-22 traz `semLancar` com o texto exato.

  Em `grade-busca.test.ts`:
  - `acha quem só está em outro mês` (123.2):
    - um externo com vínculo só em janeiro de 2027, buscado na Grade de 2026-12 pelo nome de guerra, volta numa linha;
    - os dias de dezembro estão todos em `foraDoVinculo`;
    - os serviços dele em outras unidades vêm com `deOutraUnidade`.
  - `não acha quem já está na Grade`: buscar um lotado do mês devolve `[]`.
  - `texto curto não busca`: `texto=ab` devolve `[]`.
  - `não acha quem nunca teve ligação`: um militar de outro GB, sem vínculo nem lotação no alcance, devolve `[]`.

- [ ] **Step 2:** os testes falham.
- [ ] **Step 3:** implementar.
- [ ] **Step 4:** `pnpm --filter api test grade` fica verde.
- [ ] **Step 5:** commit `6.95: o painel do dia diz por que não lança e a busca acha quem não está no mês`.

### Task 5: o site (Grade, célula, lote, painel e busca)

**Files:**
- Modify:
  - `apps/web/src/componentes/grade/TabelaDaGrade.tsx`: a `origem` na segunda linha do nome;
  - `apps/web/src/componentes/grade/CelulaDaGrade.tsx`;
  - `apps/web/src/componentes/grade/lote/lote.ts`;
  - `apps/web/src/componentes/grade/PainelDoDia.tsx`;
  - `apps/web/src/routes/_app/grade.tsx`;
  - `apps/web/src/api/grade.ts`, ou o arquivo das consultas da Grade, com `consultaBuscaNaGrade(unidadeId, mes, texto)`.
- Test:
  - `apps/web/src/__testes__/grade-outras-unidades.test.tsx`;
  - `apps/web/src/__testes__/grade-alcance.test.tsx` (novo);
  - `apps/web/src/__testes__/grade-lote.test.tsx`;
  - `apps/web/src/__testes__/grade-painel.test.tsx`.

**O que muda:**
1. **A linha com `origem`.** Depois da matrícula, `" · {origem}"` em `text-apagado`. Some no celular junto com a matrícula (`max-md:hidden` na tela cheia).
2. **A célula fora do vínculo (123.1).**
   - Fora do lote, sai `travadaPeloVinculo`: a célula abre o painel, sem `lote-travada`, sem `aria-disabled`, sem `title` e sem o sufixo ", fora do período nesta unidade".
   - `data-fora-do-vinculo` continua, para os testes.
   - `DICA_FORA_DO_VINCULO` sai de `CelulaDaGrade` e vira `MOTIVO_FORA_DO_VINCULO` em `lote.ts`.
3. **O lote.** `estado()` devolve `{ tipo: 'travada', motivo: MOTIVO_FORA_DO_VINCULO }` para o dia que está em `linha.foraDoVinculo` e não tem serviço desta unidade. A regra da 6.99 continua: com serviço daqui, não trava.
4. **O painel do dia.** Com `semLancar`, o botão "Adicionar serviço neste dia" não aparece. No lugar dele vai um parágrafo com o texto.
5. **A busca (123.2).**
   - Com `procura` não vazia, a Grade consulta `consultaBuscaNaGrade` (com espera de 300 ms depois da última tecla).
   - As linhas que voltam formam o grupo `{ chave: 'busca', nome: 'Achados pela busca' }`, no fim.
   - Ele não entra no filtro de equipes nem em `maximosDaGrade`.
   - A segunda caixa (6.97) soma: a consulta vai com o texto de cada caixa não vazia, e as linhas se juntam sem repetir.

- [ ] **Step 1: testes que falham**
  - `grade-alcance.test.tsx`:
    - `mostra o grupo do alcance com a origem`: uma Grade de exemplo com o grupo "Efetivo da DA" mostra a faixa "Efetivo da DA" e, na linha, "DA · ADM";
    - `a busca acrescenta os achados`:
      - com a consulta da busca simulada devolvendo uma linha, digitar "zulu" mostra a faixa "Achados pela busca" com a linha;
      - clicar numa célula dessa linha abre o painel.
  - `grade-outras-unidades.test.tsx`:
    - `dia fora do vínculo abre o painel`: a célula de um dia em `foraDoVinculo`, sem serviço, não tem `aria-disabled` nem `title`, e o clique chama `aoEscolher`;
    - trocar o nome esperado "Outras seções" por "Externos".
  - `grade-lote.test.tsx`: `no lote, dia fora do vínculo fica travado com o motivo`. A célula vem com `data-lote-estado="travada"` e a dica com o texto exato.
  - `grade-painel.test.tsx`: `com semLancar, mostra o motivo e não o botão de adicionar`.
- [ ] **Step 2:** os testes falham.
- [ ] **Step 3:** implementar.
- [ ] **Step 4:** `pnpm --filter web test grade` fica verde.
- [ ] **Step 5:** commit `6.95: a Grade abre os dias fora do vínculo, mostra o alcance e acha quem não está no mês`.

### Task 6: verificação

- [ ] `pnpm test && pnpm typecheck && pnpm build:vercel`, todos com saída 0.
- [ ] Sem matrícula 990 nem `.env` no diff (`git diff main --stat` e uma busca por `990` nos testes novos).
- [ ] **Tempo** (Review Focus 5):
  - montar no banco local fictício um alcance de uns 300 militares;
  - medir os candidatos de uma vaga de Saldo (`avaliarCandidatos`) e a Grade do mês;
  - informar os tempos no resumo e avisar a PLANEJAMENTO se algum passar de 2 s.
- [ ] Site local com dados fictícios em 1440, 768 e 390:
  - o grupo "Efetivo da DA" com a barra de cota;
  - PJES e Diárias de outra unidade somados;
  - escalar SD ALFA no Saldo pelo "Escolher militar";
  - o dia fora do vínculo abrindo o painel com o motivo;
  - a busca achando um militar de outro mês;
  - o lote travando o dia fora do vínculo.
- [ ] Revisão final do branch com o Opus medium (model explícito). Corrigir os pontos críticos e os importantes, cada um com um teste que falhava antes.
- [ ] Enviar a branch e o resumo à PLANEJAMENTO, com as escolhas e o custo de cada uma.

## Fora desta entrega

- A Consulta (`visao/consulta.ts`) e o "externo = fora do alcance" nela. A spec lista os dois, mas eles não mudam o que se escala.
- `exigirLeituraDaEscala` pela soma da competência (pendência da 6.96).
