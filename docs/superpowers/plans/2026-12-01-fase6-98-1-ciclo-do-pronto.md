# 6.98.1: o ciclo do Pronto vira configuração — plano de implementação

> **Para quem executa:** SUB-SKILL OBRIGATÓRIA: use superpowers:executing-plans (ou superpowers:subagent-driven-development) para executar este plano tarefa a tarefa. Os passos usam caixas (`- [ ]`) para o acompanhamento.

**Objetivo:** o tamanho do ciclo do Pronto deixa de ser 4 fixo no código e vira uma regra da unidade, com vigência por mês. A unidade pode criar uma equipe do Pronto a mais ou desligar só para si uma equipe herdada. Quando o ciclo não bate com as equipes, o sistema só avisa.

**Arquitetura:**
- **Motor de regras:** recebe o tamanho do ciclo como parâmetro, com 4 como padrão, e os casos gravados do protótipo continuam iguais.
- **API:** lê o tamanho do parâmetro `CICLO_DO_PRONTO_EQUIPES`, herdado pela árvore como as outras regras, e considera as equipes desligadas pela unidade.
- **Site:** a aba Equipes ganha o campo do ciclo, a criação da equipe do Pronto, o "Desligar nesta unidade" e o aviso.
- **Banco:** a migração 0064 cria `equipe_desligada`.

