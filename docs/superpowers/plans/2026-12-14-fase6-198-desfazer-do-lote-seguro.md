# 6.198 O "Desfazer" do lote da Grade sem apagar o serviço de outro (menores da 6.196) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** O "Desfazer" do lote nunca apaga um serviço que outra pessoa pôs; o motivo certo no "escolher a cada clique"; os testes que faltam no movimento.

**Architecture:** O `POST /escalas/:id/alocacoes` passa a dizer na resposta se criou ou moveu; a tela registra no histórico o que de fato aconteceu, e o "Desfazer" do movido devolve ao turno, nunca apaga. Sem migração.

**Tech Stack:** Hono, zod, React, Vitest.

**Spec:** o resumo da DESENVOLVIMENTO 2 da 6.196 (14/12), menores 1 a 3. O menor 1 é risco de perder dado: vem primeiro.

## Global Constraints

- Sem migração. Nomes fictícios nos testes.
- Não mexer em `FuncoesPadrao.tsx`, `funcoes-padrao.ts`, `vagas-descobertas.ts` nem `pre-escala.ts` (a 6.197, com a DESENVOLVIMENTO).
- Memória apertada: só os testes afetados, o typecheck e o build; a suíte completa fica com a CI.

## Review Focus

1. Duas telas: o escalante A abre o lote (mapa sem ninguém no turno); B põe um militar no turno sem função; A clica na célula dele com "Vaga: Motorista, ABT". A API move; o histórico de A diz "Moveu …"; "Desfazer" devolve o militar ao turno sem função, e o serviço de B não some.
2. O "Desfazer" de uma escalada que de fato criou continua apagando a alocação nova (como hoje).
3. No "escolher a cada clique", quem está no turno sem guarnição e não cabe em vaga nenhuma vê o motivo de verdade ("{Função}, {Guarnição} já preenchido" ou "pede CNH {x}"), e não "Já está neste turno.".
4. O movimento com o militar afastado no dia ou com choque continua travado, com o motivo.

---

### Task 1: A resposta diz se moveu, e o "Desfazer" respeita isso

**Files:**
- Modify: `pacotes/contratos/src/escala-do-mes.ts` (a resposta da criação de alocação, `AlocacaoCriada`, ganha `movida: boolean`)
- Modify: `apps/api/src/escala/rotas.ts` (o `POST /escalas/:id/alocacoes` devolve `movida: true` quando o caminho da 6.40 moveu a alocação existente)
- Modify: `apps/web/src/api/escala-do-mes.ts` (`escalarNoLote` devolve o `movida`), `apps/web/src/componentes/grade/lote/useLoteDaGrade.ts` (o histórico guarda "Moveu" ou "Escalou" pelo que a API disse; o "Desfazer" do "Moveu" usa o voltar-ao-turno)
- Test: o teste das alocações na API e o do lote no site

- [ ] **Step 1: Testes que falham:** Review Focus 1 e 2.
- [ ] **Step 2:** ver falhar; **Step 3:** implementar; **Step 4:** ver passar.
- [ ] **Step 5:** commit (`6.198: o Desfazer do lote devolve o movido ao turno, sem apagar`).

### Task 2: O motivo no "escolher a cada clique" e os testes do movimento

**Files:**
- Modify: `apps/api/src/escala/lote.ts` (o motivo da célula de quem não cabe em vaga nenhuma)
- Test: o teste do mapa do lote

- [ ] **Step 1: Testes que falham:** Review Focus 3 e 4.
- [ ] **Step 2:** ver falhar; **Step 3:** implementar; **Step 4:** ver passar.
- [ ] **Step 5:** commit (`6.198: o motivo certo no escolher a cada clique e os testes do movimento`).

### Fim

- [ ] Typecheck, build:vercel e os testes afetados; a suíte completa fica com a CI.
- [ ] Revisão do Opus medium; push e o resumo à PLANEJAMENTO.

**Roteiro da VALIDAÇÃO (6.198):**
1. Em duas abas, como no Review Focus 1: o "Desfazer" devolve o militar ao turno sem função, e nada some.
2. No "escolher a cada clique", quem não cabe em vaga nenhuma mostra o motivo (vaga cheia ou CNH).
