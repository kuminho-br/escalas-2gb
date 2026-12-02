# 6.98.3: a unidade nas tabelas do mês — plano de implementação

> **Para quem executa:** SUB-SKILL OBRIGATÓRIA: use superpowers:executing-plans (ou superpowers:subagent-driven-development) para executar este plano tarefa a tarefa. Os passos usam caixas (`- [ ]`) para o acompanhamento.

**Objetivo:** preparar a escala para ser usada por mais de uma unidade. A alocação, a remoção, o estado da escala, a prévia e o dia vermelho passam a guardar a unidade em que foram lançados. As leituras passam a usar essa coluna, e não o dono do serviço ou da escala. **Nada muda na tela nem no comportamento:** é o alicerce da 6.98.4, quando serviços, guarnições e escalas passam a descer.

**Arquitetura:**
- **Banco:** a migração 0066 acrescenta `unidade_id` às cinco tabelas e a preenche com a dona da escala de cada linha, que é a unidade de hoje. As chaves do mês passam a incluir a unidade. Um gatilho preenche a coluna quando quem grava não a manda, e outro confere que a unidade é a dona da escala ou uma de baixo dela.
- **API:** toda consulta que descobre a unidade de uma dessas linhas por `s.unidade_id` (serviço) ou `e.unidade_id` (escala) passa a ler a coluna da própria linha.

**Tecnologia:** Postgres (PGlite nos testes), Hono, TypeScript e Vitest.

**Spec:** `docs/superpowers/specs/2026-12-01-heranca-de-configuracoes-design.md`, escolha de base 3 e parte 6.98.3. Na revisão de 01/12, a antiga 6.98.3 foi dividida em duas: esta, sem mudança visível, e a 6.98.4.

## Restrições gerais

- Branch `fase6-98-3-unidade-nas-tabelas-do-mes`, a partir da `origin/main` com a 6.98.2 mesclada. Uma entrega, um PR.
- **Migração 0066:**
  - vale para o real e para o espelho, sem o prefixo `public.`;
  - é idempotente e roda numa transação só;
  - **não apaga nem muda** nenhuma linha além de preencher a coluna nova;
  - se alguma linha ficar sem unidade (escala sem dona), falha inteira com a mensagem "Linha de <tabela> sem escala: confira antes de migrar.".
- **O comportamento não muda.** A suíte inteira de hoje passa sem mudar nenhum teste antigo, exceto os de migração que conferem chaves (ver Tarefa 1).
- **As consultas de cadastro** (a lista de serviços, escalas e guarnições da unidade) **não mudam nesta entrega**: mudam na 6.98.4.
- Nada de dado pessoal real em teste.
- Antes de entregar: `pnpm test && pnpm typecheck && pnpm build:vercel`.
- Execução no Sonnet (high) e revisão no Opus (medium), com o modelo explícito, sem trocar no meio.

## Foco da revisão

1. **Preenchimento no banco real:** cada linha recebe a dona da escala. A contagem por unidade antes e depois é a mesma. O teste da migração confere isso com dados de duas unidades.
2. **Gravar sem mandar a unidade** (testes antigos, scripts, o Laboratório): o gatilho preenche com a dona da escala, e nada quebra.
3. **Unidade que não é a dona nem está abaixo dela:** é recusada no banco com "A unidade precisa ser a dona da escala ou uma de baixo dela.".
4. **O estado da escala por unidade:** duas unidades podem ter, no mesmo mês e na mesma escala, estados diferentes (uma em prévia, outra publicada). Hoje isso não acontece, mas a chave já permite.
5. **Consulta esquecida:** a revisão procura `s.unidade_id` e `e.unidade_id` nos arquivos listados na Tarefa 2. Cada um que sobrar precisa de um motivo escrito no comentário: é de cadastro, ou é a dona da escala de propósito.

---

### Tarefa 1: a migração 0066

**Arquivos:**
- Criar `apps/api/banco/migracoes/0066_unidade_nas_tabelas_do_mes.sql`. Para cada tabela em `alocacao`, `remocao`, `escala_estado`, `escala_previa` e `dia_vermelho`:
  1. `add column if not exists unidade_id uuid references unidade (id)`;
  2. preencher: `update <t> x set unidade_id = e.unidade_id from escala e where e.id = x.escala_id and x.unidade_id is null`;
  3. conferir que não sobrou linha nula; senão, `raise exception` com a frase das Restrições;
  4. `alter column unidade_id set not null`;
  5. o índice `<t>_unidade` em `(unidade_id)`.
- As chaves mudam:
  - `escala_estado`: a chave primária passa de `(escala_id, mes)` a `(escala_id, unidade_id, mes)`;
  - `escala_previa`: de `(escala_id, mes)` a `(escala_id, unidade_id, mes)`;
  - `dia_vermelho`: de `(escala_id, dia)` a `(escala_id, unidade_id, dia)`.
  
  Derrube e recrie a restrição pelo nome que o catálogo dá, de forma idempotente. As chaves únicas de `alocacao` e `remocao`, `(militar_id, data, servico_id, turno_id)`, ficam como estão: o militar não tem o mesmo turno duas vezes em unidades diferentes.
