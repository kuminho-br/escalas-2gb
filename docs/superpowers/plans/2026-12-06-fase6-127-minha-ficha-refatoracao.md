# 6.127: a Minha ficha e as "Atualizações pedidas", refatoração — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Refazer a Minha ficha e a fila "Atualizações pedidas" da 6.116 pelo desenho aprovado com a DESIGN em 6/12 (item 146, escolhas 1A, 2B e 3C). Inclui:
- a ficha só para consulta, com "Editar" por seção;
- duas colunas;
- o valor pedido no lugar, com um selo;
- o "Em análise por…";
- o "Ciente" por campo;
- a fila por campo, com "Assumir" e "Largar";
- o "Exportar ficha em PDF".

**Architecture:**
- **Banco:** migração `0083_pedido_em_analise.sql` (use o próximo número livre). Em `pedido_campo` entram:
  - `analisando_por uuid references usuario (id)`, sem nenhuma regra (check), como na 6.115 e na 6.116, para apagar a conta só esvaziar a referência;
  - `analisando_desde timestamptz`;
  - `ciente_em timestamptz`.

  A coluna `pedido_de_atualizacao.visto_em` deixa de ser usada (fica, sem apagar).
- **API** (`apps/api/src/pedidos-da-ficha/`):
  - `POST /pedidos-da-ficha/campos/:id/assumir` e `.../largar`;
  - `POST /eu/ficha/pedido/campos/:id/ciente`;
  - `analisadoNaoVisto` passa a ser "há campo decidido sem ciente";
  - o `POST /eu/ficha/pedido/visto` sai.
- **Contratos** (`pacotes/contratos/src/pedido-da-ficha.ts`): `CampoDoPedido` ganha `emAnalise: { por: string; desde: string } | null` e `cienteEm: string | null`. O `por` é "2º Sgt FULANO": posto sem " BM" e nome de guerra.
- **Site:**
  - `apps/web/src/routes/_app/minha-ficha.tsx`, `componentes/minha-ficha/PedidoDaMinhaFicha.tsx` e `Editores.tsx`: a ficha nova;
  - `routes/_app/peculio_.atualizacoes.tsx` e `componentes/peculio/PedidoNaFila.tsx`: a fila por campo;
  - uma folha de impressão A4 para o PDF.

**Tech Stack:** Hono + Postgres (PGlite nos testes), React + TanStack Query, zod, Vitest.

**Spec:** item 146 do pool da VALIDAÇÃO (decidido com a DESIGN em 6/12); a linha de 06/12 em `docs/decisoes.md` ("Minha ficha e 'Atualizações pedidas'"); o mockup aprovado em `docs/telas/refatoracao/minha-ficha/index.html` (Manual, versão 61, área "Minha ficha", na versão aprovada); o plano da 6.116 (`2026-12-03-fase6-116-pedido-de-atualizacao.md`).

## Global Constraints

- **O mockup aprovado é quase um gabarito** (instrução do usuário de 6/12). Siga-o o mais fielmente possível: disposição, colunas, selos, textos, cores, espaçamentos e comportamento, em 1440 e 390 px. Afaste-se só onde o software não permitir, e liste cada desvio no resumo, com o motivo. Ative a skill de design front-end.
- **1A, a ficha para consulta:**
  - a ficha abre sem campos editáveis;
  - "Editar" libera uma seção por vez, com "Pedir atualização" e "Cancelar";
  - o pedido novo soma ao que já aguarda (continua um só pedido aguardando por militar), e a seção avisa isso antes do envio;
  - a seção que a unidade não libera fica só para leitura, sem "Editar".
- **2B, as duas colunas:** "O que você pode pedir" e "Só consulta". A "Situação funcional" reúne tudo o que vem do Pecúlio e vem primeiro no celular. O cabeçalho mostra quem é o militar e a situação dele.
- **3C, o valor pedido:** o valor pedido fica no lugar, com um selo. O valor atual, as datas e o motivo da recusa abrem ao tocar no selo. Os textos mudam:
  - "Aguardando" (era "Aguardando a análise");
  - "Valor atual" (era "Vale até a análise");
  - "Valor antigo" (era "Antes").
- **Em análise:**
  - o militar vê "Em análise por {posto} {NOME} desde {DD/MM}";
  - na fila, "Em análise por {posto} {NOME} desde {DD/MM/AAAA}.", visível a todo o setor;
  - é só um sinal: não trava os outros nem decide nada;
  - "Assumir" e "Largar" valem por campo. Assumir o que outro assumiu troca quem analisa;
  - aprovar ou recusar limpa o "em análise".
