# 6.133: a madrugada no Efetivo por dia e os sem função do dia anterior — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Duas correções no Efetivo por dia, nas mesmas peças:
- **Item 139 (forma B, "apagados"):** quem continua de madrugada o serviço que começou ontem fica numa linha fina e bem apagada. A vaga que sobrou de ontem deixa de aparecer como vaga de hoje.
- **Item 153 (defeito):** os escalados sem função do dia anterior deixam de aparecer em "Alocados sem função" do dia seguinte.

**Architecture:** sem migração.
- **API** (`apps/api/src/efetivo/efetivo-do-dia.ts`):
  - `semFuncaoDoDia` passa a pegar só as alocações com data no dia. Sai o `DO_DIA_OU_VEM_DE_ONTEM` dessa consulta.
  - As vagas de cada guarnição passam a vir só do serviço de hoje.
- **Site** (`apps/web/src/componentes/efetivo-por-dia/`):
  - `LinhaDoTempoDaGuarnicao.tsx`: o trecho `vemDoDia`;
  - `SemEscala.tsx`;
  - `AlocadosSemFuncao.tsx`: perde o ramo `vemDoDia`.

**Tech Stack:** Hono + Postgres (PGlite nos testes), React, Vitest.

**Spec:**
- **Itens 139 e 153** do pool da VALIDAÇÃO, enviados em 07/12.
- **Mockup aprovado (quase gabarito):** `docs/telas/refatoracao/guarnicao/index.html`, área "139. A faixa das 00h às 08h", com a seção "O que você decidiu (06/12/2026)". Entra na main pelo PR #497.
- **Linha de 06/12** em `docs/decisoes.md`.
- **O plano da 6.106,** que trouxe o "vem do dia N".

## Global Constraints

**139, forma B, ainda mais apagada.** Vale só no Efetivo por dia; a Escala do mês e a Grade não mudam.
- **A faixa das 00h às 08h continua.** Quem vem do dia anterior fica numa linha fina, em hachura quase sumindo.
- **O texto da linha:**
  - só a patente e o nome de guerra;
  - o nome em `#A7B0BC`, sem negrito, e a patente mais clara ainda;
  - sem matrícula, sem "até 08h" e sem "vem do dia N".
- **O rótulo** é "do dia N, até HHh", no mesmo cinza.
- **A régua e as placas do serviço de hoje** ficam como estão. O pontilhado marca o começo do serviço de hoje (no exemplo, às 08h).
- **A guarnição que entra às 00h no próprio dia** (o PE-Seguro das 00h às 08h do exemplo) aparece como qualquer serviço do dia.
- **Muda o comportamento:** a vaga que ficou vazia ontem deixa de aparecer como vaga de hoje. Ela é do serviço do dia anterior e se preenche lá.
- **Em "Sem escala",** quem vem de ontem fica apagado, no fim da lista, com o mesmo estilo.

**153 e o choque com o 139.** A prancha do 139 cita "Alocados sem função" entre os lugares onde quem vem de ontem aparece apagado. O 153 é posterior (07/12) e diz que ali não aparecem.
- **Decisão leve minha, pela recomendação da VALIDAÇÃO:** em "Alocados sem função" vale o 153, e quem vem de ontem não aparece. Os apagados do 139 valem nos cartões e em "Sem escala".
- Fica no resumo da manhã para o usuário confirmar. Se ele mudar, é só a lista "Alocados sem função".

**O que continua de ontem (6.106) só se desenha:** não ativa a guarnição, não fecha vaga e não conta como alocado do dia. Isso não muda.

**Mockup quase gabarito:** fidelidade máxima ao mockup, com cada desvio listado no resumo e a razão dele. Ative a skill de design front-end.

**Dados:** nada pessoal nos testes; nomes fictícios.

## Review Focus

1. **O turno das 20h às 08h com uma vaga vazia ontem:** o dia de hoje não mostra vaga nem falta das 00h às 08h dessa guarnição, e "Falta 1" não aparece por causa dela. O teste fica na Task 1.
2. **A guarnição com serviço de hoje às 00h:** a vaga dela das 00h às 08h continua aparecendo como vaga de hoje. O teste fica na Task 1.
3. **O militar sem função no turno 20h–08h de ontem:** aparece em "Alocados sem função" de ontem e não aparece no de hoje. O teste fica na Task 1.
4. **O mesmo militar ontem à noite e hoje às 08h:** a linha apagada e a placa de hoje convivem, sem se juntar num trecho só. O teste fica na Task 2.
5. **Celular, 390 px:** a linha apagada não cresce a placa, e a linha do tempo rola para o lado como hoje. A conferência é pela foto da Task 3.

---

### Task 1: A API, só o serviço de hoje gera vaga e sem função

**Files:**
- Modify: `apps/api/src/efetivo/efetivo-do-dia.ts`
- Test: `apps/api/test/efetivo-do-dia.test.ts`

- [ ] **Step 1: Os testes que falham.**
  - Review Focus 1, 2 e 3;
  - `"Sem escala" ainda traz quem vem de ontem, com vemDoDia`.
- [ ] **Step 2:** Rode `pnpm --filter api test -- efetivo-do-dia`. Esperado: FALHA.
- [ ] **Step 3: Implemente.**
  - `semFuncaoDoDia` pega só `a.data = $2`.
  - Ache de onde vem hoje a vaga das 00h às 08h do serviço de ontem e tire-a. Pode vir das faltas (`avaliarAtivacao` sobre os horários do dia) ou da projeção do trecho de ontem; anote no resumo qual era.
  - Os trechos `vemDoDia` continuam na resposta, para o desenho.
- [ ] **Step 4:** Rode. Esperado: PASSA.
- [ ] **Step 5: Commit.** `6.133: a vaga e o sem função de ontem não entram no dia`.

### Task 2: O desenho apagado

**Files:**
- Modify: `LinhaDoTempoDaGuarnicao.tsx`, `SemEscala.tsx` e `AlocadosSemFuncao.tsx` (tire o ramo `vemDoDia`, que a API não manda mais)
- Test: `apps/web/src/__testes__/efetivo-madrugada.test.tsx`

- [ ] **Step 1: Os testes que falham.**
  - `quem vem de ontem mostra só a patente e o nome, sem matrícula nem "vem do dia"`;
  - `o rótulo diz "do dia 6, até 08h"`;
  - `a linha de ontem não é alvo de soltar nem se pega`, como hoje;
  - `em "Sem escala", quem vem de ontem fica no fim, apagado`;
  - Review Focus 4.
- [ ] **Step 2:** Rode. Esperado: FALHA.
- [ ] **Step 3: Implemente pelo mockup.** As cores e a hachura vêm da prancha; o cinza `#A7B0BC` vira um token, se o site já não tiver um igual.
- [ ] **Step 4:** Rode e rode `pnpm --filter web test`. Esperado: PASSA.
- [ ] **Step 5: Commit.** `6.133: quem vem de ontem fica apagado no Efetivo por dia`.

### Task 3: Fechamento

- [ ] **Step 1:** Rode `pnpm test && pnpm typecheck && pnpm build:vercel`. Esperado: tudo verde.
- [ ] **Step 2:** No site local com dados fictícios, em 1440 e 390 px, abra um dia com serviço de 20h a 08h na véspera e fotografe ao lado do mockup.
- [ ] **Step 3:** Revisão pelo Opus medium. Envie a branch e o resumo à PLANEJAMENTO, com os desvios do mockup e a origem da vaga de ontem.
