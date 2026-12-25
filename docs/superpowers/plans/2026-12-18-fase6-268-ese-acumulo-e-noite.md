# 6.268: o acúmulo e o turno da noite na exportação para o ESE

> **Substituído pelas [6.268.1](2026-12-25-fase6-268-1-ese-por-unidade.md) e [6.268.2](2026-12-25-fase6-268-2-ese-acumulo.md)** (decisões do usuário de 25/12/2026, item 267 da VALIDAÇÃO): o acúmulo vai ao ESE como combinação ou na exportação acumulada, não só na função principal. A parte da noite (texto da RN-173) entrou na 6.268.1.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (frontend-design:frontend-design para a linha da tela) to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** a conferência da exportação para o ESE deixa de contar o acúmulo como "fica de fora" e diz que ele "vai só na função principal". A RN-173 tira o "provisório" do turno da noite (vai no dia em que começa) e do acúmulo.

**Architecture:** a exportação já manda o militar que acumula na função da vaga dele (a principal) e não manda a função acumulada. Só muda o que a conferência diz e a regra escrita. O motivo `acumulo` sai de "fica de fora" e vira um número próprio, `soNaPrincipal`, na conferência. Sem migração, sem mudar as linhas nem o script.

**Tech Stack:** TypeScript, Hono, zod (contratos), React + Testing Library (site), Vitest.

**Spec:** item 237 do Pool da validação (decisão do usuário de 19/12/2026). Só a parte "agora". A parte "depois" (as funções combinadas do ESE, ex.: CHEFE / MOTORISTA) **não entra**: a PLANEJAMENTO a põe no roadmap como ideia que pede modelagem.

## Global Constraints

- Sem migração.
- Texto da tela, exato: `Vão só na função principal: N` (título), com a linha de apoio `O ESE recebe o militar na função da vaga dele; a função acumulada não vai.`
- O acúmulo deixa de somar em "Ficam de fora".
- Nomes fictícios nos testes.
- Antes do push: `pnpm test && pnpm typecheck && pnpm build:vercel`.

## Review Focus

- **Acúmulo cuja alocação principal fica de fora** (ex.: a guarnição sem lançamento): o militar não vai ao ESE de jeito nenhum. Ele conta só no motivo da principal, e **não** em "Vão só na função principal". Teste na Task 1.
- **Dois acúmulos na mesma alocação** (até 3 pela pré-escala): contam 2. É um por acúmulo, igual a hoje. Teste na Task 1.
- **Conferência sem acúmulo nenhum:** a linha "Vão só na função principal" não aparece. Teste na Task 2.
- **Histórico e script:** não mudam. O teste existente do script continua verde sem tocar nele.

---

### Task 1: a conferência conta o acúmulo à parte (contratos, domínio, API)

**Files:**
- Modify: `pacotes/contratos/src/ese.ts`
  - `MotivoDeForaDoEse` perde `'acumulo'`.
  - `TEXTO_DO_MOTIVO_DE_FORA` perde a chave.
  - `ConferenciaDoEse` ganha `soNaPrincipal: number`, com o comentário: "os acúmulos de quem vai ao ESE: o militar vai só na função da vaga (a principal)".
- Modify: `pacotes/dominio/src/ese.ts:7`: `MotivoDeFora` perde `'acumulo'`, que o domínio nunca emitia.
- Modify: `apps/api/src/ese/exportacao.ts`
  - `lerAlocacoesParaOEse`: `acumulos` continua `string[]` com os `alocacao_id`, um por acúmulo, repetido quando a alocação tem dois.
  - `calcularExportacao`: some a linha 145 (`foraPorMotivo.set('acumulo', …)`). Entra `soNaPrincipal = leitura.acumulos.filter((id) => idsQueVao.has(id)).length`, onde `idsQueVao` é o conjunto dos `alocacaoId` de `linhas` (as que vão ao ESE, antes da diferença).
  - Devolve `soNaPrincipal` junto.
  - `conferir` passa `soNaPrincipal`.
- Test: `apps/api/test/ese-exportacao.test.ts`

**Interfaces:**
- Produces: `ConferenciaDoEse.soNaPrincipal: number`, que a Task 2 lê.

- [ ] **Step 1: ajustar o teste existente e escrever os novos.** No teste das linhas 160–180:
  - o `expect(fora)` passa a ser `{ categoria: 1, turno: 1, sem_guarnicao: 1, guarnicao: 1, funcao: 1, so_no_editar: 1 }`;
  - entra `expect(c.soNaPrincipal).toBe(1)`.

  Testes novos:
  - `'o acúmulo de quem fica de fora não conta em "só na função principal"'`: um acúmulo na alocação da guarnição sem lançamento dá `soNaPrincipal` 0, e `guarnicao` continua 1 em `deFora`.
  - `'dois acúmulos na mesma alocação contam dois'`: dá `soNaPrincipal` 2.
