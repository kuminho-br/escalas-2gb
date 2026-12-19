# 6.241 — As importações medidas e a leitura em lote

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** medir com o medidor do banco (`noPedido`) as consultas de cada importação que ainda não foi medida e, onde a leitura cresce com o número de linhas, levá-la para o lote, como a 6.226 fez no Pecúlio.

**Architecture:** só a API (`apps/api/src/importacao/`). Um teste de tráfego por importação, no molde de `apps/api/test/importacao-6-226.test.ts` (o bloco `confirmar 100 militares…`). Cada teste mede a **prévia** (sem `confirmar`) e a **confirmação** com N = 100 linhas fictícias. Onde o teto não passa, a leitura por linha vira uma leitura só (um `= any($1)` ou um mapa lido antes do laço). As gravações continuam por linha.

**Tech Stack:** Hono + PGlite, Vitest.

**Spec:** a pendência de `docs/pendencias.md`, em "API e importação":
> "as importações de configurações, cotas, feriados, guarnições, serviços/escalas e ocorrências ainda não tiveram as consultas por linha medidas com o medidor do banco (`noPedido`); com milhares de linhas, cada uma pode fazer 2 a 3 consultas. A gravação do Pecúlio já está medida e feita em lote; falta medir as outras e, onde passar, levar a leitura para o lote."

## Global Constraints

- A planilha é contrato: nenhuma mudança de coluna, de mensagem ou do que é aceito ou recusado. Os testes de importação que já existem passam sem mudar as expectativas.
- Tetos, com N = 100:
  - prévia: **no máximo 30 consultas**, qualquer que seja N;
  - confirmação: **no máximo G × N + 30**, em que G é o número de gravações por linha que a importação já faz hoje. Anote o G de cada uma no teste, com o porquê.
- Sem migração. Sem mudar rota, contrato nem tela.
- Dados fictícios nas planilhas de teste. Use `planilha-teste.ts` (`formulario`, `planilha`).
- Não toque fora de `apps/api/src/importacao/` e dos testes novos. A DESENVOLVIMENTO está no site, na 6.240.

## Review Focus

- **Linha repetida na planilha** (a mesma chave duas vezes): a leitura em lote não pode mudar a mensagem nem qual das duas vale.
- **Linha que cria o que a linha seguinte usa** (ex.: um serviço novo e a escala dele na mesma planilha): o mapa lido antes do laço precisa receber o que foi criado no próprio laço, ou a segunda linha passa a ser recusada.
- **Planilha vazia ou só com cabeçalho:** continua a resposta de hoje, sem erro de `any('{}')`.

---

### Task 1: Medir as seis

**Files:**
- Create: `apps/api/test/importacao-trafego.test.ts`

- [ ] **Step 1:** um `describe` por importação: configurações, cotas, feriados, guarnições, serviços/escalas e ocorrências. Cada um tem dois testes: `prévia de 100 linhas: no máximo 30 consultas` e `confirmar 100 linhas: no máximo G × 100 + 30 consultas`. Monte as planilhas como os testes atuais de cada importação montam (procure-os com `grep -ln "importacao/<tipo>" apps/api/test`).
- [ ] **Step 2: rodar** (`pnpm --filter api test importacao-trafego`) e anotar, para o resumo, a medida de cada uma (consultas, linhas, bytes). As que já passam ficam como estão, só com o teste.
- [ ] **Step 3: commit:** `6.241: as seis importações medidas (as que já passam ficam como estão)`. Os testes que falham entram marcados com `it.fails`, para a tarefa 2 virá-los.

### Task 2: A leitura em lote onde não passou

**Files:**
- Modify: só os arquivos de `apps/api/src/importacao/` cujas medidas falharam

- [ ] **Step 1:** para cada importação que falhou, ache a leitura dentro do laço das linhas e troque-a por uma leitura antes do laço, com um mapa por chave. Atualize o mapa com o que o laço cria (Review Focus).
- [ ] **Step 2:** tire o `it.fails` e rode `pnpm --filter api test importacao` (as importações antigas e a nova): tudo verde, sem mudar as expectativas antigas.
- [ ] **Step 3:** um commit por importação: `6.241: a importação de <tipo> lê em lote`.

### Task 3: A pendência sai

- [ ] Em `docs/pendencias.md`, tire a linha das importações não medidas. Se alguma não pôde ir para o lote, troque a linha pelo que sobrou, com o motivo.
- [ ] `pnpm test && pnpm typecheck && pnpm build:vercel` → verde.
- [ ] Commit: `6.241: a pendência das importações medidas sai da lista`.
