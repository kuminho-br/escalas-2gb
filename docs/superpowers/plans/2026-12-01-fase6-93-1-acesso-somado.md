# 6.93.1 Acesso somado (hierarquia + competência): plano de implementação

> **Para quem executa:** SUB-SKILL OBRIGATÓRIA: use superpowers:subagent-driven-development (recomendada) ou superpowers:executing-plans para executar este plano tarefa a tarefa. Os passos usam caixas (`- [ ]`) para o acompanhamento.

**Objetivo:** o acesso passa a ser a soma de dois poderes, a hierarquia e a competência, sem que um reduza o outro.
- O poder hierárquico (o nível de acesso numa unidade vale para ela e as de baixo, em todos os assuntos) vale sozinho.
- O poder funcional (a competência) soma alcances.
- O alcance ganha a opção "só a unidade".
- As telas da ficha e a lista do Pecúlio passam a obedecer à soma. É isso que resolve a Seção de Pessoal, que hoje só edita a própria árvore.

**Arquitetura:**
- **Uma função só, `podeNoAssunto`,** diz sim quando a pessoa é administrador, ou quando a hierarquia vale, ou quando qualquer competência que ela alcança cobre o alvo.
- **A competência perde o tipo "a própria árvore",** porque a hierarquia já faz isso. Fica só a unidade fixa, com a marca "Inclui as unidades de baixo".
- **As rotas da ficha e da lista do Pecúlio** deixam de pedir "nível na lotação" e passam a perguntar o assunto.

**Tecnologia:** API Hono + Postgres (PGlite nos testes), contratos zod, React 19, Vitest + Testing Library.

**Spec:**
- a spec `docs/superpowers/specs/2026-11-30-estrutura-e-competencias-design.md`, mais as decisões do usuário de 1/12/2026 registradas em `docs/decisoes.md` neste plano;
- o plano anterior, `docs/superpowers/plans/2026-11-30-estrutura-e-competencias.md`, entrega 6.93.

Este plano muda três pontos da 6.93:
1. a hierarquia vale sem competência;
2. as competências se somam, em vez de valer só a mais próxima;
3. o alcance pode ser "só a unidade".

## Restrições gerais

- Branch `fase6-93-1-acesso-somado`, a partir da main depois da 6.94. Uma entrega e um PR.
- Migração `0063_acesso_somado.sql`: uma transação só, idempotente e sem `public.`.
- **As regras da soma** (usuário, 1/12/2026):
  - **Poder hierárquico:** quem tem nível de acesso (auxiliar administrativo ou gestor) numa unidade age sobre ela e as de baixo, em todos os assuntos, sem competência cadastrada.
  - **Poder funcional:** a competência (unidade C, assunto, alcance A, "inclui as de baixo" sim ou não, vigência) vale para quem tem nível em C ou numa unidade abaixo de C. Ela cobre o alvo lotado em A, e nas de baixo de A só quando "inclui as de baixo" está marcado.
  - **Soma:** a pessoa pode se qualquer um dos dois vale. Nenhuma competência reduz o que a hierarquia dá, nem o que outra competência dá.
- **Camada 3 = A** (usuário, 1/12/2026):
  - o auxiliar opera o assunto;
  - o gestor também mexe nas configurações do módulo, na estrutura, nos níveis de acesso e nas competências;
  - o militar comum fica com a parte pública (Minha ficha, Visualização e Consulta, por "Quem vê o quê").
  - Nenhum papel novo e nenhuma regra nova de papel.
- **Assunto = módulo,** como está (Pecúlio, Escalas e Instrução). A ligação entre assunto e módulo é evolução futura e fica fora deste plano.
- **O efetivo das escalas não muda** (é a 6.95). O militar externo continua sendo quem não está lotado na unidade.
- **Textos fixos:**
  - na competência: "Alcance" e "Inclui as unidades de baixo";
  - a recusa: "Você não cuida do Pecúlio deste militar.", como hoje;
  - o seletor da lista: "Pecúlio de".
- **Testes:** nada de dado pessoal real. Nomes fictícios e matrículas `100xxx-x`.
- **Tela:** ative a skill de design front-end (frontend-design) e confira em 1440, 768 e 390 px.
- **Antes de entregar:** `pnpm test && pnpm typecheck && pnpm build:vercel`.
- **Modelos:** execução no Sonnet (high) e revisão no Opus (medium), com o modelo explícito, sem trocar no meio.

## Foco da revisão

1. **Ninguém perde acesso.** A migração apaga as competências "a própria árvore", inclusive as três da raiz. Isso não pode tirar nada de ninguém, porque a hierarquia passa a dar o mesmo. O teste compara a regra da 6.93 com a nova, nos perfis do Laboratório e na tabela de casos que a 6.93 montou. O resultado esperado é igual ou maior, nunca menor.
2. **A dona edita o GB inteiro pelas telas.** Quem tem nível na Seção de Pessoal, com a competência Pecúlio sobre o 2º GB (inclui as de baixo), consegue:
   - editar o Pecúlio e os afastamentos de um militar da 6ª SB;
   - mudar a situação dele;
   - listar o Pecúlio do 2º GB.

   O auxiliar da 6ª SB continua editando a 6ª SB pela hierarquia.