- Os gatilhos, uma função para as cinco tabelas, `before insert or update of unidade_id, escala_id`:
  - com `new.unidade_id` nulo, preenche com `escala.unidade_id`;
  - recusa quando a unidade não é a dona da escala nem está abaixo dela (`dona.caminho @> new_unidade.caminho`), com "A unidade precisa ser a dona da escala ou uma de baixo dela.".
- Teste: `apps/api/test/migracao-0066.test.ts`:
  - `it('preenche a unidade com a dona da escala, nas cinco tabelas')`, com linhas de duas unidades;
  - `it('rodar de novo não muda nada')`;
  - `it('gravar sem a unidade preenche com a dona da escala')`;
  - `it('a unidade de outro ramo é recusada')`;
  - `it('a unidade de baixo da dona é aceita')`;
  - `it('o estado da escala aceita duas unidades no mesmo mês')`;
  - `it('vale no espelho do Laboratório')`.
- Ajustar os testes de migração antigos (`migracao-0037`, `migracao-0046` e outros) **só** onde eles conferem a chave antiga depois de rodar todas as migrações.

- [ ] **Passo 1:** escrever o teste da migração. Esperado: FALHA.
- [ ] **Passo 2:** escrever a migração.
- [ ] **Passo 3:** rodar `pnpm --filter api test migracao`. Esperado: PASSA.
- [ ] **Passo 4:** rodar `pnpm --filter api test`. Esperado: tudo verde, porque o gatilho cobre quem grava sem a unidade.
- [ ] **Passo 5:** commit `6.98.3: a unidade nas tabelas do mês (migração 0066)`.

### Tarefa 2: as leituras e as gravações usam a coluna

**Regra:** em toda consulta que descobre a unidade de uma alocação, remoção, estado, prévia ou dia vermelho pelo serviço (`s.unidade_id`) ou pela escala (`e.unidade_id`), troque pela coluna da linha (`a.unidade_id`, `r.unidade_id` e assim por diante). Quando a consulta filtra "as alocações da unidade", o filtro vira `a.unidade_id = $n`, e o `join` no serviço continua só se ela usar outro campo do serviço.

**Gravações:** os `insert` em `escala/alocacoes.ts` (3), `escala/estado.ts`, `escala/rotas.ts` e `oficiais/rotas.ts` (3) passam a mandar `unidade_id` explícito, a unidade da rota. Nesta entrega, ela é sempre a dona da escala. A chave das conferências de `on conflict` do estado e da prévia passa a incluir a unidade.

**Arquivos:** os que hoje leem `s.unidade_id` ou `e.unidade_id` ligados às tabelas do mês. São os da contagem de 01/12; confirme com `git grep -nE "\b(s|e|es|sv)\.unidade_id\b" -- apps/api/src`:
- `acesso.ts:212-222`, `unidadeDoRegistro`: as entradas `alocacao`, `remocao` e `acumulo` passam a ler `a.unidade_id` ou `r.unidade_id`. A de `turno` continua pelo serviço, porque é cadastro.
- `escala/`: `leitura.ts`, `horarios.ts`, `alocacoes.ts`, `lote.ts`, `passado.ts`, `visibilidade.ts`, `visualizacao-rotas.ts`, `trocar.ts`, `pre-escala.ts` e `estado.ts`.
- `grade/`: `grade.ts` e `dia.ts`.
- `efetivo/`: `efetivo-do-dia.ts`, `meta.ts` e `rotas.ts`.
- `permutas/permutas.ts`, `voluntariado/leitura.ts`, `oficiais/leitura.ts` e `instrucoes/aplicacao.ts`.
- `importacao/peculio.ts` e `importacao/cotas.ts`.
- `cadastros/cota-do-servico.ts` e `cadastros/equipes.ts`. Nestes, só onde lê alocação; o resto é cadastro e fica.

Onde a consulta lista **cadastro** (os serviços, escalas ou guarnições da unidade, como `select id, nome from escala where unidade_id = $1`), ela fica como está.

- Teste: a suíte atual é a prova de que nada mudou. Acrescente `apps/api/test/unidade-nas-tabelas-do-mes.test.ts`:
  - `it('a alocação gravada pela rota leva a unidade da rota')`;
  - `it('a Grade lê as alocações pela unidade da linha')`: uma alocação com `unidade_id` de uma seção filha da dona aparece na Grade da filha e não na da dona. Monte o caso direto no banco: nesta entrega, nenhuma rota grava assim.
  - `it('o estado da escala é por unidade')`: publicar a escala na dona não publica na filha.

- [ ] **Passo 1:** escrever os três testes. Esperado: FALHAM.
- [ ] **Passo 2:** trocar as leituras e as gravações, arquivo a arquivo.
- [ ] **Passo 3:** rodar `pnpm --filter api test`. Esperado: tudo verde.
- [ ] **Passo 4:** rodar `git grep -nE "\b(s|e|es|sv)\.unidade_id\b" -- apps/api/src`. Cada linha que sobrou é de cadastro, ou tem o comentário que explica por que fica.
- [ ] **Passo 5:** commit `6.98.3: as leituras e gravações do mês usam a unidade da linha`.

### Entrega

- [ ] `pnpm test && pnpm typecheck && pnpm build:vercel` com saída 0.
- [ ] Enviar a branch e o resumo à PLANEJAMENTO, avisando da migração 0066 e da contagem de linhas preenchidas no teste.
