# 6.146: o "Desfazer tudo" do lote, o mês e a escala lembrados, e as plaquinhas do Remover — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Três retornos da VALIDAÇÃO decididos pelo usuário em 08/12, todos conferidos na `origin/main` no mesmo dia:
- **item 94 (opção A):** o "Desfazer tudo" do lote falha;
- **item 70 (opção B, com um acréscimo):** o mês e a escala lembrados;
- **item 97 (opção A):** as plaquinhas do Remover em lote.

**Architecture:** sem migração. Três tarefas independentes:
1. o lote da Grade (`useLoteDaGrade.ts`) e a rota que devolve a remoção (`apps/api/src/escala/alocacoes.ts`);
2. `apps/web/src/lib/mes-de-trabalho.ts` e a Escala do mês (`routes/_app/escala-do-mes.tsx`);
3. as plaquinhas (`useLoteDaGrade.ts`, perto da linha 300) e o bloco da Grade (`BlocoDaGrade`, em `pacotes/contratos/src/grade.ts`), que passa a trazer o nome da escala.

**Tech Stack:** Hono + Postgres (PGlite), React, Vitest.

**Spec:** as decisões do usuário de 08/12, trazidas pela VALIDAÇÃO:
- **Item 94:** escalar e depois remover a mesma célula, no mesmo lote. O "Desfazer tudo" vai do mais novo ao mais antigo:
  - primeiro devolve a remoção, que volta como alocação nova (com outro id);
  - depois, o desfazer da escalada procura o id antigo, não o acha e para com "A escala mudou desde então". O militar continua escalado.

  Opção A: corrigir.
- **Item 70, opção B:** ignorar o mês lembrado quando ele estiver a mais de 2 meses do atual.
  - **Acréscimo do usuário:** a Escala do mês passa a lembrar também a última escala aberta. Hoje ela só obedece ao "?escala=" e, sem ele, abre a do Pronto.
- **Item 97, opção A:**
  - com três ou mais serviços no dia, a última plaquinha diz "Todos" (hoje diz sempre "Os dois");
  - quando o nome do serviço se repete, a plaquinha mostra também o nome da escala. Hoje mostra só o serviço e o turno, e duas plaquinhas ficam iguais.

## Global Constraints

- **Leitura da VALIDAÇÃO para o item 70,** adotada como decisão leve da PLANEJAMENTO:
  - a escala é lembrada por unidade e só no navegador, como o mês;
  - o "?escala=" continua vencendo;
  - se a escala lembrada não existe, está inativa ou não vale no mês, abre a escala padrão de hoje;
  - o prazo de 2 meses vale para o mês, não para a escala;
  - "a mais de 2 meses" vale para trás e para a frente: com o mês atual 2026-12, valem 2026-10 a 2027-02.
- O mês lembrado fora do prazo é ignorado ao ler, e não apagado: escolher um mês grava por cima, como hoje.
- Nomes fictícios nos testes.

## Review Focus

1. **Escalar, remover, escalar de novo e remover de novo** a mesma célula: o "Desfazer tudo" deixa a célula como estava antes do lote.
2. **Remoção de serviço com acúmulo ou com vaga** (guarnição e função): a devolução traz de volta o mesmo serviço. O id novo é o que entra no item da escalada.
3. **Mês lembrado de 2026-09 com o mês atual 2026-12:** a Grade abre em 2026-12. Já o lembrado de 2026-10 vale.
4. **Escala lembrada de outra unidade** (trocou de unidade no seletor): não vale; abre a padrão da unidade nova.
5. **Duas plaquinhas com o mesmo serviço e a mesma escala** (o mesmo serviço em dois turnos): as plaquinhas já se distinguem pela letra do turno, então não ganham o nome da escala.

---

### Task 1: o "Desfazer tudo" com remoção no meio (item 94)

**Files:**
- Modify: `apps/api/src/escala/alocacoes.ts` (`devolverRemocao` devolve o id da alocação que voltou)
- Modify: a rota que chama `devolverRemocao` e o cliente `devolverRemocao` em `apps/web/src/api/escala-do-mes.ts` (devolvem `{ alocacaoId }`)
- Modify: `apps/web/src/componentes/grade/lote/lote.ts` (`ItemDoHistorico` ganha `alocacaoRemovida: string | null`, só no `removeu`)
- Modify: `apps/web/src/componentes/grade/lote/useLoteDaGrade.ts` (`desfazerUm`)
- Test: o teste da API de `devolverRemocao` (`grep -rln devolverRemocao apps/api/test`) e o teste do lote no site (`grep -rln "Desfazer tudo" apps/web/src/__testes__`)

