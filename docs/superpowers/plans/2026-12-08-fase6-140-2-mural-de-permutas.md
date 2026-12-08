# 6.140.2: o mural de ofertas de permuta — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Segunda parte do item 157 (decidido pelo usuário em 08/12): o caminho 2B do botão "Permuta", o mural.
- O militar publica a oferta de um serviço, com o motivo.
- Ela chega a quem pode trocar, e quem topa responde com um serviço seu, sem motivo.
- Quem publicou escolhe entre as respostas. O aceite dele já está dado, e o pedido vai direto ao gestor.

**Architecture:** **com migração** (a próxima livre; hoje seria a `0087`; confira na main antes de criar).
- Duas tabelas novas:
  - **`oferta_de_permuta`:** `id`, `alocacao_id`, `motivo`, `publicada_por` (militar), `publicada_em`, `situacao` (`aberta`, `fechada`, `retirada`), `fechada_em` e `permuta_id`, preenchido ao fechar;
  - **`resposta_a_oferta`:** `id`, `oferta_id`, `militar_id`, `alocacao_id` (o serviço oferecido), `respondida_em` e `escolhida` (bool).
- **"Vencida" não é gravada:** a oferta aberta cujo dia já chegou é lida como vencida e some do mural.
- **Ao fechar o par** nasce a permuta de hoje (`registrar`), já com o aceite das duas partes, em `aguardando_aprovacao`. A tabela `permuta` não muda.
- **A API:** um módulo novo, `apps/api/src/permutas/mural.ts`, com as rotas em `rotas.ts`.
- **O site:**
  - o cartão "Publicar no mural" na janela "Permuta";
  - a seção "Mural" da aba Permutas;
  - as respostas na seção "Suas permutas e ofertas";
  - as ofertas na faixa, na contagem e no aviso da tela inicial.

**Tech Stack:** Hono + Postgres (PGlite nos testes), React, zod, Vitest.

**Spec:**
- **Item 157** do pool da VALIDAÇÃO e a modelagem aprovada em 08/12.
- **Mockup aprovado (quase gabarito):** `docs/telas/refatoracao/minha-escala/`, nas partes do mural.
- **A 6.140.1,** que precisa estar na main antes: a tela refeita, a janela e a conferência de tudo antes de listar.

**A estrutura das tabelas** é a da modelagem aprovada. A DOMÍNIO confere se ela cabe no modelo antes da execução. Se a DOMÍNIO ajustar, o ajuste entra neste plano antes de ele ir à DESENVOLVIMENTO.

## Global Constraints

**Publicar:**
- O motivo é obrigatório.
- Só um serviço de hoje em diante, de escala em Prévia ou Publicada, fora de outra permuta e sem outra oferta aberta.
- A oferta aparece na etiqueta do serviço como "Oferta no mural".
- A busca sem nenhum serviço que sirva oferece publicar mesmo assim.

**Quem vê a oferta no mural:** só quem tem pelo menos um serviço que passa na conferência completa com o serviço oferecido (as mesmas regras da 6.140.1). A oferta não aparece para quem a publicou.

**Responder:**
- Abre a mesma janela, com os serviços do militar que passam, e não pede motivo: vale o de quem publicou.
- O militar responde com um serviço por oferta.
- A resposta fica em "Suas permutas e ofertas" como "Resposta enviada".

**Escolher:**
- Quem publicou vê as respostas com o militar, o serviço e a vaga, e um "Escolher".
- "Escolher" pede a confirmação "Fechar a oferta com {patente} {nome}?".
- A confirmação confere de novo e cria a permuta, que vai direto ao gestor.
- As outras respostas recebem "A oferta foi fechada com outro militar.".
- Na mesma transação, se a conferência falhar (alguém mudou a escala), nada é gravado, e a tela diz o motivo.

**Sumir:** a oferta some do mural quando:
- o dia do serviço chega (lida como vencida);
- quem publicou a retira (`retirada`);
- o par fecha (`fechada`).

Uma resposta cujo serviço deixou de passar na conferência some da lista de quem publicou.

**A sua oferta sem resposta** diz a quantos militares ela chegou e quando ela some.

**A faixa e a tela inicial** passam a contar também as ofertas do mural que o militar pode atender ("1 permuta espera o seu aceite · 2 ofertas no mural").

