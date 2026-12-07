# 6.135: o Pecúlio Geral novo, o "Não possui" nos filtros e "Patente" — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Duas mudanças na busca de militares do Pecúlio Geral (a antiga "Pesquisar militares"):
- **Item 23, proposta A:** o desenho novo e o par "Possui / Não possui" em cada filtro de valor, para buscar, por exemplo, "todos que não são da Alfa".
- **Item 35, opção B:** a tela passa a dizer "Patente" onde hoje diz "Posto", "Posto ou graduação" ou "Posto-graduação".

**Architecture:** sem migração.
- **Contrato** (`pacotes/contratos/src/consulta.ts`, `FiltrosDaBusca`): ganha `negados: z.array(FiltroNegavel).max(7).optional()`, com `FiltroNegavel = z.enum(['postoGrad', 'quadro', 'jornada', 'equipe', 'situacao', 'funcao', 'cnh'])`. Um filtro em `negados` inverte o seu critério.
- **API:** `apps/api/src/visao/busca.ts`.
- **Site:**
  - a rota `apps/web/src/routes/_app/peculio_.pesquisar.tsx`, que guarda a busca no endereço;
  - os componentes de `apps/web/src/componentes/peculio/`: `CriteriosDePesquisa`, `FiltrosDaPesquisa`, `EtiquetasDosCriterios`, `ListaDeMilitares`, `PainelDeSelecionados`, `Selecao` e `EstadoDaPesquisa`.
- **"Patente":** são só textos da tela. Os nomes no código (`postoGrad`, `posto_grad`) não mudam.

**Tech Stack:** Hono + Postgres (PGlite nos testes), React + TanStack Router, zod, Vitest.

**Spec:**
- **Itens 23 e 35** do pool da VALIDAÇÃO, enviados em 07/12.
- **Mockup aprovado (quase gabarito):** `docs/telas/refatoracao/peculio-geral/index.html`, com "O que você decidiu (07/12/2026)". Entra na main pelo PR #497.
- **Linha de 07/12** em `docs/decisoes.md`.

## Global Constraints

**Item 23, decisões do usuário (07/12):**
- **O par "Possui | Não possui"** ao lado do nome de cada filtro de valor de "Outros filtros": patente, quadro, jornada, equipe, situação do militar, função e categoria de CNH. Começa em "Possui".
  - "Não possui" deixa a borda do filtro vermelha e escreve embaixo, em vermelho, o que ele inclui.
  - Os filtros de sim ou não (voluntário PJES, motorista, afastado hoje, cadastro incompleto) ficam como estão.
- **A etiqueta** mostra "Equipe: não Alfa", com o "não" numa marca vermelha.
- **Os dois pontos sutis,** com estes textos:
  - **"Não" inclui quem está sem o dado.** O texto é "Inclui quem está sem equipe cadastrada", trocando "equipe" pelo filtro. A ficha do resultado mostra "Sem equipe" numa etiqueta tracejada.
  - **Na CNH, "não possui D" tira também quem tem E,** porque E habilita D (hierarquia do CTB, fixa no código, decisão de 18/11). O aviso é "Tira também quem tem uma categoria que habilita a escolhida: E habilita D.", nomeando as categorias que habilitam a escolhida.
- **O desenho novo:**
  - a busca grande, com "Pesquisar por" em pílulas dentro dela e "Buscar" ao lado;
  - os critérios como abas de pasta, nas cores do site, com o número de critérios em cada aba;
  - cada militar numa ficha, sem iniciais, com a placa da lotação de sempre ("1ª SB / 2º GB") no canto de cima;
  - o painel dos selecionados com o número grande.
- **Muda o comportamento:**
  - "Atualizar em lote" sobe para o alto do painel dos selecionados;
  - "Tirar todos" aparece nas etiquetas quando há mais de uma;
  - no celular, o painel dos selecionados vira uma barra embaixo, "N selecionados · Ver", que abre a lista por cima.
- **Fica igual:**
  - quem busca: todo militar com conta busca qualquer militar;
  - as três abas, duas só para quem tem nível de acesso;
  - a busca só sai no "Buscar" e fica no endereço; voltar da ficha traz o mesmo resultado e a mesma seleção;
  - "Selecionar estes N", agrupar, Importar, Exportar e "Atualizar em lote".
- **A ficha que abre** é a da 6.130 (item 48), se ela já estiver na main. Se não estiver, é a de hoje.

**Item 35, decisão do usuário:** "Patente" em todos os lugares da tela:
- no "Agrupar por" ("Por patente");
- no filtro e na etiqueta;
- nas fichas (Minha ficha, ficha do Pecúlio, ficha de consulta, Novo militar);
- em Configurações, onde "Postos e graduações" vira "Patentes".

Ache cada texto com `git grep -n -i "posto" apps/web/src`.