- **Ciente:**
  - cada campo aprovado ou recusado ganha "Ciente", que tira a marca daquele campo;
  - o aviso "Sua atualização da ficha foi analisada." da tela inicial fica até o último "Ciente" e não some mais só por abrir a ficha.
- **A fila "Atualizações pedidas":** cada campo pedido é um item, agrupado por militar e por seção. Aprovar, Recusar, Assumir e Largar valem por campo.
- **PDF:**
  - "Exportar ficha em PDF", com o botão no alto da ficha;
  - uma folha A4 com cabeçalho institucional e tudo o que a ficha mostra, só com os dados registrados, sem a senha nem os pedidos;
  - deve parecer um documento, e não uma foto da tela;
  - **Decisão leve minha:** uma vista de impressão própria (CSS `@media print`, A4), aberta pelo botão, que chama `window.print()`. É o mesmo caminho do Memorial de cálculo (`componentes/oficiais/MemorialDeCalculo.tsx`), sem biblioteca nova. O navegador salva em PDF.
- **Continua valendo da 6.116:**
  - as quatro seções pedíveis e os campos que nunca entram;
  - a decisão por campo;
  - a recusa com motivo;
  - o campo aprovado valendo na hora;
  - o máximo de 20 campos;
  - o 409 `MSG_PEDIDO_MUDOU`.
- **Fica aberto e não bloqueia:** o item 144, quem decide motorista e CNH. A fila serve para as duas respostas.
- **Dados:** nada pessoal nos testes; nomes fictícios; matrículas no padrão de cada arquivo, nunca `990xxx-x`.

## Review Focus

1. **Dois analistas assumem o mesmo campo ao mesmo tempo:** fica o último, e os dois veem quem é ao reler a fila. Não dá erro 500.
2. **O militar pede de novo um campo que alguém está analisando:** o valor pedido muda. O "em análise" continua, e a decisão com o valor velho recebe o 409 de sempre.
3. **"Ciente" no último campo:** o aviso da tela inicial some. Com um campo ainda sem ciente, o aviso fica.
4. **A seção em edição e outra seção:** "Editar" numa seção fecha ou bloqueia a edição da outra, como o mockup mostra. Sair com alteração não enviada pede confirmação na página, sem `confirm()`.
5. **O PDF de um militar sem foto, sem endereço ou sem CNH:** a folha sai sem buracos estranhos, só com o que está registrado.

---

### Task 1: O banco e a API do "Em análise" e do "Ciente"

**Files:**
- Create: `apps/api/banco/migracoes/0083_pedido_em_analise.sql`
- Modify: `apps/api/src/pedidos-da-ficha/pedidos.ts`, `apps/api/src/pedidos-da-ficha/rotas.ts` e `pacotes/contratos/src/pedido-da-ficha.ts`
- Test: `apps/api/test/pedido-em-analise.test.ts`

**Interfaces:**
- Produces:
  - `POST /api/pedidos-da-ficha/campos/:id/assumir` e `.../largar` → 200 com o `PedidoNaFila` atualizado. A permissão é a mesma de aprovar: quem tem o Pecúlio na unidade do militar ou acima.
  - `POST /api/eu/ficha/pedido/campos/:id/ciente` → 204. Só o próprio militar, e só em campo decidido.
  - `CampoDoPedido.emAnalise` e `CampoDoPedido.cienteEm`.
  - `MeuPedidoDaFicha.analisadoNaoVisto` = há campo decidido sem `ciente_em`.

- [ ] **Step 1: Os testes que falham.**
  - `assumir marca quem e desde quando`;
  - `largar limpa`;
  - `aprovar limpa o em análise`;
  - `ciente tira a marca do campo`;
  - `o aviso fica até o último ciente`;
  - `outro militar não dá ciente no campo alheio (403)`;
  - `ciente em campo pendente dá 409`;
  - `o POST /eu/ficha/pedido/visto não existe mais (404)`;
  - Review Focus 1, 2 e 3.
- [ ] **Step 2:** Rode `pnpm --filter api test -- pedido`. Esperado: FALHA.
- [ ] **Step 3: Implemente.** A migração é idempotente e não usa o prefixo do esquema. As rotas de assumir e largar fazem `select ... for update` no campo.
- [ ] **Step 4:** Rode. Esperado: PASSA.
- [ ] **Step 5: Commit.** `6.127: em análise e ciente por campo`.

