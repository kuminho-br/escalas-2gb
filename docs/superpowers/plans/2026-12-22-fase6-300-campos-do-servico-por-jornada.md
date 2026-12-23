# 6.300 — Herança e especialização, etapa 1: os campos novos, com o comportamento igual — plano

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task (com frontend-design:frontend-design no task 4). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** a etapa 1 da migração da herança.
- Entram três campos: o "Serviço do rodízio das equipes", o "Serviço Administrativo" e o "Serviço Operacional".
- Eles vêm preenchidos com o Pronto, o Expediente e o Saldo que cada unidade enxerga hoje.
- A API passa a ler os campos onde hoje decide pelo nome. **Nenhum resultado muda.**

**Architecture:**
- Uma tabela nova guarda, por unidade, qual serviço cumpre cada papel. O valor que vale é o da unidade mais próxima, subindo a árvore.
- Uma função da API, `servicosDosPapeis(c, unidadeId)`, resolve os três papéis de uma vez. As leituras que hoje comparam o nome passam a comparar o id.
- O motor (`pacotes/dominio`) **não muda** nesta etapa. Os casos gravados do protótipo usam o nome, e o nome no motor sai na etapa 5.

**Tech Stack:** Postgres, Hono, zod, React e Vitest.

**Spec:** `docs/superpowers/specs/2026-12-22-heranca-especializacao-generalizacao-design.md`, seção 7, a tabela e "O que hoje é do Expediente", e seção 9, "Etapa 1".

## Global Constraints

- **Migração 0128** (`0128_servico_do_papel.sql`), idempotente e sem prefixo de esquema.
  - A tabela `servico_do_papel`, com as colunas:
    - `unidade_id uuid not null references unidade (id)`;
    - `papel text not null check (papel in ('rodizio', 'administrativo', 'operacional'))`;
    - `servico_id uuid not null references servico (id)`;
    - `primary key (unidade_id, papel)`.
  - Ela ganha o gatilho de auditoria (`registrar_auditoria`).
  - **O preenchimento** é por unidade, com o serviço que a resolução pelo nome dá hoje:
    - o serviço próprio de nome Pronto, Expediente ou Saldo (com o mesmo `lower(btrim())` de `cadastros/heranca.ts`) ou, sem ele, o da unidade de cima mais próxima;
    - a linha só é gravada na unidade onde o resultado difere do da unidade de cima. A raiz (CBMPE) sempre tem as três.
  - Rodízio = Pronto; administrativo = Expediente; operacional = Saldo.
- **Comportamento igual.** Toda leitura trocada tem um teste que roda a mesma carga antes e depois e compara a saída inteira.
  - A carga inclui uma unidade com a cópia própria do Saldo e do Expediente.
  - Ela inclui também uma unidade sem cópia, que usa as de cima.
- **O papel vale pela unidade do registro:** a alocação pela `alocacao.unidade_id`, a escala pela unidade dela e o militar pela lotação no dia. É o que deixa as cópias de hoje funcionarem até as fusões (etapa 3).
- **Fica para outras etapas:** a chave da cota do JES (`chave-da-cota.ts`, até a etapa 3), `SERVICOS_FIXOS`, a coluna `fixo`, `cadastros/heranca.ts` e o nome no motor (etapa 5).
- **Os pontos trocados nesta etapa** (a seção 7 da spec e o que achei a mais):
  - o Expediente → `administrativo`: `afastamento-e-escala.ts`, `alocacoes.ts` (~257 e ~469), `servicos.ts` (~170), `horarios.ts`, `painel-do-mes/painel.ts`, `pre-escala.ts` (`planejarExpediente`) e `escala/adjunto-do-dia.ts` (~26, não está na spec);
  - o Pronto do rodízio → `rodizio`: `elegibilidade.ts` (~276);
  - o Saldo → `operacional`: `escala/cota-de-saldo.ts` (~29, não está na spec, decisão da PLANEJAMENTO);
  - `SUBSTITUEM_EXPEDIENTE` (o padrão do motor): a API passa sempre `tiramDoExpediente` pela marca `servico.tira_do_expediente`, e o padrão do motor fica até a etapa 5;
  - no site, `apps/web/src/lib/afastamentos.ts` e `routes/_app/servicos/$id.tsx`: a API manda a marca `ehAdministrativo` (ou o id do papel) no que já devolve, e o site deixa de ler o nome.
  - Procure de novo, com `grep`, `ehExpediente`, `ehPronto`, `ehSaldo` e `lower(btrim(` com `'expediente' | 'pronto' | 'saldo'` em `apps/`. Liste no resumo o que sobrou e por quê.

## Review Focus

1. **Unidade abaixo de uma que tem cópia própria.** Ela herda a cópia da unidade de cima mais próxima, não a do CBMPE, como hoje.
2. **Serviço renomeado depois da migração.** Se alguém renomeia "Expediente" para "Expediente Adm", tudo continua igual: o campo aponta para o id. É o ganho da etapa, e um teste prova.
3. **Pré-escala do Adm com feriado de unidade de cima, afastamento e o serviço que tira do expediente.** As saídas iguais, dia a dia, numa carga de um mês.
4. **O tráfego.** `servicosDosPapeis` é uma consulta só por pedido (uma CTE com o caminho da unidade). Os `trafego-*` não podem subir mais que uma consulta nas rotas trocadas.
5. **Unidade criada depois da migração.** Ela não tem linha e herda da de cima. Nada precisa ser gravado ao criar a unidade.

