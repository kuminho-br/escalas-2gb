# 6.294 — Acertos de tela (itens 254, 255 e 258) — plano

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task (com frontend-design:frontend-design nas telas). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** três acertos de tela pedidos pelo usuário em 22/12, a partir dos roteiros da 6.283, da 6.276 e da 6.279.

**Architecture:** só o site. Não muda a API, o contrato nem o banco. Cada item é uma tarefa com o seu teste.

**Tech Stack:** React, Tailwind, Vitest e Testing Library (jsdom).

**Spec:** Pool da validação, itens 254, 255 e 258 (decisões do usuário de 22/12/2026), resumidos pela VALIDAÇÃO em 22/12.

## Global Constraints

- A ficha ligada só muda no tema escuro. O tema Claro continua como está.
- O fio do rascunho continua tracejado e passa a ter 2 px. O tom contrasta com a cor do serviço: escuro sobre cor clara, claro sobre cor escura.
- A cor do serviço vem do cadastro. A DESIGN não a redesenha, e o bloco não muda.
- "Atualizar o mapa" passa a valer também no Remover em lote, com o mesmo texto e o mesmo comportamento do Escalar.
- Não tocar em `apps/api/src/escala/elegibilidade.ts`, `EscolherMilitar.tsx` nem nas telas da ficha, que são da 6.295.

## Review Focus

1. Ficha ligada no tema escuro: o texto escuro sobre o vinho claro precisa ter contraste de pelo menos 4,5:1. A ficha desligada não muda.
2. Fio sobre um serviço amarelo ou ciano no tema claro (cor clara): o fio tem de sair escuro. Sobre um serviço vinho ou azul-escuro, tem de sair claro.
3. A legenda "Em rascunho (ainda pode mudar)" usa a mesma cor de fio do bloco.
4. No Remover, "Atualizar o mapa" relê o mapa e não grava nada.
5. A ficha ligada sobre a foto dos Avisos, no tema escuro, continua legível.

---

### Task 1: a ficha ligada no tema escuro (item 254)

**Files:**
- Modify: `apps/web/src/estilo.css`, no bloco `:root[data-tema='escuro']`, junto da regra da `.cota-de-saldo`.
- Modify: `apps/web/src/componentes/inicio/CaixasDoMural.tsx`, se precisar de uma classe-gancho (por exemplo `ficha-do-mural`) na ficha.
- Test: `apps/web/src/__testes__/tela-inicial-clara.test.tsx` ou o teste de CSS que a 6.283 criou, no padrão de ler o CSS.

- [ ] **Passo 1. Teste.** Um teste de CSS verifica que, em `:root[data-tema='escuro']`, a ficha ligada (`[data-caixas-do-mural] button[aria-pressed='true']`) usa `background-color: var(--color-vinho-texto)` (o vinho claro do tema escuro, como a `.cota-de-saldo`) e `color: var(--color-fundo)` (o texto escuro). Ele também verifica que a regra não existe fora do tema escuro.
- [ ] **Passo 2.** Rode o teste e confira que ele falha.
- [ ] **Passo 3.** Escreva a regra no `estilo.css`. Use `!important` só se a classe `bg-vinho text-white` vencer pela especificidade. Na 6.283, a regra do tema Claro foi resolvida com `:not([aria-pressed])`: siga o mesmo caminho.
- [ ] **Passo 4.** Rode o teste e o `tela-inicial-clara`, e confira que passam.
- [ ] **Passo 5.** Commit: `6.294: a ficha ligada do mural em vinho claro no tema escuro`.

### Task 2: o fio do rascunho em contraste (item 255)

**Files:**
- Modify: `apps/web/src/lib/cores.ts`, que já tem `luminancia`, `corDoTexto` e `razaoDeContraste`.
- Modify: `apps/web/src/componentes/voluntariado/CalendarioDoVoluntariado.tsx`, nas linhas 422 (o fio) e 578 (a legenda).
- Test: `apps/web/src/__testes__/cores.test.ts(x)` (ou o arquivo de teste de `cores` que já existir) e `apps/web/src/__testes__/voluntariado-travas.test.tsx`.

**Interfaces:**
- Produces: `corDoFio(fundo: string): '#1C2430' | '#FFFFFF'`, a cor do fio que contrasta com a cor do serviço. É a mesma regra de `corDoTexto`, então pode ser apenas `corDoTexto` reexportado com um nome próprio.

