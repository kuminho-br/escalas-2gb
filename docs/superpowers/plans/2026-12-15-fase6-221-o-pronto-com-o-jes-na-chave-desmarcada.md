# 6.221: o militar do Pronto com o JES na chave desmarcada — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** No "Escolher militar" (Escala do mês e Efetivo do dia) e no "Trocar serviço" da Grade, com a chave "Marcaram o voluntariado" desmarcada, o militar do Pronto livre na faixa passa a aparecer com o Pronto e com o JES. O JES vem com o "Escalar mesmo assim", e só para quem é voluntário JES.

**Architecture:** A API continua mandando uma entrada por militar e acrescenta um campo opcional, `servicosSemVoluntariado`, com os turnos em que só falta o voluntariado. Ele vem só para quem já está em `livres`, ou seja, tem algum turno livre. Quem usa a lista sem conhecer o campo (o lote da Grade e o painel do dia) não muda. As duas telas que têm a chave mostram, com a chave desmarcada, também quem tem o campo, juntando os serviços dos dois (os livres e os sem voluntariado).

**Tech Stack:** Hono + Postgres (PGlite), React, zod, Vitest.

**Spec:** a decisão do usuário de 15/12, enviada pela DEPURAÇÃO, nas palavras dele: "Tendo Pronto, não pode deixar de aparecer quando a chave é desmarcada para tirar seu JES, só porque ele não marcou. Quando a chave está desmarcada, ele deve incluir tanto o Pronto dele, que não considera nada, como o JES, que leva em conta o voluntariado."

Fatos de hoje (origin/main):
- `apps/api/src/escala/elegibilidade.ts:398`, `avaliarCandidatos`: `livres` / `soSemVoluntariado` / `comServicos`;
- `apps/web/src/componentes/escala-do-mes/EscolherMilitar.tsx:98` e `apps/web/src/componentes/grade/TrocarServico.tsx:73`: `passaNaChave`;
- o teste de hoje, `apps/api/test/escala-candidatos.test.ts:410` ("a faixa mista…"), que o plano da 6.174 registrou de propósito.

## Global Constraints

- **Com a chave marcada, nada muda:** o militar do Pronto aparece com o Pronto e o JES só se marcou o horário. Decisão pequena da PLANEJAMENTO: a decisão do usuário fala só da chave desmarcada.
- **Só quem é voluntário JES leva o JES.** Quem não é continua com o motivo "Não é voluntário PJES" e sem a opção. Isso já sai do motivo do turno (`SEM_VOLUNTARIADO` só existe para quem tem o atributo).
- **Com a chave desmarcada, o serviço que vem marcado na linha é o primeiro dos sem voluntariado** (o JES), porque é por ele que o escalante desmarca a chave. O Pronto fica no seletor de serviço da linha. O botão diz "Escalar mesmo assim" só com um serviço sem voluntariado escolhido. Com o Pronto escolhido, o botão é o de sempre. Decisão pequena da PLANEJAMENTO.
- **Gravar o JES escolhido assim não pode dar recusa:** o voluntariado é o único motivo que o escalante contorna (`apps/api/src/escala/alocacoes.ts`). Confira com um teste de gravação.
- **O contrato:** `servicosSemVoluntariado?: ServicoDoCandidato[]` em `Candidato` (`pacotes/contratos/src/escala-do-mes.ts:182`). É opcional e só vem quando não é vazio.
- Sem migração.
- **Os arquivos da 6.219 (DESENVOLVIMENTO 2):** `grade/` e `efetivo/` da API são dela. Aqui é só `escala/elegibilidade.ts` e as telas.

## Review Focus

1. **O militar do Pronto que marcou o horário do JES:** ele já é livre nos dois e não ganha o campo. Aparece igual nas duas posições da chave.
2. **O militar do ADM só com o turno sem voluntariado:** continua com `voluntario: false`, como hoje, e sem o campo novo.
3. **O mesmo militar não aparece duas vezes** na lista de nenhuma das posições da chave.
4. **O "Trocar serviço" da Grade:** a mesma regra, com a mesma chave.
5. **A busca e a contagem dos grupos** com a chave desmarcada contam esse militar uma vez.

### Task 1: A API manda os turnos sem voluntariado de quem já é livre

**Files:**
- Modify: `apps/api/src/escala/elegibilidade.ts` (em `avaliarCandidatos`, o militar de `livres` com algum turno `SEM_VOLUNTARIADO` ganha `servicosSemVoluntariado`, montado como `comServicos(a, SEM_VOLUNTARIADO).servicos`, com a mesma restrição de `noTurno`) e `pacotes/contratos/src/escala-do-mes.ts`
- Test: `apps/api/test/escala-candidatos.test.ts`. O teste da linha 410 passa a esperar o campo: o APTO vem sem `voluntario`, com o Pronto em `servicos` e o Saldo/JES em `servicosSemVoluntariado`. Mais os casos do Review Focus 1 e 2.