### Task 2: A Minha ficha nova

**Files:**
- Modify: `apps/web/src/routes/_app/minha-ficha.tsx`, `apps/web/src/componentes/minha-ficha/PedidoDaMinhaFicha.tsx` e `Editores.tsx`, e o aviso da tela inicial em `apps/web/src/componentes/inicio/TelaInicial.tsx`
- Test: `apps/web/src/__testes__/minha-ficha.test.tsx`; ajuste também `aviso-da-ficha-analisada.test.tsx`

- [ ] **Step 1: Os testes que falham.**
  - `a ficha abre sem campos editáveis`;
  - `Editar libera só aquela seção, com "Pedir atualização" e "Cancelar"`;
  - `com pedido aguardando, a seção avisa que o novo soma`;
  - `a seção não liberada não tem Editar`;
  - `duas colunas: "O que você pode pedir" e "Só consulta"`;
  - `o selo do valor pedido abre o valor atual, as datas e o motivo`;
  - `os textos "Aguardando", "Valor atual" e "Valor antigo"`;
  - `"Em análise por 2º Sgt FULANO desde DD/MM"`;
  - `Ciente tira a marca`;
  - `o aviso da tela inicial fica até o último Ciente`;
  - Review Focus 4.
- [ ] **Step 2:** Rode. Esperado: FALHA.
- [ ] **Step 3: Implemente,** pelo mockup. Ative a skill de design front-end.
- [ ] **Step 4:** Rode e rode `pnpm --filter web test`. Esperado: PASSA.
- [ ] **Step 5: Commit.** `6.127: a Minha ficha para consulta, com Editar por seção`.

### Task 3: A fila por campo

**Files:**
- Modify: `apps/web/src/routes/_app/peculio_.atualizacoes.tsx` e `apps/web/src/componentes/peculio/PedidoNaFila.tsx`
- Test: `apps/web/src/__testes__/atualizacoes-pedidas.test.tsx`

- [ ] **Step 1: Os testes que falham.**
  - `cada campo é um item, agrupado por militar e por seção`;
  - `Assumir mostra "Em análise por … desde DD/MM/AAAA."`;
  - `Largar limpa`;
  - `Aprovar e Recusar por campo continuam`;
  - `o 409 relê a fila`.
- [ ] **Step 2:** Rode. Esperado: FALHA.
- [ ] **Step 3: Implemente,** pelo mockup.
- [ ] **Step 4:** Rode. Esperado: PASSA.
- [ ] **Step 5: Commit.** `6.127: a fila por campo, com Assumir e Largar`.

### Task 4: Exportar ficha em PDF

**Files:**
- Create: `apps/web/src/componentes/minha-ficha/FolhaDaFicha.tsx` (a vista de impressão)
- Modify: `apps/web/src/routes/_app/minha-ficha.tsx` (o botão) e, se preciso, `apps/web/src/estilo.css` (`@media print`, A4)
- Test: `apps/web/src/__testes__/folha-da-ficha.test.tsx`

- [ ] **Step 1: Os testes que falham.**
  - `a folha tem o cabeçalho institucional e os dados registrados`;
  - `não tem a senha nem os pedidos`;
  - `o botão chama window.print`;
  - Review Focus 5.
- [ ] **Step 2:** Rode. Esperado: FALHA.
- [ ] **Step 3: Implemente.** A folha fica escondida na tela e é a única coisa impressa. Use margens, letra e cabeçalho de documento. Siga o mockup, se ele trouxer a folha; senão, o modelo do documento da permuta.
- [ ] **Step 4:** Rode. Esperado: PASSA.
- [ ] **Step 5: Commit.** `6.127: exportar a ficha em PDF`.

### Task 5: Fechamento

- [ ] **Step 1:** Rode `pnpm test && pnpm typecheck && pnpm build:vercel`. Esperado: tudo verde.
- [ ] **Step 2:** No site local com dados fictícios, em 1440 e 390 px:
  - o militar edita uma seção e pede;
  - a SP assume, aprova um campo e recusa outro;
  - o militar dá Ciente;
  - o aviso some;
  - o PDF sai em A4.

  Compare com o mockup, lado a lado, e liste cada desvio. Nada rola para o lado.
- [ ] **Step 3:** Revisão pelo Opus medium. Envie a branch, o resumo e as fotos à PLANEJAMENTO, dizendo que a 0083 precisa ser aplicada.
