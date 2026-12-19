# 6.250 — A busca da Grade sem montar o mês inteiro (economia de tráfego, parte A)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** a rota `GET /api/unidades/:u/grade/:mes/busca` devolve o mesmo resultado de hoje sem montar a Grade do mês de todos a cada busca.

**Architecture:** só a API.
- Hoje, `buscarNaGrade` (`apps/api/src/grade/busca.ts`) acha os ids e chama `montarGradeDoMes(c, u, mes, { extras, maximoDeExtras: 200 })` só para tirar quem já está no mês e montar as linhas dos de fora.
- Passa a ser assim:
  1. saber quem já está na Grade do mês só pelos ids (os lotados, o alcance, os vínculos e quem tem serviço no mês), sem ler as alocações nem os afastamentos de ninguém;
  2. tirar esses dos achados e cortar em 20 na ordem de hoje;
  3. montar só as linhas desses 20.
- O caminho que monta as linhas é o mesmo da Grade, para o resultado ser igual.

**Tech Stack:** Hono + PGlite, Vitest.

**Spec:** o pedido da BACK-END de 17/12, aprovado pelo usuário, parte A. A medição do usuário de 16/12:
- 407 MB de egress no dia, para uma meta de cerca de 165 MB;
- a rota da busca: 81 chamadas e 21,7 MB lidos, com só 10 KB enviados (quase sempre vazia);
- a Grade: 326 chamadas e 87,4 MB.

## Global Constraints

- **O resultado é idêntico ao de hoje:** as mesmas linhas, na mesma ordem, com os mesmos campos. Ninguém repete (na Grade e nos achados ao mesmo tempo) e ninguém se perde.
- **A regra da 6.103 vale:** com um nome comum, nenhum de fora se perde na conta. O corte em 20 é feito depois de tirar quem está no mês.
- **"Quem está no mês"** é exatamente o conjunto de militares das linhas de `montarGradeDoMes(c, u, mes)` sem extras, com as mesmas opções que a rota da busca usa hoje. Não invente outra regra. Se o jeito mais seguro for dar a `montarGradeDoMes` uma opção que devolve só os ids, ou que monta só as linhas de uma lista de ids, faça assim, e o resto da função não muda.
- **O `CONFERIDOS = 200`** deixa de ser necessário se o corte vier depois de saber quem está no mês. Fica o `LIMITE = 20`.
- Sem migração, sem mudança de contrato, sem mudança de tela.
- **Não toque nos arquivos de tela da Grade nem em `apps/web/src/api/escala-do-mes.ts`.** A DESENVOLVIMENTO está na 6.249, nas telas da Grade e das listas, e a parte B (6.251) mexe no cache do site.

## Review Focus

- **Militar com dois períodos no mês, um deles fora da unidade:** está na Grade e não pode vir nos achados.
- **Externo (vínculo) e alcance da competência no mês:** contam como "na Grade".
- **Achado que só tem serviço no mês, sem lotação:** conta como "na Grade" se hoje conta.
- **Nome muito comum (300 achados, 290 na Grade):** vêm os 10 de fora, na ordem do nome.
- **O tráfego cai de verdade:** com 200 militares e o mês cheio de alocações, a busca lê menos de 10% das linhas que a Grade lê, pelo `noPedido`.

---

### Task 1: A conferência com a busca de hoje

**Files:**
- Test: `apps/api/test/busca-da-grade-sem-o-mes.test.ts`

- [ ] **Step 1:** copie a `buscarNaGrade` de hoje para dentro do teste como `buscarComoHoje`, para comparar.
- [ ] **Step 2:** os testes. Em cada cenário do Review Focus, `buscarNaGrade(...)` dá o mesmo que `buscarComoHoje(...)` (`toEqual`). Mais um teste de tráfego: `noPedido` da busca, linhas lidas abaixo de 10% das da Grade.
- [ ] **Step 3:** rode e veja passar os de igualdade, porque a função ainda é a mesma, e falhar o de tráfego.
- [ ] **Step 4:** commit `6.250: a busca da Grade conferida com a de hoje (o tráfego falha)`.

### Task 2: A busca leve

**Files:**
- Modify: `apps/api/src/grade/busca.ts` e, se precisar da opção, `apps/api/src/grade/grade.ts`

- [ ] **Step 1:** implementar.
- [ ] **Step 2:** rode o teste da tarefa 1 e todos os da Grade (`pnpm --filter api test grade busca trafego-grade`). Tudo verde, sem mudar expectativa antiga.
- [ ] **Step 3:** a linha em `docs/decisoes.md` (17/12, BACK-END com o aval do usuário: a busca sem montar o mês).
- [ ] **Step 4:** `pnpm test && pnpm typecheck && pnpm build:vercel` → verde. A suíte inteira da API pode não subir localmente; a CI roda.
- [ ] **Step 5:** commit `6.250: a busca da Grade monta só as linhas dos achados de fora`. No resumo, ponha a medida de antes e de depois (consultas, linhas, bytes) num cenário de 200 militares.
