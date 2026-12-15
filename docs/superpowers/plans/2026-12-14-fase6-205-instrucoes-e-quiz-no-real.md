# 6.205 Instruções e Quiz saem do Laboratório para o sistema real Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task, and frontend-design:frontend-design for the screen tasks. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** O cronograma de instruções e o quiz passam a existir no sistema real, com o efetivo real, e saem do Laboratório; o quiz ganha "Como funcionam os pontos" e quem montou o baralho não compete nele.

**Architecture:** As rotas das Instruções já estão no real (`rotas-do-sistema.ts`); as do quiz só no Laboratório (`laboratorio/rotas-lab.ts`, linha 52): passam ao real. No site, as cartas e os atalhos que hoje dependem de `emLaboratorio()` passam a valer no real e somem do Laboratório. As tabelas já existem nas duas estruturas: no real começam vazias. Sem migração. **Mescla depois da 6.204** (a foto obrigatória).

**Tech Stack:** Hono, React, Vitest.

**Spec:** `docs/ideias/instrucoes.md` (decisões 12 e 17) e `docs/ideias/quiz.md` (decisões 14 a 21), modelagem fechada com o usuário em 14/12 (CONCEPÇÃO). Os pontos e as regras do quiz da 6.118 foram confirmados pelo usuário.

## Global Constraints

- Sem migração. Nomes fictícios nos testes.
- O Laboratório continua existindo, sem as Instruções e o Quiz (decisão 12). O que foi gravado no espelho fica no espelho.
- Os textos dos pontos (decisão 15): o acerto vale de 500 a 1000 pela rapidez (`round(1000 × (1 − 0,5 × segundos / tempo da pergunta))`), erro e sem resposta valem 0, e a cada 3 acertos seguidos, +200. "Como funcionam os pontos" na sala do militar (abre por cima, sem tirar da sessão) e no texto de ajuda do módulo (decisão 16).
- Quem montou o baralho não responde na sessão dele; nas cópias, nem quem montou o original (`origem_baralho_id`, seguindo a cadeia) nem quem copiou; os dois podem conduzir (decisão 21). Mensagem ao tentar entrar como jogador: `"Quem montou este baralho não compete nele. Você pode conduzir a sessão."`
- Regras: só as das Instruções e do Quiz. Não mexer em `apps/api/src/instrucoes/aplicacao.ts`, na tela do registro nem na migração (a 6.204, com a DESENVOLVIMENTO).
- Memória apertada: os testes afetados; a suíte completa fica com a CI.

## Review Focus

1. No real: a carta "Instruções" aparece para quem tem militar ou a competência Instrução; o quiz abre; a Gestão à vista ganha de volta o número das instruções (o `emLaboratorio()` da 6.188 sai, com o comentário que aponta para `lib/modulos.ts`).
2. No Laboratório: nenhuma carta nem rota das Instruções e do Quiz (a rota do quiz no espelho responde 404).
3. O autor do baralho e o de uma cópia tentam entrar como jogadores: recusados com a frase; conduzem normalmente.
4. A cadeia de cópias: A monta, B copia de A, C copia de B; na sessão do baralho de C, A, B e C não competem.
5. "Como funcionam os pontos" na sala abre por cima e fecha sem tirar o militar da sessão.

---

### Task 1: As rotas no real e fora do Laboratório

**Files:**
- Modify: `apps/api/src/rotas-do-sistema.ts` (monta `rotasQuiz`), `apps/api/src/laboratorio/rotas-lab.ts` (tira o quiz; as Instruções saem do espelho), `apps/api/src/quiz/rotas.ts` (o comentário do topo)
- Modify: as varreduras de rota e de isolamento (`laboratorio-isolamento`, `so-consulta`, `travas-nas-rotas`) para conhecerem as rotas novas no real
- Test: os testes do quiz (passam a rodar no real), `laboratorio-isolamento.test.ts`

- [ ] **Step 1: Testes que falham:** Review Focus 2; o quiz no real responde.
- [ ] **Step 2:** ver falhar; **Step 3:** implementar; **Step 4:** ver passar.
- [ ] **Step 5:** commit (`6.205: as Instruções e o Quiz no real, fora do Laboratório`).

### Task 2: O autor não compete

**Files:**
- Modify: `apps/api/src/quiz/` (onde o militar entra na sessão como jogador)
- Test: os testes do quiz

- [ ] **Step 1: Testes que falham:** Review Focus 3 e 4.
- [ ] **Step 2:** ver falhar; **Step 3:** implementar; **Step 4:** ver passar.
- [ ] **Step 5:** commit (`6.205: quem montou o baralho não compete nele`).

### Task 3: O site: as cartas, a Gestão à vista e os pontos

**Files:**
- Modify: `apps/web/src/lib/modulos.ts` (linhas 156 e 172: sai o `emLaboratorio() &&`, e no Laboratório os dois somem), `apps/web/src/componentes/inicio/GestaoAVista.tsx:14` (sai o filtro), a sala do militar no quiz (o link "Como funcionam os pontos" e a folha por cima), o texto de ajuda do módulo
- Test: `modulos-por-assunto.test.tsx`, os testes da Gestão à vista e da sala do quiz

- [ ] **Step 1: Testes que falham:** Review Focus 1 e 5.
- [ ] **Step 2:** ver falhar; **Step 3:** implementar; **Step 4:** ver passar.
- [ ] **Step 5:** commit (`6.205: as cartas no real, a Gestão à vista com as instruções e os pontos explicados`).

### Fim

- [ ] Regras das Instruções e do Quiz; `docs/ideias/instrucoes.md` e `quiz.md` apontando para a 6.205.
- [ ] Typecheck, build:vercel e os testes afetados; a suíte completa fica com a CI.
- [ ] Revisão do Opus medium; push e o resumo à PLANEJAMENTO.

**Roteiro da VALIDAÇÃO (6.205):**
1. No real: a carta "Instruções" na tela inicial; o cronograma vazio; cadastre uma instrução da semana e registre a do dia (com foto, pela 6.204).
2. A Gestão à vista volta a ter o número das instruções.
3. Monte um baralho e abra uma sessão: você conduz, mas não entra como jogador ("Quem montou este baralho não compete nele.").
4. Na sala, "Como funcionam os pontos" explica os pontos e fecha sem sair da sessão.
5. No Laboratório: nem a carta das Instruções nem o quiz.
