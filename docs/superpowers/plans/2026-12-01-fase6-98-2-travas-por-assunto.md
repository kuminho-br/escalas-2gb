# 6.98.2: os assuntos da configuração e a trava do tema — plano de implementação

> **Para quem executa:** SUB-SKILL OBRIGATÓRIA: use superpowers:executing-plans (ou superpowers:subagent-driven-development) para executar este plano tarefa a tarefa. Os passos usam caixas (`- [ ]`) para o acompanhamento.

**Objetivo:** a unidade de cima trava um assunto da configuração (por exemplo, Serviços e turnos) para todas as unidades de baixo. Embaixo, as telas do assunto ficam sem os botões de edição e mostram "Travado por {unidade}", e a API recusa a gravação.

**Arquitetura:**
- **Contrato:** um catálogo fixo de 12 assuntos da configuração.
- **Banco:** a tabela `trava`, na migração 0065.
- **API:** uma função `travaDoTema` que diz se uma trava de uma unidade acima alcança a unidade, e um conferidor `exigirSemTrava` chamado em cada rota que grava um assunto.
- **Site:** uma aba "Travas" em Configurações para marcar e tirar, e o aviso nas telas de cada assunto.

A trava do item fica para a 6.98.4, junto com a adaptação: sem adaptação, nada embaixo muda um item herdado, então ainda não há o que travar no item.

**Tecnologia:** TypeScript, Hono, Postgres (PGlite nos testes), zod, React 19, TanStack Query, Vitest e Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-01-heranca-de-configuracoes-design.md`: parte 6.98.2, escolhas de base 5, 6 e 7, e a tabela "Assuntos da configuração", com as rotas de cada assunto. A ideia é `docs/ideias/heranca-de-configuracoes.md`, decisões 3, 4, 7, 12, 14, 15, 17 e 18.

## Restrições gerais

- Branch `fase6-98-2-travas-por-assunto`, a partir da `origin/main` com a 6.98.1 mesclada. Uma entrega, um PR.
- **Migração 0065:** vale para o real e para o espelho, sem o prefixo `public.`. É idempotente, com auditoria, e tem teste de migração.
- Nada de dado pessoal real em teste: nomes fictícios e matrículas `100xxx-x`. Testes que dependem do dia usam `fixarHoje()`.
- **A trava nunca alcança o que é do mês:** Grade, Escala do mês, Efetivo, coleta do voluntariado, meta de ativação, permutas, pré-escala, leitura de instrução e aplicação. Nenhuma dessas rotas chama `exigirSemTrava`.
- O administrador nunca é travado.
- Tarefa de tela: ative a skill frontend-design e confira em 1440, 768 e 390 px. Os textos ficam sem jargão.
- Antes de entregar: `pnpm test && pnpm typecheck && pnpm build:vercel`.
- Execução no Sonnet (high) e revisão no Opus (medium), com o modelo explícito, sem trocar no meio.

## Foco da revisão

1. **A unidade que trava continua editando o próprio assunto.** A trava marcada no 2º GB vale para a 1ª SB e as de baixo, nunca para o 2º GB.
2. **Assessor:** a SICT tem a competência de Instrução sobre o 2º GB. O gestor da SICT trava o Cronograma de instruções no 2º GB, e a trava fica com dona 2º GB e com quem marcou da SICT. O auxiliar da SICT não trava. Um gestor da 1ª SB não tira a trava.
3. **Trava em dois níveis:** o CBMPE trava Serviços e o 2º GB também trava. A 1ª SB vê "Travado por CBMPE", a mais alta. Se o CBMPE tirar, ela passa a ver "Travado por 2º GB".
4. **Rota com `:id`:** a unidade que a trava confere é a dona do registro (o serviço, a cota, a instrução), e não a unidade de trabalho de quem pede.
5. **O parâmetro do ciclo do Pronto** (`CICLO_DO_PRONTO_EQUIPES`) é do assunto Equipes. Os outros parâmetros são de Regras do processo. Travar Regras não trava o ciclo.

---

### Tarefa 1: o catálogo dos assuntos e a tabela da trava

**Arquivos:**
- Criar `pacotes/contratos/src/travas.ts` e exportá-lo no índice do pacote, com:
  - `export const ASSUNTOS_DA_CONFIGURACAO = ['servicos', 'guarnicoes', 'funcoes', 'equipes', 'regras', 'ajuda', 'endereco', 'escalas', 'feriados', 'cotas', 'voluntariado', 'cronograma'] as const` e `export type AssuntoDaConfiguracao`;
  - `NOME_DO_ASSUNTO_DA_CONFIGURACAO: Record<AssuntoDaConfiguracao, string>`, com os nomes da tabela do spec;
  - `GRUPO_DO_ASSUNTO: Record<AssuntoDaConfiguracao, 'A' | 'C_desce' | 'C_nao_desce'>`;
  - `COMPETENCIA_DO_ASSUNTO: Record<AssuntoDaConfiguracao, Assunto | null>`: `instrucao` para `cronograma`, `null` para `ajuda` e `endereco`, e `escalas` para os demais;
  - `export type TravaDoAssunto = { assunto: AssuntoDaConfiguracao; travadoPor: { unidadeId: string; rotulo: string } | null; travaPropria: boolean; podeTravar: boolean }`;
  - `export const MSG_TRAVADO = (rotulo: string) => \`Travado por ${rotulo}.\``.
