# 6.134: a guarnição sem limite e a vaga opcional — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Duas mudanças no mesmo mecanismo.
- **Item 138:** cada função da composição pode ser "sem limite". O escalante põe quantos militares precisar, como no expediente.
- **Item 154 (opção A, decisão do usuário de 07/12):** o Efetivo por dia mostra sempre as vagas opcionais, que vão do mínimo ao máximo. Elas ficam tracejadas e escritas "Vaga opcional", e aceitam soltar e clicar.

A guarnição continua ativa pelo mínimo.

**Architecture:** sem migração. O banco já aceita o máximo em branco (`composicao.maximo` nulo, migração 0003, linha 54).
- **Contrato:** em `pacotes/contratos/src/guarnicoes.ts:30-31`, `LinhaComposicao.maximo` passa a `QuantidadeDeMilitares.nullable()`. Nulo quer dizer sem limite, e o `refine` só confere quando há número.
- **API:** todo lugar que usa `maximo` trata o nulo como "sem teto":
  - `apps/api/src/escala/alocacoes.ts`: 42–106, 301, 338 e 394;
  - `apps/api/src/escala/trocar.ts`: 93;
  - `apps/api/src/grade/dia.ts`: 274;
  - `apps/api/src/permutas/permutas.ts`: 336–339;
  - `apps/api/src/escala/leitura.ts`: 210–215;
  - `apps/api/src/cadastros/guarnicoes.ts`: 242 e 336;
  - `apps/api/src/cadastros/guarnicoes-regras.ts`: 27;
  - `apps/api/src/escala/ordem.ts`: 15–26, as vagas da pré-escala.
- **Efetivo por dia:** `apps/api/src/efetivo/efetivo-do-dia.ts` e `pacotes/dominio/src/linhas-do-tempo.ts` ganham o trecho de vaga opcional.
- **Importação:** `apps/api/src/importacao/guarnicoes.ts`, coluna MÁXIMO.
- **Site:**
  - `apps/web/src/componentes/guarnicoes/Composicao.tsx` e `apps/web/src/lib/guarnicoes.ts`;
  - `apps/web/src/componentes/escala-do-mes/CardDaGuarnicao.tsx`;
  - `apps/web/src/componentes/efetivo-por-dia/LinhaDoTempoDaGuarnicao.tsx`.

**Tech Stack:** Hono + Postgres (PGlite nos testes), React, zod, Vitest.

**Spec:**
- **Itens 138 e 154** do pool da VALIDAÇÃO, enviados em 07/12.
- **Mockup aprovado (quase gabarito):** `docs/telas/refatoracao/guarnicao/index.html`, área "138", com a tabela "As regras da guarnição sem limite" e "O que você decidiu (06/12/2026)". Entra na main pelo PR #497.
- **Plano da 6.76:** `2026-11-28-fase6-76-dar-funcao-arrastando.md`.

## Global Constraints

**138, decisões do usuário (06/12):**
- **"Sem limite" em cada função** da composição, no lugar do número máximo; o máximo fica em branco. Uma guarnição mistura função fixa e função sem limite (o Expediente: um chefe e quantos auxiliares precisar).
- **Na Escala do mês:**
  - um "+ Acrescentar" no fim da função sem limite, que recebe clique e arraste e não conta como vaga vazia;
  - a função diz "6 militares", sem "de 8" (com máximo, nada muda);
  - as placas da mesma função se arrumam em quantas colunas couberem e descem para a linha de baixo, no computador e no celular, sem sair do cartão nem rolar para o lado.
- **Completa = cada função com o mínimo.** Vale para "Ocultar guarnições completas", para "Falta N" e para a meta: a guarnição sem limite fica ativada com o mínimo e não segura as próximas, e quem é acrescentado depois não muda a ordem.
- **No Efetivo por dia:** uma linha por militar e uma linha fina, "solte aqui para pôr mais um", para quem arrasta de "Alocados sem função" (e o clique).

