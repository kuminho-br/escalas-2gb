# 6.186 Voluntariado sem coleta: a API e o banco Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

> **Mudança de 14/12 (decisão do usuário, depois da revisão):** o serviço só conta no voluntariado a partir da prévia (a escala com linha em `escala_estado` no mês, ou a alocação sem escala). Em rascunho ele não ocupa nem aparece; o apagar acontece no lançamento da prévia (gatilho novo em `escala_estado`) ou ao escalar numa escala já em prévia. Onde este plano diz "em qualquer estado da escala (rascunho inclusive)", vale isto.

**Goal:** A API do voluntariado sem coleta (item 197): quem edita, de quando a quando, o serviço que ocupa e trava o horário, o serviço que apaga a marca, as Correções e o lembrete. As telas vêm na 6.186.1.

**Architecture:** Mudança **aditiva**: as rotas e os campos de hoje continuam funcionando até a 6.186.1 trocar as telas (ela tira o que sobrar e apaga a tabela da coleta). Entram uma rota nova de gravar por dia (`PATCH`), a leitura aberta a toda conta com os serviços do militar e o "pode editar", a busca "Ver o voluntariado de" e o lembrete em `/eu`. O serviço que não considera o voluntariado apaga as marcas por um gatilho no banco em `alocacao` (migração 0102): é o único ponto por onde passam todos os caminhos que gravam alocação (pré-escala, à mão, permuta, oficiais, meta, expediente).

**Tech Stack:** Hono, Postgres (PGlite nos testes), zod (`pacotes/contratos`), Vitest.

