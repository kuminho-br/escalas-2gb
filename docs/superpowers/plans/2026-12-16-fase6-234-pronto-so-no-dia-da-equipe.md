# 6.234: O Pronto só no dia da equipe (Implementation Plan)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Nas listas de candidatos, o militar do Pronto só aparece no turno do Pronto no dia da equipe dele. No dia de outra equipe ele some da lista do Pronto sem aviso, e continua candidato no JES, no PJES e na diária da mesma faixa.

**Architecture:** Um módulo novo, `apps/api/src/escala/ciclo-do-mes.ts`, diz qual posição do ciclo trabalha em cada dia do mês de uma unidade, pela mesma ordem da pré-escala:
1. o Pronto já gravado no mês;
2. senão, a âncora;
3. senão, o mês anterior.

A conta é lida uma vez por unidade e por mês, e lembrada no pedido.

A `avaliarFaixa` ganha a opção `equipeDoDia` (o memo dos ciclos lidos), que **liga** a regra. Sem a opção, nada muda. Quem a liga:
- a lista de candidatos (`avaliarCandidatos`): a Escolher militar da Escala do mês e do Efetivo do dia, e os livres do "Trocar";
- o mapa do lote da Grade;
- o "Adicionar serviço" do painel do dia.

Ficam sem a regra, de propósito:
- a gravação (`escalar`, `escalarSemEscala`, `motivoDeFora`);
- o "Desfazer";
- a permuta;
- a pré-escala.

Num turno do Pronto fora do dia da equipe, o militar recebe o motivo `FORA_DO_DIA_DA_EQUIPE`. A lista de candidatos não conta esse motivo em "Ficaram de fora".

**Tech Stack:** Hono, Postgres (PGlite nos testes), Vitest.

**Spec:** a decisão do usuário de 16/12/2026, enviada pela DEPURAÇÃO: "o militar só tira Pronto no dia da equipe dele". A causa, lida no código:
- `apps/api/src/escala/elegibilidade.ts`: a `avaliarFaixa` só usa a equipe para escrever o nome dela ao lado do militar;
- a equipe do dia só existe na pré-escala, em `pre-escala.ts`: `equipeDoDia1`, `equipeJaNoMes` e o laço dos dias, na linha 274.

## Decisões tomadas no plano (da PLANEJAMENTO, para o usuário conferir)

1. **Qual ciclo vale:** o ciclo da lotação do militar, porque a equipe é cadastro da lotação. Isso vale para o militar da unidade e para o do alcance (6.95). Quando as duas unidades seguem a mesma âncora da árvore, o resultado é o mesmo.
2. **Qual equipe trabalha no dia 1:** o Pronto já gravado no mês (`equipeJaNoMes`) e, sem ele, a `equipeDoDia1` (a âncora; depois, o mês anterior). É a ordem da pré-escala quando o escalante não escolhe, e por isso a lista concorda com a escala que já foi gerada. Os outros dias seguem o rodízio a partir do dia 1.
3. **Só nas listas.** A gravação, o Desfazer, a permuta e a pré-escala não conferem a equipe do dia, por três razões:
   - quem já está no Pronto num dia de outra equipe (por permuta ou por escala gravada) não pode virar erro ao ser movido, devolvido ou trocado;
   - o escalante nunca é bloqueado;
   - a pré-escala já segue a equipe que o escalante escolheu para o dia 1.
4. **Quando a regra não trava ninguém:**
   - sem saber a equipe do dia 1 (os casos em que a `equipeDoDia1` volta sem equipe);
   - o militar sem equipe do ciclo: sem equipe, com equipe desligada no mês, com equipe fora do ciclo ou com equipe que não é do tipo Pronto.
5. **Quem já está no turno:** se o militar já tem alocação naquele turno do Pronto naquele dia, a regra não vale para esse turno. Ele continua "Já escalado", em Acumulando ou movível (6.40), como hoje.
6. **O dia do turno** é o do início: o B (20h–08h) do dia 1 é do dia 1.
7. **Qual serviço é o Pronto:** o turno de serviço do tipo ordinário com o nome Pronto, pelo `ehPronto` do motor, o mesmo predicado da RN-03. O Saldo e o Expediente não mudam.
8. **No mapa do lote,** a célula do militar no dia de outra equipe fica travada com o motivo "Não é o dia da equipe". O lote mostra o motivo de cada célula e não tem a linha "Ficaram de fora".
9. **A regra:** a RN-167, nova, no arquivo da RN-22, mais uma linha em `docs/decisoes.md`.