3. **"Só a unidade".** A competência sobre o 2º GB sem as de baixo cobre só quem está lotado direto no 2º GB, e não os militares da 6ª SB.
4. **Campos da escala na ficha** (motorista e CNH): seguem o assunto Escalas, e não o Pecúlio. Quem só tem o Pecúlio de um militar não muda os dados de escala dele, e quem só tem Escalas não muda o Pecúlio.
5. **Sem lotação e com unidade extinta.** O militar sem lotação continua só com o administrador, como hoje. A competência sobre uma unidade extinta continua cobrindo quem ainda está lotado nela.

---

### Tarefa 1: a migração e a regra da soma

**Arquivos:**
- Criar: `apps/api/banco/migracoes/0063_acesso_somado.sql`
- Modificar: `apps/api/src/cadastros/competencia-em-vigor.ts` (sai `competenciaEmVigor` do "mais próxima vence"; entra a leitura somada) e `apps/api/src/acesso.ts` (`podeNoAssunto`)
- Modificar: `pacotes/contratos/src/estrutura.ts` (`Competencia` e `NovaCompetencia`: sai `alcance`, `alcanceUnidadeId` vira obrigatório e entra `incluiAbaixo: boolean`)
- Teste: `apps/api/test/migracao-0063.test.ts` e `apps/api/test/acesso-por-competencia.test.ts` (reescrever os casos de "mais próxima vence")

O que a migração faz:
1. Acrescenta `competencia.inclui_abaixo boolean not null default true`.
2. Apaga as linhas com `alcance = 'propria_arvore'` e avisa com `raise notice` quantas apagou. No banco real são três, as da carga da raiz.
3. Tira a coluna `alcance` e põe `alcance_unidade_id` como `not null`.
4. Troca o `exclude` para `(unidade_id, assunto, alcance_unidade_id, daterange(desde, ate, '[]'))`. Duas competências do mesmo assunto na mesma unidade passam a ser permitidas com alcances diferentes. Só a repetição do mesmo alcance, com período sobreposto, é recusada.

**Interfaces:**
- Produz:
  ```ts
  podeNoAssunto(c, usuarioId, assunto, alvo: { militarId } | { unidadeId }, hoje): Promise<boolean>
  ```
  Uma consulta só, que responde sim nestes casos:
  - a pessoa é administrador;
  - a pessoa tem nível vigente (`CADASTRO`) numa unidade N acima da unidade do alvo, ou na própria (a hierarquia, que é o `temPapel` de hoje);
  - existe uma competência vigente K com estas condições:
    - o assunto de K é o assunto pedido;
    - a unidade de K está acima de N, ou é a própria N;
    - quando `K.inclui_abaixo` é verdadeiro, o alvo está na árvore de `K.alcance_unidade_id`;
    - quando é falso, o alvo é a própria `K.alcance_unidade_id`.
- Produz:
  ```ts
  alcancesDe(c, usuarioId, assunto, hoje): Promise<{ unidadeId: string; incluiAbaixo: boolean; origem: 'hierarquia' | 'competencia' }[]>
  ```
  Devolve todos os alcances da pessoa naquele assunto. As telas e o `/api/eu` usam essa função.

- [ ] **Passo 1: os testes que falham**
  - `it('a 0063 apaga as competências da própria árvore e roda duas vezes')`
  - `it('a hierarquia vale sem competência: o auxiliar da 6ª SB cuida do Pecúlio da 6ª SB')`
  - `it('as competências se somam: a SP, com Pecúlio sobre o 2º GB, cuida da 6ª SB, e o auxiliar da 6ª SB continua cuidando')`
  - `it('a competência vale para quem tem nível na unidade dela e nas de baixo')`
  - `it('"só a unidade" não cobre as de baixo')`
  - `it('duas competências do mesmo assunto na mesma unidade, com alcances diferentes, convivem; o mesmo alcance sobreposto é recusado')`
  - `it('ninguém perde acesso em relação à 6.93')`: perfis do Laboratório e tabela de casos
- [ ] **Passo 2:** rodar `pnpm --filter api test migracao-0063 acesso-por-competencia`. Esperado: FALHA.
- [ ] **Passo 3:** implementar.
- [ ] **Passo 4:** rodar `pnpm --filter api test`. Esperado: PASSA.
  - Os testes que usavam `secaoSemPeculioProprio` para reduzir o acesso de uma seção (a regra "mais próxima vence") precisam ser revistos: com a soma, a hierarquia sempre dá o próprio Pecúlio. Ajuste o que eles afirmam e registre isso no resumo.
