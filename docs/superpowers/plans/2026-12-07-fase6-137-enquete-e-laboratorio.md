# 6.137: a ordem dos candidatos da enquete e a faixa do Laboratório — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dois ajustes rápidos:
- **Item 151:** na votação da enquete dos destaques, os candidatos vêm em ordem de antiguidade, e não em ordem alfabética.
- **Item 31, opção A:** o Laboratório ganha o fundo lilás claro, com os cartões brancos. Na faixa, no lugar de "Testando como", entram dois seletores: o nível de acesso e o usuário.

**Architecture:** sem migração.
- **Item 151:** `apps/api/src/enquete/rotas.ts:178-180` (a rota `/enquetes/:id/candidatos`) troca o `porNome` pela ordem de antiguidade. O `pessoas` passa a trazer o que essa ordem precisa: a ordem da patente e o número de antiguidade.
- **Item 31:**
  - `apps/web/src/laboratorio/Faixa.tsx` e `EscolherPerfil.tsx`;
  - `apps/api/src/laboratorio/sessao.ts` (`listarPerfis`), para devolver a unidade de cada perfil;
  - o contrato de `PerfilEmUso`;
  - o CSS do modo, com a classe que o modo já põe na página.

**Tech Stack:** Hono + Postgres (PGlite nos testes), React, Vitest.

**Spec:**
- **Itens 151 e 31** do pool da VALIDAÇÃO, enviados em 07/12.
- **O plano da 6.59** (o Laboratório).
- **O plano da 6.122** (a enquete).

## Global Constraints

**151:** a ordem de antiguidade é a do sistema:
- a patente mais alta primeiro;
- na mesma patente, o número de antiguidade, e quem não tem número vai por último;
- por fim, o nome de guerra.

É a mesma ordem de `porAntiguidade` (`apps/api/src/escala/elegibilidade.ts:331`) e da lista dos externos (`cadastros/externos.ts:35`). Reaproveite a regra em vez de escrever outra. Na apuração, a ordem dos votos não muda.

**31, opção A (escolha do usuário):**
- **O fundo da página** fica lilás claro no Laboratório, com os cartões brancos. A faixa listrada de hoje fica.
- **Na faixa, dois seletores:**
  - **O nível de acesso:** os níveis que têm perfil de teste.
  - **O usuário:** os perfis de teste daquele nível, cada um com a sigla da unidade ("Auxiliar · 1ª SB").
  - Trocar o nível escolhe o primeiro usuário dele.
  - Trocar o usuário troca o perfil na hora, como faz hoje "Escolher perfil", com o mesmo cuidado com alteração pendente.
- **Mais usuários de teste:** a carga de teste do Laboratório pode ganhar mais perfis. A meta é que cada nível tenha ao menos dois usuários, em unidades diferentes.
  - Os perfis novos são fictícios e têm a marca `de_teste`.
  - Entram só na carga do espelho do Laboratório; nada é gravado no banco real.

**Decisões leves minhas:**
- **O lilás** vira um token do site. Tem contraste suficiente com o texto e com os cartões, nos dois temas. No tema escuro, é um lilás escuro, com o mesmo papel.
- **No celular (390 px),** os dois seletores ficam lado a lado numa segunda linha da faixa, sem rolar para o lado.

**Dados:** nada pessoal nos testes; nomes fictícios.

## Review Focus

1. **Dois candidatos da mesma patente, um sem número de antiguidade:** o que tem número vem antes. O teste fica na Task 1.
2. **Um candidato de patente mais alta com o nome no fim do alfabeto:** vem primeiro. O teste fica na Task 1.
3. **Trocar o usuário com alteração pendente:** a pessoa é avisada, e, se desistir, nada muda. O teste fica na Task 2.
4. **O nível com um usuário só:** o seletor de usuário mostra esse único, sem quebrar. O teste fica na Task 2.
5. **Fora do Laboratório:** nem o fundo lilás nem os seletores aparecem. O teste fica na Task 2.

---

### Task 1: A enquete em ordem de antiguidade

**Files:**
- Modify: `apps/api/src/enquete/rotas.ts` e a função `pessoas` (ache com `git grep -n "function pessoas" apps/api/src/enquete`)
- Test: o teste da rota dos candidatos que já existe (`git grep -ln "candidatos" apps/api/test`)

- [ ] **Step 1: Os testes que falham.** Review Focus 1 e 2.
- [ ] **Step 2:** Rode `pnpm --filter api test -- enquete`. Esperado: FALHA.
- [ ] **Step 3:** Implemente com a regra de antiguidade que já existe.
- [ ] **Step 4:** Rode. Esperado: PASSA.
- [ ] **Step 5: Commit.** `6.137: os candidatos da enquete em ordem de antiguidade`.

### Task 2: A faixa e o fundo do Laboratório

**Files:**
- Modify: `apps/web/src/laboratorio/Faixa.tsx`, `EscolherPerfil.tsx`, `apps/api/src/laboratorio/sessao.ts`, o contrato de `PerfilEmUso` e a carga de teste do espelho (ache com `git grep -n "de_teste" apps/api/src/laboratorio apps/api/src/carga`)
- Test: `apps/web/src/__testes__/laboratorio.test.tsx` e o teste da API do Laboratório

- [ ] **Step 1: Os testes que falham.**
  - `a faixa mostra o nível e o usuário, sem "Testando como"`;
  - `os usuários de um nível vêm com a sigla da unidade`;
  - `cada nível tem ao menos dois perfis de teste, todos com de_teste`;
  - Review Focus 3, 4 e 5.
- [ ] **Step 2:** Rode. Esperado: FALHA.
- [ ] **Step 3: Implemente.** Ative a skill de design front-end para o lilás e a faixa.
- [ ] **Step 4:** Rode e rode `pnpm --filter web test` e `pnpm --filter api test`. Esperado: PASSA.
- [ ] **Step 5: Commit.** `6.137: o Laboratório com o fundo lilás e a escolha do nível e do usuário`.

### Task 3: Fechamento

- [ ] **Step 1:** Rode `pnpm test && pnpm typecheck && pnpm build:vercel`. Esperado: tudo verde.
- [ ] **Step 2:** No site local com dados fictícios, em 1440 e 390 px, entre no Laboratório, troque o nível e o usuário e fotografe.
- [ ] **Step 3:** Revisão pelo Opus medium. Envie a branch e o resumo à PLANEJAMENTO. Diga se a carga do espelho mudou, porque o Laboratório precisa de "Recomeçar" para recebê-la.