## Global Constraints

- O texto do motivo é exatamente `'Não é o dia da equipe'`. A constante é `FORA_DO_DIA_DA_EQUIPE`, exportada de `elegibilidade.ts`.
- **Sem migração**, e sem mudar o site. A tela já recebe da API os serviços de cada candidato (`servicos` e `servicosSemVoluntariado`) e filtra só pela chave do voluntariado. Se algum teste do site provar o contrário, o ajuste é no site, e entra no resumo.
- **Custo em consultas:**
  - uma faixa sem turno do Pronto não faz nenhuma consulta a mais;
  - num pedido, cada unidade de lotação tem o ciclo lido no máximo uma vez por mês;
  - no lote, o ciclo é lido uma vez por mês, e não uma vez por dia.
- **Não mudar:** `pre-escala.ts` (fora a mudança de lugar do Task 1), `permutas/permutas.ts`, `escalar`, `escalarSemEscala`, `motivoDeFora`, `devolverRemocao` e `efetivo/meta.ts`.
- **Nos testes que já existem:** o que falhar porque a regra nova escondeu um candidato se acerta no cenário (o dia da vaga ou a âncora), nunca enfraquecendo a regra. Cada ajuste entra no resumo.
- Nomes fictícios nos testes.

## Review Focus

1. **A permuta continua aprovando** a troca em que o militar de outra equipe assume o Pronto do dia. É o caminho legítimo da troca de equipe (Task 4, teste da permuta).
2. **Quem está no turno por permuta,** sem guarnição, continua movível para a vaga de guarnição do mesmo turno, e o "Desfazer" da remoção dele continua devolvendo (Task 2 e Task 4).
3. **Faixa mista Pronto + JES:** o militar de outra equipe aparece só com o JES. Se não marcou o horário, aparece com `voluntario: false`, só com a chave desmarcada, como na 6.221 (Task 2).
4. **O Pronto já gravado no mês manda sobre a âncora:** se a âncora e a escala gerada discordam, vale a escala gerada (Task 1).
5. **O militar de outra equipe afastado ou já escalado** noutro serviço no horário não aparece em "Ficaram de fora" numa vaga só de Pronto (Task 2).

---

### Task 1: O ciclo do mês (`ciclo-do-mes.ts`)

**Files:**
- Create: `apps/api/src/escala/ciclo-do-mes.ts`
- Modify: `apps/api/src/escala/pre-escala.ts`. Mover `equipesDoCiclo`, `equipeDoDia1`, `equipeJaNoMes`, `MSG_CICLO_MUDOU` e os tipos `EquipeDoCiclo` e `CicloDoMes` para o módulo novo. A `pre-escala.ts` os importa dali e reexporta `equipesDoCiclo`, `equipeDoDia1` e `MSG_CICLO_MUDOU`, para `cadastros/equipes.ts`, `funcoes-padrao.ts` e os testes não mudarem. Isso evita o ciclo de imports `elegibilidade → ciclo → pre-escala → elegibilidade`.
- Test: `apps/api/test/ciclo-do-mes.test.ts`

**Interfaces:**
- Produces:
  - `export type CicloDoDia = { posicaoDoDia1: number; tamanho: number; /** equipe_id → posição, só as equipes do ciclo da unidade no mês */ posicoes: Map<string, number> }`
  - `export type CiclosLidos = Map<string, Promise<CicloDoDia | null>>` (chave `${unidadeId}|${mes}`)
  - `export const novosCiclosLidos = (): CiclosLidos => new Map()`
  - `export async function cicloDoDia(c: Consulta, unidadeId: string, mes: string): Promise<CicloDoDia | null>`. A posição do dia 1 é `equipeJaNoMes(...)?.ordem` e, sem ela, a ordem da equipe que a `equipeDoDia1` devolve. Volta `null` quando nenhuma das duas sabe.
  - `export function lerCiclo(c: Consulta, lidos: CiclosLidos, unidadeId: string, mes: string): Promise<CicloDoDia | null>`: o memo; guarda a promessa, e não o resultado.
  - `export function posicaoNoDia(ciclo: CicloDoDia, data: string): number`: `((posicaoDoDia1 - 1 + (dia - 1)) % tamanho) + 1`, em que `dia` é o dia do mês de `data`.
  - `export function foraDoDiaDaEquipe(ciclo: CicloDoDia | null, equipeId: string | null, data: string): boolean`: é `true` só com ciclo, com a equipe em `posicoes` e com a posição dela diferente de `posicaoNoDia`.

