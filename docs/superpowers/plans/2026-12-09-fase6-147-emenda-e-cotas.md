# 6.147: a frase e o parâmetro da emenda do PJES, o histórico dos dias da cota e as frases do desfazer — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Quatro retornos da VALIDAÇÃO decididos pelo usuário em 09/12: os itens 91, 90, 85 e 84 do pool.

**Architecture:**
- Uma migração nova (a próxima livre depois da 6.100): um gatilho que apaga os dias da cota antes da cota (item 85).
- O resto é API, com uma linha no site (`apps/web/src/lib/escala.ts`).
- Arquivos centrais:
  - `apps/api/src/escala/elegibilidade.ts` (`choqueDoTurno`), `escala/choque-do-lancamento.ts`, `escala/trocar.ts`, `escala/horarios.ts`, `grade/grade.ts` e `grade/dia.ts` (itens 91 e 90);
  - `apps/api/src/cadastros/cota-do-servico.ts`, com os que chamam `fraseDoDesfazerSemCota` (`escala/alocacoes.ts` e `efetivo/meta.ts`) (item 84).

**Tech Stack:** Hono + Postgres (PGlite), o motor `pacotes/dominio` (`detectarChoques`, sem mudança), Vitest.

**Spec:** as decisões do usuário de 09/12, trazidas pela VALIDAÇÃO:
- **Item 91:** quando o PJES emenda no Pronto ou no Saldo e a unidade não permite, a recusa diz "Choque de horário", mas os horários só encostam. Decisão: trocar a frase por algo como "O PJES termina na hora em que o Pronto começa, e a unidade não permite emendar". O texto final fica a critério da PLANEJAMENTO, em linguagem do escalante.
- **Item 90:** quando o PJES e o serviço seguinte são de meses ou de unidades com o parâmetro diferente, a Grade pode mostrar uma coisa e o lançamento fazer outra. Decisão, regra única: vale o parâmetro da unidade e do mês do serviço que já está lançado.
- **Item 85:** em Configurações › Cotas, apagar a cota apaga os dias dela, e o histórico desses dias fica sem a unidade. O usuário já decidiu que a unidade é necessária no histórico. Decisão: corrigir.
- **Item 84:** ao desfazer uma remoção que a cota não deixa, a frase diz "acabou" em todos os casos. Decisão: uma frase para cada caso, dizendo o que fazer.
- **A análise da 6.108** (roadmap): a emenda proibida vale de todo PJES para todo ordinário, menos o Expediente, pelo valor em vigor do parâmetro da unidade no mês. A regra do item 90 a completa, sem contradizer: ela só diz de qual serviço vem o parâmetro. Nada volta ao usuário.

## Global Constraints

- **As frases** (textos finais da PLANEJAMENTO):
  - **Emenda proibida, na recusa e na lista de quem ficou de fora:** "O PJES termina na hora em que o outro serviço começa, e a unidade não permite emendar". É uma frase fixa, porque ela também é a chave que agrupa e conta os motivos (`trocar.ts`, `lib/escala.ts`).
  - **No plural** (`lib/escala.ts`): "com o PJES emendado em outro serviço".
  - **Na Grade** (`grade/dia.ts`, com os nomes): "Emenda proibida: {PJES} termina quando {serviço} começa, e a unidade não permite emendar". A frase de hoje ganha o fim.
  - **Desfazer a remoção (item 84),** uma frase por motivo da cota:
    - sem cota: "Não dá para desfazer: não há cota de {serviço} em {mês}. Cadastre a cota na tela Cotas."
    - esgotada: "Não dá para desfazer: a cota de {serviço} em {mês} acabou. Aumente a cota na tela Cotas."
    - máximo do dia: "Não dá para desfazer: {serviço} já tem o máximo da cota em {dd/mm}. Aumente o máximo desse dia na tela Cotas."
    - reservada: "Não dá para desfazer: o que resta da cota de {serviço} está reservado para os dias com meta. Aumente a cota na tela Cotas."
- **De qual serviço vem o parâmetro (item 90):**
  - **Ao lançar (escalar, lote, trocar, permuta):** o parâmetro é lido na unidade e no mês de cada serviço já lançado com que a candidata emenda. O da candidata não conta.
  - **Na Grade e no painel do dia,** onde os dois serviços já estão lançados: vale o do serviço lançado primeiro. O primeiro é o de inserção mais antiga na `auditoria` (`acao` de inserção, por `registro_id`). Sem registro de um deles, vale o do PJES.
  - **Esta é uma decisão leve da PLANEJAMENTO,** a confirmar pelo usuário na validação: é o que faz a Grade mostrar o que o lançamento fez.
  - **Implementação:** `detectarChoques` continua recebendo a emenda sempre ligada (os nomes de PJES e de ordinário, sem o parâmetro). Depois, cada choque `emenda` é descartado quando o parâmetro em vigor do serviço que decide é "Sim". Use `parametroEmVigor(c, unidadeId, 'PERMITIR_PJES_ANTES_DO_PRONTO', mes)`, com cache por (unidade, mês) na mesma chamada.
- **O histórico da cota (item 85):**
  - **Causa:** a cota é apagada, e os dias saem em cascata depois dela. Quando o gatilho de auditoria de `cota_dia` roda, a cota já não existe para dar a unidade (`registrar_auditoria`, 0058).
  - **Correção no banco,** para valer por qualquer caminho: o gatilho `before delete` em `cota` apaga os `cota_dia` dela antes.
  - **A auditoria é imutável** (0006): as linhas antigas sem unidade ficam como estão, sem correção retroativa.
