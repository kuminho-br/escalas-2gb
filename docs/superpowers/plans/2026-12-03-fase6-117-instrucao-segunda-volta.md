# 6.117: Instrução do dia, segunda volta (no Laboratório) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fechar os itens 77 a 80 da Instrução do dia: registrar só no próprio dia (fora da gestão), o adjunto pré-marcado também por acúmulo, o "Registrar a instrução de hoje" no menu de quem está de serviço, e o painel com os 10 primeiros que ainda não leram.

**Architecture:** ajustes em `apps/api/src/instrucoes/aplicacao.ts`, `apps/api/src/instrucoes/rotas.ts`, `apps/web/src/lib/modulos.ts` e `apps/web/src/componentes/instrucoes/PainelDaSemana.tsx`. Sem migração. O módulo continua só no Laboratório.

**Tech Stack:** Hono, React, Vitest.

**Spec:** itens 77, 78, 79 e 80 do pool da VALIDAÇÃO (grupo R), decisões do usuário de 3/12/2026 em `docs/decisoes.md`; linha 6.117 do roadmap; a 6.88 (Instrução do dia).

## Global Constraints

- **77:** fora da gestão, a instrução só é registrada no próprio dia, até o fim dele (hora de Recife), como já vale para corrigir. Hoje dá para registrar dia futuro ou dia passado ainda sem registro. A recusa: "Fora da gestão, a instrução só é registrada no próprio dia." (`gravarAplicacao`; o `podeCorrigir` de `lerAplicacao` segue a mesma regra, para a tela desligar o envio). O gestor continua registrando qualquer dia.
- **78:** o adjunto pré-marcado (`adjuntoEscalado`) considera também quem cobre a função de adjunto por acúmulo (`alocacao_acumulo.funcao_id` = a função do adjunto, no dia, na unidade). Com os dois, vale o de hoje: o titular da vaga primeiro, depois o do acúmulo, cada grupo por antiguidade.
- **79:** "Registrar a instrução de hoje" aparece no menu para qualquer militar de serviço no dia na unidade da lotação (`deServicoNoDia`), além de quem tem o assunto Instrução. Hoje aparece só para quem tem o assunto `instrucao` (`modulos.ts`, linha ~150), e o substituto do adjunto precisa do endereço da página. A API passa a dizer isso em `/minhas-instrucoes` (`deServicoHoje: { unidadeId: string } | null`). O cartão aceso (`registrarHoje`) continua só para o adjunto escalado.
- **80:** no painel, "Ainda não leram" mostra os 10 primeiros e o botão "Ver todos ({N})", que abre a lista inteira (`PainelDaSemana.tsx`, linha ~86). Com 10 ou menos, sem o botão.

**Dados:** só dados fictícios.

## Review Focus

1. **Militar de serviço registrando amanhã:** recusa com a frase; o gestor registra amanhã normalmente. O teste fica na Task 1.
2. **Militar de serviço ontem registrando hoje o dia de ontem:** recusa (não é o próprio dia). O teste fica na Task 1.
3. **Adjunto por acúmulo e nenhum titular:** é ele o pré-marcado. O teste fica na Task 1.
4. **Militar de serviço noutra unidade que não a da lotação:** o item do menu não aparece (a regra é a unidade da lotação, como o cartão). O teste fica na Task 2.
5. **Exatamente 10 que não leram:** sem "Ver todos". O teste fica na Task 2.

---

### Task 1: As regras na API (77, 78, 79)

**Files:** Modify `apps/api/src/instrucoes/aplicacao.ts`, `apps/api/src/instrucoes/rotas.ts`, `pacotes/contratos/src/instrucoes.ts`. Test `apps/api/test/instrucao-do-dia.test.ts` (ou o arquivo da 6.88 que já existe).

- [ ] **Step 1:** Testes que falham para a Review Focus 1 a 3 e para o `deServicoHoje` de `/minhas-instrucoes`.
- [ ] **Step 2:** Rode e confira que falham.
- [ ] **Step 3:** Implemente.
- [ ] **Step 4:** Rode `pnpm --filter api test -- instrucao`. Expected: PASS.
- [ ] **Step 5:** Commit. `git commit -am "6.117: registro só no próprio dia, adjunto por acúmulo e quem está de serviço"`

### Task 2: O menu e o painel (79, 80)

**Files:** Modify `apps/web/src/lib/modulos.ts`, `apps/web/src/componentes/instrucoes/PainelDaSemana.tsx`. Test os testes web das instruções.

- [ ] **Step 1:** Testes que falham para a Review Focus 4 e 5, o item do menu para quem está de serviço, e o "Ver todos (N)".
- [ ] **Step 2:** Rode e confira que falham.
- [ ] **Step 3:** Implemente.
- [ ] **Step 4:** Rode `pnpm --filter web test -- instrucoes`. Expected: PASS.
- [ ] **Step 5:** Commit. `git commit -am "6.117: o registro no menu de quem está de serviço e o painel com Ver todos"`

### Task 3: Verificação e revisão

- [ ] **Step 1:** `pnpm test && pnpm typecheck && pnpm build:vercel`. Expected: saída 0.
- [ ] **Step 2:** No site local, no Laboratório: o substituto do adjunto acha o registro no menu e registra hoje; amanhã é recusado.
- [ ] **Step 3:** Revisão final no Opus medium; corrija os críticos e importantes, cada um com um teste.
- [ ] **Step 4:** Envie a branch `fase6-117-instrucao-segunda-volta` à PLANEJAMENTO, com o resumo.
