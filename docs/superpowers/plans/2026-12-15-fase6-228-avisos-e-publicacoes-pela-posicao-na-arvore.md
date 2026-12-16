# 6.228 — Avisos, publicações e links pela posição na árvore — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Hoje os avisos, as publicações e os links da unidade obedecem só à lotação de hoje, com `limit 1`. Por isso o gestor não vê o próprio aviso e o administrador sem lotação não vê nada. Esta entrega faz esses três itens obedecerem à posição da pessoa na árvore:
- a pessoa vê o que chega até ela, desde a raiz;
- quem tem nível de acesso vê também o que há abaixo dele;
- os painéis de avisos e de publicações ganham três caixas de marcar: "Das unidades acima", "Da minha unidade" e "Das unidades abaixo".

**Architecture:** A **posição** da pessoa é o conjunto destas unidades, todas vigentes hoje:
- as unidades em que ela está lotada (todas as linhas de `rastreio`, sem `limit 1`);
- as unidades dos seus papéis em `papel_usuario` (qualquer papel, `desde`/`ate`, em unidade em vigor).

O administrador, na raiz, ocupa a árvore inteira. Um aviso (ou publicação, ou link) da unidade U se classifica para a pessoa assim:
- **minha:** U está na posição.
- **acima:** U é ancestral de uma unidade da posição.
- **abaixo:** U é descendente de uma unidade de papel. A lotação não conta para o "abaixo".

Uma linha pode cair em mais de uma classe. Ela aparece quando alguma classe marcada a pega. O autor sempre vê o que postou.

A classificação é um trecho de SQL num arquivo só, `apps/api/src/mural/posicao.ts`. Os três assuntos usam esse trecho. A escolha das caixas fica na conta: migração 0112, com a coluna `usuario.filtros_do_mural`.

**Tech Stack:** Hono + Postgres (PGlite), React + TanStack Query, zod, Vitest.

**Spec:** o desenho aprovado pelo usuário em 15/12, enviado pela DEPURAÇÃO. A seguir, os 10 pontos, como ele os aprovou:
1. A posição é a lotação mais as unidades do nível, com as de baixo. O administrador, na raiz, está em toda a árvore.
2. A pessoa vê tudo o que chega até ela, desde a raiz.
3. Quem tem nível vê o que há no seu alcance, abaixo.
4. Três caixas somáveis no topo do painel de avisos e no de publicações.
5. O padrão é "acima" e "minha" ligadas, "abaixo" desligada. A escolha fica guardada na conta.
6. A caixa "abaixo" só aparece para quem tem nível de acesso.
7. O autor sempre vê o que postou.
8. A janela de publicar mostra "chega a N militares" e avisa quando N é zero.
9. Vale para os avisos, as publicações (a lista, "Todas as publicações" e o endereço) e os links da unidade.
10. Fica fora a camada do coordenador (RN-133).

Regras gerais: RN-115, RN-134 e RN-118. A decisão de 06/12 sobre os links ("descem como os avisos, a quem está lotado") é substituída por esta.

Fatos de hoje (origin/main):
- `apps/api/src/avisos/avisos.ts:32`, `avisosVisiveis`;
- `apps/api/src/publicacoes/publicacoes.ts:14-20`, com `LOTADO`, `VE` e `NA_LISTA`;
- `apps/api/src/links-da-unidade/links.ts`, com `CAMINHO_DA_LOTACAO` e `linksVisiveis`;
- `apps/web/src/componentes/inicio/JanelaDoAviso.tsx`;
- os testes `apps/api/test/avisos.test.ts:51-68`, `publicacoes.test.ts` e o teste dos links da unidade.

## Global Constraints

