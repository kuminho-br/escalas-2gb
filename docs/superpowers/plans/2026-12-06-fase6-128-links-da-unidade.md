# 6.128: os Links da unidade na tela inicial — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ao lado dos links úteis pessoais da 6.102.3 ("Meus links"), a tela inicial ganha os "Links da unidade". São públicos e descem na hierarquia, como os avisos: o link do 2º GB chega a toda conta lotada na 1ª SB, sem opção de esconder. Quem os cadastra, edita e retira é quem publica aviso e publicação: a hierarquia mais a competência (`alcanceDeCadastro`).

**Architecture:**
- **Banco:** migração `0084_link_da_unidade.sql` (use o próximo número livre; a 0083 é da 6.127). Ela cria a tabela `link_da_unidade`, com as mesmas colunas e regras de ícone de `link_util` (migração 0070). No lugar de `usuario_id` ficam `unidade_id uuid not null references unidade (id)` e `autor_id uuid references usuario (id)`, este sem nenhuma regra (check), para que apagar a conta só esvazie a referência. A tabela tem índice `(unidade_id, ordem)` e o gatilho `registrar_auditoria`, porque é cadastro de unidade. `link_util` não muda.
- **API:** `apps/api/src/links-da-unidade/` (`links.ts`, com a visibilidade e o alcance, e `rotas.ts`). A visibilidade copia a consulta de `avisosVisiveis` (`apps/api/src/avisos/avisos.ts`): a unidade de lotação de hoje e as de cima. Quem pode cadastrar usa `alcanceDeCadastro` (`apps/api/src/acesso.ts`).
- **Contratos:** `pacotes/contratos/src/links-uteis.ts` ganha `LinkDaUnidade`, `NovoLinkDaUnidade` e `LIMITE_DE_LINKS_DA_UNIDADE`. A galeria, as cores, o PNG e as validações são os mesmos dos pessoais.
- **Site:** `apps/web/src/componentes/inicio/LinksUteis.tsx` mostra as duas listas na mesma faixa, e `JanelaDoLink.tsx` é reaproveitada para cadastrar o link da unidade, com a escolha da unidade.

**Tech Stack:** Hono + Postgres (PGlite nos testes), React + TanStack Query, zod, Vitest.

**Spec:**
- Envio da DEPURAÇÃO com as decisões do usuário de 06/12 (opção A).
- `docs/superpowers/specs/2026-12-02-tela-inicial-v4-design.md`, seção 5, e o item 10 da lista de decisões, ajustado neste PR.
- O plano da 6.102.3 (`2026-12-03-fase6-102-3-links-uteis.md`).
- A linha nova de 06/12 em `docs/decisoes.md`.

## Global Constraints

**Decisões do usuário (06/12):**
1. **Duas listas na mesma faixa da tela inicial:** "Links da unidade" (públicos) e "Meus links" (pessoais, como hoje, sem perder nada do que já foi cadastrado).
2. **Quem cadastra, edita e retira:** o gestor e os auxiliares, pela hierarquia e pela competência. O critério é o mesmo de aviso e publicação (`alcanceDeCadastro`). O administrador alcança tudo.
3. **Ninguém de baixo esconde** os links que desceram de uma unidade de cima.
4. **Quem vê:** quem está lotado hoje na unidade do link ou abaixo dela. Sem lotação hoje, a conta não vê nenhum (como em `avisosVisiveis`).

**Decisões leves minhas, pelo padrão do sistema:**
- **Limite:** 20 links por unidade (`LIMITE_DE_LINKS_DA_UNIDADE`, o mesmo número dos pessoais). A mensagem é "A {sigla} já tem 20 links. Tire um para adicionar outro.".
- **Ordem na faixa:** primeiro os da unidade mais alta (da raiz para baixo) e, dentro de cada unidade, pela `ordem` dela.
- **Unidade de origem:** cada link mostra de que unidade veio (a sigla, discreta), para quem vê os de várias unidades.
- **Onde se cadastra:** na própria faixa da tela inicial, como o "+ Novo link" dos pessoais. Quem tem `alcanceDeCadastro` vê "+ Link da unidade", com a escolha da unidade entre as do seu alcance. Não há tela nova em Configurações.
- **Quem altera:** o link da unidade aparece com "Editar" e "Retirar" só para quem tem alcance sobre a unidade dele. O autor sozinho não basta: o cadastro é da unidade, não da pessoa.
- **Apagar ou marcar:** retirar apaga a linha (como os pessoais), e a auditoria guarda o registro.

**Sem mockup (decisão do usuário de 06/12):** o desenho da faixa não muda. O site reaproveita o componente de hoje, com os dois títulos ("Links da unidade" e "Meus links"), sem passar pela DESIGN.

**Dados:** nada pessoal nos testes; nomes e siglas fictícios.

## Review Focus

