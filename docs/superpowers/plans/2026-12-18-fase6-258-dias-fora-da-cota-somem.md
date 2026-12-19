# 6.258 — Os dias fora da cota somem da Escala do mês e do Efetivo do dia (item 204)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task, com frontend-design:frontend-design (é tela). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** numa escala de cota (PJES ou diária), quando a soma das metas dos dias fecha a cota toda do mês, sem sobra, os dias sem meta deixam de aparecer na Escala do mês e no Efetivo do dia do escalante. É automático, sem cadastro novo.

**Architecture:**
- **A conta** fica num ajudante novo, `diasForaDaCota(c, unidadeId, escalaId, mes): Promise<Set<string>>`, em `apps/api/src/cadastros/cota-do-servico.ts`. Ele lê as cotas pelo que já existe (`cotaDoServico`, com `quantidade` = disponível e os `dias` com as metas) e não duplica regra.
- **A Escala do mês** (`montarEscalaDoMes`, `apps/api/src/escala/leitura.ts`) ganha em `EscalaDoMes` o campo `diasForaDaCota: string[]`. A tela (`routes/_app/escala-do-mes.tsx` e os componentes do mês) esconde esses dias.
- **O Efetivo do dia do escalante** (`montarEfetivoDoDia`, `apps/api/src/efetivo/efetivo-do-dia.ts`): cada guarnição da escala que está fora da cota no dia leva `foraDaCota: true` em `GuarnicaoNoEfetivo`, e a tela (`routes/_app/efetivo-por-dia.tsx`) a esconde.
- Sem migração.

**Tech Stack:** Hono + PGlite, React, Vitest.

**Spec:** o item 204 do pool da VALIDAÇÃO, decidido pelo usuário em 18/12: "automático (soma das metas = cota, sem sobra, esconde os dias sem meta)". A RN-126 já bloqueia escalar nesses dias ("o que resta está reservado para a meta de outros dias", no motivo `reservada` de `conferirCota`, `pacotes/dominio/src/cota-do-mes.ts`). Falta esconder.

## A regra

- **A cota "fecha"** quando a soma das metas (`Σ minimo` dos `dias` da cota) é igual ou maior que a `quantidade` disponível da cota (a recebida mais a sobra, RN-143). A conta é **estática, pelas metas**, e não pelo que já está escalado: uma cota que acabou de ser gasta não esconde dia nenhum por isso.
- **O dia some** quando a cota fecha e o dia não tem meta nela.
- **Com a 6.259** (as metas contam a sobra), a sobra também pode estar nas metas. A comparação com o disponível já cobre os dois casos, e as duas entregas podem entrar em qualquer ordem.

## Decisões da PLANEJAMENTO (provisórias)

1. **Escala com mais de uma cota, ou com serviços sem cota:**
   - o dia some só se **todos** os serviços da escala forem de cota (PJES ou diária) **e** **todas** as cotas fecharem **e** o dia não tiver meta em **nenhuma** delas;
   - se a escala tem Pronto, Saldo, Expediente ou outro serviço que não depende de cota, nenhum dia some;
   - um serviço de cota sem cota no mês, que vale cota zero e já recusa tudo, não impede de esconder.
2. **O dia que já tem alguém escalado** nesta escala nunca some, mesmo fora da cota. O escalante precisa ver e poder remover.
3. **O Efetivo do dia, quando o dia escolhido some:**
   - as guarnições dessa escala ficam escondidas naquele dia, e as de outras escalas continuam;
   - se todas as guarnições do dia ficam escondidas, a tela mostra "Neste dia não há meta de cota para as escalas de cota." no lugar do vazio de hoje;
   - a navegação de dia (‹ ›) continua passando por todos os dias, sem pular.
4. **Fora desta entrega:** a Visualização (a escala aberta e o Efetivo do dia público) e o PDF. A regra de "Dias no documento" (item 160) continua valendo lá.

## Global Constraints

- **Sem consulta por dia nem por guarnição.** As cotas das escalas da tela são lidas uma vez. Os escalados por dia vêm da leitura que a tela já faz ou de `escaladosDosServicos`, uma vez por serviço. Meça as consultas antes e depois pelo teste de tráfego da Escala do mês e do Efetivo do dia; a subida máxima é de 2.
- **A RN-126 ganha uma frase:** "Quando as metas fecham a cota toda do mês, os dias sem meta não aparecem na Escala do mês nem no Efetivo do dia (decisão de 18/12/2026, item 204)." Ponha a linha em `docs/decisoes.md`, com as três decisões provisórias.
- Nomes fictícios nos testes.
- Não toque na Grade, no Escolher militar, no Trocar nem no Voluntariado (outras entregas).

## Review Focus

- **Cota de 6 com metas 3 + 3 (fecha):** só os dois dias de meta aparecem. Com metas 3 + 2 (não fecha), todos aparecem.
- **Cota de 6 com sobra de 2 e metas 3 + 3:** não fecha (o disponível é 8), então todos aparecem.
- **Escala com PJES e Pronto:** nada some.
- **Dia sem meta com alguém escalado** (lançado antes das metas): aparece.
- **Efetivo do dia num dia escondido:** as guarnições daquela escala somem, as de outra escala ficam, e com todas escondidas aparece a frase.

---

### Task 1: A conta (API)

**Files:**
- Modify: `apps/api/src/cadastros/cota-do-servico.ts` (`diasForaDaCota`)
- Modify: `apps/api/src/escala/leitura.ts` e `apps/api/src/efetivo/efetivo-do-dia.ts`
- Modify: `pacotes/contratos/src/escala-do-mes.ts` (`EscalaDoMes.diasForaDaCota: string[]`) e `pacotes/contratos/src/efetivo-do-dia.ts` (`GuarnicaoNoEfetivo.foraDaCota?: true`)
- Test: `apps/api/test/dias-fora-da-cota.test.ts`

- [ ] **Step 1:** os testes que falham: os casos do Review Focus e o teto de consultas.
- [ ] **Step 2:** rodar, implementar e rodar de novo. Os testes antigos da Escala do mês e do Efetivo do dia passam com o campo novo.
- [ ] **Step 3:** commit `6.258: os dias fora da cota (API)`.

### Task 2: As telas

**Files:**
- Modify: `routes/_app/escala-do-mes.tsx` e os componentes do mês que desenham os dias (`componentes/escala-do-mes/`), mais `routes/_app/efetivo-por-dia.tsx`
- Modify: `docs/negocio/regras/cotas-voluntariado-permutas.md` (RN-126) e `docs/decisoes.md`
- Test: os testes da Escala do mês e do Efetivo do dia

- [ ] **Step 1:** os testes.
  - O dia escondido não aparece na Escala do mês (nem no celular).
  - O dia com escalado aparece.
  - No Efetivo do dia, a guarnição fora da cota some, e com todas fora aparece a frase.
  - A navegação de dia não pula.
- [ ] **Step 2:** rodar, implementar e rodar de novo. Depois `pnpm test && pnpm typecheck && pnpm build:vercel` → verde.
- [ ] **Step 3:** commit `6.258: os dias fora da cota somem da Escala do mês e do Efetivo do dia (item 204)`.