**154, opção A (07/12):**
- O Efetivo por dia mostra sempre a vaga opcional (do mínimo ao máximo), tracejada e escrita "Vaga opcional", e ela aceita soltar e clicar.
- A guarnição ativa só pelo mínimo; a vaga opcional nunca vira "Falta".
- É o mesmo mecanismo do "solte aqui" do 138: a função sem limite tem uma linha fina, e a função com máximo maior que o mínimo tem uma vaga opcional por lugar livre.
- A frase da 6.76 ("só as vagas até o mínimo") já foi ajustada pela PLANEJAMENTO no plano dela, com a linha em `docs/decisoes.md`.

**Decisões leves minhas:**
- **A importação:** a coluna MÁXIMO aceita o texto `sem limite`, sem diferença de caixa e de espaços. O vazio continua valendo o mínimo, e o 0 continua tirando a função, como diz a ajuda de hoje. Assim nenhuma planilha que já existe muda de sentido.
  - A ajuda passa a dizer: "Máximo de militares na função. Vazio vale igual ao mínimo; 0 retira a função naquela vigência; "sem limite" deixa a função aberta."
  - A exportação escreve `sem limite` quando o máximo é nulo.
- **A pré-escala** (`ordem.ts`) gera, na função sem limite, só as vagas do mínimo. Quem passa disso é o escalante quem acrescenta.
- **A permuta e a troca** não têm teto na função sem limite.
- **O resumo da guarnição** (`cadastros/guarnicoes.ts:242`, a soma dos máximos) diz "sem limite" quando uma função é aberta, em vez de somar.
- **O histórico da versão** (`guarnicoes-regras.ts:27`) escreve "máximo 4 → sem limite".

**Mockup quase gabarito:** fidelidade máxima, com cada desvio listado e a razão dele. Ative a skill de design front-end.

**Dados:** nada pessoal nos testes; nomes fictícios.

## Review Focus

1. **A função sem limite com o mínimo cumprido:** a guarnição está completa, some com "Ocultar guarnições completas", e o "+ Acrescentar" não aparece como vaga vazia. O teste fica na Task 3.
2. **O 9º militar numa função sem limite** é aceito pela gravação, pela troca e pela permuta. Na função com máximo 8, o 9º continua recusado. O teste fica na Task 1.
3. **A planilha de hoje,** com o MÁXIMO vazio, importa igual a antes (vale o mínimo); `sem limite` importa nulo. Exportar e importar de novo dá o mesmo. O teste fica na Task 2.
4. **A vaga opcional ocupada:** quem é solto nela grava a alocação na função, e a guarnição não muda de "ativada". A vaga opcional livre não vira "Falta". O teste fica na Task 4.
5. **Celular, 390 px:** dez placas numa função sem limite descem em linhas dentro do cartão, sem rolagem para o lado. A conferência é pela foto da Task 5.

---

### Task 1: O contrato e a API aceitam o sem limite

**Files:**
- Modify: `pacotes/contratos/src/guarnicoes.ts` e os arquivos da API listados em Architecture
- Test: `apps/api/test/guarnicao-sem-limite.test.ts`

- [ ] **Step 1: Os testes que falham.**
  - `grava e lê a composição com máximo nulo`;
  - `o histórico diz "máximo 4 → sem limite"`;
  - `a pré-escala gera só as vagas do mínimo na função sem limite`;
  - Review Focus 2.
- [ ] **Step 2:** Rode `pnpm --filter api test -- guarnicao-sem-limite`. Esperado: FALHA.
- [ ] **Step 3: Implemente.** Uma função só, `cabeMaisUm(ocupantes: number, maximo: number | null): boolean`, usada nos caminhos que hoje comparam com `maximo`. Ache cada um com `git grep -n "maximo" apps/api/src`.
- [ ] **Step 4:** Rode e rode `pnpm --filter api test`. Esperado: PASSA.
- [ ] **Step 5: Commit.** `6.134: o contrato e a API aceitam a função sem limite`.

