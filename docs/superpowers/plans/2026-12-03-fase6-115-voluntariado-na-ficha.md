# 6.115: a seção Voluntariado na ficha do militar — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A ficha do militar ganha a seção "Voluntariado", com a caixa "Voluntariado PJES" (que sai da Identificação), o número do processo, a caixa "Conferido" e o calendário do voluntariado do mês escolhido.

**Architecture:**
- **Depende da 6.105** (o atributo já se chama `voluntario_pjes`). Comece da `main` depois do merge dela.
- **Banco:** a migração `0079_voluntariado_na_ficha.sql` (use o próximo número livre) cria em `militar`: `voluntario_pjes_processo text`, `voluntario_pjes_conferido boolean not null default false`, `voluntario_pjes_conferido_por uuid references usuario`, `voluntario_pjes_conferido_em timestamptz`.
- **API:** a ficha lê e grava os campos novos (`apps/api/src/cadastros/militares.ts`); a gravação da caixa ou do processo desmarca o "Conferido" na mesma transação; uma rota marca e desmarca o "Conferido".
- **Site:** a seção nova `apps/web/src/componentes/militares/Voluntariado.tsx` na ficha completa (`FichaCompleta.tsx`), reaproveitando `CalendarioDoVoluntariado` só para leitura.

**Tech Stack:** Hono + Postgres (PGlite nos testes), React + TanStack Query, zod, Vitest.

**Spec:** item 133 do pool da VALIDAÇÃO (grupo Q), decisão do usuário de 3/12/2026 em `docs/decisoes.md` (vai direto à PLANEJAMENTO, sem CONCEPÇÃO); linha 6.115 do roadmap; o plano da 6.105 (Task 6 de `2026-12-03-fase6-103-104-sobras-e-competencia.md`).

## Global Constraints

**A seção (decisão de 3/12):**
- Na seção "Voluntariado", nesta ordem: a caixa "Voluntariado PJES" (a mesma marca de hoje, que sai da Identificação, `Identificacao.tsx`); "Número do processo" (texto livre, opcional, até 60 caracteres); a caixa "Conferido"; e o calendário do voluntariado do mês escolhido (com as setas de mês).
- Marca o "Conferido" quem tem o poder ou a competência de Pecúlio da unidade do militar, inclusive numa unidade acima (`podeNoAssunto(..., 'peculio', { militarId })`, que já sobe com a 6.104). Quem edita a caixa e o processo é quem edita hoje a marca (a SP).
- O militar pode ser escalado sem o "Conferido": é só um controle temporário de atualização dos voluntariados. A falta dele não põe aviso na escala.
- O calendário mostra só o voluntariado marcado no mês escolhido, sem os serviços tirados. Só lê.
- Mudar a caixa ou o número do processo desmarca o "Conferido" sozinho (e limpa quem e quando).
- Ao lado do "Conferido" marcado: "Conferido por {posto} {nome} em {dd/mm/aaaa}".

**Dados:** nada pessoal nos testes; matrículas no padrão de cada arquivo, nunca `990xxx-x`.

## Review Focus

1. **Mudar só o processo com o "Conferido" marcado:** desmarca. Gravar sem mudar nada: continua marcado. O teste fica na Task 1.
2. **Quem tem o Pecúlio na DNT1 (acima do 2º GB)** marca o "Conferido" de um militar da 1ª SB; o escalante da 1ª SB sem o Pecúlio recebe 403. O teste fica na Task 1.
3. **Militar sem o "Conferido"** continua elegível na escala (nenhum motivo novo na elegibilidade). O teste fica na Task 1.
4. **Mês sem voluntariado:** o calendário mostra o mês vazio com "Nenhum dia marcado neste mês.". O teste fica na Task 2.
5. **A importação do Pecúlio** com a coluna "VOLUNTÁRIO PJES" mudando o valor: desmarca o "Conferido" também. O teste fica na Task 1.

---

### Task 1: Os campos e a regra do "Conferido", na API

**Files:** Create `apps/api/banco/migracoes/0079_voluntariado_na_ficha.sql`. Modify `apps/api/src/cadastros/militares.ts`, `apps/api/src/importacao/peculio.ts`, `pacotes/contratos/src/militares.ts`. Test `apps/api/test/voluntariado-na-ficha.test.ts`.

**Interfaces:** Produces na ficha `voluntariado: { pjes: boolean; processo: string | null; conferido: boolean; conferidoPor: string | null; conferidoEm: string | null }`; `PATCH /militares/:id` aceita `voluntarioPjesProcesso`; `PUT /militares/:id/voluntariado/conferido` (`{ conferido: boolean }`); `GET /militares/:id/voluntariado?mes=` (os dias marcados no mês, só leitura).

- [ ] **Step 1:** Testes que falham para cada regra das Global Constraints e para a Review Focus 1, 2, 3 e 5.
- [ ] **Step 2:** Rode e confira que falham.
- [ ] **Step 3:** Implemente (migração idempotente, sem o prefixo do esquema).
- [ ] **Step 4:** Rode `pnpm --filter api test -- voluntariado militares importacao-peculio`. Expected: PASS.
- [ ] **Step 5:** Commit. `git commit -am "6.115: o processo e o Conferido do voluntariado PJES"`

### Task 2: A seção na ficha

**Files:** Create `apps/web/src/componentes/militares/Voluntariado.tsx`. Modify `FichaCompleta.tsx`, `Identificacao.tsx` (a caixa sai), `alteracoes.ts`. Test `apps/web/src/__testes__/ficha-voluntariado.test.tsx`.

- [ ] **Step 1:** Testes que falham: a seção com os quatro itens na ordem; a caixa não está mais na Identificação; o "Conferido" desligado para quem não pode, com a dica "Quem confere é quem cuida do Pecúlio."; a linha "Conferido por …"; o calendário do mês com as setas; o mês vazio.
- [ ] **Step 2:** Rode e confira que falham.
- [ ] **Step 3:** Implemente.
- [ ] **Step 4:** Rode `pnpm --filter web test -- ficha militares`. Expected: PASS.
- [ ] **Step 5:** Commit. `git commit -am "6.115: a seção Voluntariado na ficha"`

### Task 3: Verificação e revisão

- [ ] **Step 1:** `pnpm test && pnpm typecheck && pnpm build:vercel`. Expected: saída 0.
- [ ] **Step 2:** No site local, com dados fictícios, em 1440 e 390 px: marcar a caixa, pôr o processo, conferir, mudar o processo e ver o "Conferido" sair.
- [ ] **Step 3:** Revisão final no Opus medium; corrija os críticos e importantes, cada um com um teste.
- [ ] **Step 4:** Envie a branch `fase6-115-voluntariado-na-ficha` à PLANEJAMENTO, com o resumo. Não aplique a migração no banco real.
