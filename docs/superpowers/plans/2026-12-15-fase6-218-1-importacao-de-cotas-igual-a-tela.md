# 6.218.1: a importação de cotas faz o que a tela faria — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fechar os dois menores da 6.218 na importação de cotas (`apps/api/src/importacao/cotas.ts`):
- o 500 de `servicos.find(x => x.nome === r.servico)!`, que acontece quando a escala da operação usa um serviço de cima que não é fixo;
- a divergência com a tela no caso da adaptação.

**Architecture:** Uma regra só: **a importação faz o que a tela Cotas faria com a mesma linha.**
- O serviço que a tela oferece entra.
- O que a tela não oferece é recusado na linha, com a frase de hoje da importação, e o resto entra.
- O que a tela recusaria com 409, por exemplo a cota de um serviço que conta como outro já lançado, a importação recusa na linha com a mesma frase da tela.
- Nunca 500.

**Tech Stack:** Hono + Postgres (PGlite), Vitest.

**Spec:**
- a parte 6 do resumo da 6.218, de 15/12;
- a decisão de 15/12, opção A, em `docs/decisoes.md`;
- `apps/api/src/cadastros/chave-da-cota.ts`, onde a adaptação (6.98.6) é um serviço diferente para a chave;
- a memória do projeto: a importação é contrato, sem tolerâncias, e quem envia se adapta.

## Global Constraints

- Sem migração. Sem mudar o formato da planilha nem o contrato.
- Os testes de hoje da importação de cotas e da 6.218 continuam passando.
- A frase da linha recusada por não existir na tela é a de hoje. A recusa pelo conflito da chave usa a frase da tela, a da 6.218: "Já existe uma cota de … (…) em …, que vale para o mesmo serviço que … (…). Aumente a quantidade dela.".

## Review Focus

1. **A escala da operação com um serviço de cima que não é fixo:** a linha recebe a frase, e nunca 500. O resto da planilha entra.
2. **A cota já lançada no JES de cima, com uma adaptação "JES" na seção:** a linha "JES" recebe a mesma recusa da tela. Nunca altera a cota do outro serviço.
3. **A importação repetida continua sem gravar nada.**

### Task 1: A importação igual à tela

**Files:**
- Modify: `apps/api/src/importacao/cotas.ts`
- Test: `apps/api/test/importacao-cotas-cadeia.test.ts`, com casos novos

- [ ] **Step 1: Escreva os testes, que falham:**
  - `a escala da operação com serviço de cima não fixo recusa a linha e não dá 500` (Review Focus 1);
  - `a adaptação JES na seção com a cota no JES de cima recusa a linha com a frase da tela` (Review Focus 2);
  - `a importação repetida não grava nada` (Review Focus 3).
- [ ] **Step 2:** `pnpm --filter api exec vitest run test/importacao-cotas-cadeia.test.ts`. Esperado: FAIL nos dois primeiros (o primeiro com 500).
- [ ] **Step 3:** Implemente. Tire o `!` do `find` e decida pela mesma lista de serviços e pela mesma chave que a tela usa.
- [ ] **Step 4:** Rode a importação (cotas, modelo), cotas, cota-fixo-pelo-nome e chave-da-cota. Esperado: PASS.
- [ ] **Step 5:** Faça o commit: `6.218.1: a importação de cotas faz o que a tela faria (sem 500; a adaptação como na tela)`.

## Roteiro para a VALIDAÇÃO

1. Importe uma planilha de cotas com uma linha de um serviço que a tela Cotas não oferece. A linha volta com a frase e o resto entra, sem erro do sistema.