- Criar `apps/api/banco/migracoes/0065_trava.sql` com a tabela `trava`:
  - colunas: `id uuid pk`, `assunto text not null check (assunto in (<os 12>))`, `unidade_id uuid not null references unidade` (a dona), `item_id uuid null` (para a 6.98.4; nesta entrega é sempre nulo), `marcada_por uuid not null references usuario`, `marcada_em timestamptz not null default now()`, `retirada_por uuid null references usuario` e `retirada_em timestamptz null`;
  - um índice único parcial em `(assunto, unidade_id) where item_id is null and retirada_em is null`;
  - o trigger de auditoria.
- Teste: `apps/api/test/migracao-0065.test.ts`. A tabela existe no real e no espelho, rodar duas vezes não falha, e a segunda trava ativa do mesmo assunto na mesma unidade é recusada.

- [ ] **Passo 1:** escrever o teste da migração. Esperado: FALHA.
- [ ] **Passo 2:** criar o contrato e a migração.
- [ ] **Passo 3:** rodar `pnpm --filter api test migracao-0065`. Esperado: PASSA.
- [ ] **Passo 4:** commit `6.98.2: os assuntos da configuração e a tabela da trava`.

### Tarefa 2: quem trava, a trava que alcança e as rotas

**Arquivos:**
- Modificar `apps/api/src/acesso.ts`: `podeNoAssunto` ganha o parâmetro opcional `papeis: Papel[] = CADASTRO`, que vai no lugar de `CADASTRO` na consulta (`$4`). Nada muda para quem chama sem ele.
- Criar `apps/api/src/travas/travas.ts` com:
  - `podeTravar(c: Consulta, usuarioId: string, unidadeId: string, assunto: AssuntoDaConfiguracao, hoje: string): Promise<boolean>`. Diz sim ao administrador e a quem tem `GESTAO` em `unidadeId` ou acima. Diz sim também, quando `COMPETENCIA_DO_ASSUNTO[assunto]` não é nulo, a `podeNoAssunto(c, usuarioId, competencia, { unidadeId }, hoje, GESTAO)`.
  - `travaDoTema(c: Consulta, unidadeId: string, assunto: AssuntoDaConfiguracao, hoje: string): Promise<{ unidadeId: string; rotulo: string } | null>`. Devolve a trava ativa (`item_id is null and retirada_em is null`) do assunto numa unidade **estritamente acima** de `unidadeId` (`a.caminho @> u.caminho and a.id <> u.id`). Havendo mais de uma, vence a mais alta (menor `nlevel`). O rótulo vem de `rotuloDaLotacao`.
  - `exigirSemTrava(c: Context<AmbienteApi>, unidadeId: string, assunto: AssuntoDaConfiguracao): Promise<Response | null>`: `null` para o administrador ou sem trava; senão 409 `{ erro: MSG_TRAVADO(rotulo) }`.
  - As rotas, montadas em `app.ts` como as outras:
    - `GET /unidades/:u/travas`: devolve `TravaDoAssunto[]` dos 12 assuntos, a quem tem qualquer papel na unidade (`exigirPapel(c, u, CADASTRO)`).
    - `POST /unidades/:u/travas` com `{ assunto }`: exige `podeTravar`, senão 403 "Só o gestor trava a configuração.". Grava a dona `u` e `marcada_por` com quem pediu. A trava repetida responde 409 "Este assunto já está travado nesta unidade.".
    - `DELETE /unidades/:u/travas/:assunto`: exige `podeTravar` em `u` e preenche `retirada_por` e `retirada_em`.