- [ ] **Passo 5:** commit `6.93.1: o acesso é a soma da hierarquia e da competência`.

### Tarefa 2: as telas da ficha e a lista do Pecúlio obedecem à soma

**Arquivos:**
- Modificar: `apps/api/src/cadastros/militares.ts`.
  - **A porta da ficha (~l.290-310):** hoje é `exigirPapel(c, u, CADASTRO)` nas unidades de lotação do militar. Passa a abrir quando `podeNoAssunto` diz sim para `peculio` ou para `escalas` sobre o militar.
  - **Os campos:** os do Pecúlio (`CAMPOS_DO_PECULIO`), os afastamentos e a situação exigem `peculio`. Os campos da escala (motorista e CNH) exigem `escalas`.
  - **A lista (`GET /unidades/:u/peculio`, l.443):** passa a abrir para quem tem `podeNoAssunto('peculio', { unidadeId: u })`, e não para quem tem o papel em `u`.
- Modificar: `apps/api/src/cadastros/alterar-situacao.ts` e `apps/api/src/importacao/peculio.ts:211`, que passam a usar `podeNoAssunto` no lugar de `temPapel`, onde a decisão é sobre o Pecúlio.
- Modificar: a rota do `/api/eu`. O campo `assuntos` passa a vir de `alcancesDe`, com `{ assunto, unidadeId, incluiAbaixo, origem }`.
- Modificar: o site, no "Pecúlio da unidade" (`apps/web/src/routes/_app/peculio.tsx`).
  - Quando a pessoa tem o Pecúlio sobre mais de uma árvore (a própria e o 2º GB), aparece o seletor "Pecúlio de", com a sigla de cada alcance.
  - Vem marcado o maior alcance que contém a unidade de trabalho; se nenhum contém, o primeiro.
  - A lista e o filtro de lotação usam o alcance escolhido.
- Teste: `apps/api/test/peculio-da-dona.test.ts` e `apps/web/src/__testes__/peculio-da-unidade.test.tsx`

- [ ] **Passo 1: os testes que falham**
  - `it('a SP edita o Pecúlio de um militar da 6ª SB pela ficha')`: PATCH de um campo do Pecúlio dá 200
  - `it('a SP inclui um afastamento de um militar da 6ª SB')`
  - `it('a SP muda a situação de um militar da 6ª SB')`
  - `it('a SP lista o Pecúlio do 2º GB')`
  - `it('quem só tem o Pecúlio não muda motorista e CNH; quem só tem Escalas não muda o Pecúlio')`
  - `it('o /api/eu traz os alcances da hierarquia e das competências')`
  - `it('o seletor "Pecúlio de" aparece com mais de um alcance e troca a lista')`
- [ ] **Passo 2:** rodar os testes. Esperado: FALHA.
- [ ] **Passo 3:** implementar.
- [ ] **Passo 4:** rodar a suíte da API e do site. Esperado: PASSA.
- [ ] **Passo 5:** commit `6.93.1: a ficha e a lista do Pecúlio obedecem à soma`.

### Tarefa 3: a competência na tela Estrutura, com "Inclui as unidades de baixo"

**Arquivos:**
- Modificar: a seção "Competências" da Estrutura (a da 6.93) e as rotas `POST`/`PATCH` de `apps/api/src/cadastros/competencias.ts`
- Teste: `apps/web/src/__testes__/estrutura.test.tsx` e `apps/api/test/competencias.test.ts`

O que muda:
- **"A própria árvore" sai das opções.** O alcance é sempre uma unidade, escolhida na árvore, e vem preenchido com a unidade assessorada, como hoje.
- **A caixa "Inclui as unidades de baixo"** vem marcada. A lista mostra "{sigla} e as de baixo" ou "só {sigla}".
- **A lista de competências** continua mostrando as próprias e as herdadas, mas a etiqueta "não vale aqui" sai, porque agora todas somam.

- [ ] **Passo 1: os testes que falham**
  - `it('o alcance é uma unidade, com "Inclui as unidades de baixo" marcada')`
  - `it('desmarcada, a lista mostra "só {sigla}"')`
  - `it('não há mais a opção "A própria árvore"')`
- [ ] **Passo 2:** rodar os testes. Esperado: FALHA.
- [ ] **Passo 3:** implementar.
- [ ] **Passo 4:** rodar os testes. Esperado: PASSA. Conferir nas três larguras.
- [ ] **Passo 5:** commit `6.93.1: a competência na Estrutura, com "Inclui as unidades de baixo"`.

### Entrega

- [ ] `pnpm test && pnpm typecheck && pnpm build:vercel` com saída 0.
- [ ] Enviar a branch e o resumo à PLANEJAMENTO, avisando que a 0063 deve ser aplicada no merge. Antes, a PLANEJAMENTO conta no banco real, só lendo, as competências "a própria árvore" que a migração vai apagar.
