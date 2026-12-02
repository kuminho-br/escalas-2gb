# 6.98.4: a escala do mês por unidade — plano de implementação

> **Para quem executa:** SUB-SKILL OBRIGATÓRIA: use superpowers:executing-plans (ou superpowers:subagent-driven-development) para executar este plano tarefa a tarefa. Os passos usam caixas (`- [ ]`) para o acompanhamento.

**Objetivo:** a escala do mês passa a ser da escala, da unidade e do mês, e não só da escala e do mês. Com isso, uma unidade abaixo da dona pode lançar a escala da dona com os seus próprios militares, estado, cotas e regras. **Nada muda na tela:** o site manda a unidade de trabalho, que hoje é sempre a dona. As escalas só passam a descer na 6.98.5.

**Arquitetura:**
- Toda rota da escala do mês que recebe o id da escala aceita `?unidade=<id>`:
  - sem o parâmetro, a unidade é a dona, como hoje;
  - com o parâmetro, a unidade precisa ser a dona ou estar abaixo dela.
- O acesso é conferido na unidade do mês, e não na dona.
- As rotas que recebem o id de uma alocação, remoção ou acúmulo usam a unidade da própria linha (6.98.3).
- Dentro da API, a unidade da dona (`escala.unidade_id`) deixa de ser "a unidade" da escala do mês. As funções passam a receber `unidadeId`.

**Tecnologia:** Hono, Postgres (PGlite nos testes), TypeScript, React com TanStack Query e Vitest.

**Spec:** `docs/superpowers/specs/2026-12-01-heranca-de-configuracoes-design.md`, escolha de base 3 e parte 6.98.4. Em 02/12, a antiga 6.98.4 foi dividida em duas: esta, sem mudança visível, e a 6.98.5, em que os cadastros descem.

## Restrições gerais

- Branch `fase6-98-4-escala-do-mes-por-unidade`, a partir da `origin/main` com a 6.98.3 mesclada. Uma entrega, um PR.
- **Sem migração.** A 0066 já deu a unidade às tabelas do mês, e o gatilho `unidade_do_mes` recusa a unidade fora da árvore da dona.
- **Quem chama sem a unidade não percebe mudança.** Os testes antigos passam mudando só a assinatura das funções internas, nunca o resultado esperado.
- **A ordem de escalação é configuração da escala** (`ordem_escala_versao`, por vigência), e não dado do mês. A unidade de baixo lê a da dona, e só a dona grava.
- **A rodada de cotas (Oficiais) fica só na dona:** o módulo `oficiais/` não muda. As rotas do mês já recusam a rodada nas gravações (`MSG_RODADA`).
- Frases novas, fixas:
  - `MSG_ESCALA_FORA = 'Esta escala não é desta unidade nem de uma acima dela.'` (400);
  - a escala que não existe continua com "Escala não encontrada." (404).
- Nada de dado pessoal real em teste; matrículas de teste na faixa `100xxx-x`.
- Antes de entregar: `pnpm test && pnpm typecheck && pnpm build:vercel`.
- Execução no Sonnet (high) e revisão no Opus (medium), com o modelo explícito, sem trocar no meio.

## Foco da revisão

1. **Rota esquecida:** `git grep -n "unidadeDoRegistro(dep.banco, 'escala'" -- apps/api/src/escala` só pode sobrar na ordem de escalação (PUT) e nas rotas de cadastro. As outras passam por `unidadeDoMes`. Teste: `it('cada rota do mês aceita a unidade')` (Tarefa 1), que percorre a lista de rotas.
2. **Gravação que volta a unidade para a dona:** trocar, mover no turno, voltar ao turno, devolver a remoção, desfazer a escalada e o acúmulo mantêm a `unidade_id` da linha. É o minor da 6.98.3. Teste: `it('remover, devolver, trocar e mover mantêm a unidade da linha')` (Tarefa 2).
3. **Cache do site:** a chave de cada consulta da escala do mês inclui a unidade. Sem isso, a tela mostraria o mês de outra unidade. Teste na Tarefa 4.
4. **Cota e saldo:** a meta da cota e o saldo contam as alocações da unidade do mês (`cota.unidade_id` e `a.unidade_id`), nunca as da dona. Teste: `it('a cota da seção conta só as alocações da seção')` (Tarefa 2).
5. **O passado:** o registro de alteração e a exigência de gestor usam a unidade da linha. O gestor da seção altera o passado da seção sem ser gestor da dona. Teste: `it('a escala no passado registra a unidade da seção e pede o gestor da seção')` (Tarefa 2).

