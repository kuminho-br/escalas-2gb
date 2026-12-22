# 6.289 — Voluntariado no celular: segurar o dedo no bloco mostra quem marcou — Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Tela: ative também frontend-design:frontend-design.

**Goal:** no celular, num mês que ainda se edita, o toque curto no bloco continua marcando e desmarcando. Segurar o dedo no bloco (toque longo) mostra quem marcou, com a mesma frase da dica do computador ("Marcado por [posto e nome] em [data]"), sem marcar nem desmarcar.

**Architecture:** só o site. O bloco editável de `CalendarioDoVoluntariado.tsx` ganha um temporizador de toque longo nos eventos de ponteiro do toque. Ao vencer, ele mostra a frase na mesma barra de recado que o calendário já usa (`recado` e `recadoDeMarca`, com o ícone Info) e anula o clique que viria em seguida. A frase é a `doEscalante` que o bloco já monta para a dica e o nome acessível (6.262).

**Tech Stack:** React, Vitest + Testing Library (`fireEvent.pointerDown/Up` com `pointerType: 'touch'`, `vi.useFakeTimers`).

**Spec:** item 250 do Pool da validação (decisão do usuário de 21/12/2026), sobre a 6.262 (`docs/superpowers/plans/2026-12-18-fase6-262-marcacao-do-escalante-listrada.md`).

## Global Constraints

- Tempo do toque longo: **500 ms**. Mexer mais de **8 px** antes disso cancela, porque o dedo está rolando a página. É o mesmo limiar de rolagem do `DarFuncao`, que usa 380 ms para arrastar. 500 ms evita confundir com o toque curto.
- O toque longo **nunca** marca nem desmarca.
- A frase **some ao soltar o dedo**, ao cancelar o ponteiro ou ao tocar fora.
- No bloco sem frase de quem marcou (sem marca, ou marcado pelo próprio militar, que o computador também não diz), o toque longo não mostra nada e também não marca.
- Vale na Confecção › Voluntariado e no Meu voluntariado: é o mesmo componente.
- O mouse não muda: a dica ao parar o mouse e o arrastar continuam como estão.

## Review Focus

1. **O clique depois do toque longo.** O navegador dispara `click` ao soltar o dedo. Sem a guarda, o toque longo marcaria o bloco.
2. **Rolar a página com o dedo** em cima do calendário não pode abrir a frase.
3. **O menu do navegador** (o `contextmenu` do toque longo no Android) não pode abrir por cima: use `preventDefault` só no bloco que mostrou a frase.
4. **Os blocos ocupado e travado** mantêm o comportamento de hoje (`avisarBloco` no toque curto).
5. **O leitor de tela** não muda: o nome acessível já leva a frase.

---

### Task 1: o toque longo no bloco editável

**Files:**
- Modify: `apps/web/src/componentes/voluntariado/CalendarioDoVoluntariado.tsx`: o `<button>` editável por volta das linhas 461-500 e os estados `recado`/`recadoDeMarca` das linhas 96-98.
- Create: `apps/web/src/lib/toque-longo.ts` (puro): `TOQUE_LONGO_MS = 500` e `ROLAGEM_PX = 8`.
- Test: `apps/web/src/__testes__/voluntariado-toque-longo.test.tsx` (novo).

**Interfaces:**
- Consumes: `doEscalante` (o texto de quem marcou, já calculado por bloco), `setRecado`, `setRecadoDeMarca` e `ponteiro` (o ref do tipo de ponteiro).
- Produces: nada novo para outras tarefas.

- [ ] **Step 1: Escrever os testes que falham.** Use um calendário de um mês editável com um bloco marcado pelo escalante "SGT FULANO" (fixture no padrão dos testes da 6.262).
  - `segurar o dedo 500 ms mostra "Marcado por SGT FULANO em 10/12/2026" e não muda o bloco`: pointerDown touch, avançar 500 ms, conferir que a barra do recado tem o texto e que o `aria-pressed` não mudou; depois pointerUp e click, e o `aria-pressed` continua igual.
  - `soltar o dedo apaga a frase`: depois do pointerUp, a frase sai.
  - `o toque curto continua marcando`: pointerDown, avançar 200 ms, pointerUp e click; o bloco alterna e não aparece frase.
  - `mexer 10 px antes cancela`: pointerDown, pointerMove de 10 px e avançar 600 ms; nada aparece.
  - `o bloco sem marca do escalante não mostra frase no toque longo e não marca`.
  - `com o mouse, nada muda`: pointerDown com `pointerType: 'mouse'` continua começando o arrasto de hoje.
- [ ] **Step 2: Rodar e ver falhar**
  Run: `pnpm --filter web exec vitest run src/__testes__/voluntariado-toque-longo.test.tsx`
  Expected: FAIL.
- [ ] **Step 3: Implementar no `<button>` editável**
  - `pointerDown` com `pointerType === 'touch'` guarda a posição e inicia o timer de `TOQUE_LONGO_MS`. Ao vencer, se `doEscalante` existe: `setRecadoDeMarca(true)`, `setRecado(<doEscalante com a primeira letra maiúscula>)` e um ref `segurou = true`.
  - `pointerMove` acima de `ROLAGEM_PX` cancela o timer.
  - `pointerUp` e `pointerCancel` cancelam o timer e, se `segurou`, apagam o recado.
  - No `onClick`, se `segurou`, zerar o ref e sair sem alternar.
  - `onContextMenu`: `preventDefault()` quando `segurou`.
  - O timer é limpo ao desmontar.
  - "Tocar fora" já apaga o recado pelo fluxo de hoje; se não apagar, apague no `pointerUp` acima.
- [ ] **Step 4: Rodar e ver passar**
  Run: `pnpm --filter web exec vitest run src/__testes__/voluntariado-toque-longo.test.tsx src/__testes__/voluntariado-travas.test.tsx src/__testes__/voluntariado-travas-regras.test.tsx`
  Expected: PASS.
- [ ] **Step 5: Documentação**
  - Uma linha em `docs/decisoes.md`, de 21/12/2026: "Voluntariado no celular: o toque curto marca e desmarca; segurar o dedo no bloco mostra quem marcou, com a frase da dica do computador, e não marca nada (item 250)". "Onde está": a RN-171.
  - Na RN-171, em `docs/negocio/regras/cotas-voluntariado-permutas.md`, a mesma frase.
- [ ] **Step 6: Verificação e commit**
  Run: `pnpm test && pnpm typecheck && pnpm build:vercel`.
  Commit: `6.289: Voluntariado no celular, segurar o dedo no bloco mostra quem marcou`.

Sem migração e sem API.
