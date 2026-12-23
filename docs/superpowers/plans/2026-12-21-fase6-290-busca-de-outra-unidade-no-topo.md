# 6.290 — Militares › De outras unidades: a busca vai para o topo da lista — Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Tela: ative também frontend-design:frontend-design.

**Goal:** na tela Militares, aba "De outras unidades", o campo "Buscar militar de outra unidade por nome ou matrícula" (com o botão Buscar) sai do fim da lista e vai para o topo, antes dos militares já trazidos. O resultado da busca aparece logo abaixo do campo.

**Architecture:** só o site e só a composição de `MilitaresDeOutrasUnidades`, que hoje renderiza o cabeçalho, a lista (`ListaDosExternos`) e, por último, a busca (`BuscaParaTrazer`). A busca passa para logo depois do cabeçalho e fica presa no alto da área que rola (`sticky top-0`), com o fundo da superfície. O resultado da busca não fica preso, para a lista não sumir com um resultado comprido.

**Tech Stack:** React, Tailwind, Vitest + Testing Library.

**Spec:** item 251 do Pool da validação (decisão do usuário de 21/12/2026).

## Global Constraints

- Nada mais muda na aba: os textos, a lista, o "Mudar período", o "Tirar" e o resultado com "Trazer" ficam iguais.
- A busca fica presa no alto ao rolar a lista. Essa proposta da VALIDAÇÃO segue aqui como provisória, para o usuário conferir no teste.
- Nomes fictícios nos testes.

## Review Focus

1. **A ordem no teclado**: Tab vai do cabeçalho ao campo de busca, ao botão Buscar, ao resultado e então à lista.
2. **O cabeçalho**: a borda de cima que a busca tinha (`border-t`) vira borda de baixo, para não sobrar linha dupla com a do cabeçalho.
3. **A lista vazia** ("Nenhum militar de outra unidade na escala de …") continua aparecendo, agora abaixo da busca.
4. **No celular** a busca presa não pode cobrir mais da metade da área: ela tem altura natural, sem `min-h`.

---

### Task 1: a busca no topo

**Files:**
- Modify: `apps/web/src/componentes/configuracoes/MilitaresDeOutrasUnidades.tsx`: a ordem em `MilitaresDeOutrasUnidades` (linhas 27-43) e as classes do `div` raiz de `BuscaParaTrazer` (linha 164).
- Test: o teste da aba (procure por `Buscar militar de outra unidade` em `apps/web/src/__testes__/`; se não houver, crie `militares-de-outras-unidades.test.tsx`).

**Interfaces:**
- Consumes: `BuscaParaTrazer`, `ListaDosExternos` e `ResultadoDaBusca`, sem mudar as assinaturas.
- Produces: nada.

- [ ] **Step 1: Escrever os testes que falham**
  - `o campo de busca vem antes da lista dos já trazidos`: com dois externos fictícios, `compareDocumentPosition` do campo "Buscar militar de outra unidade por nome ou matrícula" em relação à lista `Militares de outras unidades na escala` dá FOLLOWING.
  - `o resultado da busca aparece antes da lista`: buscar "SOUZA"; a lista `Resultado da busca` vem antes da lista dos já trazidos.
  - `a busca fica presa no alto`: o contêiner da busca tem a classe `sticky`.
- [ ] **Step 2: Rodar e ver falhar.** Run: o arquivo de teste com `vitest run`. Expected: FAIL.
- [ ] **Step 3: Implementar**
  - Em `MilitaresDeOutrasUnidades`, a ordem passa a ser: o `<header>`, depois `<BuscaParaTrazer …/>`, depois a espera, o erro e `<ListaDosExternos …/>`.
  - Em `BuscaParaTrazer`, separe o `form` do resultado:
    - o `form` fica num `div` com `sticky top-0 z-10 border-b border-linha bg-superficie px-4 py-3`;
    - o `ResultadoDaBusca` fica logo abaixo, fora do `sticky`, num `div` com `px-4 pb-3` e borda de baixo quando houver resultado.
- [ ] **Step 4: Rodar e ver passar.** Run: o arquivo de teste e `src/__testes__/militares*.test.tsx`. Expected: PASS.
- [ ] **Step 5: Documentação.** Uma linha em `docs/decisoes.md`, de 21/12/2026: "Militares › De outras unidades: a busca para trazer um militar fica no topo da lista, presa ao rolar (item 251)". "Onde está": `MilitaresDeOutrasUnidades.tsx`.
- [ ] **Step 6: Verificação e commit.** Run: `pnpm test && pnpm typecheck && pnpm build:vercel`. Commit: `6.290: Militares de outras unidades, a busca no topo da lista`.

Sem migração e sem API.