- [ ] **Passo 1. Testes da função pura.**
  - `corDoFio('#FFE14D')` (amarelo) é `'#1C2430'`.
  - `corDoFio('#7DD3FC')` (ciano claro) é `'#1C2430'`.
  - `corDoFio('#8E1B1B')` (vinho) é `'#FFFFFF'`.
  - `corDoFio('#1E3A8A')` (azul-escuro) é `'#FFFFFF'`.
- [ ] **Passo 2. Teste da tela.** O fio `[data-rascunho]` tem `border-b-2 border-dashed` e `style.borderColor` igual a `corDoFio(estiloDaMarca(cor).backgroundColor)`. A legenda usa a mesma cor.
- [ ] **Passo 3.** Rode os testes e confira que falham.
- [ ] **Passo 4.** Nas duas linhas, troque `estiloDaMarca(...).backgroundColor` por `corDoFio(estiloDaMarca(...).backgroundColor)`. O fio já é `border-b-2`: confira que continua com 2 px.
- [ ] **Passo 5.** Rode os testes e confira que passam.
- [ ] **Passo 6.** Commit: `6.294: o fio do rascunho sempre em contraste com a cor do serviço`.

### Task 3: "Atualizar o mapa" também no Remover (item 258)

**Files:**
- Modify: `apps/web/src/componentes/grade/lote/FaixaDoLote.tsx`, por volta da linha 83, onde está a condição que mostra o botão só no Escalar.
- Modify: `apps/web/src/componentes/grade/lote/useLoteDaGrade.ts`, só se `lerOMapaDeNovo` não servir ao Remover.
- Test: `apps/web/src/__testes__/grade-lote.test.tsx`. O teste da linha 267 ("só aparece no Escalar") muda.

- [ ] **Passo 1. Teste.** No modo Remover, a faixa mostra "Atualizar o mapa". Clicar relê o mapa (uma leitura a mais de `/lote`) e não manda gravação nenhuma. Enquanto lê, o botão fica desligado com "Atualizando…". Troque a expectativa antiga de "só aparece no Escalar" por "aparece no Escalar e no Remover".
- [ ] **Passo 2.** Rode o teste e confira que falha.
- [ ] **Passo 3.** Tire do `FaixaDoLote` a condição do modo Escalar, se for só ela que esconde o botão. Se o Remover usar outro mapa, faça `atualizarOMapa` reler o mapa do modo atual.
- [ ] **Passo 4.** Rode `grade-lote` e `lote-da-grade` e confira que passam.
- [ ] **Passo 5.** Commit: `6.294: Atualizar o mapa também no Remover em lote`.

### Task 4: documentos e verificação

- [ ] **Docs.**
  - Uma linha em `docs/decisoes.md`, com 3 colunas e a data 22/12/2026: "Acertos de tela (itens 254, 255 e 258): a ficha ligada do mural em vinho claro com texto escuro no tema escuro; o fio do rascunho com 2 px e no tom que contrasta com a cor do serviço; Atualizar o mapa também no Remover em lote." Na coluna "Onde está", ponha este plano.
  - Uma linha no `docs/superpowers/plans/LEIAME.md`, no formato das outras, com "em produção (#)".
  - Copie este plano para `docs/superpowers/plans/`.
- [ ] **Verificação.** Rode `pnpm test`, `pnpm typecheck` e `pnpm build:vercel`. Não é preciso rodar o lote da API, porque nada nela muda.
- [ ] **Push** e resumo nas 8 partes, com o roteiro.

**Roteiro para a VALIDAÇÃO:**
1. Tema escuro: na tela inicial, a ficha ligada dos Avisos e das Publicações aparece em vinho claro, com texto escuro, também sobre a foto. No tema Claro, nada muda.
2. Voluntariado, com um serviço em rascunho de cor clara (amarelo) e outro de cor escura (vinho): o fio fica escuro sobre o primeiro e claro sobre o segundo, nos dois temas. A legenda mostra o fio do mesmo jeito.
3. Grade › Em lote › Remover: aparece "Atualizar o mapa". Ele relê o mapa e mostra o que outra pessoa lançou, sem gravar nada.