- [ ] **Step 1: Os testes que falham** (`ciclo-do-mes.test.ts`, com o banco de teste e as quatro equipes padrão)
  - `com âncora "posição 1 no dia 1" e ciclo de 4: posicaoNoDia dá 1 no dia 1, 2 no dia 2, 1 no dia 5 e 4 no dia 31`
  - `o Pronto A já gravado no mês manda sobre a âncora`: a âncora diz posição 1 no dia 1; o Pronto A gravado tem militares da Bravo nos dias 1 e 5. Esperado: `posicaoDoDia1 === 2`.
  - `sem âncora, sem Pronto no mês e sem Pronto no mês anterior: null`
  - `foraDoDiaDaEquipe`:
    - `false` com ciclo `null`;
    - `false` com equipe `null`;
    - `false` com uma equipe fora de `posicoes`;
    - `true` para a Bravo no dia 1 com a âncora da Alfa;
    - `false` para a Alfa no dia 1.
  - `lerCiclo lê uma vez`: duas chamadas com a mesma unidade e o mesmo mês fazem as consultas uma vez só. Contar, com a `Consulta` embrulhada, as consultas cujo SQL contém `from equipe e join unidade un`.
- [ ] **Step 2:** `pnpm --filter api test ciclo-do-mes` falha (o módulo não existe).
- [ ] **Step 3:** Mover as funções da pré-escala e escrever o módulo, pelas assinaturas acima.
- [ ] **Step 4:** `pnpm --filter api test ciclo-do-mes pre-escala ancora-do-ciclo` passa. A pré-escala continua igual.
- [ ] **Step 5:** Commit: `6.234: o ciclo do mês (a posição que trabalha em cada dia) sai da pré-escala para um módulo próprio`

### Task 2: A regra na `avaliarFaixa` e na lista de candidatos

**Files:**
- Modify: `apps/api/src/escala/elegibilidade.ts`
- Test: `apps/api/test/escala-pronto-equipe-do-dia.test.ts` (novo; o montador de cenário pode copiar o de `escala-candidatos.test.ts`, mas com as quatro equipes e uma âncora "posição 1 no dia 1")

**Interfaces:**
- Consumes: `CiclosLidos`, `lerCiclo`, `foraDoDiaDaEquipe` (Task 1).
- Produces:
  - `export const FORA_DO_DIA_DA_EQUIPE = 'Não é o dia da equipe'`.
  - Uma opção nova da `avaliarFaixa`: `equipeDoDia?: CiclosLidos`. Sem ela, nada muda.
  - Um campo novo do `Avaliado`: `foraDoDiaDaEquipe: boolean`. É `true` quando a faixa tem turnos e todos eles são do Pronto e estão fora do dia da equipe do militar. É calculado antes dos retornos antecipados (lotação, afastamento, CNH, já escalado), para valer também para quem sai por eles.
  - A `avaliarCandidatos` passa `equipeDoDia: novosCiclosLidos()`.

**O que a `avaliarFaixa` faz com a opção:**
- O pool lê também `l.equipe_id as equipe_id`, nas linhas da unidade e do alcance. A do externo pode ficar com `null`, porque ele nunca entra no ordinário.
- Só quando algum turno da faixa é do Pronto (`t.tipo === 'ordinario' && ehPronto(t.nome)`), ler `lerCiclo(c, opcoes.equipeDoDia, m.lotacao_unidade, v.data.slice(0, 7))`. Isso vale para cada unidade de lotação distinta entre os militares de jornada `'pronto'` que têm `equipe_id`, com as unidades em paralelo, antes do `militares.map`.
- No `.map`, por militar, `jaNoTurno` é o conjunto dos `turnoId` das alocações dele no mesmo dia e na mesma faixa, tiradas de `todas`. `fora(t)` é: turno do Pronto, `foraDoDiaDaEquipe(ciclo da lotação, m.equipe_id, v.data)` e `!jaNoTurno.has(t.turnoId)`.
- Na cadeia de cada turno, o motivo `FORA_DO_DIA_DA_EQUIPE` vem logo depois do `MOTIVO_ADM_NAO_TIRA_PRONTO` e antes do voluntário PJES e do choque. Assim, quem está fora do dia não ganha `conflito` e não vai para "Em choque" pelo Pronto.
- O `motivoFinal` passa a ignorar `FORA_DO_DIA_DA_EQUIPE` quando outro turno tem motivo próprio: o motivo final é o primeiro motivo diferente desse e, sem nenhum, o do primeiro turno.
- Na contagem de "Ficaram de fora", quem tem `a.foraDoDiaDaEquipe` não entra.