- [ ] **Step 1: Write the failing tests:**
  - **API:** `'devolver a remoção responde com o id da alocação que voltou'`.
  - **Site:** `'escalar e remover a mesma célula: Desfazer tudo devolve a remoção e desfaz a escalada, e a célula fica vazia (item 94)'`. Com o mock da API, a devolução responde com um id novo, e a chamada de desfazer a escalada usa esse id.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
  - Ao registrar o item `removeu`, guardar o id da alocação removida.
  - Ao desfazer um `removeu` que deu certo, todo item `escalou` com `alocacaoId === alocacaoRemovida` passa a ter o id que voltou.
  - O mesmo vale para o "Desfazer" de um item só.
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** `6.146: o Desfazer tudo com remoção no meio (item 94)`.

### Task 2: o mês e a escala lembrados (item 70)

**Files:**
- Modify: `apps/web/src/lib/mes-de-trabalho.ts`
- Modify: `apps/web/src/routes/_app/escala-do-mes.tsx`
- Test: `apps/web/src/__testes__/mes-de-trabalho.test.ts` (criar, se não existir) e o teste da Escala do mês

**Interfaces:**
- `mesLembrado(hoje = mesAtual()): string | null` devolve null quando o mês está a mais de 2 meses de `hoje`.
- `escalaLembrada(unidadeId: string): string | null` e `lembrarEscala(unidadeId: string, escalaId: string): void`, com a chave `escala-de-trabalho:<unidadeId>` no `localStorage` e os mesmos `try/catch`.

- [ ] **Step 1: Write the failing tests:**
  - `'mês lembrado a 3 meses para trás ou para a frente é ignorado; a 2 meses vale'`;
  - `'a Escala do mês abre na última escala aberta nesta unidade'`;
  - `'?escala= vence a lembrada'`;
  - `'escala lembrada inativa, ou que não vale no mês, abre a padrão'`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
  - Em `escala-do-mes.tsx`, a ordem é: `busca.escala`, depois `escalaLembrada(eu.unidade.id)` (as duas só se estão em `daPreEscala`), depois `doOrdinario`, depois a primeira ativa.
  - Gravar com `lembrarEscala` sempre que a escala aberta mudar.
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** `6.146: o mês e a escala lembrados (item 70)`.

### Task 3: as plaquinhas do Remover em lote (item 97)

**Files:**
- Modify: `pacotes/contratos/src/grade.ts` (`BlocoDaGrade` ganha `escalaNome: string | null`, com o nome da escala do serviço; null no serviço sem escala)
- Modify: a montagem da Grade na API, que preenche o campo (`grep -rn "alocacaoId:" apps/api/src/grade`)
- Modify: `apps/web/src/componentes/grade/lote/useLoteDaGrade.ts` (as plaquinhas de `saida`)
- Test: o teste da Grade na API e o teste do lote no site

- [ ] **Step 1: Write the failing tests:**
  - `'três serviços no dia: a última plaquinha diz Todos; com dois, Os dois'`;
  - `'dois serviços com o mesmo nome, de escalas diferentes: as plaquinhas dizem "Pronto A · Escala X" e "Pronto A · Escala Y"'`. O separador é decisão leve da PLANEJAMENTO; usar " – " se o mockup do menu de vagas já usar travessão;
  - `'mesmo nome e mesmo turno na mesma escala não acontece; mesmo nome em turnos diferentes: sem o nome da escala'`;
  - na API: `'o bloco da Grade traz o nome da escala'`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
  - O nome da escala entra só quando dois blocos do menu têm o mesmo `${servico.nome} ${letra}`.
  - O texto da última plaquinha é `blocos.length >= 3 ? 'Todos' : 'Os dois'`.
  - Conferir se `MenuDeVagas.tsx` corta o texto longo: a plaquinha pode quebrar em duas linhas, mas não vazar.
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** `6.146: as plaquinhas do Remover em lote (item 97)`.

### Task 4: verificação

- [ ] Run `pnpm test && pnpm typecheck && pnpm build:vercel`. Expected: tudo verde.
- [ ] Enviar a branch `fase6-146-lote-e-mes-lembrado` e o resumo à PLANEJAMENTO.