---

### Tarefa 1: a unidade do mês nas rotas

**Arquivos:**
- Criar `apps/api/src/escala/unidade-do-mes.ts`.
- Mudar `apps/api/src/escala/rotas.ts` (todas as rotas `/escalas/:id/...`) e `apps/api/src/escala/visualizacao-rotas.ts` (`/visualizacao/escalas/:id/mes/:mes` e `/escalas/:id/mes/:mes/registro`).
- Teste: `apps/api/test/escala-do-mes-por-unidade.test.ts`.

**Interfaces:**
- Produz:
  - `MSG_ESCALA_FORA`;
  - `resolverUnidadeDoMes(c: Consulta, escalaId: string, pedida: string | undefined): Promise<{ unidadeId: string; donaId: string } | 'nao-encontrada' | 'fora'>`;
  - `unidadeDoMes(c: Context<AmbienteApi>, banco: Banco, escalaId: string): Promise<{ unidadeId: string; donaId: string } | Response>`. Esta lê `c.req.query('unidade')`; um valor que não é uuid é 400 "Unidade inválida.".
- As rotas passam a conferir o acesso (`exigirPapel`, `exigirLeituraDaEscala`, `temPapel(GESTAO)`) em `unidadeId`.
- As rotas com id de alocação, remoção ou acúmulo continuam por `unidadeDoRegistro` (que já é a unidade da linha). Elas devolvem `montarEscalaDoMes` dessa unidade.
- O contrato `EscalaDoMes` (`pacotes/contratos`) ganha `unidadeId: string`.

Monte o caso uma vez, em `beforeAll`, direto no banco:
- o GB é a dona da escala do Pronto, com serviço, turno A e escala;
- a 1ª SB é filha do GB e tem 2 militares lotados no Pronto;
- o 3º GB é irmão do GB, fora da árvore dele;
- usuários: escalante da 1ª SB, gestor da 1ª SB e gestor do GB.

- [ ] **Passo 1:** escrever os testes:
  - `it('sem a unidade, a escala do mês é a da dona, como antes')`: `GET /escalas/:id/mes/:mes` pelo gestor do GB, com `unidadeId` igual ao GB;
  - `it('a unidade abaixo da dona abre o mês dela')`: `?unidade=<1ª SB>` pelo escalante da 1ª SB dá 200, com `unidadeId` igual à 1ª SB;
  - `it('a unidade fora da árvore da dona é recusada')`: a escala do GB pedida com `?unidade=<3º GB>` por um administrador dá 400 com `MSG_ESCALA_FORA`;
  - `it('o escalante da seção não abre o mês da dona')`: sem `?unidade=`, o escalante da 1ª SB recebe 403;
  - `it('cada rota do mês aceita a unidade')`: percorre GET mês, pré-escala, candidatos, lote, registro, ordem e a visualização com `?unidade=<1ª SB>` pelo escalante da 1ª SB; nenhuma dá 403 nem 400.

  Esperado: FALHAM.
- [ ] **Passo 2:** escrever `unidade-do-mes.ts` e trocar a conferência de todas as rotas listadas. A ordem de escalação:
  - o GET aceita a unidade, para ler;
  - o PUT continua na dona (`unidadeDoRegistro(…, 'escala')`, `CADASTRO`), com o comentário "6.98.4: a ordem é configuração da escala; só a dona grava".