### Task 2: A importação e a exportação

**Files:**
- Modify: `apps/api/src/importacao/guarnicoes.ts`
- Test: o teste da importação das guarnições que já existe

- [ ] **Step 1: Os testes que falham.** Review Focus 3, e `"sem limite" com caixa e espaços diferentes`.
- [ ] **Step 2:** Rode. Esperado: FALHA.
- [ ] **Step 3:** Implemente, com a ajuda nova da coluna.
- [ ] **Step 4:** Rode. Esperado: PASSA.
- [ ] **Step 5: Commit.** `6.134: a planilha diz "sem limite"`.

### Task 3: O cadastro e a Escala do mês

**Files:**
- Modify: `Composicao.tsx`, `apps/web/src/lib/guarnicoes.ts` e `CardDaGuarnicao.tsx` (e o filtro "Ocultar guarnições completas")
- Test: `apps/web/src/__testes__/guarnicao-sem-limite.test.tsx`

- [ ] **Step 1: Os testes que falham.**
  - `marcar "Sem limite" esconde o máximo e grava nulo`;
  - `a função sem limite diz "6 militares", sem "de"`;
  - `"+ Acrescentar" abre "Escolher militar" e recebe o arraste`;
  - Review Focus 1.
- [ ] **Step 2:** Rode. Esperado: FALHA.
- [ ] **Step 3: Implemente pelo mockup,** com as placas em colunas dentro do cartão.
- [ ] **Step 4:** Rode. Esperado: PASSA.
- [ ] **Step 5: Commit.** `6.134: o sem limite no cadastro e na Escala do mês`.

### Task 4: A vaga opcional e o "solte aqui" no Efetivo por dia

**Files:**
- Modify: `pacotes/dominio/src/linhas-do-tempo.ts` (o trecho `tipo: 'opcional'`), `apps/api/src/efetivo/efetivo-do-dia.ts`, `pacotes/contratos/src/efetivo-do-dia.ts` e `LinhaDoTempoDaGuarnicao.tsx`
- Test: `pacotes/dominio/test/linhas-do-tempo.test.ts`, `apps/api/test/efetivo-do-dia.test.ts` e `apps/web/src/__testes__/efetivo-vaga-opcional.test.tsx`

- [ ] **Step 1: Os testes que falham.**
  - `mínimo 2 e máximo 4 com 2 ocupados: duas vagas opcionais, nenhuma falta`;
  - `a função sem limite tem uma linha "solte aqui para pôr mais um"`;
  - `a vaga opcional aceita soltar e clicar, como a vaga comum`;
  - Review Focus 4.
- [ ] **Step 2:** Rode. Esperado: FALHA.
- [ ] **Step 3: Implemente.**
  - O motor de ativação (`avaliarAtivacao`) não muda.
  - A vaga opcional é só desenho e alvo de soltar.
  - Os casos gravados não mudam (regra só do sistema novo).
- [ ] **Step 4:** Rode `pnpm --filter dominio test`, sem regravar casos, e os testes da API e do site. Esperado: PASSA.
- [ ] **Step 5: Commit.** `6.134: a vaga opcional e o "solte aqui" no Efetivo por dia`.

### Task 5: Fechamento

- [ ] **Step 1:** Rode `pnpm test && pnpm typecheck && pnpm build:vercel`. Esperado: tudo verde.
- [ ] **Step 2:** No site local com dados fictícios, em 1440 e 390 px: cadastre o Expediente com o chefe fixo e auxiliares sem limite, acrescente dez militares na Escala do mês e veja o Efetivo por dia. Fotografe ao lado do mockup.
- [ ] **Step 3:** Revisão pelo Opus medium. Envie a branch e o resumo à PLANEJAMENTO, com os desvios do mockup.