- Testes: `apps/api/test/travas.test.ts`.

- [ ] **Passo 1: os testes que falham**
  - `it('o gestor do 2º GB trava Serviços e a 1ª SB vê Travado por 2º GB')`.
  - `it('a unidade que travou não fica travada')`: `travaDoTema(2º GB) === null`.
  - `it('a trava mais alta vence')`: CBMPE e 2º GB travados, e a 1ª SB vê o CBMPE.
  - `it('o gestor da SICT, com a competência de Instrução sobre o 2º GB, trava o Cronograma no 2º GB')`: a dona é o 2º GB, e `marcada_por` é o usuário da SICT.
  - `it('o auxiliar não trava')`: 403.
  - `it('o gestor da 1ª SB não tira a trava do 2º GB')`: 403.
  - `it('o gestor da SICT não trava Serviços no 2º GB')`: ele não tem a competência de Escalas.
  - `it('ajuda e endereço só a hierarquia trava')`.
- [ ] **Passo 2:** rodar `pnpm --filter api test travas`. Esperado: FALHAM.
- [ ] **Passo 3:** implementar.
- [ ] **Passo 4:** rodar de novo. Esperado: PASSA, e `pnpm --filter api test acesso` continua verde.
- [ ] **Passo 5:** commit `6.98.2: quem trava, a trava que alcança e as rotas das travas`.

### Tarefa 3: a recusa nas rotas que gravam

**Arquivos:** as rotas da coluna "Rotas que gravam" da tabela do spec. Em cada uma, depois do conferidor de papel que já existe, entra `exigirSemTrava(c, unidadeDoRegistro, '<assunto>')`.
- Nas rotas `/unidades/:u/...`, a unidade é `u`.
- Nas rotas com `:id`, é a unidade dona do registro, que cada rota já busca para conferir o papel. Use a mesma variável.
- **Parâmetros** (`POST /unidades/:u/parametros`): o assunto é `equipes` quando `chave === 'CICLO_DO_PRONTO_EQUIPES'` e `regras` nos demais.
- **Fora:** as rotas de leitura e as do mês (ver Restrições).
- Teste: `apps/api/test/travas-nas-rotas.test.ts`, com um caso por assunto, num `it.each` com a rota, o corpo e o assunto. Com o 2º GB travado, gravar na 1ª SB responde 409 com "Travado por 2º GB.", e gravar no 2º GB responde o código de sempre (200 ou 201). Mais estes:
  - `it('o administrador grava mesmo travado')`;
  - `it('a trava de Regras não alcança o ciclo do Pronto')`;
  - `it('a trava não alcança a Grade nem a coleta do voluntariado')`: alocar e coletar seguem.

- [ ] **Passo 1:** escrever os testes. Esperado: FALHAM.
- [ ] **Passo 2:** pôr `exigirSemTrava` nas rotas.
- [ ] **Passo 3:** rodar `pnpm --filter api test`. Esperado: PASSA, todos os testes antigos inclusive.
- [ ] **Passo 4:** commit `6.98.2: as rotas da configuração recusam a gravação travada`.

### Tarefa 4: a aba Travas e o aviso nas telas