- [ ] **Step 2:** rodar `pnpm --filter api exec vitest run test/ese-exportacao.test.ts`. Esperado: FAIL, porque `soNaPrincipal` não existe e `acumulo` ainda está em `deFora`.
- [ ] **Step 3:** implementar como descrito em Files.
- [ ] **Step 4:** rodar `pnpm --filter api exec vitest run test/ese-exportacao.test.ts test/ese-script.test.ts` e `pnpm --filter dominio test`. Esperado: PASS.
- [ ] **Step 5:** commit `6.268: o acúmulo vai só na função principal e sai de "fica de fora" na conferência do ESE`.

### Task 2: a tela diz "Vão só na função principal"

**Files:**
- Modify: `apps/web/src/componentes/escala-do-mes/ExportarParaOEse.tsx`, função `Conferencia` (~linha 117). Logo depois do bloco "Ficam de fora" (e antes de "Falta marcar") vai o bloco `{c.soNaPrincipal > 0 && …}`:
  - um `<p className="font-medium">` com `Vão só na função principal: {c.soNaPrincipal}`;
  - um `<p className="text-apagado">` com a linha de apoio dos Global Constraints.

  O estilo é o mesmo do bloco "Ficam de fora".
- Test: `apps/web/src/__testes__/ese-exportacao.test.tsx`. A fábrica `conferencia(...)` ganha `soNaPrincipal: 0` por padrão.

- [ ] **Step 1:** escrever o teste `'o acúmulo aparece como "Vão só na função principal", fora de "Ficam de fora"'`.
  - Com `conferencia({ soNaPrincipal: 3 })`, espera `getByText('Vão só na função principal: 3')` e a linha de apoio.
  - O total de "Ficam de fora" não muda: continua `'Ficam de fora: 14'` com os dados padrão.
  - Com `soNaPrincipal: 0`, `queryByText(/Vão só na função principal/)` é `null`.
- [ ] **Step 2:** rodar `pnpm --filter web exec vitest run src/__testes__/ese-exportacao.test.tsx`. Esperado: FAIL.
- [ ] **Step 3:** implementar.
- [ ] **Step 4:** rodar o mesmo comando. Esperado: PASS.
- [ ] **Step 5:** commit `6.268: a conferência mostra quantos vão só na função principal`.

### Task 3: a regra e a decisão

**Files:**
- Modify: `docs/negocio/regras/servicos-e-guarnicoes.md`, na RN-173:
  - Em "O que fica de fora", sai "e o acúmulo (provisório: …)". Entra uma frase própria: "**O acúmulo** vai só na função principal: o militar vai ao ESE na função da vaga dele, e a função acumulada não vai; a conferência conta à parte quantos vão assim."
  - "A data da escala no ESE é o dia em que o turno começa (provisório: …)" passa a ser: "A data da escala no ESE é o dia em que o turno começa, inclusive o da noite."
  - Coluna Situação: `Confirmada (18/12/2026; acúmulo e turno da noite em 19/12/2026); provisórios: o script, que depende da tela do ESE`.
  - Coluna "No sistema novo": `Sim (6.264.2; 6.268)`.
- Modify: `docs/telas/exportar-para-o-ese.md`, passo 3: a conferência também diz "quantos vão só na função principal (o acúmulo)".
- Modify: `docs/decisoes.md` (o arquivo corrente, no formato de 3 colunas). Linha nova:
  - Data: `19/12/2026`.
  - Decisão: `Na exportação para o ESE, o acúmulo vai só na função principal (o militar vai na função da vaga; a acumulada não vai), e a conferência o mostra como "Vão só na função principal", fora de "Ficam de fora". O turno da noite vai no dia em que começa (deixa de ser provisório). Para depois, com modelagem: as funções combinadas do ESE (ex.: CHEFE / MOTORISTA) e a equivalência de cada par acumulado.`
  - Onde está: `negocio/regras/servicos-e-guarnicoes.md (RN-173); telas/exportar-para-o-ese.md; apps/api/src/ese/exportacao.ts; apps/web/src/componentes/escala-do-mes/ExportarParaOEse.tsx`.

- [ ] **Step 1:** editar os três documentos.
- [ ] **Step 2:** rodar `pnpm test && pnpm typecheck && pnpm build:vercel`. Esperado: saída 0. Se `mapa-das-unidades` falhar só por carga, rode-o sozinho e registre.
- [ ] **Step 3:** commit `6.268: RN-173 sem os provisórios do acúmulo e do turno da noite`. Depois o push e o resumo nas 8 partes à PLANEJAMENTO.
