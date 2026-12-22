# 6.288 — Quiz: só quem conduziu de fato fica impedido de competir — Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** a regra da 6.271 ("quem já conduziu uma sala do baralho, ou de uma cópia dele, não compete nele") passa a contar só a sala em que passou pelo menos uma pergunta. Quem só abriu e fechou a sala volta a poder competir.

**Architecture:** a sala ganha a marca de quando a primeira pergunta foi ao ar (`quiz_sessao.primeira_pergunta_em`). `conduziuOBaralho` passa a olhar só as salas com essa marca. A marca não pode vir de `cartao_atual_id` nem de `liberada_em`, porque os dois são apagados quando a sala encerra (`apps/api/src/quiz/sessao.ts:123`). Também não pode vir só de `quiz_resposta`, porque uma sala sem jogadores passa perguntas e não deixa resposta. Por isso a coluna é nova, com migração.

**Tech Stack:** Hono + Postgres (pglite nos testes), Vitest.

**Spec:** item 249 do Pool da validação (decisão do usuário de 21/12/2026), sobre a 6.271 (`docs/superpowers/plans/2026-12-18-fase6-271-quiz-quem-conduziu.md`, PR #792).

## Global Constraints

- Migração **0124**, idempotente (`add column if not exists`), sem prefixo de esquema. Não aplicar no banco real.
- A frase de recusa `MSG_CONDUTOR_NAO_COMPETE` e o texto da ajuda do Quiz **não mudam** (decisão do usuário: "a frase de recusa e a ajuda do Quiz continuam as mesmas").
- Continua valendo para a família inteira de cópias (a consulta recursiva da 6.271).
- Nomes fictícios nos testes.

## Review Focus

1. **Quem conduz a sala atual, antes da primeira pergunta.** Hoje ele é barrado de entrar como jogador na própria sala porque `conduziuOBaralho` já o acha. Com a marca nova, a sala dele ainda não tem `primeira_pergunta_em`, e ele entraria. Isso **não pode** acontecer: o condutor da sala nunca joga nela.
2. **A sala aberta com a pergunta no ar agora.** A marca nasce na primeira ida a `pergunta_no_ar`, e não no encerramento: quem conduz a sala de agora já conta para as outras salas da família.
3. **O baralho apagado no meio da família** continua cortando a família, como na 6.271.
4. **As salas antigas.** O preenchimento da migração tem de contar como conduzida a sala encerrada que tem resposta, e a aberta que está com pergunta no ar ou em respostas, placar ou pódio.
5. **O quem montou** continua ouvindo a frase de quem montou, que é conferida primeiro.

---

### Task 1: a marca da primeira pergunta e a regra nova

**Files:**
- Create: `apps/api/banco/migracoes/0124_quiz_primeira_pergunta.sql`
- Modify: `apps/api/src/quiz/sessao.ts` (`avancar`, por volta da linha 134; `entrar`, por volta da linha 72)
- Modify: `apps/api/src/quiz/acervo.ts` (`conduziuOBaralho`, linha 139)
- Test: `apps/api/test/quiz-autor.test.ts` (o bloco da 6.271, a partir da linha 90) e `apps/api/test/migracao-0124.test.ts` (novo)

**Interfaces:**
- Consumes: `conduziuOBaralho(c, baralhoId, militarId): Promise<boolean>` e `MSG_CONDUTOR_NAO_COMPETE`, os dois da 6.271.
- Produces: `quiz_sessao.primeira_pergunta_em timestamptz null`.

- [ ] **Step 1: Escrever os testes que falham** (em `quiz-autor.test.ts`, no bloco da 6.271, com os auxiliares que ele já usa)
  - `quem só abriu uma sala do baralho e a fechou sem passar pergunta entra na sala seguinte como jogador`: abrir a sala com SD FABI conduzindo, encerrar sem avançar, abrir outra sala com outro condutor, `entrar` com FABI → 200.
  - `quem passou uma pergunta não entra na sala seguinte`: abrir, `avancar` até `pergunta_no_ar`, encerrar, abrir outra sala, `entrar` com o condutor anterior → 403 com `FRASE_DO_CONDUTOR`.
  - `o condutor da sala não entra nela como jogador, nem antes da primeira pergunta`: abrir a sala e, com o mesmo usuário, `entrar` → 403 com `FRASE_DO_CONDUTOR`.
  - `vale para as cópias`: FABI passou uma pergunta numa sala da cópia B; `entrar` numa sala do original A → 403. Se FABI só abriu e fechou a sala de B → 200.
  - `a marca nasce na primeira pergunta e não muda nas seguintes`: depois de duas idas a `pergunta_no_ar`, `primeira_pergunta_em` é a hora da primeira.
- [ ] **Step 2: Rodar e ver falhar**
  Run: `pnpm --filter api exec vitest run test/quiz-autor.test.ts`
  Expected: FAIL nos novos (o primeiro dá 403 em vez de 200).
- [ ] **Step 3: A migração 0124**
  ```sql
  alter table quiz_sessao add column if not exists primeira_pergunta_em timestamptz;
  update quiz_sessao s set primeira_pergunta_em = coalesce(s.liberada_em, s.criada_em)
   where s.primeira_pergunta_em is null
     and (s.estado in ('pergunta_no_ar', 'respostas', 'placar', 'podio')
          or exists (select 1 from quiz_resposta r where r.sessao_id = s.id));
  ```
  A auditoria de `quiz_sessao` já existe (0075) e acompanha a coluna.
- [ ] **Step 4: Gravar a marca em `avancar`**
  No `para(...)` que leva a sala a `pergunta_no_ar`, o update ganha `primeira_pergunta_em = coalesce(primeira_pergunta_em, $agora)`.
- [ ] **Step 5: `conduziuOBaralho` só com a marca**
  Acrescente `and s.primeira_pergunta_em is not null` ao `where` da consulta. O resto da consulta recursiva não muda.
- [ ] **Step 6: O condutor da própria sala, em `entrar`**
  Antes da chamada a `conduziuOBaralho` e depois de `montouOBaralho`: se `s.conduz_usuario_id === usuarioId`, recusar com `MSG_CONDUTOR_NAO_COMPETE`, 403. A frase é a mesma, só muda a ordem das conferências.
- [ ] **Step 7: Teste da migração** (`migracao-0124.test.ts`, no padrão dos `migracao-*` vizinhos)
  - Montar o banco até a 0123 e criar três salas encerradas e uma aberta:
    - uma encerrada com `quiz_resposta`;
    - uma encerrada sem resposta;
    - uma encerrada sem jogador, com o estado final `encerrada`;
    - uma aberta com o estado `respostas`.
  - Aplicar a 0124.
  - A primeira e a aberta ganham a marca, e as outras duas ficam nulas.
  - Rodar a migração de novo não muda nada.
  - Nota: a sala sem jogador que passou pergunta antes da 0124 não ganha a marca, porque não há como saber. Fica como limite aceito; dali em diante, a marca nasce na hora.
- [ ] **Step 8: Rodar e ver passar**
  Run: `pnpm --filter api exec vitest run test/quiz-autor.test.ts test/migracao-0124.test.ts test/quiz-*.test.ts`
  Expected: PASS.
- [ ] **Step 9: Documentação**
  - Na RN-151, em `docs/negocio/regras/sistema-e-interface.md`, a frase de quem conduziu passa a dizer: "conduziu = passou pelo menos uma pergunta na sala (6.288); quem só abriu e fechou a sala sem começar continua podendo competir; quem conduz a sala nunca joga nela".
  - Em `docs/decisoes.md`, uma linha de 21/12/2026: "Quiz: fica impedido de competir só quem conduziu uma sala em que passou pelo menos uma pergunta (item 249); quem só abriu continua competindo", com "Onde está" apontando a RN-151.
  - A ajuda inicial (`textos-iniciais.ts:179`) não muda.
- [ ] **Step 10: Verificação e commit**
  Run: `pnpm test && pnpm typecheck && pnpm build:vercel`, mais os `apps/api/test/migracao-*` e `trafego-*`.
  Commit: `6.288: Quiz, só quem passou uma pergunta na sala fica impedido de competir (migração 0124)`.
