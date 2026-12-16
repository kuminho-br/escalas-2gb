# 6.226: as pendências antigas da importação e do motor, conferidas — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fazer, nos grupos "API e importação" e "Motor e contratos" de `docs/pendencias.md`, a mesma conferência das entregas 6.220 e 6.224: cada pendência é testada, consertada se ainda existir e tirada da lista.

**Architecture:** O método é o mesmo para cada item:
1. Escreva um teste que reproduza a pendência.
2. Se o teste passa na main, o item sai da lista com "já não se reproduz (6.226)", e o teste fica como guarda.
3. Se o teste falha, conserte o item, num commit só para ele.

Na importação vale a regra da 6.218.1: **a importação faz o que a tela faria.** O que a tela recusa, a importação recusa na linha, com a frase da tela, e o resto entra. Nunca 500.

**Tech Stack:** Hono, Postgres (PGlite), zod, Vitest.

**Spec:**
- os dois grupos de `docs/pendencias.md`;
- o plano da 6.218.1, `docs/superpowers/plans/2026-12-15-fase6-218-1-importacao-de-cotas-igual-a-tela.md`;
- a memória do projeto: a importação é contrato, sem tolerância a formatos antigos, e quem envia se adapta.

## Global Constraints

- **Itens que ficam fora e continuam na lista:**
  - "unicidade de nome só na aplicação": o índice único no banco pede migração e conferência de dados reais;
  - "código repetido entre domínio e contratos": refatoração, só se for trivial, ou seja, apagar o que não tem uso, como `proximoMes`.
- **Nada muda em quem é escalado.** O que mexer no motor (`pacotes/dominio`) passa pelos casos gravados: `pnpm --filter dominio test` igual. Se um caso mudar, pare e avise a PLANEJAMENTO.
- **O formato da planilha não muda.** Uma linha antes aceita e agora recusada leva a frase da tela.
- **"Hoje" num lugar só:**
  - na API, `hojeRecife`;
  - no site, o auxiliar que as telas já usam para o dia de Recife (procure-o);
  - nos feriados, o mesmo dia de Recife, e não `getFullYear` do navegador.
- **Os testes que passariam com o código quebrado** (`distribuicao-adm.test.ts`, `casos.test.ts`, `pre-escala.test.ts`, refine de serviço repetido): cada um ganha a asserção que falharia com o código quebrado. Confira quebrando o código de propósito, sem fazer commit dessa quebra.
- **"Milhares de linhas fazem 2 a 3 consultas por linha":** leia em lote o que se lê por linha, com o medidor `noPedido`, como nas 6.215 e 6.219.
- Sem migração. Não tocar nos arquivos da 6.225 (DESENVOLVIMENTO), que são as telas do site.

## Review Focus

1. **O horário digitado errado na importação de TURNOS** ("25:00", "8h", "08:60") é recusado na linha com a frase da tela, e nunca vira outro horário válido.
2. **A ordem de antiguidade** com um lado sem `ordem` fica estável. Duas chamadas dão a mesma ordem, e o caso gravado não muda.
3. **"Hoje" perto da meia-noite em Recife** (03h UTC): a API e o site dão o mesmo dia.
4. **A importação em lote** dá o mesmo resultado, linha a linha, que a de hoje.

### Task 1: os itens

**Files:** os de cada item. **Test:** um teste por item. **Modify:** `docs/pendencias.md`.

- [ ] **Step 1:** Para cada item, escreva o teste, rode na main e anote se ele reproduz.
- [ ] **Step 2:** Conserte os que reproduzem, um commit por item.
- [ ] **Step 3:** Atualize `docs/pendencias.md`.
- [ ] **Step 4:** Rode `pnpm --filter dominio test`, a importação, as rotas tocadas, as varreduras, o tsc e o `pnpm build:vercel`.
- [ ] **Step 5:** No resumo, a tabela item a item.

## Roteiro para a VALIDAÇÃO

Só os itens consertados, pela lista do resumo.