**Tecnologia:** TypeScript, Hono, Postgres (PGlite nos testes), React 19, TanStack Query, Vitest e Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-01-heranca-de-configuracoes-design.md`, parte 6.98.1 e escolha de base 4. A ideia é `docs/ideias/heranca-de-configuracoes.md`, decisões 6, 10, 13 e 20. A regra é a RN-22, em `docs/negocio/regras/carga-expediente-choques.md`.

## Restrições gerais

- Branch `fase6-98-1-ciclo-do-pronto`, a partir da `origin/main`. Uma entrega, um PR.
- **Migração 0064:** vale para o real e para o espelho, sem o prefixo `public.`. É idempotente, com auditoria no padrão das outras tabelas, e tem teste de migração.
- Nada de dado pessoal real em teste: nomes fictícios e matrículas `100xxx-x`. Testes que dependem do dia usam `fixarHoje()`.
- O motor continua puro. Com o tamanho 4, todo resultado é igual ao de hoje: `pnpm --filter dominio test` verde, sem regravar casos.
- O escalante nunca é bloqueado. Ciclo e equipes desencontrados só geram aviso.
- Tarefa de tela: ative a skill frontend-design e confira em 1440, 768 e 390 px.
- Antes de entregar: `pnpm test && pnpm typecheck && pnpm build:vercel`.
- Execução no Sonnet (high) e revisão no Opus (medium), com o modelo explícito, sem trocar no meio.

## Foco da revisão

1. **O ciclo muda de tamanho de um mês para o outro** (4 em novembro, 5 em dezembro). A equipe do dia 1 de dezembro não é descoberta pelo mês anterior. A detecção devolve o motivo "O ciclo do Pronto mudou de tamanho neste mês: escolha a equipe do dia 1." e a pré-escala espera a escolha do escalante.
2. **Equipe com posição maior que o ciclo** (posição 5 com ciclo 4) fica fora da pré-escala e gera o aviso. Os militares dela não são escalados pela pré-escala, mas o escalante os escala à mão.
3. **Equipe desligada com militares ainda nela:** a pré-escala a ignora a partir do mês em que foi desligada e avisa quantos militares ficaram sem equipe do ciclo. O lançamento já feito não muda.
4. **Gerar a pré-escala de novo no mesmo mês com o ciclo já alterado:** vale a equipe do dia 1 que o Pronto já gravado implica (`equipeJaNoMes`), com a conta feita no tamanho do mês.
5. **Unidade sem parâmetro próprio:** herda o tamanho da de cima; sem nenhum, vale 4.

---

### Tarefa 1: o motor com o ciclo de tamanho variável

**Arquivos:**
- Modificar `pacotes/dominio/src/pre-escala.ts`.
- Modificar `pacotes/dominio/src/equipes.ts:19-24`.
- Testes: `pacotes/dominio/test/pre-escala.test.ts` e `pacotes/dominio/test/equipes.test.ts`.

**Interfaces (produz):**
- `export const ROTULOS_DO_CICLO = ['ALFA', 'BRAVO', 'CHARLIE', 'DELTA', 'ECHO', 'FOXTROT', 'GOLF', 'HOTEL'] as const`.
- `export const CICLO_MIN = 2`, `export const CICLO_MAX = 8` e `export const CICLO_PADRAO = 4`.
- `export function cicloDe(tamanho: number): string[]`: os primeiros `tamanho` rótulos. Lança um erro se o tamanho estiver fora de 2 a 8.
- `CICLO_EQUIPES` continua exportado, igual a `cicloDe(CICLO_PADRAO)`, para não quebrar quem usa.
- `equipeDoDia(equipeDia1: string, i: number, tamanho = CICLO_PADRAO): string`.
- `detectarEquipeInicial(alocs, militares, op: { mes: string; secao?: string | null; tamanho?: number })`: com `tamanho` (padrão 4), troca o `% 4` da linha 91 por `% tamanho`.
- `gerarPreEscala(alocs, militares, op: { ...; tamanho?: number })`: usa `cicloDe(op.tamanho ?? CICLO_PADRAO)` no lugar de `CICLO_EQUIPES`.
- `mapaEquipes(militares, secao?, tamanho = CICLO_PADRAO)`.
- `rotuloDoCiclo(posicao: number, tamanho = CICLO_MAX): string`: aceita a posição de 1 a `tamanho`.

- [ ] **Passo 1: os testes que falham**
  - `it('equipeDoDia com ciclo de 5 volta à primeira no sexto dia')`: `equipeDoDia('ALFA', 5, 5) === 'ALFA'` e `equipeDoDia('ALFA', 4, 5) === 'ECHO'`.
  - `it('gerarPreEscala com ciclo de 3 escala cada equipe a cada 3 dias')`: com três equipes de um militar cada, em 30 dias, cada militar tem 10 dias com os turnos A e B.
  - `it('detectarEquipeInicial com ciclo de 5 acha a equipe do dia 1')`: o Pronto A do mês anterior gerado com ciclo 5 implica a equipe certa.
  - `it('cicloDe recusa 1 e 9')`.
  - `it('rotuloDoCiclo(5) é ECHO')`.
- [ ] **Passo 2:** rodar `pnpm --filter dominio test`. Esperado: os novos FALHAM e os antigos passam.
- [ ] **Passo 3:** implementar.
- [ ] **Passo 4:** rodar `pnpm --filter dominio test`. Esperado: PASSA, e os casos gravados continuam iguais (sem `casos:gravar`).
- [ ] **Passo 5:** commit `6.98.1: o motor aceita o tamanho do ciclo do Pronto`.

### Tarefa 2: o parâmetro, a equipe desligada e a pré-escala na API

**Arquivos:**
- Modificar `pacotes/dominio/src/parametros-sistema-novo.ts`: acrescentar `{ chave: 'CICLO_DO_PRONTO_EQUIPES', grupo: 'Equipes', rotulo: 'Equipes no ciclo do Pronto', tipo: 'inteiro', padrao: 4, min: 2, max: 8, descricao: 'Quantas equipes revezam no Pronto: cada uma trabalha um dia e folga os seguintes, até a vez dela voltar.' }`.
- Modificar `apps/api/src/cadastros/configuracoes.ts:16`: `CICLO_DO_PRONTO_EQUIPES` entra em `CHAVES_SISTEMA`.
- Criar `apps/api/banco/migracoes/0064_ciclo_do_pronto.sql` com a tabela `equipe_desligada`:
  - colunas: `id uuid pk`, `equipe_id uuid not null references equipe`, `unidade_id uuid not null references unidade`, `desde date not null check (extract(day from desde) = 1)` e `ate date null check (ate is null or ate > desde)`;
  - um índice único parcial em `(equipe_id, unidade_id) where ate is null`;
  - o trigger de auditoria.
- Modificar `apps/api/src/escala/pre-escala.ts`:
  - `equipesDoCiclo(c, unidadeId, mes)` recebe o mês. Ela busca as equipes do Pronto visíveis com `posicao_ciclo between 1 and <tamanho do mês>`, exclui as desligadas pela unidade ou por uma acima no mês (`desde <= mês e (ate nulo ou ate > mês)`) e devolve também `foraDoCiclo`, as do Pronto com posição maior que o tamanho.
  - O tamanho vem de `parametroEmVigor(c, unidadeId, 'CICLO_DO_PRONTO_EQUIPES', mes)`.
  - `equipeDoDia1`: se o tamanho do mês anterior é diferente do tamanho do mês, devolve `{ equipeId: null, motivo: 'O ciclo do Pronto mudou de tamanho neste mês: escolha a equipe do dia 1.' }`, sem chamar a detecção.
  - `equipeJaNoMes`: a linha 76 usa o tamanho do mês, e não `CICLO_EQUIPES.length`.
  - Os avisos da prévia ganham "O ciclo do Pronto tem {n} equipes, mas a unidade tem {m} equipes do Pronto ativas." quando `n ≠ m`, e "A equipe {nome} está na posição {p}, fora do ciclo de {n}: a pré-escala não a escala." para cada uma de `foraDoCiclo`.
- Modificar `apps/api/src/cadastros/equipes.ts`:
  - **criar:** `NovaEquipe` (em `pacotes/contratos/src/militares.ts:189`) passa a `z.discriminatedUnion('tipo', [{ nome, tipo: 'adm' }, { nome, tipo: 'pronto' }])`. A do Pronto ganha a próxima posição livre entre as do Pronto visíveis à unidade e não desligadas (a menor posição de 1 a 8 sem dona). Sem posição livre, a resposta é 409 "Já há 8 equipes no ciclo do Pronto.".
  - **desligar:** `POST /unidades/:u/equipes/:id/desligar` com `{ aPartirDe: Mes }` e `POST /unidades/:u/equipes/:id/religar` com `{ aPartirDe: Mes }`, ambas com `exigirPapel(c, u, GESTAO)`. Só valem para a equipe do Pronto herdada (criada numa unidade acima). Na equipe da própria unidade, a resposta é 400 "Esta equipe é desta unidade: desative-a em vez de desligar.". O mês não pode ser anterior ao atual: 409 "Só dá para mudar a partir de {mês por extenso}.", como os parâmetros. Religar fecha o período aberto com `ate = aPartirDe`.
  - `Equipe` (em `pacotes/contratos/src/militares.ts:187`) ganha `desligadaDesde: string | null`, o mês `aaaa-mm` em que a unidade pedida a desligou, ou nulo.
  - `recusaDaEquipeNoRastreio`: a equipe desligada pela unidade da lotação, no mês de `desde`, é recusada com "Esta equipe está desligada nesta unidade.".
- Testes:
  - `apps/api/test/pre-escala.test.ts` (ou o arquivo da pré-escala que já existe);
  - `apps/api/test/equipes.test.ts`;
  - `apps/api/test/migracao-0064.test.ts`.

- [ ] **Passo 1: os testes que falham**
  - `it('com o ciclo de 5, a prévia escala a equipe da posição 5 a cada 5 dias')`.
  - `it('o ciclo que mudou de tamanho pede a equipe do dia 1')`: parâmetro 4 em novembro e 5 em dezembro. A prévia de dezembro vem com o motivo fixo e sem alocações.
  - `it('a equipe desligada pela seção sai da pré-escala a partir do mês')`.
  - `it('o aviso diz que o ciclo e as equipes não batem')`: ciclo 5 com 4 equipes.
  - `it('a seção cria uma equipe do Pronto e ela recebe a posição 5')`.
  - `it('desligar uma equipe da própria unidade é recusado')`.
  - `it('desligar a partir de um mês passado é recusado')`.
  - `it('o auxiliar não desliga equipe')`: 403.
  - `it('o rastreio recusa a equipe desligada na unidade')`.
  - `migracao-0064`: a tabela existe no real e no espelho, e rodar duas vezes não falha.
- [ ] **Passo 2:** rodar `pnpm --filter api test pre-escala equipes migracao-0064`. Esperado: FALHAM.
- [ ] **Passo 3:** implementar.
- [ ] **Passo 4:** rodar de novo. Esperado: PASSA.
- [ ] **Passo 5:** commit `6.98.1: o ciclo do Pronto como parâmetro e a equipe desligada na unidade`.

### Tarefa 3: a aba Equipes

**Arquivos:**
- Modificar `apps/web/src/componentes/configuracoes/EquipesDaUnidade.tsx`:
  - **Campo do ciclo:** no grupo "Pronto", "Equipes no ciclo do Pronto", com o valor em vigor, a origem ("desta unidade", "de {sigla}" ou "padrão") e "a partir de" (mês). Grava pelo `POST /unidades/:u/parametros` que já existe, com a chave `CICLO_DO_PRONTO_EQUIPES`. Só o gestor vê o campo editável; o auxiliar vê o valor.
  - **Aviso:** quando o valor difere do número de equipes do Pronto ativas e não desligadas, aparece "O ciclo tem {n} equipes, mas a unidade tem {m}. A pré-escala só escala as posições de 1 a {n}.". É só aviso, sem bloquear.
  - **Criação:** o botão "Nova equipe do ADM" vira um seletor do tipo (ADM ou Pronto) com o nome. A do Pronto mostra a posição que vai receber.
  - **Equipe herdada do Pronto:** ganha "Desligar nesta unidade" (gestor), com o mês. Desligada, mostra "Desligada nesta unidade desde {mês}" e o botão "Religar".
- Modificar `apps/web/src/api/` (o módulo das equipes): as chamadas de desligar e religar e a criação com o tipo.
- Modificar `docs/negocio/regras/carga-expediente-choques.md`, na RN-22: "rodízio das equipes do ciclo (Alfa, Bravo, Charlie, Delta)" passa a "rodízio das equipes do ciclo, cujo tamanho é a regra 'Equipes no ciclo do Pronto' da unidade (padrão 4; de 2 a 8)". A coluna "No sistema novo" passa a "Funciona (6.98.1: ciclo configurável)".
- Teste: `apps/web/src/__testes__/equipes-da-unidade.test.tsx` (ou o arquivo que já testa a aba).

- [ ] **Passo 1: os testes que falham**
  - `it('mostra o ciclo em vigor e a origem')`.
  - `it('avisa quando o ciclo não bate com as equipes')`.
  - `it('o gestor cria uma equipe do Pronto')`.
  - `it('o gestor desliga uma equipe herdada a partir de um mês e ela aparece desligada')`.
  - `it('o auxiliar vê o ciclo sem poder mudar')`.
- [ ] **Passo 2:** rodar `pnpm --filter web test equipes`. Esperado: FALHAM.
- [ ] **Passo 3:** implementar e conferir no navegador, com dados fictícios, em 1440, 768 e 390 px.
- [ ] **Passo 4:** rodar de novo. Esperado: PASSA.
- [ ] **Passo 5:** commit `6.98.1: a aba Equipes com o ciclo do Pronto, a equipe a mais e o desligar`.

### Entrega

- [ ] `pnpm test && pnpm typecheck && pnpm build:vercel` com saída 0.
- [ ] Enviar a branch e o resumo à PLANEJAMENTO, dizendo que há a migração 0064.