**Dados:** nada pessoal nos testes; nomes fictícios; nunca matrícula `990xxx-x`. Nada no banco real.

## Review Focus

1. **Duas pessoas escolhem ao mesmo tempo, ou o militar responde enquanto a oferta fecha:** só um par fecha, e o outro recebe a recusa com a frase certa, sem erro de banco. O teste fica na Task 1.
2. **A oferta de um serviço de hoje às 20h, lida às 21h do mesmo dia:** continua aberta, porque some quando o dia chega, e o dia de hoje já chegou. Decida pela regra "de hoje em diante" da 6.140.1 e teste os dois lados da virada do dia. O teste fica na Task 1.
3. **Quem publicou tenta responder à própria oferta, ou um militar responde duas vezes:** a API recusa. O teste fica na Task 1.
4. **A permuta criada ao fechar** aparece para o gestor como qualquer pedido, com o motivo de quem publicou e "Aguardando o gestor". O teste fica na Task 1.
5. **Retirar a oferta com respostas:** as respostas passam a "A oferta foi retirada.". O teste fica na Task 2.

---

### Task 1: O banco e a API do mural

**Files:**
- Create: `apps/api/banco/migracoes/00NN_mural_de_permutas.sql`, `apps/api/src/permutas/mural.ts`
- Modify: `apps/api/src/permutas/rotas.ts`, o contrato das permutas, `docs/ferramentas/der/blocos.json` (as duas tabelas no bloco "montagem")
- Test: `apps/api/test/permutas-mural.test.ts` e o teste da migração

**Interfaces:**
- Produces:
  - `publicar(tx, alocacaoId, motivo, militarId)`;
  - `muralDoMilitar(c, militarId, hoje)`;
  - `responder(tx, ofertaId, alocacaoId, militarId, hoje)`;
  - `escolher(tx, ofertaId, respostaId, militarId, hoje): Promise<Permuta>`;
  - `retirar(tx, ofertaId, militarId)`;
  - `minhasOfertas(c, militarId, mes)`.

- [ ] **Step 1: Os testes que falham.**
  - `publicar exige motivo e serviço de hoje em diante`;
  - `o mural mostra a oferta só a quem tem serviço que passa`;
  - `responder não pede motivo`;
  - `escolher cria a permuta em aguardando_aprovacao com o aceite dado`;
  - `as outras respostas ficam "fechada com outro militar"`;
  - Review Focus 1 a 4.
- [ ] **Step 2:** Rode `npx vitest run test/permutas-mural.test.ts` em `apps/api`. Esperado: FALHA.
- [ ] **Step 3: Implemente.** Trave a oferta (`for update`) ao escolher e ao responder.
- [ ] **Step 4:** Rode e rode `pnpm --filter api test`. Esperado: PASSA.
- [ ] **Step 5: Commit.** `6.140.2: o mural de ofertas na API`.

### Task 2: O mural na tela

**Files:**
- Modify: os componentes de `componentes/minha-escala/` (a janela, a aba Permutas, a faixa) e o aviso da tela inicial
- Test: `apps/web/src/__testes__/minha-escala-mural.test.tsx`

- [ ] **Step 1: Os testes que falham.**
  - `publicar no mural fecha a janela no selo "Oferta publicada"`;
  - `a seção Mural lista as ofertas com "Oferecer um serviço meu"`;
  - `responder abre a janela sem motivo`;
  - `"Escolher" pede "Fechar a oferta com …?"`;
  - `a sem resposta diz a quantos chegou e quando some`;
  - `a faixa conta as ofertas`;
  - Review Focus 5.
- [ ] **Step 2:** Rode. Esperado: FALHA.
- [ ] **Step 3: Implemente pelo mockup.**
- [ ] **Step 4:** Rode. Esperado: PASSA.
- [ ] **Step 5: Commit.** `6.140.2: o mural de ofertas na Minha escala`.

### Task 3: Fechamento

- [ ] **Step 1:** Rode `pnpm test && pnpm typecheck && pnpm build:vercel`. Esperado: tudo verde.
- [ ] **Step 2:** No site local com dados fictícios, em 1440 e 390 px, publique, responda com dois militares, escolha um e fotografe ao lado do mockup.
- [ ] **Step 3:** Revisão pelo Opus medium. Envie a branch e o resumo à PLANEJAMENTO, com o número da migração e os desvios do mockup.
