# 6.218 — A cota do JES da cadeia na importação, no "Copiar do mês anterior" e na frase — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Aplicar a decisão de 15/12 (opção A da 6.211) aos três cantos da cota que ficaram de fora dela:
- a importação da planilha de cotas aceita o fixo da cadeia;
- "Copiar os dias do mês anterior" acha a cota que estava no outro JES;
- a frase da cota repetida diz a unidade de cada JES.

**Architecture:** Usar as peças da 6.211 em `apps/api/src/cadastros/chave-da-cota.ts`: `chaveDaCota`, `servicosEquivalentes`, `equivalentesSql`, `chaveDaCotaSql` e `fixoDaCadeiaSql`. A regra é a mesma da tela Cotas, levada a esses três pontos. O que é fixo da cadeia (Pronto, Saldo, JES, Expediente, pelo nome, na unidade e nas de cima) conta como um só. O fixo de outra unidade, fora da cadeia, nunca.

**Tech Stack:** Hono + Postgres (PGlite nos testes), React, Vitest.

**Spec:** a decisão do usuário de 15/12 em `docs/decisoes.md` ("Cotas e serviços fixos (o JES da 2ª SB, opção A)…"), as regras RN-35, RN-114 e RN-143, e o plano `docs/superpowers/plans/2026-12-15-fase6-211-cota-reconhece-o-fixo-pelo-nome.md`. Os três pontos vêm da parte 6 do resumo da 6.211.

## Global Constraints

- **Nenhum número muda para quem já tinha o JES próprio** (1ª SB e 6ª SB). Os testes de hoje das cotas passam sem mudança.
- **O fixo de outra unidade fora da cadeia nunca entra.** O JES da 1ª SB, visto pela 2ª SB, continua de fora.
- Sem migração. Sem mudar o formato da planilha: a importação é contrato, e quem envia se adapta.
- **A frase nova da cota repetida, exatamente:** "Já existe uma cota de JES (DInter/1) em janeiro, que vale para o mesmo serviço que JES (2ª SB). Aumente a quantidade dela." O nome do serviço e a sigla da unidade dona vêm de cada lado. A frase do caso em que é o próprio serviço continua a de hoje.
- Nomes fictícios nos testes. As siglas das unidades da árvore de teste podem ser usadas.

## Review Focus

1. **A planilha com JES numa unidade que tem o JES próprio e também o de cima:** vale o da chave (o mais próximo), como na tela. Nunca duas cotas.
2. **"Copiar do mês anterior" com a cota do mês anterior no JES de cima e a deste mês no JES próprio:** acha e copia os dias. E ao contrário também.
3. **A planilha que traz o JES de uma unidade fora da cadeia:** a linha é recusada com a frase de hoje, e o resto da planilha entra.
4. **A importação repetida do mesmo arquivo não grava nada** (a regra de sempre), também com o JES de cima.
5. **A exportação seguida da importação** do arquivo exportado (o caminho de ida e volta) não gera diferença.

---

### Task 1: A importação de cotas aceita o fixo da cadeia

**Files:**
- Modify: a importação de cotas. Procure o registro de "cotas" em `apps/api/src/importacao/registro.ts` e o arquivo que ele aponta. A lista dos serviços aceitos passa a incluir os fixos da cadeia; para isso, use `fixoDaCadeiaSql`/`equivalentesSql`, ou leia os serviços fixos das unidades de cima numa consulta só.
- Test: o teste da importação de cotas, ou um novo, `importacao-cotas-cadeia.test.ts`.

- [ ] **Step 1: Escreva os testes, que falham:**
  - `na 2ª SB, a planilha com o JES da DInter/1 entra` (a cota fica no serviço da chave);
  - `o JES de fora da cadeia é recusado e o resto entra` (Review Focus 3);
  - `importar de novo não grava nada` (Review Focus 4);
  - `a planilha exportada volta sem diferença` (Review Focus 5);
  - `na 1ª SB, nada muda`.
- [ ] **Step 2:** Rode. Esperado: FAIL nos três primeiros.
- [ ] **Step 3:** Implemente.
- [ ] **Step 4:** Rode o teste novo e os de cotas e de importação. Esperado: PASS.
- [ ] **Step 5:** Faça o commit: `6.218: a importação de cotas aceita o fixo da cadeia (o JES da 2ª SB)`.

### Task 2: "Copiar os dias do mês anterior" pela chave

**Files:**
- Modify: a rota e a consulta que o "Copiar do mês anterior" do calendário dos dias da cota usa (o teste `cotas.test.tsx:470` mostra a tela; a rota está em `apps/api/src/cadastros/`). A cota do mês anterior passa a ser procurada pela chave (`chaveDaCotaSql` ou `servicosEquivalentes`), e não pelo id do serviço.
- Test: o teste de API dessa rota e `cotas.test.tsx`.

- [ ] **Step 1: Escreva os testes, que falham:**
  - `acha a cota do mês anterior no JES de cima`;
  - `acha a cota do mês anterior no JES próprio quando a deste mês está no de cima` (Review Focus 2);
  - `serviço que não é fixo segue pelo serviço em vigor, como hoje`.
- [ ] **Step 2:** Rode. Esperado: FAIL nos dois primeiros.
- [ ] **Step 3:** Implemente.
- [ ] **Step 4:** Rode o teste novo e os de hoje das cotas (api e web). Esperado: PASS.
- [ ] **Step 5:** Faça o commit: `6.218: Copiar os dias do mês anterior acha a cota pelo JES da cadeia`.

### Task 3: A frase da cota repetida diz a unidade

**Files:**
- Modify: `apps/api/src/cadastros/cotas.ts:130-131`, a frase das Global Constraints. A sigla da unidade dona de cada serviço vem na mesma consulta que acha a cota igual.
- Modify: `docs/negocio/regras/` (a RN-143 ou a RN da cota repetida), com o exemplo da frase nova.
- Test: o teste da recusa da cota repetida.

- [ ] **Step 1:** Escreva o teste com a frase exata. Esperado: FAIL.
- [ ] **Step 2:** Implemente e rode os testes de cotas. Esperado: PASS.
- [ ] **Step 3:** Rode os guardas e as varreduras.
- [ ] **Step 4:** Faça o commit: `6.218: a frase da cota repetida diz a unidade de cada JES`.

## Roteiro para a VALIDAÇÃO

1. Na 2ª SB, baixe o modelo da planilha de cotas, preencha o JES de fevereiro e importe: a cota entra e aparece na tela Cotas, no mesmo serviço em que a tela a mostra.
2. Ainda na 2ª SB, em fevereiro, nos dias da cota do JES, toque em "Copiar do mês anterior": vêm os dias de janeiro.
3. Tente cadastrar uma segunda cota de JES em fevereiro: a frase diz as duas unidades, "JES (DInter/1)" e "JES (2ª SB)".
4. Na 1ª SB, as cotas continuam como estavam.