- [ ] **Step 1: Os testes que falham.** O cenário tem:
  - ciclo de 4 e âncora "posição 1 no dia 1";
  - os militares ALFA1 e ALFA2 (Alfa), BRAVO1 (Bravo, voluntário JES) e CHARLIE1 (Charlie);
  - o Pronto A (08h–20h) e o Pronto B (20h–08h);
  - o JES A, das 08h às 20h, para a faixa mista;
  - uma guarnição com uma vaga no Pronto A.

  Os testes, pela rota `/api/escalas/:id/mes/:mes/candidatos`:
  - `vaga de Pronto no dia 1`:
    - aptos = ALFA1 e ALFA2;
    - BRAVO1 e CHARLIE1 fora de `aptos` e de `emChoque`;
    - a soma das quantidades de `fora` não os conta.
  - `vaga de Pronto no dia 2: aptos = BRAVO1`
  - `Pronto B do dia 1 é da Alfa (o dia do início)`
  - `faixa só de JES no dia 1: BRAVO1 é candidato`
  - `faixa mista Pronto A + JES A no dia 1`:
    - BRAVO1 que marcou o horário vem com `servicos` = só o JES;
    - BRAVO1 sem marcar vem com `voluntario: false` e `servicos` = só o JES;
    - ALFA1 continua com o Pronto em `servicos`, e com o JES em `servicosSemVoluntariado` se não marcou (6.221).
  - `sem âncora nem Pronto gravado nem mês anterior: BRAVO1 é candidato no Pronto do dia 1, como hoje`
  - `BRAVO1 afastado no dia 1: a vaga de Pronto não o conta em fora`
  - `BRAVO1 no Pronto A do dia 1 sem guarnição (gravado à mão): na vaga de guarnição do Pronto A do dia 1 ele aparece com noTurno`
  - `BRAVO1 no Pronto A do dia 1 com guarnição: aparece em acumular quando a vaga é de outra função da mesma guarnição, como hoje`
  - `o militar da 2ª SB (alcance) segue a âncora da lotação dele`: é o cenário de `escala-alcance.test.ts`. A unidade dele tem âncora "posição 2 no dia 1"; ele é da Bravo; no Pronto do dia 1 da unidade da vaga, que é da Alfa, ele aparece.
- [ ] **Step 2:** `pnpm --filter api test escala-pronto-equipe-do-dia` falha.
- [ ] **Step 3:** Implementar o que está acima.
- [ ] **Step 4:** O arquivo novo passa, e também `pnpm --filter api test escala-candidatos escala-alcance trocar efetivo voluntariado`. Os testes antigos que esperavam um candidato num dia de outra equipe se acertam no cenário, como diz o Global Constraints.
- [ ] **Step 5:** Commit: `6.234: na lista de candidatos, o Pronto só para a equipe do dia; o de outra equipe não conta em "Ficaram de fora"`

### Task 3: O lote da Grade e o "Adicionar serviço"

**Files:**
- Modify:
  - `apps/api/src/escala/lote.ts`: um `CiclosLidos` por pedido, criado antes do `doDia` e passado em toda chamada da `avaliarFaixa`, com ou sem `leituras`;
  - `apps/api/src/grade/dia.ts`, na `opcoesDoDia`: um `CiclosLidos` por chamada, passado nas duas `avaliarFaixa`, a das escalas e a dos serviços sem escala.
- Test: `apps/api/test/lote.test.ts` e `apps/api/test/grade-dia.test.ts`, com casos novos.

**Interfaces:**
- Consumes: `novosCiclosLidos` (Task 1) e a opção `equipeDoDia` (Task 2).