- Nomes fictícios nos testes.

## Review Focus

1. **PJES de 31/12 que emenda no Pronto de 01/01,** com o parâmetro "Sim" em dezembro e "Não" em janeiro: lançar o PJES com o Pronto já lançado é recusado (vale janeiro). Lançar o Pronto com o PJES já lançado é aceito (vale dezembro). A Grade mostra o mesmo que o lançamento fez.
2. **Militar escalado em duas unidades** com o parâmetro diferente: a mesma regra, pela unidade do serviço já lançado.
3. **Sobreposição de verdade** (os horários se cruzam) continua "Choque de horário". Se houver sobreposição e emenda ao mesmo tempo, vale "Choque de horário".
4. **Apagar um dia da cota sozinho** (sem apagar a cota) continua com a unidade no histórico, como hoje.
5. **Desfazer pelo Efetivo por dia** (`efetivo/meta.ts`) usa as mesmas quatro frases.

---

### Task 1: a frase da emenda (item 91)

**Files:**
- Modify: `apps/api/src/escala/elegibilidade.ts` (a constante `EMENDA_PROIBIDA`, exportada ao lado de `DE_EXPEDIENTE`), `escala/trocar.ts`, `grade/dia.ts` e `apps/web/src/lib/escala.ts`
- Test: os testes de elegibilidade, do lançamento e da Grade que já cobrem a emenda (`grep -rln "emenda\|Emenda proibida" apps/api/test apps/web/src/__testes__`)

- [ ] **Step 1: Write the failing tests:**
  - `'PJES que só encosta no Pronto, com a unidade sem permitir: o motivo é EMENDA_PROIBIDA, não Choque de horário (item 91)'`;
  - `'sobreposição e emenda juntas: Choque de horário'`;
  - `'a lista de fora conta a emenda à parte'`;
  - `'a Grade diz "Emenda proibida: ... e a unidade não permite emendar"'`.
- [ ] **Step 2: Run** `pnpm --filter api test elegibilidade choque grade`. Expected: FAIL.
- [ ] **Step 3: Implement.** Em `choqueDoTurno`, quando todos os choques da candidata são do tipo `emenda`, o motivo é `EMENDA_PROIBIDA`. O mesmo em `trocar.ts` (`paraFora`) e a frase no plural em `lib/escala.ts`.
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** `6.147: a frase da emenda do PJES (item 91)`.

### Task 2: o parâmetro pelo serviço já lançado (item 90)

**Files:**
- Modify: `apps/api/src/escala/horarios.ts`: a emenda sempre ligada, e uma função nova `emendaPermitida(c, aloc: { unidadeId: string; data: string }, cache: Map<string, boolean>): Promise<boolean>`.
- Modify: `escala/elegibilidade.ts` e `escala/choque-do-lancamento.ts` (lançar), `grade/grade.ts` e `grade/dia.ts` (os dois lançados).
- Test: um arquivo novo, `apps/api/test/emenda-pelo-servico-lancado.test.ts`.

- [ ] **Step 1: Write the failing tests:** os casos 1 e 2 do Review Focus, cada um nas duas ordens de lançamento, e a Grade conferida depois de cada lançamento.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement**, como em Global Constraints. A `alocacoesDaJanela` já traz a unidade e a data de cada serviço lançado; se não trouxer, acrescentar.
- [ ] **Step 4: Run** `pnpm --filter api test emenda elegibilidade grade lote`. Expected: PASS.
- [ ] **Step 5: Commit** `6.147: o parâmetro da emenda pelo serviço já lançado (item 90)`.

### Task 3: o histórico dos dias da cota (item 85)

**Files:**
- Create: `apps/api/banco/migracoes/00NN_cota_dia_antes_da_cota.sql`: a função `apagar_dias_da_cota()` e o gatilho `before delete on cota`, idempotentes e sem `public.`.
- Test: o teste de auditoria das cotas (`grep -rln "cota_dia" apps/api/test`).

- [ ] **Step 1: Write the failing test** `'apagar a cota grava os dias apagados no histórico com a unidade da cota (item 85)'`.
- [ ] **Step 2: Run.** Expected: FAIL (a unidade vem nula).
- [ ] **Step 3: Write the migration.** Regerar o DER.
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** `6.147: o histórico dos dias da cota com a unidade (item 85)`.

### Task 4: uma frase por motivo no desfazer (item 84)

**Files:**
- Modify: `apps/api/src/cadastros/cota-do-servico.ts`:
  - `RecusaDaCota` passa a levar o motivo (`'sem_cota' | 'esgotada' | 'maximo_do_dia' | 'reservada'`) e a data;
  - `fraseDoDesfazerSemCota` vira `fraseDoDesfazer(e: RecusaDaCota): string`, com as quatro frases de Global Constraints.
- Modify: quem lança a `RecusaDaCota` (achar com `grep -rn "new RecusaDaCota\|RecusaDaCota(" apps/api/src`), `escala/alocacoes.ts` e `efetivo/meta.ts`.
- Test: os testes de desfazer a remoção com cota.

- [ ] **Step 1: Write the failing tests:** um por motivo, para a frase exata, pela Grade e pelo Efetivo por dia.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** `6.147: uma frase por motivo ao desfazer com a cota (item 84)`.

### Task 5: verificação

- [ ] Run `pnpm test && pnpm typecheck && pnpm build:vercel`. Expected: tudo verde.
- [ ] Enviar a branch `fase6-147-emenda-e-cotas` e o resumo à PLANEJAMENTO. A migração só roda depois do deploy do commit mesclado.