1. **A conta lotada na 1ª SB** vê os links da 1ª SB, os do 2º GB e os da raiz, nessa ordem. **A conta da 2ª SB** não vê os da 1ª SB. O teste fica na Task 1.
2. **Cadastrar o 21º link numa unidade:** a resposta é 409 com a mensagem. Dois pedidos ao mesmo tempo não passam do limite, porque a rota trava a linha da unidade, como nos pessoais. O teste fica na Task 1.
3. **Quem só tem competência de um assunto sobre a 1ª SB** cadastra link na 1ª SB, mas não no 2º GB. O teste fica na Task 1.
4. **A conta sem lotação hoje:** não vê nenhum link da unidade e continua vendo os seus pessoais. O teste fica na Task 2.
5. **Os pessoais de antes da entrega** continuam iguais, na mesma ordem, sob "Meus links". O teste fica na Task 3.

---

### Task 1: O banco e a API

**Files:**
- Create: `apps/api/banco/migracoes/0084_link_da_unidade.sql`, `apps/api/src/links-da-unidade/links.ts` e `apps/api/src/links-da-unidade/rotas.ts`
- Modify: `pacotes/contratos/src/links-uteis.ts` e o arquivo que monta as rotas (onde está a rota dos links úteis)
- Test: `apps/api/test/links-da-unidade.test.ts`

**Interfaces:**
- Produces:
  - `GET /api/links-da-unidade`: os visíveis à conta, na ordem dos Global Constraints, cada um com `{ id, nome, endereco, icone, unidadeId, unidadeSigla, podeAlterar }`.
  - `POST /api/links-da-unidade` com `{ unidadeId, ...NovoLink }`: 201, 403 para unidade fora do alcance, 409 no limite.
  - `PUT /api/links-da-unidade/:id` (editar: nome, endereço e ícone; a unidade não muda) e `DELETE /api/links-da-unidade/:id`: 403 para quem não alcança a unidade do link.
  - `GET /api/links-da-unidade/:id/imagem`.
  - `GET /api/links-da-unidade/unidades`: as unidades do alcance da conta, para a escolha.

- [ ] **Step 1: Os testes que falham.**
  - `cadastra, edita e retira na unidade do alcance`;
  - `a conta de baixo vê, sem poder alterar`;
  - `a unidade fora do alcance dá 403`;
  - `a auditoria registra o cadastro`;
  - Review Focus 1, 2 e 3.
- [ ] **Step 2:** Rode `pnpm --filter api test -- links-da-unidade`. Esperado: FALHA.
- [ ] **Step 3: Implemente.**
  - A migração é idempotente e não usa o prefixo do esquema.
  - O ícone tem os mesmos checks da 0070.
  - As validações do contrato são as dos pessoais.
- [ ] **Step 4:** Rode. Esperado: PASSA.
- [ ] **Step 5: Commit.** `6.128: os links da unidade na API`.

### Task 2: A conta sem lotação e o "/api/eu"

**Files:**
- Modify: `apps/api/src/links-da-unidade/links.ts` e, se a tela precisar, o `/api/eu` (se a conta pode cadastrar link da unidade)
- Test: `apps/api/test/links-da-unidade.test.ts`

- [ ] **Step 1: Os testes que falham.**
  - Review Focus 4;
  - `quem tem alcance recebe podeCadastrarLinkDaUnidade = true`.
- [ ] **Step 2:** Rode. Esperado: FALHA.
- [ ] **Step 3:** Implemente.
- [ ] **Step 4:** Rode. Esperado: PASSA.
- [ ] **Step 5: Commit.** `6.128: quem vê e quem cadastra`.

### Task 3: A faixa da tela inicial com as duas listas

**Files:**
- Modify: `apps/web/src/componentes/inicio/LinksUteis.tsx` e `apps/web/src/componentes/inicio/JanelaDoLink.tsx`; crie `apps/web/src/api/links-da-unidade.ts`
- Test: `apps/web/src/__testes__/links-da-unidade.test.tsx`

- [ ] **Step 1: Os testes que falham.**
  - `a faixa mostra "Links da unidade" e "Meus links"`;
  - `o link da unidade mostra a sigla de origem`;
  - `quem não alcança não vê Editar nem Retirar`;
  - `"+ Link da unidade" só para quem pode, com a escolha da unidade`;
  - `sem links da unidade, só "Meus links", sem título vazio`;
  - Review Focus 5.
- [ ] **Step 2:** Rode. Esperado: FALHA.
- [ ] **Step 3: Implemente.**
  - Reaproveite o desenho de hoje da faixa, sem mudar o visual: só os dois títulos e as duas listas.
  - Ative a skill de design front-end.
- [ ] **Step 4:** Rode. Esperado: PASSA.
- [ ] **Step 5: Commit.** `6.128: as duas listas na tela inicial`.

### Task 4: Fechamento

- [ ] **Step 1:** Rode `pnpm test && pnpm typecheck && pnpm build:vercel`. Esperado: tudo verde.
- [ ] **Step 2:** No site local com dados fictícios, em 1440 e 390 px: o gestor do 2º GB cadastra um link, e a conta da 1ª SB o vê sem poder alterar. Nada rola para o lado.
- [ ] **Step 3:** Revisão pelo Opus medium. Envie a branch e o resumo à PLANEJAMENTO, dizendo que a 0084 precisa ser aplicada.