- **Migração 0112** (`0112_usuario_filtros_do_mural.sql`): `alter table usuario add column if not exists filtros_do_mural jsonb`. Nulo quer dizer o padrão. O formato é `{ "avisos": ["acima","minha"], "publicacoes": ["acima","minha"] }`, com cada painel guardado à parte. É idempotente, sem prefixo de esquema e sem auditoria, como a 0108 (o tema). Confira que 0112 é o próximo número livre na main no momento do commit.
- **Os links não têm caixas.** Eles seguem "acima" e "minha", o que chega até a pessoa, como hoje, mas já pela posição nova. O "abaixo" não entra na faixa dos links. É decisão pequena da PLANEJAMENTO: o ponto 4 do desenho fala só dos dois painéis.
- **Abrir uma publicação pelo endereço** não depende das caixas. Basta poder alterar, ou a publicação cair em alguma das três classes.
- **"Chega a N militares"** conta os militares lotados hoje na unidade escolhida ou abaixo dela. Quem tem só nível de acesso, sem lotação, não entra na conta. A frase é exatamente "Chega a N militares lotados na <sigla> e nas unidades de baixo." (com "1 militar lotado" no singular). Com N zero: "Ninguém está lotado nessa unidade nem abaixo dela: só quem tem nível de acesso vai ver." O aviso não bloqueia a publicação.
- **Os textos das caixas são exatamente** "Das unidades acima", "Da minha unidade" e "Das unidades abaixo". Elas ficam no alto de cada painel. A caixa "Das unidades abaixo" só aparece para quem tem algum papel vigente.
- **O militar comum** (sem papel) não vê caixa nenhuma e recebe "acima" e "minha", pela lotação.
- **Fora desta entrega:** a camada do coordenador e a competência. O "abaixo" segue só os papéis.
- **Não tocar** em `apps/api/src/importacao/` nem em `pacotes/dominio/`, que são da 6.226 (DESENVOLVIMENTO 2).

## Review Focus

1. **O gestor lotado no 2º GB que publica na 1ª SB vê o próprio aviso,** pelo autor e pelo "abaixo".
2. **O administrador sem lotação vê** os avisos da raiz e, com "abaixo", os de toda a árvore.
3. **A unidade irmã não aparece em nenhuma classe.** Nem o aviso da 2ª SB para quem está só na 1ª SB, nem a camada do coordenador.
4. **Quem tem duas lotações vigentes, ou lotação mais papel, recebe a união.** A mesma linha nunca vem duas vezes.
5. **O papel vencido e o futuro não contam.** A unidade extinta também não conta como posição.

### Task 1: A posição e a classificação na API (migração 0112)

**Files:**
- Create: `apps/api/banco/migracoes/0112_usuario_filtros_do_mural.sql` e `apps/api/src/mural/posicao.ts`
- Modify: `avisos/avisos.ts`, `publicacoes/publicacoes.ts`, `links-da-unidade/links.ts` e as rotas deles (o filtro vem pela query, `?origem=acima,minha,abaixo`, e sem a query vale o guardado na conta)
- Modify: `apps/api/src/rotas/eu.ts`, onde `GET /api/eu` devolve `filtrosDoMural` e `temNivel` (ou reaproveita o que já diz se a pessoa tem papel) e `PUT /api/eu/filtros-do-mural` grava
- Create: a rota `GET /api/unidades/:u/alcance-do-mural`, que devolve `{ militares: N }`
- Modify: `pacotes/contratos`, com `OrigemNoMural = 'acima' | 'minha' | 'abaixo'`, `FiltrosDoMural` e o campo em `Eu`
- Test: `apps/api/test/mural-posicao.test.ts` (novo); `avisos.test.ts`, onde as linhas 51 a 68 mudam: "ao lado não vê" continua, e "sem lotação não vê" vira "o administrador sem lotação vê"; `publicacoes.test.ts` e o teste dos links

**Interfaces:**
- Produces: `posicaoSql(conta: string, hoje: string): string`, um CTE ou subconsulta com `(unidade_id, caminho, por_papel boolean)`. Produces também `origensSql(u: string): string`, que devolve as classes de `u` como `text[]`, e `ORIGENS_PADRAO = ['acima', 'minha']`.

