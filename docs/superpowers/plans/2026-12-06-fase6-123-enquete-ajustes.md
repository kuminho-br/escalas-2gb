# 6.123: a enquete dos destaques, três ajustes (excluir, os oficiais votam, sem "Enquete de teste") — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Três ajustes que o usuário decidiu em 6/12 na enquete da 6.122:
1. o administrador exclui uma enquete com tudo o que ela tem;
2. cada enquete pode deixar os oficiais (QOC e QOA) votarem;
3. o cadastro não oferece mais "Enquete de teste".

**Architecture:**
- **Banco:** migração `0082_enquete_ajustes.sql` (use o próximo número livre; a 0081 é da 6.116).
  - Cria a coluna `enquete.oficiais_votam boolean not null default false`.
  - Troca a função `enquete_voto_imutavel()`. Ela continua deixando sair o voto da enquete de teste e passa a deixar sair também o voto da enquete que está sendo excluída, marcada na transação por `set_config('escalas.excluir_enquete', <id>, true)`.
- **API** (`apps/api/src/enquete/`):
  - a rota `DELETE /enquetes/:id`;
  - em `quem.ts`, os votantes com os oficiais quando a opção está ligada, e o papel calculado de novo;
  - o acompanhamento só para o oficial que pode vê-lo.
- **Contratos** (`pacotes/contratos/src/enquete.ts`): `NovaEnquete` troca `deTeste` por `oficiaisVotam`, e `EnqueteNaLista` ganha `oficiaisVotam`.
- **Site:** em `CadastroDeEnquete.tsx`, o botão "Excluir" com a confirmação na própria lista e a caixa "Os oficiais (QOC e QOA) também votam". A caixa "Enquete de teste" sai.

**Tech Stack:** Hono + Postgres (PGlite nos testes), React + TanStack Query, zod, Vitest.

**Spec:**
- o envio da VALIDAÇÃO de 6/12 (três ajustes decididos pelo usuário; o item 142 do pool);
- a linha 6.123 do roadmap;
- `docs/ideias/enquete-destaques.md`, já atualizado com as decisões;
- o plano da 6.122 (`2026-12-05-fase6-122-enquete-dos-destaques.md`).

## Global Constraints

**Excluir (decisão do usuário: "a exclusão apaga tudo"):**
- Só o administrador exclui, a qualquer momento: antes, durante ou depois da votação. A enquete pode ser real ou de teste.
- A exclusão apaga numa transação só:
  - a enquete;
  - as categorias;
  - todos os votos, inclusive os confirmados de enquete real;
  - as marcas de visto.
- O voto continua imutável fora da exclusão. UPDATE em `enquete_voto` é sempre recusado. DELETE é recusado, a não ser que:
  - a enquete seja de teste (como hoje, para a limpeza da 6.58); ou
  - `current_setting('escalas.excluir_enquete', true)` seja o id da enquete do voto.
- Depois da exclusão, o militar que votou ou foi votado nela pode ser apagado: `temVotoDeVerdade` não acha mais o voto, sem mudar o código.
- **A confirmação** fica na própria linha da lista, porque o `confirm()` do navegador não é usado. O texto:
  - **Pergunta:** "Excluir a enquete "{título}"?"
  - **Com voto:** "Os votos de {N} militar(es) serão apagados." N é `votaram`, com o singular "militar" quando N é 1.
  - **Sem voto:** "Ninguém votou ainda."
  - **Aviso:** "Não dá para desfazer."
  - **Botões:** "Excluir" (o perigoso) e "Cancelar".
- A auditoria registra as linhas apagadas, como em qualquer DELETE; não desligue o gatilho.
- "Mudar prazo" continua como está.

**Os oficiais votam (opção por enquete):**
- A caixa do cadastro diz "Os oficiais (QOC e QOA) também votam" e vem desmarcada (decisão leve minha). A coluna nasce `false`, então as enquetes já cadastradas ficam como hoje.
- **Com a opção ligada:**
  - **Quem vota:** o QBMG e os QOC e QOA lotados hoje na árvore da enquete.
  - **Quem pode ser votado:** continua só o QBMG, pela jornada da categoria. O oficial nunca é candidato, então o `foraDaLista` dele é falso.
  - **Os números:** "N de M votaram", "Ainda não votaram", os grupos da participação e o "N de M" do cadastro contam os oficiais, porque todos saem de `votantes()`.
- **O papel do oficial** em `enqueteDaPessoa`, `minhaEnquete` e na carta:
  - é `'votante'` enquanto a opção está ligada, ele ainda não votou e a enquete não encerrou;
  - nos outros casos é `'oficial'`, como hoje.
  - Assim, antes de votar ele vê a carta do voto pendente, pegando fogo. Depois do voto, a carta passa a ser a do acompanhamento.
  - **Decisão leve minha:** encerrada a enquete, o oficial que não votou também acompanha, porque não há mais voto a esperar.