- [ ] **Step 1:** Escreva e ajuste os testes. Esperado: FAIL.
- [ ] **Step 2:** Implemente.
- [ ] **Step 3:** Rode `escala-candidatos`, `escala-alocacao`, `escala-trocar` (ou o teste do trocar.ts) e um teste de gravação: o JES escolhido assim grava, e o voluntariado é contornado como hoje. Esperado: PASS.
- [ ] **Step 4:** Faça o commit: `6.221: o militar do Pronto livre leva os turnos sem voluntariado (o JES) na lista`.

### Task 2: As duas telas com a chave desmarcada

**Files:**
- Modify: `EscolherMilitar.tsx` e `TrocarServico.tsx`. Em `passaNaChave`, com a chave desmarcada, passam também quem tem `servicosSemVoluntariado`. A linha usa os serviços `[...servicosSemVoluntariado, ...servicos]`, com o primeiro marcado. Com a chave marcada, só `servicos`, como hoje. O rótulo "Escalar mesmo assim" depende do serviço escolhido.
- Test: os testes de hoje do EscolherMilitar e do TrocarServico (procure os de `voluntario`, da 6.174), mais:
  - `chave desmarcada: o militar do Pronto livre aparece com o JES marcado e o Pronto no seletor`;
  - `com o JES escolhido o botão diz Escalar mesmo assim e com o Pronto não`;
  - `chave marcada: ele aparece só com o Pronto, como antes`;
  - `quem não é voluntário JES não ganha o JES` (com a chave desmarcada ele não aparece, como hoje);
  - `ninguém aparece duas vezes e a contagem do grupo conta uma vez` (Review Focus 3 e 5);
  - os mesmos casos no TrocarServico (Review Focus 4).

- [ ] **Step 1:** Escreva os testes. Esperado: FAIL.
- [ ] **Step 2:** Implemente com a skill frontend-design (só o comportamento; o visual da linha não muda).
- [ ] **Step 3:** Rode os testes das duas telas, os da Escala do mês e do Efetivo do dia que abrem o Escolher militar, e as guardas. Esperado: PASS. Depois o tsc e o `pnpm build:vercel`.
- [ ] **Step 4:** Faça o commit: `6.221: com a chave desmarcada, o militar do Pronto aparece com o JES (Escalar mesmo assim) e o Pronto`.

### Task 3: A regra e a decisão

**Files:**
- `docs/negocio/regras/cotas-voluntariado-permutas.md`: a RN-124 e a RN-141, no texto, sem adendo. Com a chave desmarcada, o militar livre num serviço que não considera o voluntariado também aparece, com os serviços em que só falta o voluntariado (o JES vem marcado, com "Escalar mesmo assim").
- `docs/decisoes.md`:
  - uma linha de 15/12: "Escolher militar com a chave do voluntariado desmarcada: o militar do Pronto livre na faixa aparece com o Pronto e com o JES (este com 'Escalar mesmo assim', só para voluntário JES); com a chave marcada, como antes (decisão do usuário, pela DEPURAÇÃO)", com o "Onde está": Entrega 6.221; RN-124 e RN-141;
  - a linha da 6.174 de 11/12 sobre a faixa mista, se houver, marcada como substituída, no padrão que a 6.213 usou para o item 159.

- [ ] **Step 1:** Escreva e rode os guardas e as varreduras.
- [ ] **Step 2:** Faça o commit: `6.221: a regra do voluntariado com o Pronto na chave desmarcada`.

## Roteiro para a VALIDAÇÃO

1. Na Escala do mês, numa vaga da faixa 08h–20h com o Pronto, o JES e o Saldo, abra "Escolher militar" e desmarque "Marcaram o voluntariado":
   - o militar do Pronto que não marcou o JES aparece;
   - o JES vem marcado e o botão diz "Escalar mesmo assim";
   - no seletor, o Pronto também está;
   - escale-o no JES: grava.
2. Marque a chave de novo: ele aparece só com o Pronto.
3. Um militar do Pronto que não é voluntário JES aparece com a chave marcada, só com o Pronto. Com a chave desmarcada, ele não aparece, como hoje: não há o que escalar "mesmo assim".
4. No Efetivo do dia e no "Trocar serviço" da Grade, o mesmo.
