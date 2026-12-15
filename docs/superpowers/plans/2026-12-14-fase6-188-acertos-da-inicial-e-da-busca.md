# 6.188 Acertos da tela inicial e da busca (itens 179, 180, 181 e 182) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task, and frontend-design:frontend-design for the screen tasks. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Quatro acertos pequenos da tela inicial, decididos pelo usuário no pool da VALIDAÇÃO (enviados em 14/12): as últimas pesquisas somem ao sair da conta; as do Laboratório ficam separadas das do real; o texto da busca no celular; a Gestão à vista sem o número das instruções fora do Laboratório.

**Architecture:** Só o site, mais um campo no contrato da Gestão à vista. Sem migração.

**Tech Stack:** React, Vitest + Testing Library, zod (`pacotes/contratos`).

**Spec:** itens 179 (decisão A), 180 (decisão B), 181 (decisão A) e 182 (decisão A) do pool da VALIDAÇÃO (as notas em `itens/<número>`; as imagens trazem nomes reais e **não** vão para o repositório).

## Global Constraints

- Sem migração. Nomes fictícios nos testes.
- Textos: no celular, `"Buscar militar, escala, sistema…"` (placeholder e nome acessível); no computador, o de hoje (`"Buscar militar, escala, documento ou sistema"`).
- "Celular" é a mesma quebra que a tela inicial já usa para o celular (procurar a classe ou o `useMediaQuery` da `BuscaDaInicial`/tela inicial; não criar outra).

## Review Focus

1. Sair pelo rodapé da tela inicial, pelo menu e pela faixa do Laboratório: os três caminhos apagam os atalhos da conta (os do real e os do Laboratório).
2. Duas contas no mesmo navegador: sair de uma não apaga os atalhos da outra.
3. Fechar a aba sem sair: os atalhos continuam.
4. Laboratório e real com a mesma conta: cada um com os seus 4 atalhos, sem misturar.
5. A Gestão à vista fora do Laboratório fica com três números, sem buraco, nos dois perfis (gestão e militar).

---

### Task 1: As últimas pesquisas (179 e 180)

**Files:**
- Modify: `apps/web/src/lib/ultimas-pesquisas.ts`
- Modify: `apps/web/src/componentes/useSair.ts` (e conferir `apps/web/src/laboratorio/Faixa.tsx:45`, que tem o próprio `sair`)
- Test: o teste de `ultimas-pesquisas` em `apps/web/src/__testes__/` (procurar por `guardarPesquisa`)

**Interfaces:**
- A chave passa a ser `busca-da-inicial:${contaId}` no real e `busca-da-inicial:lab:${contaId}` no Laboratório (`emLaboratorio()` de `@/laboratorio/modo`). Ninguém de fora precisa saber da chave: `lerUltimas` e `guardarPesquisa` continuam com a mesma assinatura.
- `esquecerPesquisas(contaId: string): void`: apaga as duas chaves da conta; nunca lança erro (sem armazenamento, não faz nada).
- Todo "Sair" chama `esquecerPesquisas` com a conta que sai, antes de limpar a sessão.

- [ ] **Step 1: Testes que falham:** no Laboratório, guardar não aparece no real e vice-versa (Review Focus 4); `esquecerPesquisas('a')` apaga as duas chaves de `a` e não toca nas de `b` (Review Focus 2); sair pelo `useSair` e pela faixa do Laboratório chama `esquecerPesquisas` (Review Focus 1); sem sair, nada some (Review Focus 3).
- [ ] **Step 2:** ver falhar; **Step 3:** implementar; **Step 4:** ver passar.
- [ ] **Step 5:** commit (`6.188: as últimas pesquisas somem ao sair e ficam separadas no Laboratório`).

### Task 2: O texto da busca no celular (181)

**Files:**
- Modify: `apps/web/src/componentes/inicio/BuscaDaInicial.tsx:234-241`
- Test: o teste da busca da inicial

- [ ] **Step 1: Teste que falha:** no celular, o campo tem o placeholder e o nome acessível `"Buscar militar, escala, sistema…"`; no computador, o de hoje.
- [ ] **Step 2:** ver falhar; **Step 3:** implementar; **Step 4:** ver passar.
- [ ] **Step 5:** commit (`6.188: o texto da busca no celular`).

### Task 3: A Gestão à vista sem o número das instruções fora do Laboratório (182)

**Files:**
- Modify: `pacotes/contratos/src/inicio.ts:16` (`NumeroDaVista` ganha `instrucao?: true`)
- Modify: `apps/api/src/inicio/gestao-a-vista.ts` (os números "leram a instrução" e "instruções para ler" saem com `instrucao: true`)
- Modify: `apps/web/src/componentes/inicio/GestaoAVista.tsx` (fora do Laboratório, não mostra os números com `instrucao`)
- Test: o teste da API da gestão à vista e o da tela

**Interfaces:** o número da instrução continua sendo calculado; só a tela o esconde, e ele volta sozinho quando as Instruções chegarem ao real (o mesmo `emLaboratorio()` que `lib/modulos.ts:158` e `:174` usam: quando aquele teste sair, este sai junto; deixar um comentário apontando um para o outro).

- [ ] **Step 1: Testes que falham:** a API marca `instrucao: true` nos dois números; a tela fora do Laboratório mostra três números nos dois perfis (Review Focus 5); no Laboratório, quatro.
- [ ] **Step 2:** ver falhar; **Step 3:** implementar; **Step 4:** ver passar.
- [ ] **Step 5:** commit (`6.188: a Gestão à vista sem o número das instruções fora do Laboratório`).

### Fim

- [ ] `pnpm test && pnpm typecheck && pnpm build:vercel` (um pacote por vez).
- [ ] Revisão do Opus medium; push e o resumo à PLANEJAMENTO.

**Roteiro da VALIDAÇÃO (6.188):**
1. Busque e escolha um resultado; clique em "Sair"; entre de novo: as últimas pesquisas sumiram. Busque de novo, feche a aba sem sair e abra: elas continuam.
2. No Laboratório, as últimas pesquisas são outras que as do real, com a mesma conta.
3. No celular, o campo diz "Buscar militar, escala, sistema…"; no computador, como antes.
4. Fora do Laboratório, a Gestão à vista tem três números (sem o das instruções); no Laboratório, quatro.
