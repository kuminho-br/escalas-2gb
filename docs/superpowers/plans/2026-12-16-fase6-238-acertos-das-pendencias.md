# 6.238 — Três acertos pequenos de docs/pendencias.md

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** fechar três pendências que não dependem de decisão do usuário e saem de `docs/pendencias.md` quando a entrega for mesclada.

**Architecture:** três tarefas independentes, cada uma com o seu teste. Nenhuma muda quem é escalado, nenhuma tem migração.

**Tech Stack:** Hono + Postgres (PGlite), React + TanStack Query, Vitest.

**Spec:** `docs/pendencias.md` (os itens citados em cada tarefa). Ordem da PLANEJAMENTO de 16/12, dentro da autorização do usuário para ajustes pequenos sem decisão dele.

## Global Constraints

- Sem migração, sem RN nova, sem texto novo de tela, a não ser a mensagem que o contrato já tem.
- Se, ao conferir, a pendência **já não acontece** no código de hoje, não mude nada nessa tarefa: escreva o teste que prova que ela não acontece, faça o commit só do teste e diga isso no resumo.
- Não toque nos arquivos da 6.237 (DESENVOLVIMENTO 2): `apps/api/src/notas/*`, `pacotes/contratos/src/notas.ts`, `componentes/militares/NotasDoMilitar.tsx`, `componentes/militares/MarcaDeNota.tsx`, `componentes/grade/*`, `componentes/escala-do-mes/EscolherMilitar.tsx`, `routes/_app/grade.tsx`.

## Review Focus

- **E-mail pessoal vazio:** continua aceito (o campo é opcional); só o e-mail malformado recebe a mensagem do contrato.
- **Equipe com a busca em erro, mas a pessoa mudou outro campo:** os outros campos gravam; a equipe fica como estava.
- **Encerrar ou desativar com a sessão vencida:** continua 401, com uma conferência de sessão só.

---

### Task 1: A validação do navegador não fala antes da do contrato

Pendência: "em Minha ficha o e-mail pessoal é `type="email"` num formulário sem `noValidate`, e o do 'Novo militar' tem `required` do navegador: a validação do navegador fala antes da do contrato".

**Files:**
- Modify: o `<form>` de `apps/web/src/componentes/minha-ficha/Editores.tsx` (linha ~106, `FormDaSecao`) e o `<form>` do Novo militar (`grep -rn "nm-matricula" apps/web/src` acha o arquivo)
- Test: os testes de Minha ficha e do Novo militar em `apps/web/src/__testes__/`

- [ ] **Step 1: os testes que falham.** `Minha ficha: e-mail pessoal malformado mostra a mensagem do contrato`: digitar `fulano@` e salvar → aparece no campo a mensagem do contrato do e-mail pessoal (a de `pacotes/contratos`), e o formulário tem `noValidate`. `Novo militar: campos vazios mostram as mensagens do contrato`: salvar vazio → as mensagens de matrícula, posto e nome completo do contrato aparecem nos campos.
- [ ] **Step 2: rodar e ver falhar.**
- [ ] **Step 3: implementar.** `noValidate` nos dois `<form>`; os `required` e o `type="email"` ficam (o teclado do celular e o leitor de tela usam), e a conferência passa a ser só a do contrato.
- [ ] **Step 4: rodar e ver passar.**
- [ ] **Step 5: commit:** `6.238: a validação do contrato fala no lugar da do navegador (Minha ficha e Novo militar)`.

### Task 2: A busca das equipes em erro não tira a equipe do militar

Pendência: "em 'Alterar situação', com a busca das equipes em erro, salvar ainda tira a equipe do militar (manda `equipeId: null`)". A edição da equipe hoje fica na ficha do militar: ache o editor com `grep -rn "equipeId" apps/web/src/componentes --include=*.tsx`.

**Files:**
- Modify: o editor da equipe na ficha (o que monta `equipeId` no envio)
- Test: o teste desse editor em `apps/web/src/__testes__/`

- [ ] **Step 1: o teste que falha.** `busca das equipes em erro: salvar não manda equipeId`: com a lista de equipes respondendo 500 e o militar na equipe "Alfa", mudar outro campo e salvar → o corpo enviado **não tem** a chave `equipeId` (e não `equipeId: null`).
- [ ] **Step 2: rodar e ver falhar** (ou passar: aí vale a regra das Global Constraints).
- [ ] **Step 3: implementar.** Enquanto a lista de equipes não carregou (erro ou espera), o campo equipe fica fora das mudanças enviadas.
- [ ] **Step 4: rodar e ver passar.**
- [ ] **Step 5: commit:** `6.238: a busca das equipes em erro não tira a equipe do militar`.

### Task 3: Uma conferência de sessão só em encerrar e desativar

Pendência: "a sessão é conferida duas vezes nas rotas de acesso (o GET do acesso e o dar nível já conferem uma vez só, com teste: item 9 de `acabamento-acesso.test.ts`; faltam encerrar e desativar)".

**Files:**
- Modify: `apps/api/src/usuarios/rotas.ts` (`POST /papeis/:id/encerrar`, ~linha 399; `POST /militares/:id/desativar-acesso`, ~linha 297)
- Test: `apps/api/test/acabamento-acesso.test.ts` (o item 9 é o modelo)

- [ ] **Step 1: os testes que falham.** Pelo mesmo medidor do item 9: encerrar um papel e desativar um acesso conferem a sessão uma vez só cada.
- [ ] **Step 2: rodar e ver falhar.**
- [ ] **Step 3: implementar** como o GET do acesso e o dar nível já fazem.
- [ ] **Step 4: rodar e ver passar.** Em seguida, `pnpm test && pnpm typecheck && pnpm build:vercel` → verde.
- [ ] **Step 5: commit:** `6.238: encerrar e desativar conferem a sessão uma vez só`.

### Task 4: As pendências saem da lista

- [ ] Em `docs/pendencias.md`, tirar as três linhas que esta entrega fechou. Não tirar a pendência que se mostrou já resolvida sem teste.
- [ ] Commit: `6.238: as três pendências fechadas saem da lista`.