- **O acompanhamento** (`GET .../acompanhamento` e `POST .../visto`) recebe o oficial da árvore quando:
  - a opção está desligada;
  - ele já votou; ou
  - a enquete encerrou.
  - Fora desses casos, a resposta é 403 com "Vote primeiro para acompanhar a votação.". Quem não é oficial continua recebendo "Só os oficiais acompanham a votação.".
- **Com a opção desligada,** nada muda.

**Sem "Enquete de teste" (decisões leves minhas, a pedido do usuário):**
- A caixa sai do formulário. O contrato `NovaEnquete` deixa de ter `deTeste` (com `.strict()`, quem mandar o campo recebe 400). A rota grava sempre `de_teste = false`, pelo padrão da coluna.
- A coluna `enquete.de_teste` fica. Os filtros de `quem.ts` também ficam: a enquete de teste só enxerga militar de teste, e a real só os outros. Assim:
  - as enquetes de teste já criadas continuam fora da vista dos militares reais;
  - elas continuam com a etiqueta "De teste" na lista, até o usuário excluí-las;
  - a limpeza da 6.58 continua igual.
  - Sem essas enquetes, o militar de teste não vota em enquete nenhuma.

**Dados:** nada pessoal nos testes; matrículas no padrão de cada arquivo, nunca `990xxx-x`.

## Review Focus

1. **O voto de enquete real fora da exclusão continua imutável.** Um `delete from enquete_voto` direto, sem o `set_config`, ou com o `set_config` de outra enquete, dá a exceção "O voto não muda depois de confirmado.". O teste fica na Task 1.
2. **A marca da exclusão não vaza para outra transação.** O `set_config(..., true)` vale só para a transação. Logo depois da exclusão, um DELETE direto de voto de outra enquete real continua recusado. O teste fica na Task 1.
3. **O oficial com a opção ligada e já votado não vota de novo.** Ele recebe "Você já votou." (409), e o acompanhamento abre para ele. O teste fica na Task 2.
4. **O oficial com a opção ligada não é candidato:** ele não aparece em nenhuma categoria para ninguém. O teste fica na Task 2.
5. **Excluir a enquete aberta enquanto alguém vota:** o voto que chega depois recebe 404 "Enquete não encontrada.", e não erro 500. O teste fica na Task 1.

---

### Task 1: Excluir a enquete

**Files:**
- Create: `apps/api/banco/migracoes/0082_enquete_ajustes.sql` (a coluna da Task 2 entra aqui também)
- Modify: `apps/api/src/enquete/rotas.ts` (tire o comentário "não há rota de apagar")
- Test: `apps/api/test/enquete-excluir.test.ts`

**Interfaces:**
- Produces: `DELETE /api/enquetes/:id` → 204. A resposta é 403 `SO_ADMIN` para quem não é administrador e 404 `NAO_ACHADA` para o id que não existe ou não é UUID.

- [ ] **Step 1: Os testes que falham.**
  - `exclui a enquete real com votos confirmados`: depois do DELETE, a contagem de `enquete`, `enquete_categoria`, `enquete_voto` e `enquete_visto` daquela enquete é 0.
  - `depois da exclusão o militar que votou pode ser apagado`: um DELETE de `/api/militares/:id` que antes dava 409 agora passa.
  - `só o administrador exclui`: dá 403 para outro nível.
  - `a enquete que não existe dá 404`.
  - Review Focus 1: o DELETE direto no banco dá a exceção, sem `set_config` e com o `set_config` de outra enquete.
  - Review Focus 2: depois da exclusão de uma enquete, o voto de outra enquete real continua sem poder sair.
  - Review Focus 5: o voto depois da exclusão dá 404.
  - `a enquete de teste também é excluída`.
- [ ] **Step 2:** Rode `pnpm --filter api test -- enquete-excluir`. Esperado: FALHA.
- [ ] **Step 3: A migração.**
  - Crie a coluna `oficiais_votam` com `add column if not exists`.
  - Troque a função com `create or replace function enquete_voto_imutavel()`. O DELETE passa quando a enquete é de teste ou quando `old.enquete_id::text = current_setting('escalas.excluir_enquete', true)`. A mensagem de recusa continua a mesma.
  - A migração é idempotente e não usa o prefixo do esquema.
- [ ] **Step 4: A rota.** Use `comUsuario`, por causa da auditoria. Na transação, nesta ordem:
  1. `select set_config('escalas.excluir_enquete', $1, true)`;
  2. `delete from enquete_voto where enquete_id = $1`;
  3. `delete from enquete where id = $1`. As categorias e o visto saem em cascata.
- [ ] **Step 5:** Rode o teste. Esperado: PASSA.
- [ ] **Step 6: Commit.** `6.123: excluir a enquete com tudo`.

### Task 2: Os oficiais votam, e sem "Enquete de teste" na API

