# 6.220.1: a linha de turno não perde a edição quando o turno muda no servidor (implementation plan)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Hoje, em `Turnos.tsx:26`, a chave da linha é `id:letra:inicio:fim`. Quando outra pessoa muda o mesmo turno no servidor enquanto alguém edita a linha, ela é remontada e a edição não gravada se perde sem aviso. Esta entrega fecha o item 10 do grupo "Site" de `docs/pendencias.md`, que ficou da 6.220.

**Architecture:**
- A chave da linha passa a ser `t.id`.
- A linha usa o padrão `useSincronizar` que os outros blocos de cadastro já usam: o dado novo do servidor entra quando a linha não está suja; quando está suja, a edição fica e a gravação confere a versão, como hoje.
- O resto do cadastro de turnos não muda.

**Tech Stack:** React, Vitest.

**Spec:**
- o item 10 do resumo da 6.220 (DESENVOLVIMENTO, 15/12), com a alternativa proposta lá;
- a pendência "`useSincronizar` deixa o campo defasado…" da revisão 3, que o mesmo padrão já trata.

## Global Constraints

- Sem migração. Sem mudar a API nem a trava.
- A gravação com conflito continua recusada pela API, como hoje. A tela mostra a frase de sempre.

## Review Focus

1. **A linha suja não perde o que foi digitado** quando o servidor traz o turno mudado.
2. **A linha limpa mostra o turno novo do servidor** na releitura.
3. **Um turno novo, criado por outra pessoa, aparece sem remontar as outras linhas.**

### Task 1: a chave pelo id, com useSincronizar

**Files:** Modify `apps/web/src/componentes/.../Turnos.tsx` (procure `Turnos.tsx`). Test: o teste dos turnos (procure `turnos` em `__testes__`).

- [ ] **Step 1:** Escreva os testes dos 3 pontos do Review Focus. Rode: esperado FAIL no 1.
- [ ] **Step 2:** Implemente.
- [ ] **Step 3:** Rode os testes dos turnos, das escalas e a `guarda-de-estilo`. Esperado: PASS. Depois o tsc.
- [ ] **Step 4:** Tire o item de `docs/pendencias.md`. Commit: `6.220.1: a linha de turno não perde a edição quando o turno muda no servidor`.

## Roteiro para a VALIDAÇÃO

1. Abra o cadastro de turnos de uma escala em duas abas.
2. Comece a editar um turno numa aba. Na outra, mude o mesmo turno e grave.
3. Volte à primeira: o que você digitou continua lá. Ao gravar, aparece o aviso de conflito de sempre.