- [ ] **Passo 3:** rodar `pnpm --filter api test escala-do-mes-por-unidade`. Esperado: PASSA.
- [ ] **Passo 4:** commit `6.98.4: as rotas da escala do mês aceitam a unidade`.

### Tarefa 2: leitura, candidatos, pré-escala e gravações pela unidade do mês

**Regra:** dentro da escala do mês, todo `escala.unidade_id` que serve de "unidade da escala" passa a ser o `unidadeId` recebido. Isso vale para:
- alocações, remoções, estado e dias vermelhos (`a.unidade_id = $n`);
- militares candidatos (rastreio da unidade);
- cotas, saldo, feriados, parâmetros, horários, ciclo e equipes;
- "é gestor".

O `escala.unidade_id` continua só onde a dona é a certa: a ordem de escalação, os serviços e as guarnições vinculados à escala e o `distribuicao`.

**Arquivos e assinaturas (o `unidadeId` passa a ser obrigatório):**
- `escala/leitura.ts`: `montarEscalaDoMes(c, escalaId, mes, usuarioId, unidadeId)`.
- `escala/elegibilidade.ts`: `avaliarCandidatos(c, vaga, quem)`, com `vaga.unidadeId: string` (o tipo da vaga ganha o campo).
- `escala/pre-escala.ts`: `planejarPreEscala(c, escalaId, mes, equipeDia1Id, unidadeId)`. O insert da pré-escala em `rotas.ts` manda `unidade_id`.
- `escala/alocacoes.ts`:
  - `escalar(tx, escalaId, vaga, unidadeId)` e `escalarResolvendo(tx, escalaId, vaga, resolver, usuarioId, hoje, unidadeId)`: o insert grava `unidadeId`, e a trava e a recusa da cota são por `unidadeId`;
  - `remover`, `devolverRemocao`, `desfazerEscalada`, `moverNoTurno`, `voltarAoTurno`, `acumular` e `trocar` (`trocar.ts`) copiam a `unidade_id` da linha de origem;
  - o `on conflict` da remoção atualiza a unidade.
- `escala/estado.ts`: `estadoDoMes`, `estadoParaAlterar`, `mudarEstado`, `marcarRetificacao` e `diasVermelhosDoMes` passam a exigir `unidadeId`, e o `coalesce(..., dona)` sai. Quem chama fora da escala do mês (Grade, Efetivo, permutas, oficiais e visualização) manda a unidade que tem. O `oficiais/` manda a dona, com comentário.
- `escala/passado.ts`: `Tocado` ganha `unidadeId: string`. `tocadoDaAlocacao` e `tocadoDaRemocao` leem a `unidade_id` da linha, e as rotas montam o tocado da vaga nova com a unidade do mês. A unidade do `Alvo` (registro e exigência de gestor) é a do tocado.
- `escala/lote.ts`: `mapaDoLote(..., unidadeId)`.
- `escala/visibilidade.ts`: `podeVerEscala(c, usuarioId, escalaId, unidadeId)`.

**Testes** (no mesmo arquivo da Tarefa 1):
- `it('a seção vê só as alocações dela no mês da escala da dona')`: uma alocação do GB e uma da 1ª SB, inseridas direto, no mesmo dia e turno; o mês da 1ª SB mostra só a da 1ª SB.
- `it('os candidatos da seção são os lotados nela')`: os 2 militares da 1ª SB aparecem; um do GB, não.
- `it('escalar pela seção grava a alocação com a unidade da seção')`.
- `it('a pré-escala da seção usa os militares e o ciclo da seção')`: o ciclo da seção vem de `CICLO_DO_PRONTO_EQUIPES` pela árvore; a prévia conta só os lotados na 1ª SB.
- `it('publicar na seção não publica na dona')`: depois do POST `/publicar?unidade=<1ª SB>` pelo gestor da 1ª SB, o mês do GB continua em rascunho.
- `it('remover, devolver, trocar e mover mantêm a unidade da linha')`.
- `it('a cota da seção conta só as alocações da seção')`.
- `it('a escala no passado registra a unidade da seção e pede o gestor da seção')`.