- [ ] **Step 1: Os testes que falham**
  - **No lote:** no mapa do Pronto A do mês, com âncora "posição 1 no dia 1":
    - a célula de BRAVO1 no dia 1 tem o motivo `'Não é o dia da equipe'`;
    - no dia 2 ela está livre;
    - o ciclo é lido uma vez no pedido inteiro, contando o marcador do Task 1.
  - **No lote, sem Pronto:** o mapa do JES do mês não faz nenhuma consulta do ciclo.
  - **No "Adicionar serviço":** o de BRAVO1 no dia 1 não oferece o Pronto e oferece o JES. No dia 2, oferece o Pronto.
- [ ] **Step 2:** Os testes falham.
- [ ] **Step 3:** Passar o memo nos dois arquivos.
- [ ] **Step 4:** `pnpm --filter api test lote grade-dia lote-da-grade lote-trava grade-alcance` passa, com os testes antigos acertados no cenário, se for o caso.
- [ ] **Step 5:** Commit: `6.234: o lote e o Adicionar serviço seguem o dia da equipe no Pronto`

### Task 4: O que não muda, provado, e a regra escrita

**Files:**
- Test: `apps/api/test/escala-pronto-equipe-do-dia.test.ts`, com casos a mais.
- Modify:
  - `docs/negocio/regras/carga-expediente-choques.md`: a RN-167, numa linha logo depois da RN-22, e o número na lista do cabeçalho;
  - `docs/negocio/regras/LEIAME.md`: a próxima regra passa a ser a **RN-168**;
  - `docs/decisoes.md`: uma linha.

- [ ] **Step 1: Os testes**
  - `a gravação não confere a equipe do dia`: o POST da alocação de BRAVO1 na vaga do Pronto A do dia 1 grava (2xx).
  - `a permuta continua`: a permuta em que BRAVO1 assume o Pronto A do dia 1 de ALFA1 é pedida e aprovada pelas rotas de `permutas`, sem recusa. O cenário pode vir do montador de `permutas*.test.ts`.
  - `o Desfazer devolve`: BRAVO1 no Pronto A do dia 1 é removido, e o "Desfazer" o devolve.
  - `a pré-escala não muda`: gerar o mês com a escolha "Bravo no dia 1" põe a Bravo nos dias 1, 5, 9… mesmo com a âncora da Alfa, como hoje.
- [ ] **Step 2:** Rodar os testes, que passam sem mudança no código (se algum falhar, a causa é a regra aplicada fora das listas: corrigir no Task 2 ou no Task 3).
- [ ] **Step 3: A RN-167**
  - Situação: "Confirmada". No sistema novo: "Funciona (6.234)". Barreira: "Suporte".
  - O texto:

    > **O Pronto só no dia da equipe (6.234, decisão de 16/12/2026).** Nas listas de candidatos (a escolha do militar da Escala do mês e do Efetivo do dia, os livres do "Trocar", o mapa do lote da Grade e o "Adicionar serviço"), o militar do Pronto só aparece no turno do Pronto no dia da equipe dele, pelo ciclo da lotação dele. No dia de outra equipe, ele sai da lista do Pronto sem aviso e não conta em "Ficaram de fora". No lote, a célula fica travada com "Não é o dia da equipe". Ele continua candidato no JES, no PJES e na diária da mesma faixa.
    >
    > A equipe do dia 1 é a do Pronto já gravado no mês e, sem ele, a da âncora ou a do mês anterior. Os outros dias seguem o rodízio, e o dia do turno é o do início.
    >
    > Sem saber a equipe do dia, ou com o militar sem equipe do ciclo, a lista fica como antes. A gravação, o "Desfazer", a permuta e a pré-escala não conferem a equipe do dia. Quem já está no turno (por permuta ou escala gravada) continua "Já escalado", em Acumulando ou movível para a vaga.
- [ ] **Step 4: A linha de `docs/decisoes.md`**, com as colunas Data | Decisão | Onde está. Antes, conferir se o arquivo foi dividido por data.

  `| 16/12/2026 | O militar do Pronto só aparece como candidato ao Pronto no dia da equipe dele; no dia de outra equipe sai da lista sem aviso e continua candidato no JES, no PJES e na diária (decisão do usuário, enviada pela DEPURAÇÃO) | RN-167, entrega 6.234 |`
- [ ] **Step 5:** Antes do push, rodar `pnpm test && pnpm typecheck` e `pnpm build:vercel`.
- [ ] **Step 6:** Commit: `6.234: a RN-167 e a decisão; a gravação, a permuta, o Desfazer e a pré-escala seguem sem a regra (testes)`
