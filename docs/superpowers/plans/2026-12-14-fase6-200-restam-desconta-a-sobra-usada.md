# 6.200 O "restam" da cota desconta a sobra que o mês seguinte já usou Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Toda tela que mostra o que resta da cota de um mês desconta a sobra que o mês seguinte já usou, como a trava já faz.

**Architecture:** Uma função só na API calcula o "usada pelo seguinte" (a mesma conta do `limiteDoSeguinte`), e as leituras que mostram o "restam" passam a usá-la. A trava e o mês seguinte não mudam. Sem migração.

**Tech Stack:** Hono, React, Vitest.

**Spec:** o defeito relatado pelo usuário em 14/12 (pela DEPURAÇÃO): Efetivo do dia 21/12, "PE Seguro: restam 1 de 166", e essa 1 já foi usada em janeiro ("o correto é isso já ser contabilizado em janeiro"). **Decisão do usuário, opção A (14/12):** dezembro desconta o que janeiro usou; a etiqueta fica "PE Seguro: restam 0 de 166", e a tela Cotas explica "165 em dezembro + 1 usada em janeiro". A trava e janeiro continuam como estão. Regras: RN-114 e RN-143 (`docs/negocio/regras/cotas-voluntariado-permutas.md`); decisões F e G da 6.178.1.

## Global Constraints

- Sem migração. Nomes fictícios nos testes.
- O "de N" continua sendo o disponível do mês; a etiqueta nunca vira "acima da cota" por causa disso.
- "Usada pelo seguinte" = o que o mês seguinte escalou além da própria cota recebida, limitado à sobra própria do mês, e só com "Acumula" ligado. Respeitar o serviço adaptado (decisões F e G da 6.178.1) e a soma de duas cotas no mesmo serviço. É a conta do `limiteDoSeguinte` em `apps/api/src/cadastros/cota-do-servico.ts`: reaproveitar, sem escrever outra.
- NÃO muda: quando o mês seguinte tem cota própria ainda não esgotada, ele gasta primeiro a dele, e a sobra do mês segue livre.
- Memória apertada: os testes afetados; a suíte completa fica com a CI.

## Review Focus

1. Dezembro com cota 3 e 2 escalados; janeiro sem cota própria e 1 lançamento: dezembro mostra "restam 0 de 3" em todas as telas, e a tela Cotas diz "2 em dezembro + 1 usada em janeiro".
2. Janeiro com cota própria de 2 e 1 lançamento: dezembro continua "restam 1 de 3" (janeiro gastou a dele).
3. "Acumula" desligado: nada muda (janeiro não usa a sobra).
4. O serviço adaptado e as duas cotas no mesmo serviço: a mesma conta da trava (um teste para cada).
5. As telas de leitura (Painel do mês, escala dos oficiais, lote da Grade) e as de trabalho mostram o mesmo número.

---

### Task 1: A conta na API

**Files:**
- Modify: `apps/api/src/cadastros/cota-do-servico.ts` (expor `usadaPeloSeguinte(c, unidadeId, servicoId, mes): Promise<number>` a partir da conta do `limiteDoSeguinte`)
- Modify: `apps/api/src/cadastros/cotas.ts` (a leitura da tela Cotas ganha `usadaPeloSeguinte` por cota e o "restam" já descontado), `apps/api/src/efetivo/efetivo-do-dia.ts` (`cotasRestantes`)
- Modify: `pacotes/contratos/` (o tipo da cota na leitura ganha `usadaPeloSeguinte: number`)
- Test: `apps/api/test/cota-sobra.test.ts` (no bloco "o mês cuja sobra o seguinte já usou não escala mais")

- [ ] **Step 1: Testes que falham:** Review Focus 1 a 4, na leitura da tela Cotas e no Efetivo do dia.
- [ ] **Step 2:** ver falhar; **Step 3:** implementar; **Step 4:** ver passar.
- [ ] **Step 5:** commit (`6.200: o restam da cota desconta a sobra usada pelo mês seguinte`).

### Task 2: As telas

**Files:**
- Modify: `apps/web/src/lib/cotas.ts` (`restantesPorServico`), `apps/web/src/componentes/` (`CotasRestantes.tsx`), `apps/web/src/routes/_app/cotas.tsx` (a linha "{n} em {mês} + {m} usada(s) em {mês seguinte}", só quando `usadaPeloSeguinte` > 0)
- Conferir: o "JES restam" da escala dos oficiais (`SeletorDeServico.tsx`), o lote da Grade e o Painel do mês: cada um mostra o mesmo número da API (Review Focus 5); mudar só o que fizer a conta por conta própria
- Modify: `docs/negocio/regras/cotas-voluntariado-permutas.md` (RN-114 e RN-143: o que a tela mostra)
- Test: os testes da tela Cotas, do Efetivo do dia e da Escala do mês

- [ ] **Step 1: Testes que falham:** a etiqueta "PE Seguro: restam 0 de 166" no caso do usuário; a linha da tela Cotas; Review Focus 5.
- [ ] **Step 2:** ver falhar; **Step 3:** implementar; **Step 4:** ver passar.
- [ ] **Step 5:** commit (`6.200: as telas mostram o restam já descontado`).

### Fim

- [ ] Typecheck, build:vercel e os testes afetados; a suíte completa fica com a CI.
- [ ] Revisão do Opus medium; push e o resumo à PLANEJAMENTO.

**Roteiro da VALIDAÇÃO (6.200):**
1. Num serviço com "Acumula" ligado: cota em dezembro, nenhuma em janeiro; escale em janeiro usando a sobra de dezembro. Em dezembro, o Efetivo do dia, a Escala do mês e a tela Cotas mostram o "restam" já sem essa vaga, e a tela Cotas diz "{n} em dezembro + 1 usada em janeiro".
2. Com cota própria em janeiro ainda não esgotada: dezembro não muda.
