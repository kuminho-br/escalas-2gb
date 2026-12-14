# 6.197 Acabamentos do acúmulo e da reserva nas funções padrão (menores da 6.192 e da 6.193) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Os menores que as revisões da 6.192 (o acúmulo e as vagas descobertas) e da 6.193 (a reserva) deixaram para depois.

**Architecture:** API (pré-escala e funções padrão) e a janela Funções padrão. Sem migração.

**Tech Stack:** Hono, React, Vitest.

**Spec:** os resumos da DESENVOLVIMENTO da 6.192 e da 6.193 (14/12), partes 6; as decisões do usuário de 14/12 em `docs/decisoes.md` (a reserva sai da própria vaga; gerar de novo move a reserva; com acúmulo, permuta e troca continuam recusadas).

## Global Constraints

- Sem migração. Nomes fictícios nos testes.
- Não mexer em `apps/api/src/escala/lote.ts`, `componentes/grade/lote/`, `lib/sensacao.ts` nem `documentos/` (a 6.196, com a DESENVOLVIMENTO 2).
- Memória apertada: só os testes afetados, o typecheck e o build; a suíte completa fica com a CI.

## Review Focus

1. "Faltam: 2 Combatente": vira "Faltam: Combatente (2)" (e "Combatente (ABT) (2)" com a guarnição).
2. "Podem cobrir" não lista quem já tem 3 acúmulos (não cabe mais um).
3. O acúmulo some da janela sem aviso quando a função sai da composição, vira a do adjunto ou a principal deixa de valer: a linha passa a dizer `"O acúmulo {Função}, {Guarnição} não vale mais e saiu ao salvar."` até salvar.
4. O titular afastado que fica na vaga (movido à mão, sem vaga, ou a vaga da reserva já cheia) ganha o aviso na prévia: `"Dias {dias}: {titular} está afastado e continua na escala; tire à mão."`
5. Afastamento apagado depois de a reserva cobrir: gerar de novo não traz o titular de volta sozinho, mas a prévia avisa: `"Dias {dias}: {reserva} cobre {titular}, que não está mais afastado; troque à mão se quiser."`

---

### Task 1: A janela (Review Focus 1, 2 e 3)

**Files:**
- Modify: `apps/web/src/lib/vagas-descobertas.ts`, `apps/web/src/componentes/escala-do-mes/FuncoesPadrao.tsx`
- Test: `vagas-descobertas.test.ts` e o teste da janela

- [ ] **Step 1: Testes que falham:** Review Focus 1, 2 e 3; a contagem do quadro dos acúmulos na prévia diz "acúmulos", e não "serviços".
- [ ] **Step 2:** ver falhar; **Step 3:** implementar; **Step 4:** ver passar.
- [ ] **Step 5:** commit (`6.197: os textos e as contas da janela Funções padrão`).

### Task 2: Os avisos da prévia (Review Focus 4 e 5)

**Files:**
- Modify: `apps/api/src/escala/pre-escala.ts`
- Test: `pre-escala-funcoes-padrao.test.ts`

**Interfaces:** os dois avisos novos na lista de avisos da prévia, com os dias juntados como os outros ("Dias 18 e 19"). O "afastado" segue o masculino de hoje (menor adiado de novo: o sexo não está no cadastro do militar).

- [ ] **Step 1: Testes que falham:** Review Focus 4 e 5.
- [ ] **Step 2:** ver falhar; **Step 3:** implementar; **Step 4:** ver passar.
- [ ] **Step 5:** commit (`6.197: os avisos do titular afastado que fica e do afastamento apagado`).

### Fim

- [ ] Typecheck, build:vercel e os testes afetados; a suíte completa fica com a CI.
- [ ] Revisão do Opus medium; push e o resumo à PLANEJAMENTO.

**Roteiro da VALIDAÇÃO (6.197):**
1. Funções padrão: numa equipe em que faltam dois Combatentes, o quadro diz "Faltam: Combatente (2)".
2. Quem já tem três acúmulos não aparece em "Podem cobrir".
3. Tire da composição a função de um acúmulo e abra a janela: a linha avisa que o acúmulo saiu.
4. Com um titular afastado que foi movido à mão, gere a pré-escala de novo: a prévia avisa para tirar à mão.