---

### Task 1: a tabela, o preenchimento e a resolução

**Files:**
- Create: `apps/api/banco/migracoes/0128_servico_do_papel.sql`, `apps/api/src/cadastros/servico-do-papel.ts`
- Test: `apps/api/test/migracao-0128.test.ts`, `apps/api/test/servico-do-papel.test.ts`

**Interfaces:**
- Produces:
  - `type PapelDoServico = 'rodizio' | 'administrativo' | 'operacional'`;
  - `servicosDosPapeis(c: Consulta, unidadeId: string): Promise<Record<PapelDoServico, string | null>>`;
  - `servicosDosPapeisSql(papel: PapelDoServico, unidadeSql: string): string`, um trecho de SQL que dá o id, para as consultas que filtram em lote (a pré-escala e o painel).

- [ ] **Step 1:** os testes:
  - a migração na carga com cópias preenche as linhas certas e grava só onde difere;
  - `servicosDosPapeis` dá a cópia na unidade que a tem, a de cima nas filhas e a do CBMPE nas outras;
  - a segunda execução da 0128 não falha nem duplica.
- [ ] **Step 2:** ver falhar. **Step 3:** implementar. **Step 4:** testes verdes. **Step 5:** commit.

### Task 2: o Expediente pelo papel (API)

**Files:** os arquivos do Expediente nas Global Constraints, com os testes de cada um (pré-escala, afastamento, alocações, horários, painel e adjunto).

- [ ] **Step 1:**
  - o teste de comportamento igual da pré-escala do Adm num mês, com a lista "O que hoje é do Expediente" da spec, itens 1 a 9;
  - um teste por ponto trocado;
  - o teste do Review Focus 2: renomear o serviço e conferir a mesma saída.
- [ ] **Step 2:** ver falhar o teste do renomear, porque hoje o nome manda. **Step 3:** trocar cada ponto pela comparação com o id do papel `administrativo`. **Step 4:** a suíte da API e os `trafego-*` verdes. **Step 5:** commit.

### Task 3: o rodízio, o Saldo e o "tira do expediente" (API)

**Files:** `escala/elegibilidade.ts`, `escala/cota-de-saldo.ts` e o ponto da API que monta as opções do choque (onde se chama o motor sem `tiramDoExpediente`).

- [ ] **Step 1:** os testes:
  - as listas de candidatos do Pronto iguais antes e depois;
  - a cota de saldo igual;
  - o renomear do Pronto e do Saldo dá a mesma saída;
  - o choque com o Saldo igual, agora pela marca.
- [ ] **Step 2:** ver falhar. **Step 3:** implementar. **Step 4:** testes verdes. **Step 5:** commit.

### Task 4: os campos na tela e o site sem o nome

**Files:**
- Modify: `apps/web/src/routes/_app/configuracoes-da-escala.tsx` (a aba Equipes), `apps/web/src/lib/afastamentos.ts`, `apps/web/src/routes/_app/servicos/$id.tsx`
- Modify, para a leitura e a gravação: `apps/api/src/cadastros/equipes.ts` (ou um arquivo novo de rotas) e `pacotes/contratos`
- Test: os testes dessas telas

**Interfaces:**
- Produces:
  - `GET /api/unidades/:u/servicos-dos-papeis` → `{ papel, servicoId, servico, deQuem: string }[]`;
  - `PUT` do mesmo endereço, só para o administrador na raiz, como as outras configurações que só o CBMPE define, e recusado com a trava do assunto `equipes` ativa.

- [ ] **Step 1:** os testes.
  - Na aba Equipes aparecem "Serviço do rodízio das equipes", no bloco do Pronto, e "Serviço Administrativo" e "Serviço Operacional", no bloco do Adm. Cada um mostra o serviço e de quem vem: "definido pelo CBMPE" ou pela própria unidade.
  - Só o administrador na raiz troca, por uma lista de serviços ordinários. Para os outros, só leitura.
  - O site não compara mais nenhum nome de serviço.
- [ ] **Step 2:** ver falhar. **Step 3:** implementar, no estilo das outras configurações da aba. **Step 4:** testes verdes.
- [ ] **Step 5:** a documentação:
  - a RN-167 (o rodízio) e a RN-19 e a RN-142 (o Expediente) dizem "o Serviço Administrativo (hoje o Expediente)" e "o Serviço do rodízio (hoje o Pronto)";
  - o glossário ganha "Serviço Administrativo", "Serviço Operacional" e "Serviço do rodízio";
  - a linha das decisões da PLANEJAMENTO em `docs/decisoes.md`: o papel pela unidade do registro, a cota de saldo pelo Serviço Operacional, o adjunto pelo Serviço Administrativo e o motor sem mudança até a etapa 5;
  - na linha deste plano em `docs/superpowers/plans/LEIAME.md` (já existe), "em execução" vira "em produção (#)".
- [ ] **Step 6:** `pnpm test && pnpm typecheck && pnpm build:vercel`, com os `migracao-*` e `trafego-*`, verdes, e commit.