**Spec:** a modelagem do item 197 (pool da VALIDAÇÃO, aprovada pelo usuário em 13/12) e o desenho da DESIGN (`docs/telas/refatoracao/voluntariado/index.html`, na main desde o #663; linha "Voluntariado sem coleta" de 13/12 em `docs/decisoes.md`). Regras: `docs/negocio/regras/cotas-voluntariado-permutas.md` (RN-39, RN-48, RN-105 a RN-107, RN-122, RN-141).

## Global Constraints

- Migração **0102** (`apps/api/banco/migracoes/0102_voluntariado_sem_coleta.sql`); a 0100 é da 6.183 e a 0101 da 6.182.1, e a 6.186 mescla depois das duas.
- "Hoje" é `hojeRecife()` (na migração, `(now() at time zone 'America/Recife')::date`).
- A janela de edição: **de hoje até o último dia do mês seguinte**. Dia passado nunca muda. O mês depois do seguinte não se edita.
- Editam: o próprio militar (a conta dele) e quem `podeNoAssunto(c, usuarioId, 'escalas', { militarId }, hoje)` (nível de cadastro na unidade dele ou acima, ou a competência Escalas que o alcança; o administrador sempre). "Coordenador" não é um nível de acesso no sistema: fica coberto pelos níveis que existem (decisão leve da PLANEJAMENTO).
- Todos veem o de todos: a leitura de um militar é de toda conta com sessão.
- Os textos fixos deste plano vão iguais (as telas e os testes os repetem). Nomes fictícios nos testes; nada de matrícula `990…` como marca de teste.

## Review Focus

1. Serviço que passa da meia-noite (Pronto 08h–08h, PJES 20h–02h): a ocupação, a trava e o apagar valem nos dois dias, cada um com a sua parte.
2. A pré-escala do mês inteiro com o gatilho: o tempo da geração não pode piorar muito (medir num teste com o mês de uma seção de exemplo; anotar o antes e o depois no resumo).
3. O mesmo militar escalado em dois serviços no mesmo dia, um que considera e outro que não: o que não considera apaga só a parte dele; a marca no horário do que considera continua travada.
4. Gravar só os dias que mudaram: dois editores no mesmo mês, cada um num dia, não apagam o dia do outro (o `travarMes` continua).
5. Alocação gravada sem sessão (carga, importação, migração): o gatilho apaga igual e registra sem `usuario_id`.

---

### Task 1: O contrato

**Files:**
- Modify: `pacotes/contratos/src/voluntariado.ts`
- Modify: o tipo do `/eu` (`apps/api/src/rotas/eu.ts:36`) e `apps/web/src/api/eu.ts:26` (só o campo novo, opcional)
- Test: `pacotes/contratos/test/` (o arquivo do voluntariado, se houver; senão, um novo)

**Produces** (a 6.186.1 usa estes nomes):

```ts
/** Um dia que mudou: as faixas novas do dia inteiro (lista vazia apaga o dia). */
export const DiaDoVoluntariado = z.object({ data: Data, faixas: z.array(z.object({ inicio: Hora, fim: Hora24 })) });
/** Gravar só os dias que mudaram (6.186). Pelo menos um; dias repetidos não valem. */
export const AlteracaoDoVoluntariado = z.object({ dias: z.array(DiaDoVoluntariado).min(1) });

/** Um serviço em que o militar está escalado, recortado no dia (o que passa da meia-noite aparece nos dois dias). */
export type ServicoNoVoluntariado = {
  data: string; inicio: string; fim: string; // "HH:MM", fim "24:00" = fim do dia
  servico: string; cor: string;
  /** "Pronto 08h–08h" no dia em que começa; "Pronto até 08h" no dia seguinte */
  rotulo: string;
  /** o serviço considera o voluntariado (RN-141): a marca no horário dele fica travada; senão, o horário só fica ocupado */
  consideraVoluntariado: boolean;
};

// VoluntariadoDoMilitar ganha:
servicos: ServicoNoVoluntariado[];
/** a janela que se edita neste mês: null se nada do mês se edita (mês passado ou depois do seguinte) */
editavel: { de: string; ate: string } | null;
podeEditar: boolean;
/** a linha do motivo, pronta: "Você pode editar: o Sd FONSECA é da sua seção." etc. (null no próprio militar) */
motivoDaEdicao: string | null;
militar: { posto: string; nomeGuerra: string; matricula: string; lotacao: string };

/** Um resultado de "Ver o voluntariado de". */
export type MilitarParaVerVoluntariado = { militarId: string; posto: string; nomeGuerra: string; matricula: string; lotacao: string; podeEditar: boolean };
```

- `RegistroDeAlteracao['tipo']` ganha `'voluntariado_apagado'`.
- `MeuVoluntariado`: `coletaAberta` continua (sempre `false` a partir daqui, até a 6.186.1 tirar); `podeMarcar` passa a ser "o mês tem janela de edição"; `motivo` passa a ter os textos abaixo.
- `/eu` ganha `lembreteVoluntariado: string | null` (o mês "aaaa-mm" do lembrete); `coletasAbertas` continua até a 6.186.1.

- [ ] **Step 1:** testes do zod: `AlteracaoDoVoluntariado` recusa `dias: []`, aceita `faixas: []` num dia, recusa `fim` antes do `inicio` (a mesma regra de `FaixaDeDisponibilidade`).
- [ ] **Step 2:** implementar; `pnpm --filter contratos test` e `pnpm typecheck` passam.
- [ ] **Step 3:** commit (`6.186: o contrato do voluntariado sem coleta`) e **push** do branch: a 6.186.1 começa deste commit.

### Task 2: A migração 0102 (o gatilho do serviço que apaga a marca)

**Files:**
- Create: `apps/api/banco/migracoes/0102_voluntariado_sem_coleta.sql`
- Test: `apps/api/test/migracao-0102.test.ts`

O que a migração faz:
1. `registro_de_alteracao`: o `check` de `tipo` aceita `'voluntariado_apagado'`; `usuario_id` aceita nulo **só** nesse tipo (`check (tipo = 'voluntariado_apagado' or usuario_id is not null)`), e o `check` de `militar_id` vale para ele também.
2. A função `voluntariado_apagado_pelo_servico()` e o gatilho `after insert or update of militar_id, data, servico_id, turno_id on alocacao for each row`:
   - sai se o serviço considera o voluntariado (`servico.considera_voluntariado`);
   - o intervalo do turno (`turno.inicio`, `turno.fim`): se o fim não passa do início, vira dois pedaços, `[inicio, 1440)` no dia e `[0, fim)` no dia seguinte;
   - para cada pedaço cujo dia é **hoje ou depois** (Recife): corta as faixas de `disponibilidade` do militar naquele dia que se sobrepõem (apaga a parte de dentro e regrava as sobras da esquerda e da direita com a mesma `origem`);
   - se cortou alguma coisa, uma linha em `registro_de_alteracao` por dia: `tipo 'voluntariado_apagado'`, `usuario_id` da sessão (`nullif(current_setting('app.usuario_id', true), '')::uuid`), `unidade_id` da alocação, `militar_id`, `mes` (o 1º do mês do dia), `data`, `antes` = as partes apagadas (`[{ "data", "inicio", "fim" }]`, "HH:MM"), `depois` = `{ "servico": nome, "inicio": "HH:MM", "fim": "HH:MM" }` do turno.
   - Tirar o serviço depois **não** devolve a marca (não há gatilho de `delete`).
3. **Não** apaga `voluntariado_coleta` (a 6.186.1 apaga, quando as telas não a lerem mais).

- [ ] **Step 1: Testes que falham** (`migracao-0102.test.ts`, no estilo de `migracao-0090.test.ts`): (a) marca 08h–24h no dia D (D ≥ hoje), escalar num serviço que não considera, turno 08h–16h: sobra 16h–24h e há uma linha `voluntariado_apagado` com `antes` 08:00–16:00; (b) turno 20h–08h que não considera: no dia D sobra 08h–20h, no D+1 a marca 00h–08h some; (c) serviço que considera: nada muda e nada se registra; (d) dia passado: nada muda; (e) tirar a alocação: a marca não volta; (f) insert sem `app.usuario_id`: apaga e registra com `usuario_id` nulo.
- [ ] **Step 2:** rodar `pnpm --filter api exec vitest run test/migracao-0102.test.ts` e ver falhar.
- [ ] **Step 3:** escrever a migração.
- [ ] **Step 4:** rodar e ver passar; rodar também os testes da pré-escala (`test/pre-escala*.test.ts`) e anotar o tempo antes e depois (Review Focus 2).
- [ ] **Step 5:** commit (`6.186: o serviço que não considera o voluntariado apaga a marca (migração 0102)`).

### Task 3: A leitura (os serviços, a janela, quem edita)

**Files:**
- Modify: `apps/api/src/voluntariado/leitura.ts` (`voluntariadoDoMilitar`, `meuVoluntariado`; uma função nova `servicosDoMilitarNoMes`)
- Create: `apps/api/src/voluntariado/edicao.ts` (`janelaDeEdicao`, `quemEdita`)
- Modify: `apps/api/src/voluntariado/rotas.ts` (GET `/militares/:id/voluntariado/:mes` aberto a toda sessão)
- Test: `apps/api/test/voluntariado-sem-coleta.test.ts` (novo)

**Interfaces:**
- `servicosDoMilitarNoMes(c, militarId, mes): Promise<ServicoNoVoluntariado[]>`: as alocações do militar do último dia do mês anterior ao último dia do mês, **em qualquer unidade e em qualquer estado da escala** (rascunho inclusive; a alocação de expediente, sem escala, também), recortadas por dia dentro do mês; o rótulo "Serviço 08h–08h" no dia do início e "Serviço até 08h" no dia seguinte (horas como `08h`, `08h30`); a cor é a do cadastro do serviço.
- `janelaDeEdicao(mes, hoje): { de: string; ate: string } | null`: mês passado → null; o mês de hoje → de hoje ao último dia; o mês seguinte → do dia 1 ao último dia; depois disso → null.
- `quemEdita(c, usuarioId, militarId, hoje): Promise<{ podeEditar: boolean; motivo: string | null }>`: o próprio → `{ true, null }`; pela hierarquia (nível na unidade da lotação dele hoje ou acima) → `"Você pode editar: o {posto} {nome} é da sua seção."`; pela competência Escalas → `"Você pode editar: a {sigla da unidade da competência} escala o {posto} {nome}, que é de outra seção."`; senão → `{ false, "Só para ver: quem edita é ele ou quem cuida das escalas dele." }`. Usar `alcancesDe(c, usuarioId, 'escalas', hoje)` para saber a origem, e o resultado tem de bater com `podeNoAssunto` (teste).
- Os textos de `motivo` do `MeuVoluntariado` quando o mês não tem janela: mês passado → `"{Mês} já passou: fica só para ver."`; depois do seguinte → `"{Mês} ainda não dá para marcar. Abre em 1º de {mês anterior a ele}."` (ex.: `"Fevereiro ainda não dá para marcar. Abre em 1º de janeiro."`). A coleta não conta mais.

- [ ] **Step 1: Testes que falham:** um Pronto 08h–08h no dia 15 dá duas entradas (15: 08:00–24:00 "Pronto 08h–08h"; 16: 00:00–08:00 "Pronto até 08h"); a alocação em escala rascunho aparece; a de outra unidade (o militar como externo) aparece; `janelaDeEdicao` nos quatro casos (13/12/2026: dez → 13 a 31/12; jan → 1 a 31/01; fev → null; nov → null); `quemEdita` nos quatro casos, com uma competência Escalas de exemplo; GET `/militares/:id/voluntariado/:mes` por uma conta sem nível nenhum → 200 com `podeEditar: false`; `GET /eu/voluntariado/:mes` com a coleta fechada → `podeMarcar: true` no mês de hoje.
- [ ] **Step 2:** ver falhar; **Step 3:** implementar; **Step 4:** ver passar.
- [ ] **Step 5:** commit (`6.186: a leitura com os serviços do militar, a janela e quem edita`).

### Task 4: Gravar só os dias que mudaram

**Files:**
- Modify: `apps/api/src/voluntariado/lancamento.ts` (função nova `alterarDias`)
- Modify: `apps/api/src/voluntariado/rotas.ts` (`PATCH /militares/:id/voluntariado/:mes` e `PATCH /eu/voluntariado/:mes`; o `PUT /eu/...` deixa de pedir a coleta aberta)
- Modify: `apps/api/src/registro.ts` (o texto do tipo novo e o texto por dia)
- Test: `apps/api/test/voluntariado-sem-coleta.test.ts`

**Interfaces:**
- `alterarDias(tx, militarId, mes, dias: DiaDoVoluntariado[], usuarioId, peloMilitar: boolean): Promise<void>`: com `travarMes`; para cada dia, apaga as faixas daquele dia e grava as novas unidas (origem `militar` se `peloMilitar`, senão `manual`); atualiza `voluntariado_lancamento` como `lancar` faz; quando **quem grava não é o próprio militar**, uma linha `voluntariado_corrigido` por dia que mudou de verdade (`data` do dia; `antes` e `depois` só daquele dia). O que o próprio militar muda não entra nas Correções (recomendação 3 da DESIGN, até a revisão do usuário).
- As recusas do `PATCH`, em ordem, com estes textos:
  - sem poder editar → 403 `"Só para ver: quem edita é ele ou quem cuida das escalas dele."`;
  - um dia fora do mês do endereço → 400 com `campos` (`dias.{i}`: `"Use um dia de {mês}."`);
  - um dia antes de hoje → 409 `"Dia que passou não muda."`;
  - um dia depois do fim do mês seguinte → 409 `"{Mês} ainda não dá para marcar. Abre em 1º de {mês}."`;
  - uma faixa nova que toca o horário de um serviço que **não** considera o voluntariado, ou que muda a marca dentro do horário de um serviço que considera (pôr onde não havia ou tirar a que havia) → 409 com o texto do serviço: editando o de outro, `"Escalado em {rotulo}: tire o serviço antes."`; o próprio, no serviço que considera, `"Você está escalado em {rotulo}: a marca fica enquanto o serviço existir."`; o próprio, no que não considera, `"Você já está escalado: {rotulo}. Este horário não se marca."`.
- Devolve o `VoluntariadoDoMilitar` (no `/eu`, o `MeuVoluntariado`) já gravado.
- O texto do registro por dia (a tela mostra a frase e, embaixo, "por {posto} {nome} · {data} às {hora}"):
  - `voluntariado_corrigido`: `"Dia 23: marcou das 16h às 00h."`, `"Dia 23: tirou a marca das 08h às 16h."`, ou as duas frases juntas, separadas por "; " (`"Dia 23: marcou das 16h às 00h; tirou a marca das 08h às 12h."`);
  - `voluntariado_apagado`: `"Dia 21: o {servico} {08h–08h} ocupou o horário e apagou a marca das 08h às 16h."`.
  - As linhas antigas (sem `data`, o mês inteiro) seguem com o texto de hoje.

- O `GET /militares/:id/voluntariado/:mes/registro` passa a ser aberto a toda sessão, como o GET do mês (acréscimo de 13/12, proposto pela DESENVOLVIMENTO: o militar comum lê nas Correções por que a marca sumiu); o 404 do militar que não existe fica.

- [ ] **Step 1: Testes que falham:** o militar grava o dia 20 (e uma conta sem nível lê o registro de outro militar: 200) e o escalante grava o dia 21, um depois do outro, e os dois dias ficam (Review Focus 4); dia de ontem → 409; o 1º do mês depois do seguinte → 409; marca por cima de um Pronto → 409 com o texto de quem grava; tirar a marca travada de um PJES → 409; o escalante grava → uma linha `voluntariado_corrigido` por dia, com o texto; o militar grava → nenhuma linha; conta sem poder → 403; o `GET .../registro` lista também as `voluntariado_apagado` (com `por` nulo quando não houve sessão).
- [ ] **Step 2:** ver falhar; **Step 3:** implementar; **Step 4:** ver passar.
- [ ] **Step 5:** commit (`6.186: gravar só os dias que mudaram, com as travas do serviço`).

### Task 5: A busca "Ver o voluntariado de" e o lembrete

**Files:**
- Modify: `apps/api/src/voluntariado/rotas.ts` (`GET /voluntariado/militares?texto=`)
- Modify: `apps/api/src/rotas/eu.ts` (`lembreteVoluntariado`)
- Modify: `apps/api/src/voluntariado/leitura.ts` (`lembreteDoVoluntariado`)
- Test: `apps/api/test/voluntariado-sem-coleta.test.ts`

**Interfaces:**
- `GET /voluntariado/militares?texto=`: toda sessão; pelo menos 3 letras ou a matrícula; usa `buscarMilitares` (`apps/api/src/visao/consulta.ts`) com o mesmo limite por minuto da consulta (`limitarPorConta`); devolve até 20 `MilitarParaVerVoluntariado`, cada um com o `podeEditar` de `quemEdita`.
- `lembreteDoVoluntariado(c, militarId, hoje): Promise<string | null>`: do dia 1º ao dia 10 do mês, o mês seguinte (`"aaaa-mm"`), se o militar não tem nenhuma faixa nele; senão, null (recomendação 1 da DESIGN, até a revisão do usuário). `/eu` devolve em `lembreteVoluntariado`.

- [ ] **Step 1: Testes que falham:** a busca por 2 letras → 400 com a frase da consulta; por nome → o resultado com `podeEditar` certo para um escalante da seção e para uma conta sem nível; `lembreteDoVoluntariado` em 05/01/2027 sem nada em fevereiro → `"2027-02"`; com uma faixa em fevereiro → null; em 11/01/2027 → null.
- [ ] **Step 2:** ver falhar; **Step 3:** implementar; **Step 4:** ver passar.
- [ ] **Step 5:** commit (`6.186: a busca do voluntariado e o lembrete`).

### Task 6: As regras e o fim

**Files:**
- Modify: `docs/negocio/regras/cotas-voluntariado-permutas.md`

- [ ] **Step 1:** RN-122 reescrita: "Não há coleta: o voluntariado se edita de hoje até o fim do mês seguinte; dia que passou não muda; gravar muda só os dias alterados. Do dia 1º ao 10, quem não marcou nada no mês seguinte vê um lembrete no bloco Meu voluntariado." RN-39: "Lançar substitui o mês inteiro" vira "gravar substitui os dias que mudaram"; quem edita (o próprio, a seção dele ou acima, a competência Escalas que o alcança); todos veem. Regra nova **RN-146**: o serviço em que o militar está escalado, em qualquer estado da escala, ocupa o horário (não se marca nele); o que não considera o voluntariado apaga a marca do horário ao escalar, e tirar o serviço não a devolve; no que considera, a marca fica travada enquanto o serviço existir. Coluna "Funciona": "6.186 (API); telas na 6.186.1".
- [ ] **Step 2:** `pnpm test && pnpm typecheck && pnpm build:vercel` (com a memória apertada: um pacote por vez). Os testes de hoje que pedem a coleta aberta para o `PUT /eu` mudam: listar no resumo cada teste mudado e por quê.
- [ ] **Step 3:** revisão do Opus medium sobre o branch; push e o resumo à PLANEJAMENTO.

**Roteiro da VALIDAÇÃO (6.186):** vai com a 6.186.1 (sem tela, não há o que testar à mão).