- [ ] **Step 1:** Escreva os testes, um por ponto do Review Focus e um por classe nos três assuntos. Escreva também os do `alcance-do-mural`: os lotados contam, e quem tem só papel não conta. Esperado: FAIL.
- [ ] **Step 2:** Implemente a migração, `posicao.ts`, as três consultas, as rotas e o contrato.
- [ ] **Step 3:** Rode `mural-posicao`, `avisos`, `publicacoes`, os testes dos links, `eu`, `acesso-rotas`, `so-consulta`, `isolamento-entre-unidades` e `laboratorio-isolamento`. Esperado: PASS. Depois rode o typecheck.
- [ ] **Step 4:** Commit: `6.228: avisos, publicações e links pela posição na árvore (a lotação e o nível, migração 0112)`.

### Task 2: As caixas nos painéis e o "chega a N" na janela de publicar

**Files:**
- Modify: o painel de avisos e o de publicações da tela inicial (`componentes/inicio/`), "Todas as publicações" e `JanelaDoAviso.tsx` (também a janela de publicar publicação, se for outra)
- Test: `inicio-v5.test.tsx` (ou o teste dos painéis), `publicacoes.test.tsx` e o da janela

As três caixas ficam no alto de cada painel, com os textos exatos. A mudança grava na conta (`PUT`) e relê o painel. A caixa "abaixo" só aparece com papel. A janela de publicar mostra a frase do "chega a N", relida ao trocar a unidade.

- [ ] **Step 1:** Escreva os testes:
  - a caixa "abaixo" não aparece para o militar comum;
  - o padrão é "acima" e "minha";
  - desmarcar "minha" tira os avisos da própria unidade e grava na conta;
  - a frase do "chega a N", no singular, no plural e no zero;
  - "Todas as publicações" usa as mesmas caixas.

  Esperado: FAIL.
- [ ] **Step 2:** Implemente com a skill frontend-design. As caixas são discretas e não tomam o lugar do conteúdo.
- [ ] **Step 3:** Rode os testes da inicial (`inicio*`, `mosaico`, `tela-inicial-clara`, `tema-escuro`), os de publicações e as guardas. Esperado: PASS. Depois rode o tsc e o `pnpm build:vercel`.
- [ ] **Step 4:** Commit: `6.228: as caixas Das unidades acima, Da minha unidade e Das unidades abaixo, e o chega a N militares`.

### Task 3: A regra e a decisão

**Files:**
- `docs/negocio/regras/sistema-e-interface.md`: uma RN nova, "O mural (avisos, publicações e links da unidade)", com o próximo número livre no LEIAME das regras e o texto do desenho; e o ajuste da RN-145, que cita os avisos.
- `docs/decisoes.md`: uma linha de 15/12 com o desenho e a marca de que substitui a de 06/12 sobre os links (a linha 39), no padrão de "substituída".
- `docs/superpowers/specs/2026-12-02-tela-inicial-v4-design.md`: a seção dos avisos e dos links, se disser o contrário.
- O DER, regenerado com a 0112.

- [ ] **Step 1:** Escreva e rode os guardas e as varreduras.
- [ ] **Step 2:** Commit: `6.228: a regra do mural pela posição na árvore`.

## Roteiro para a VALIDAÇÃO

1. Como gestor lotado no 2º GB, publique um aviso na 1ª SB:
   - ele aparece para você;
   - com "Das unidades abaixo" ligada, aparecem os avisos das seções.
2. Como administrador sem lotação: os avisos da raiz aparecem e, com "abaixo", os de todas as unidades.
3. Como militar comum da 1ª SB:
   - aparecem os avisos do 2º GB e da 1ª SB;
   - não há caixa "abaixo";
   - os avisos da 2ª SB não aparecem.
4. Desmarque "Da minha unidade", saia e entre de novo: a escolha continua.
5. Na janela de publicar, escolha uma unidade sem ninguém lotado: aparece o aviso de que só quem tem nível de acesso vai ver.
6. Os links da unidade aparecem para o gestor lotado no 2º GB com o papel na 1ª SB: os do 2º GB e os da 1ª SB.