**Files:**
- Modify: `pacotes/contratos/src/enquete.ts`, `apps/api/src/enquete/quem.ts`, `apps/api/src/enquete/apuracao.ts` (`listaDoCadastro`), `apps/api/src/enquete/rotas.ts` (o POST de cadastro e `comoOficial`)
- Test: `apps/api/test/enquete-oficiais-votam.test.ts`. Ajuste os testes da 6.122 que mandam `deTeste`: o teste que precisa de uma enquete de teste a insere direto no banco.

**Interfaces:**
- Produces:
  - `LinhaDaEnquete.oficiaisVotam: boolean`;
  - `NovaEnquete = { titulo, unidadeId, abreEm, fechaEm, oficiaisVotam: boolean, categorias }`;
  - `EnqueteNaLista.oficiaisVotam: boolean`;
  - `votantes()` com os oficiais quando a opção está ligada (os quadros vêm da enquete).
- `candidatos()` continua só com o QBMG.

- [ ] **Step 1: Os testes que falham.**
  - `com a opção ligada, o oficial vota`: GET `/enquetes/minha` dá `papel: 'votante'`, os candidatos vêm sem nenhum oficial, e o POST do voto dá 201. Depois do voto, `papel` é `'oficial'` e `meuVoto` vem preenchido.
  - `antes de votar, o acompanhamento recusa`: 403 "Vote primeiro para acompanhar a votação.". Depois do voto, dá 200.
  - `a participação conta os oficiais`: o `total` sobe com os oficiais lotados, e `faltam` traz o oficial que não votou.
  - `encerrada, o oficial que não votou acompanha`: o papel é `'oficial'` e o acompanhamento dá 200.
  - `com a opção desligada, nada muda`: o oficial é `'oficial'`, o POST do voto dá 403 `DE_OUTRA`, e o acompanhamento dá 200.
  - Review Focus 3 e 4.
  - `o cadastro grava oficiaisVotam e recusa deTeste`: o campo antigo dá 400, e a lista traz `oficiaisVotam`.
- [ ] **Step 2:** Rode `pnpm --filter api test -- enquete`. Esperado: FALHA nos novos.
- [ ] **Step 3: Implemente.**
  - **Em `quem.ts`:**
    - `COLUNAS` e `daBruta` ganham `oficiais_votam`;
    - `votantes` usa `QBMG` ou `QBMG, OFICIAIS` conforme a enquete;
    - `enqueteDaPessoa` calcula o papel pela regra dos Global Constraints, olhando se o militar tem voto nessa enquete;
    - atualize o comentário do arquivo.
  - **Em `rotas.ts`:** `comoOficial` aplica a regra do acompanhamento. A constante `VOTE_PRIMEIRO` recebe o texto "Vote primeiro para acompanhar a votação.".
- [ ] **Step 4:** Rode os testes da enquete. Esperado: PASSA.
- [ ] **Step 5: Commit.** `6.123: os oficiais votam quando a enquete deixa`.

### Task 3: O cadastro no site

**Files:**
- Modify: `apps/web/src/componentes/enquete/CadastroDeEnquete.tsx` e `apps/web/src/api/enquete.ts` (a função `excluirEnquete`)
- Test: `apps/web/src/__testes__/enquete-cadastro.test.tsx`

- [ ] **Step 1: Os testes que falham.**
  - `o formulário não tem "Enquete de teste" e tem "Os oficiais (QOC e QOA) também votam", desmarcada`, e o envio leva `oficiaisVotam`.
  - `Excluir pede confirmação com o número de votos`: aparecem "Os votos de 3 militares serão apagados." e "Não dá para desfazer.". "Cancelar" fecha sem chamar a API. "Excluir" chama `DELETE /api/enquetes/:id` e atualiza a lista.
  - `sem voto, a confirmação diz "Ninguém votou ainda."`.
  - `a enquete com a opção ligada mostra a etiqueta "Oficiais votam"`.
- [ ] **Step 2:** Rode `pnpm --filter web test -- enquete-cadastro`. Esperado: FALHA.
- [ ] **Step 3: Implemente.**
  - "Excluir" aparece em toda linha da lista, ao lado de "Mudar prazo" (variante de perigo, se o design system tiver; senão, a secundária).
  - A confirmação abre na própria linha, no lugar dos botões.
  - Ative a skill de design front-end.
- [ ] **Step 4:** Rode o teste e `pnpm --filter web test`. Esperado: PASSA.
- [ ] **Step 5: Commit.** `6.123: excluir e "os oficiais votam" no cadastro`.

### Task 4: Fechamento

- [ ] **Step 1:** Rode `pnpm test && pnpm typecheck && pnpm build:vercel`. Esperado: tudo verde.
- [ ] **Step 2:** Confira no site local com dados fictícios, em 1440 e 390 px:
  - cadastrar com a opção ligada;
  - o oficial vota e depois acompanha;
  - excluir uma enquete com votos e conferir que ela some.

  Nada pode rolar para o lado.
- [ ] **Step 3:** Faça a revisão pelo Opus medium (`superpowers:requesting-code-review`, model explícito). Envie a branch e o resumo à PLANEJAMENTO, dizendo que a 0082 precisa ser aplicada.