**Decisões leves minhas:**
- **A planilha de importação** continua com a coluna `POSTO/GRAD`. A importação é contrato: quem envia não precisa mudar a planilha por causa de um texto de tela. O usuário confirma de manhã. Se ele quiser mudar também a planilha, a mudança vai a uma entrega de importação.
- **"Não possui" com várias categorias de CNH:** tira quem tem qualquer uma delas ou uma categoria que a habilite.
- **O endereço** guarda os negados (`?nao=equipe,cnh`), para voltar da ficha com o mesmo resultado.
- **O glossário** ganha "Patente: o nome que a tela usa para o posto ou a graduação." A DOMÍNIO pode ajustar a redação.

**Mockup quase gabarito:** fidelidade máxima, com cada desvio listado e a razão dele. Ative a skill de design front-end.

**Dados:** nada pessoal nos testes; nomes e matrículas fictícios, nunca `990xxx-x`.

## Review Focus

1. **"Equipe: não Alfa" com 3 da Alfa, 2 da Bravo e 1 sem equipe:** vêm os 3 que não são da Alfa, o sem equipe incluído. O teste fica na Task 1.
2. **"CNH: não possui D":** tira quem tem D e quem tem E; quem tem só B ou C vem; quem tem só A vem (A é isolada). O teste fica na Task 1.
3. **"Jornada: Pronto" e "Equipe: não Alfa" juntos:** os dois valem ao mesmo tempo (e). O teste fica na Task 1.
4. **Voltar da ficha** com um filtro negado: o "Não possui" continua marcado, e o resultado é o mesmo. O teste fica na Task 2.
5. **Celular, 390 px:** a barra "N selecionados · Ver" não cobre o último militar da lista, e nada rola para o lado. A conferência é pela foto da Task 4.

---

### Task 1: A busca com os negados

**Files:**
- Modify: `pacotes/contratos/src/consulta.ts` e `apps/api/src/visao/busca.ts`
- Test: `apps/api/test/busca-negados.test.ts`

**Interfaces:**
- Produces: `FiltroNegavel` e `FiltrosDaBusca.negados`.

- [ ] **Step 1: Os testes que falham.**
  - Review Focus 1, 2 e 3;
  - `o negado sem o filtro preenchido é ignorado`;
  - `"Patente: não Cel" tira só os coronéis`.
- [ ] **Step 2:** Rode `pnpm --filter api test -- busca-negados`. Esperado: FALHA.
- [ ] **Step 3: Implemente.**
  - Cada critério negado vira `not coalesce(<critério>, false)`, para que o militar sem o dado venha.
  - A CNH usa a hierarquia que já existe no código (`git grep -n "habilita" pacotes`).
- [ ] **Step 4:** Rode e rode `pnpm --filter api test`. Esperado: PASSA.
- [ ] **Step 5: Commit.** `6.135: a busca aceita "não possui" nos filtros de valor`.

### Task 2: O Pecúlio Geral novo

**Files:**
- Modify: a rota `peculio_.pesquisar.tsx` e os componentes de `componentes/peculio/` listados em Architecture
- Test: `apps/web/src/__testes__/peculio-geral.test.tsx`; ajuste `pesquisar-filtros.test.tsx` e os outros que o desenho quebrar

- [ ] **Step 1: Os testes que falham.**
  - `"Não possui" deixa a borda vermelha e escreve o que inclui`;
  - `a etiqueta diz "Equipe: não Alfa"`;
  - `o aviso da CNH nomeia a categoria que habilita`;
  - `"Tirar todos" aparece com duas etiquetas ou mais`;
  - `"Atualizar em lote" fica no alto do painel`;
  - Review Focus 4.
- [ ] **Step 2:** Rode. Esperado: FALHA.
- [ ] **Step 3: Implemente pelo mockup.** Todas as funções de hoje ficam; confira uma por uma, pela lista "Fica igual".
- [ ] **Step 4:** Rode e rode `pnpm --filter web test`. Esperado: PASSA.
- [ ] **Step 5: Commit.** `6.135: o Pecúlio Geral novo`.

### Task 3: "Patente" na tela

**Files:**
- Modify: os textos achados por `git grep -n -i "posto" apps/web/src` (rótulos, `aria-label`, Configurações) e `docs/negocio/glossario.md`
- Test: ajuste os testes que procuram os textos antigos

- [ ] **Step 1: O teste que falha.** `Configurações mostra "Patentes"`, e `"Agrupar por" oferece "Por patente"`.
- [ ] **Step 2:** Rode. Esperado: FALHA.
- [ ] **Step 3:** Troque os textos. Não mexa nos nomes do código nem na planilha de importação.
- [ ] **Step 4:** Rode `pnpm --filter web test`. Esperado: PASSA.
- [ ] **Step 5: Commit.** `6.135: "Patente" no lugar de "Posto"`.

### Task 4: Fechamento

- [ ] **Step 1:** Rode `pnpm test && pnpm typecheck && pnpm build:vercel`. Esperado: tudo verde.
- [ ] **Step 2:** No site local com dados fictícios, em 1440 e 390 px, faça a busca do mockup ("2º GB" e "Equipe: não Alfa") e fotografe ao lado do mockup.
- [ ] **Step 3:** Revisão pelo Opus medium. Envie a branch e o resumo à PLANEJAMENTO, com os desvios do mockup.