Passos:
- [ ] **Passo 1:** escrever os testes. Esperado: FALHAM.
- [ ] **Passo 2:** trocar as assinaturas e as consultas, arquivo a arquivo. Ajuste as chamadas dos testes antigos só na assinatura.
- [ ] **Passo 3:** rodar `pnpm --filter api test`. Esperado: tudo verde.
- [ ] **Passo 4:** rodar `git grep -nE "escala\.unidade_id|e\.unidade_id" -- apps/api/src/escala apps/api/src/grade apps/api/src/efetivo`. Cada linha que sobrar tem o comentário "6.98.4: a dona, de propósito" (ordem, vínculos, distribuição) ou é de cadastro.
- [ ] **Passo 5:** commit `6.98.4: a escala do mês lê e grava pela unidade do mês`.

### Tarefa 3: a visualização e o "eu"

**Arquivos:** `escala/visualizacao-rotas.ts` e `escala/visibilidade.ts`.

- `GET /visualizacao/escalas/:mes` continua listando pela dona. A lista passa a devolver também `unidadeId`, que hoje é a dona. A lista que inclui as unidades de baixo entra na 6.98.5, com as escalas descendo.
- `GET /visualizacao/escalas/:id/mes/:mes?unidade=` mostra o mês daquela unidade. A visibilidade (quem vê o quê) é conferida na unidade do mês.
- `/eu/escala/:mes` e `/eu/proximos-servicos` partem das alocações do militar e não mudam.

Passos:
- [ ] **Passo 1:** escrever `it('a visualização mostra o mês da unidade pedida')`. Esperado: FALHA.
- [ ] **Passo 2:** implementar.
- [ ] **Passo 3:** rodar `pnpm --filter api test`. Esperado: verde.
- [ ] **Passo 4:** commit `6.98.4: a visualização da escala pela unidade do mês`.

### Tarefa 4: o site manda a unidade

**Arquivos:**
- `apps/web/src/api/escala-do-mes.ts`, `api/lote-da-grade.ts`, `api/ordem-de-escalacao.ts` e `api/visualizacao.ts`:
  - toda função que chama `/api/escalas/${escalaId}/...` ou `/api/visualizacao/escalas/${escalaId}/...` recebe `unidadeId: string` e manda `?unidade=${unidadeId}`;
  - a `queryKey` inclui a unidade, assim: `['escala-do-mes', escalaId, unidadeId, mes]`;
  - as funções que partem da alocação (`/api/alocacoes/...`) não mudam a URL. A invalidação passa a usar o `unidadeId` da resposta (`EscalaDoMes.unidadeId`).
- As telas que chamam essas funções (`routes/_app/escala-do-mes.tsx`, `routes/_app/escalas/$id.tsx`, a Grade no lote e a visualização) passam a unidade de trabalho, a mesma que a tela já usa para a lista de escalas. Na visualização, a unidade vem da lista.
- Teste: `apps/web/src/__testes__/escala-do-mes-unidade.test.tsx`:
  - `it('a escala do mês pede pela unidade de trabalho')`: a URL tem `?unidade=`;
  - `it('trocar de unidade não reaproveita o mês da outra')`: chaves de cache diferentes.

Passos:
- [ ] **Passo 1:** escrever os testes. Esperado: FALHAM.
- [ ] **Passo 2:** implementar. Nenhum texto nem leiaute muda.
- [ ] **Passo 3:** rodar `pnpm --filter web test`. Esperado: verde.
- [ ] **Passo 4:** commit `6.98.4: o site pede a escala do mês pela unidade de trabalho`.

### Entrega

- [ ] `pnpm test && pnpm typecheck && pnpm build:vercel` com saída 0.
- [ ] Enviar a branch (com push) e o resumo à PLANEJAMENTO, com a lista das consultas que ficaram com a dona de propósito.
