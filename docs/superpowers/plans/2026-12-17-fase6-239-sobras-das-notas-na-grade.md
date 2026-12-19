# 6.239 — As sobras da 6.237 (as notas na Grade)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task (tela: ative também frontend-design:frontend-design). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** fechar os acertos menores que a revisão da 6.237 adiou: o texto para o leitor de tela, a bolinha nos achados da busca, o pedido dividido acima de 2000 ids e as lacunas de teste.

**Architecture:** só o site, sobre o que a 6.237 fez (`componentes/militares/MarcaDeNota.tsx`, `api/notas.ts`, `TabelaDaGrade.tsx`, `routes/_app/grade.tsx`). A rota `POST /api/notas/marcas` não muda.

**Tech Stack:** React + TanStack Query, Vitest.

**Spec:** a parte 6 (minors adiados) e o item 7c do resumo da 6.237, da DESENVOLVIMENTO 2 (17/12). A PLANEJAMENTO aceitou a recomendação do 7c (sim, a bolinha nos achados da busca). O 7a, o custo da rota com muitos militares com nota, **fica de fora**: só volta se a medição real pedir.

## Global Constraints

- Sem migração, sem mudança na API, sem RN.
- O nome acessível do botão da linha na Grade com nota: `…, nota aberta: <dica>`, no lugar de `…, com nota aberta`. A `<dica>` é a de `dicaDaNota`.
- O lote do pedido: até 2000 ids por pedido, o limite do contrato `PedidoDeMarcasDeNota`.

## Review Focus

- **Uma parte do pedido falha:** as marcas das outras partes aparecem; a que falhou fica sem bolinha, sem mensagem.
- **A busca muda a cada tecla:** sem pedido novo a cada tecla para os mesmos ids (a chave da consulta são os ids ordenados; os já pedidos vêm do cache).
- **Nome comprido na Grade:** a bolinha não empurra o nome para fora da coluna de largura fixa. O nome corta com reticências e a bolinha continua visível.

---

### Task 1: O pedido em partes e os achados da busca

**Files:**
- Modify: `apps/web/src/api/notas.ts` e o gancho `useMarcasDeNota` em `apps/web/src/componentes/militares/MarcaDeNota.tsx`
- Modify: `apps/web/src/routes/_app/grade.tsx` (os ids dos achados da busca entram)
- Test: `apps/web/src/__testes__/marca-de-nota.test.tsx`

**Interfaces:**
- Produces: `useMarcasDeNota(militarIds: string[]): MarcasDeNota`, com a mesma assinatura. Por dentro: ids sem repetição, ordenados e divididos em partes de 2000, uma consulta (`useQueries`) por parte; o resultado junta as partes que responderam.

- [ ] **Step 1: os testes que falham.**
  - `4500 ids viram 3 pedidos`: o mock recebe três corpos (2000, 2000 e 500) e as marcas das três partes aparecem.
  - `uma parte com erro`: a 2ª parte responde 500, e as marcas da 1ª e da 3ª aparecem.
  - `achado da busca`: com a busca da Grade mostrando um militar de fora do mês que tem nota, ele aparece com a bolinha.
  - `ids repetidos saem antes do pedido`: `[A, A, B]` → um corpo `{ militarIds: [A, B] }`. Este teste é o que faltou na 6.237: ele falha se tirar o dedupe.
- [ ] **Step 2: rodar e ver falhar.**
- [ ] **Step 3: implementar.**
- [ ] **Step 4: rodar e ver passar.**
- [ ] **Step 5: commit:** `6.239: as marcas de nota em partes de 2000 e nos achados da busca da Grade`.

### Task 2: O leitor de tela, a coluna estreita e os testes que faltaram

**Files:**
- Modify: `apps/web/src/componentes/grade/TabelaDaGrade.tsx` (o `aria-label` do botão da linha; o corte do nome com a bolinha)
- Test: `marca-de-nota.test.tsx` e os testes da Grade e do Em lote que já existem

- [ ] **Step 1: os testes que falham.**
  - `o botão da linha diz a nota`: com a marca `{abertas: 2, primeira: 'Entregar a CNH', prazo: null}`, o nome acessível termina em `, nota aberta: Entregar a CNH · +1 nota`.
  - `escrever nota invalida as marcas`: escrever uma nota na janela da Grade dispara um novo pedido de marcas. A 6.237 só provou isso ao encerrar.
  - `Em lote`: com o lote aberto, a linha do militar com nota mantém a bolinha.
  - `nome comprido`: um nome de guerra de 30 caracteres numa linha com bolinha deixa o `[data-marca-de-nota]` presente e o nome com a classe de corte (`truncate` ou `overflow-hidden` + `text-ellipsis`).
- [ ] **Step 2: rodar e ver falhar.**
- [ ] **Step 3: implementar.** A bolinha com `shrink-0` antes do texto; o texto do nome com `min-w-0` e o corte.
- [ ] **Step 4: rodar e ver passar.** Depois `pnpm test && pnpm typecheck && pnpm build:vercel` → verde.
- [ ] **Step 5: commit:** `6.239: o leitor de tela lê a nota na Grade; o nome comprido corta e a bolinha fica`.