**Arquivos:**
- Criar `apps/web/src/api/travas.ts`: `useTravas(unidadeId)`, que chama `GET /unidades/:u/travas`; `useTravaDoAssunto(unidadeId, assunto): TravaDoAssunto | undefined`; e as mutações de travar e destravar, que invalidam a lista.
- Criar `apps/web/src/componentes/configuracoes/TravasDaUnidade.tsx`:
  - uma lista dos 12 assuntos em dois blocos: "Desce para as unidades de baixo" (grupos A e C que desce) e "Cada unidade lança o seu" (C que não desce);
  - em cada assunto, um interruptor "Travar para as unidades de baixo", habilitado só com `podeTravar`;
  - o assunto travado de cima mostra "Travado por {rótulo}", com o interruptor desabilitado;
  - uma linha de explicação no topo: "A trava impede as unidades de baixo de mudar o assunto. O que é do mês (Grade, escalas lançadas, efetivo) nunca trava.".
- Modificar `apps/web/src/routes/_app/configuracoes.tsx`: uma aba nova, "Travas", para quem tem papel na unidade de trabalho (`eu.unidade.id`).
- Criar `apps/web/src/componentes/AvisoDeTrava.tsx`: `<AvisoDeTrava assunto unidadeId />`, que mostra "Travado por {rótulo}. Só {rótulo} muda este assunto." quando `travadoPor` não é nulo, e não mostra nada quando é.
- Nas telas de cada assunto: o aviso fica no topo e, quando `travadoPor` não é nulo, os botões de criar, editar, excluir e mudar situação somem (é o mesmo `podeMudar` ou `podeGerir` que cada tela já usa, combinado com `!travadoPor`). As telas:
  - Serviços e turnos: `routes/_app/servicos/index.tsx` e `servicos/$id.tsx`;
  - Guarnições: `routes/_app/guarnicoes/index.tsx` e `guarnicoes/$id.tsx`, e `configuracoes_.modelos-de-guarnicao.$id.tsx`;
  - Funções da guarnição: onde as funções da guarnição são cadastradas (`componentes/guarnicoes/Composicao.tsx` ou a tela que chama `/unidades/:u/funcoes`);
  - Equipes: `componentes/configuracoes/EquipesDaUnidade.tsx`, com o campo do ciclo inclusive;
  - Regras do processo, Voluntariado e Textos de ajuda: as abas de `configuracoes-da-escala.tsx`;
  - Endereço: `componentes/configuracoes/EnderecoDaUnidade.tsx`;
  - Escalas: `routes/_app/escalas/index.tsx` e `escalas/$id.tsx`;
  - Feriados: `routes/_app/feriados.tsx`;
  - Cotas: `routes/_app/cotas.tsx`;
  - Cronograma: `routes/_app/instrucoes_.cronograma.tsx`.
- Testes:
  - `apps/web/src/__testes__/travas.test.tsx`: a aba e o aviso;
  - um caso por tela num `it.each`: com a trava de cima, a tela mostra o aviso e não tem o botão principal de criar ou editar dela.

- [ ] **Passo 1: os testes que falham**
  - `it('o gestor trava Serviços na aba Travas')`.
  - `it('o assunto travado de cima aparece com Travado por e o interruptor desabilitado')`.
  - `it('o auxiliar vê as travas sem poder mudar')`.
  - O `it.each` das telas.
- [ ] **Passo 2:** rodar `pnpm --filter web test travas`. Esperado: FALHAM.
- [ ] **Passo 3:** implementar e conferir no navegador, com dados fictícios, em 1440, 768 e 390 px: a aba Travas, e a tela de Serviços travada e destravada.
- [ ] **Passo 4:** rodar de novo. Esperado: PASSA.
- [ ] **Passo 5:** commit `6.98.2: a aba Travas e o aviso Travado por nas telas da configuração`.

### Entrega

- [ ] `pnpm test && pnpm typecheck && pnpm build:vercel` com saída 0.
- [ ] Enviar a branch e o resumo à PLANEJAMENTO, dizendo que há a migração 0065.
