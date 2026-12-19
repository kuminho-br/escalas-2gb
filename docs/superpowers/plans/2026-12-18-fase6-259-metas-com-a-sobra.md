# 6.259 — As metas dos "Dias da cota" contam a sobra recebida (item 208, opção B)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task, com frontend-design:frontend-design (tela pequena). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** no calendário "Dias da cota" da tela Cotas, o "+" das metas vai até a cota do mês mais a sobra recebida do mês anterior. Assim a sobra pode virar meta de um dia.

**Architecture:**
- **API** (`apps/api/src/cadastros/cotas.ts`): as duas conferências da soma das metas passam a comparar com o disponível (a recebida mais a sobra, `contaDoServico(...).sobra`, 6.178), e não com a recebida:
  - `PUT /cotas/:id/dias` (~linha 285);
  - a mudança de quantidade (~linha 253).
- **Site** (`apps/web/src/componentes/cotas/CalendarioDaCota.tsx`):
  - o "+" (`falta`) e o "Metas: N de X" usam `cota.disponivel`, que a resposta da cota já traz;
  - o texto mostra a parte da sobra quando ela existe, como "Metas: 8 de 10 (6 do mês + 4 de novembro)".
- O motor (`conferirCota`, `pacotes/dominio/src/cota-do-mes.ts`) **não muda**, porque já reserva sobre a quantidade disponível.
- Sem migração.

**Tech Stack:** Hono + PGlite, React, Vitest.

**Spec:** o item 208 do pool da VALIDAÇÃO, decidido pelo usuário em 18/12: "Decisão: B, o '+' conta a sobra recebida". O problema era este: com sobra, há mais serviços para gastar do que a cota do mês, e essa parte não podia virar meta de um dia.

## Global Constraints

- **O limite das metas** é `quantidade recebida + sobra recebida do mês anterior` (RN-143), o mesmo `disponivel` do contrato (`pacotes/contratos/src/cotas-feriados.ts`, ~linha 74).
- **A RN-143 muda num ponto.** A frase "As metas dos dias (RN-125) continuam medidas pela quantidade recebida: a sobra vale nos dias sem meta" vira "As metas dos dias (RN-125) cabem na cota disponível (a recebida mais a sobra): a sobra pode virar meta de um dia (decisão de 18/12/2026, item 208)". Ajuste também a RN-125, se ela disser o contrário. Ponha a linha em `docs/decisoes.md` (18/12).
- **As mensagens de recusa** continuam as de hoje. `MSG_SOMA_DAS_METAS` passa a dizer "A soma das metas dos dias passa da cota do mês (com a sobra)."
- **A linha só da sobra** (o mês sem cota cadastrada, `id: null`) continua sem calendário, porque `cota_dia` precisa de `cota_id`. **Provisório:** para pôr meta na sobra, o escalante cadastra a cota do mês, mesmo com quantidade zero, e aí a sobra entra no limite.
- **A sobra que encolhe depois** (o mês anterior escalou mais e a sobra caiu) não apaga nem recusa as metas gravadas. O calendário mostra a soma em pendência, como já faz quando passa, e só uma gravação nova é recusada.
- **Diminuir a quantidade recebida** só é recusado quando as metas passam de `nova quantidade + sobra`.
- Não toque na Grade, no Escolher militar nem no Voluntariado. Essas telas estão com outras entregas.

## Review Focus

- **Cota de 6 com sobra de 4:** as metas vão até 10. O "+" para no 10, e o servidor aceita 10 e recusa 11.
- **Cota sem sobra:** fica igual a hoje.
- **Baixar a cota** de 6 para 4 com metas de 8 e sobra de 4 é aceito. Baixar para 3 é recusado.
- **A sobra caiu depois** de gravar as metas: a soma aparece em pendência, nada some, e gravar de novo exige caber.
- **A reserva do motor:** com as metas usando a sobra, o dia sem meta é recusado como "reservada" quando o que resta está todo nas metas. O teste usa o caminho de escalar.

---

### Task 1: A API

**Files:**
- Modify: `apps/api/src/cadastros/cotas.ts`
- Test: o teste de cotas que já existe (`grep -ln "cotas/.*/dias\|MSG_SOMA_DAS_METAS" apps/api/test`) e o da sobra (`grep -ln "sobra" apps/api/test | head`)

- [ ] **Step 1:** os testes que falham: os três primeiros casos do Review Focus, mais o da reserva do motor.
- [ ] **Step 2:** rodar, implementar e rodar de novo. A sobra é lida pela `contaDoServico` que já existe, uma leitura só.
- [ ] **Step 3:** commit `6.259: as metas dos dias cabem na cota com a sobra (API)`.

### Task 2: O calendário e as regras

**Files:**
- Modify: `apps/web/src/componentes/cotas/CalendarioDaCota.tsx`
- Modify: `docs/negocio/regras/cotas-voluntariado-permutas.md` (RN-143 e RN-125) e `docs/decisoes.md`
- Test: o teste do calendário (`grep -rln "CalendarioDaCota\|Dias da cota" apps/web/src/__testes__`)

- [ ] **Step 1:** os testes.
  - "Metas: N de X" com X igual ao disponível e a parte "(… do mês + … de <mês anterior>)" quando há sobra.
  - O "+" para no disponível.
  - Sem sobra, fica igual a hoje.
- [ ] **Step 2:** rodar, implementar e rodar de novo. Depois `pnpm test && pnpm typecheck && pnpm build:vercel` → verde.
- [ ] **Step 3:** commit `6.259: o calendário dos Dias da cota conta a sobra; RN-143`.
