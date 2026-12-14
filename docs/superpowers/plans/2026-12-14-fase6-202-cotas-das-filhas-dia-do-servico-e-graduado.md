# 6.202 As cotas das unidades de baixo, o dia do serviço que começa antes das 8h e o aviso do graduado de dia Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task, and frontend-design:frontend-design for the screen task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Três itens decididos pelo usuário no pool da VALIDAÇÃO (enviados em 14/12): 202, 166 e 172.

**Architecture:** API e telas. Sem migração.

**Tech Stack:** Hono, React, Vitest.

**Spec:** itens 202, 166 e 172 do pool da VALIDAÇÃO; (U) é do usuário e (P) é proposta da VALIDAÇÃO aceita junto.

## Global Constraints

- Sem migração. Nomes fictícios nos testes.
- **Base:** a 6.200 (#691) mexe em `apps/api/src/cadastros/cotas.ts` e na tela Cotas; comece da origin/main **depois** que o #691 entrar (a PLANEJAMENTO avisa).
- Regras que esta entrega muda: só a RN das cotas (RN-114, para a visão das filhas), a do Efetivo do dia (a que diz em que dia o serviço entra) e a do adjunto de dia (RN-139/RN-163, o aviso). **Não** mexer em `docs/negocio/regras/carga-expediente-choques.md` além da RN-139, se ela estiver lá.
- Não mexer em `DiaCompacto.tsx`, `MapaDasUnidades.tsx`, `gestao-a-vista.ts`, a ajuda, as Preferências nem o lote da Grade (a 6.203, com a DESENVOLVIMENTO 2).
- Memória apertada: os testes afetados; a suíte completa fica com a CI.

## Review Focus

1. A unidade de cima com duas filhas: a tela Cotas mostra as dela e, abaixo, as de cada filha, separadas por unidade, só para ver (sem botões de alterar); a exportação traz a coluna da unidade.
2. A Defensoria das 07h às 19h entra no próprio dia no Efetivo do dia e no PDF; a guarnição das 02h às 08h continua no dia anterior; um serviço das 02h às 14h (6 horas antes das 08h e 6 depois, empate) fica no dia de serviço em que começa, o anterior.
3. O militar lotado na seção, lançado pela Grade de cima: o aviso "é mais antigo que o graduado de dia" compara com o graduado de dia da seção dele; a seção sem graduado de dia escalado não dá aviso.
4. A unidade sem filhas: a tela Cotas como hoje.

---

### Task 1: As cotas das unidades de baixo (202)

**Files:**
- Modify: `apps/api/src/cadastros/cotas.ts` (`cotasDoMes` ganha a leitura das unidades abaixo, à parte), a rota da leitura das cotas e a exportação das cotas (`exportar-cotas.ts`)
- Modify: `pacotes/contratos/` (a leitura da tela Cotas ganha `dasUnidadesAbaixo: { unidadeId: string; sigla: string; cotas: Cota[] }[]`)
- Modify: `apps/web/src/routes/_app/cotas.tsx` (abaixo das cotas da unidade, um bloco por unidade de baixo, com o título da sigla e o texto `"Para alterar, entre na {sigla}."`)
- Test: o teste das cotas na API, o da exportação e o da tela Cotas

**Interfaces:** (U) a unidade de cima vê as cotas de todas as unidades abaixo, separadas por unidade, e as leva na exportação; (U) só vê e exporta. (P) a planilha ganha a coluna `UNIDADE` (a sigla), primeiro as da própria unidade.

- [ ] **Step 1: Testes que falham:** Review Focus 1 e 4.
- [ ] **Step 2:** ver falhar; **Step 3:** implementar; **Step 4:** ver passar.
- [ ] **Step 5:** commit (`6.202: a unidade de cima vê e exporta as cotas das de baixo`).

### Task 2: O dia do serviço que começa antes das 8h (166)

**Files:**
- Modify: `apps/api/src/documentos/efetivo-do-dia.ts` (`turnoDoDia` e quem decide o dia do serviço), `apps/api/src/escala/efetivo-da-corporacao.ts`
- Test: os testes do Efetivo do dia (tela e PDF)

**Interfaces:** (U) o serviço entra no dia de serviço (das 08h às 08h) em que passa a maior parte das horas; vale na tela e no PDF. (P) no empate de horas, fica no dia em que começa. A função pura `diaDoServico(data: string, inicio: string, fim: string): string` decide e as duas telas usam a mesma.

- [ ] **Step 1: Testes que falham:** Review Focus 2 (os três horários) e um serviço que passa da meia-noite (20h às 08h, no dia em que começa).
- [ ] **Step 2:** ver falhar; **Step 3:** implementar; **Step 4:** ver passar.
- [ ] **Step 5:** commit (`6.202: o serviço que começa antes das 8h entra no dia em que passa mais horas`).

### Task 3: O aviso do graduado de dia pela unidade do militar (172)

**Files:**
- Modify: `apps/api/src/escala/adjunto-do-dia.ts` (`avisoDoAdjunto`: a unidade é a da lotação do militar no dia, e não a do lançamento), `apps/api/src/instrucoes/aplicacao.ts` (`adjuntoComFuncao`, se precisar da unidade nova)
- Test: o teste do aviso do adjunto

- [ ] **Step 1: Testes que falham:** Review Focus 3.
- [ ] **Step 2:** ver falhar; **Step 3:** implementar; **Step 4:** ver passar.
- [ ] **Step 5:** commit (`6.202: o aviso do graduado de dia procura a unidade do militar`).

### Fim

- [ ] Typecheck, build:vercel e os testes afetados; a suíte completa fica com a CI.
- [ ] Revisão do Opus medium; push e o resumo à PLANEJAMENTO.

**Roteiro da VALIDAÇÃO (6.202):**
1. Entre na unidade de cima: a tela Cotas mostra as cotas de cada unidade de baixo, separadas e só para ver; a exportação traz a coluna UNIDADE.
2. Efetivo do dia (tela e PDF): a Defensoria das 07h às 19h aparece no próprio dia; uma guarnição das 02h às 08h, no dia anterior.
3. Lance pela Grade de cima um militar de uma seção, mais antigo que o graduado de dia dela: o aviso aparece; numa seção sem graduado de dia escalado, não.
