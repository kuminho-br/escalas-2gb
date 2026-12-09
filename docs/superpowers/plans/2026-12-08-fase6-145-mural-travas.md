# 6.145: o mural de permutas, ajustes da DOMÍNIO — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Duas travas no banco para o mural de permutas da 6.140.2, e a lista "Minhas respostas" sem as respostas que perderam o efeito. É a conferência da DOMÍNIO sobre a migração 0087, aprovada pelo usuário em 08/12.

**Architecture:**
- Uma migração nova: a próxima livre, hoje `0088_mural_travas.sql`.
- Uma mudança de leitura em `apps/api/src/permutas/mural.ts` (`minhasRespostas`).
- Sem mudança no site.

**Tech Stack:** Postgres (PGlite nos testes), Hono, Vitest.

**Spec:** a mensagem da DOMÍNIO de 08/12, com as decisões do usuário; a RN-88 em `docs/negocio/regras/cotas-voluntariado-permutas.md`; a linha de 08/12 em `docs/decisoes.md`.
- **a)** Cada oferta tem no máximo uma resposta escolhida.
- **b)** A situação da oferta combina com o fechamento:
  - aberta: sem `fechada_em` e sem `permuta_id`;
  - fechada: com os dois;
  - retirada: com `fechada_em` e sem `permuta_id`.
- **c)** A oferta cujo serviço já não é de quem publicou (houve troca pela Grade) é lida como sem efeito e some do mural, como a vencida. O mesmo vale para a resposta cujo serviço já não é de quem respondeu.
- **d)** Se o gestor recusar a permuta que nasceu do mural, a oferta continua fechada, e o militar pode publicar outra.

## Global Constraints

- **A migração:**
  - roda numa transação só e é idempotente (`if not exists`, e `drop constraint if exists` antes do `add`);
  - não usa `public.`: vale para o banco real e para o espelho, como a 0087.
- **Antes do `check` (b),** um bloco `do $$ … $$` conta as linhas que o violariam. Se houver alguma, a migração para com `raise exception` dizendo quantas são e os ids (até 10). Assim, a migração diz qual linha viola.
  - A PLANEJAMENTO não consulta o banco real sem a autorização do usuário: a conferência fica a cargo da própria migração.
- **Antes do índice (a),** o mesmo cuidado: se alguma oferta tiver duas respostas escolhidas, a migração para e diz quais.
- **O que já está coberto e não muda:**
  - O mural (`ofertasDoMural`), "Minhas ofertas" e as respostas recebidas já leem só a oferta e a resposta cujo serviço continua com o dono (`mural.ts`, linhas 87, 111 e 132).
  - A recusa do gestor já não reabre a oferta (d): nenhum código da recusa mexe em `oferta_de_permuta`. Um teste fixa isso.

## Review Focus

1. **Oferta aberta com o serviço de quem publicou trocado pela Grade:** some de "Minhas respostas" de quem respondeu.
2. **A resposta cujo serviço de quem respondeu saiu dele:** some de "Minhas respostas" enquanto a oferta está aberta.
3. **A resposta de uma oferta fechada ou retirada:** continua na lista como hoje ("escolhida", "fechada com outro", "retirada"), mesmo que os serviços tenham mudado de dono. É a história do que aconteceu.
4. **Escolher a resposta duas vezes ao mesmo tempo:** a segunda falha no índice (a), e a rota responde com a frase de oferta já fechada, e não com erro 500.
5. **A migração aplicada duas vezes** não falha.

---

### Task 1: a migração das travas

**Files:**
- Create: `apps/api/banco/migracoes/0088_mural_travas.sql` (ou o próximo número livre)
- Test: `apps/api/test/mural-de-permutas.test.ts` (ou o arquivo de testes do mural que já existe: `ls apps/api/test | grep -i mural`)

- [ ] **Step 1: Write the failing tests:**
  - `'duas respostas escolhidas na mesma oferta: o banco recusa (resposta_a_oferta_uma_escolhida)'`;
  - `'oferta fechada sem permuta_id: o banco recusa (oferta_de_permuta_situacao_coerente)'`;
  - `'oferta aberta com fechada_em: o banco recusa'`;
  - `'retirada com fechada_em e sem permuta: o banco aceita'`.
- [ ] **Step 2: Run** `pnpm --filter api test mural`. Expected: FAIL.
- [ ] **Step 3: Write the migration.** O índice e o `check` são os da DOMÍNIO, nas palavras dela:

```sql
create unique index if not exists resposta_a_oferta_uma_escolhida on resposta_a_oferta (oferta_id) where escolhida;
alter table oferta_de_permuta add constraint oferta_de_permuta_situacao_coerente check (
  (situacao = 'aberta' and fechada_em is null and permuta_id is null)
  or (situacao = 'fechada' and fechada_em is not null and permuta_id is not null)
  or (situacao = 'retirada' and fechada_em is not null and permuta_id is null));
```

  Cada um vem precedido da conferência das linhas que o violariam (Global Constraints).

- [ ] **Step 4: Na escolha** (`escolher`, em `mural.ts`), capturar a violação do índice (código `23505`) e responder com `MSG_JA_FECHADA`.
- [ ] **Step 5: Run** `pnpm --filter api test mural`. Expected: PASS.
- [ ] **Step 6: Regerar o DER:** `node docs/ferramentas/der/gerar-der.mjs`.
- [ ] **Step 7: Commit** `6.145: as travas do mural no banco`.

### Task 2: "Minhas respostas" sem as que perderam o efeito

**Files:**
- Modify: `apps/api/src/permutas/mural.ts` (`minhasRespostas`)
- Test: o mesmo arquivo de testes do mural

- [ ] **Step 1: Write the failing tests:**
  - `'oferta aberta cujo serviço foi trocado pela Grade: some de Minhas respostas'`;
  - `'minha resposta cujo serviço saiu de mim: some enquanto a oferta está aberta'`;
  - `'oferta fechada continua na lista, mesmo com os serviços de outro dono'`;
  - `'a recusa do gestor deixa a oferta fechada, e quem publicou pode publicar outra oferta do mesmo serviço'` (d).
- [ ] **Step 2: Run.** Expected: FAIL nos dois primeiros (os outros podem já passar: ficam como guarda).
- [ ] **Step 3: Implement.** Na consulta, trazer `a.militar_id` do serviço da oferta (`dele`) e do serviço da resposta (`meu`). Para `o.situacao = 'aberta'`, ficam só as linhas em que o primeiro é `o.publicada_por` e o segundo é `r.militar_id`.
- [ ] **Step 4: Run** `pnpm --filter api test mural`. Expected: PASS.
- [ ] **Step 5: Commit** `6.145: Minhas respostas sem as que perderam o efeito`.

### Task 3: verificação

- [ ] Run `pnpm test && pnpm typecheck && pnpm build:vercel`. Expected: tudo verde.
- [ ] Enviar a branch `fase6-145-mural-travas` e o resumo à PLANEJAMENTO. A migração só roda depois do deploy do commit mesclado.
