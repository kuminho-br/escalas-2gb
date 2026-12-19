# 6.236: A marca "Entra nos blocos" decidida por unidade, com a trava de cima (Implementation Plan)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Em Configurações da escala › Voluntariado, a unidade de baixo passa a ligar ou desligar a marca "Entra nos blocos" de uma escala herdada só para ela. Sem marca própria, vale a da unidade acima mais próxima que marcou e, sem nenhuma, a da dona. A trava "Voluntariado" de uma unidade de cima impede a mudança e deixa as marcas de baixo guardadas, sem valer.

**Architecture:** Uma tabela nova, `marca_de_blocos`, guarda a marca de uma unidade numa escala que não é dela. A marca da dona continua na coluna `escala.monta_blocos_voluntariado`, sem migração de dados.

Um trecho de SQL único, `marcaDosBlocosSql`, diz qual marca vale para uma unidade. Ele é usado em dois lugares:
- nos blocos do dia (`blocosDaSecao`);
- na lista do painel (`listaDeEscalas`).

Uma rota nova grava a marca da unidade, e a tela usa só essa rota.

**Tech Stack:** Postgres (migração 0113), Hono, zod, React, Vitest.

**Spec:** a decisão do usuário de 16/12/2026, pedida pela SAC e respondida na PLANEJAMENTO: "Baixo decide, se não travou". Prioridade do usuário. O código de hoje:
- `apps/api/src/voluntariado/leitura.ts`, a `blocosDaSecao`;
- `apps/api/src/cadastros/escalas.ts`, a `listaDeEscalas` e o PATCH `/escalas/:id/blocos-do-voluntariado`, só da dona;
- `apps/api/src/cadastros/adaptacao.ts`, que copia a coluna;
- `apps/web/src/routes/_app/configuracoes-da-escala.tsx`, a `BlocosDoVoluntariado`, em que o interruptor da herdada vem desligado.

## Decisões tomadas no plano (da PLANEJAMENTO)

1. **Sob a trava "Voluntariado" de uma unidade de cima,** as marcas próprias das unidades abaixo dela ficam guardadas, sem valer. Tirar a trava as devolve. É o modelo da herança (6.98.5 e 6.98.6) e da âncora do ciclo: a trava faz valer a decisão de cima.
2. **Voltar à marca que vem de cima apaga a marca própria.** A unidade volta a seguir a de cima, e a tela não precisa de um botão "voltar a seguir".
3. **A adaptação copia a marca que valia para a unidade que adapta,** e não mais a coluna da origem.

## Global Constraints

- **Migração** `apps/api/banco/migracoes/0113_marca_de_blocos.sql`:
  - `marca_de_blocos (escala_id uuid not null references escala (id) on delete cascade, unidade_id uuid not null references unidade (id), monta boolean not null, definida_por uuid references usuario (id), definida_em timestamptz not null default now(), primary key (escala_id, unidade_id))`;
  - o gatilho `auditoria_registro`, no padrão da 0077.
- **Qual marca vale para a unidade U na escala E:** a linha de `marca_de_blocos` da unidade mais próxima de U (U ou acima), desde que essa unidade não esteja estritamente abaixo de uma unidade com a trava ativa do tema `voluntariado` (`item_id is null and retirada_em is null`). Sem linha que valha, vale `escala.monta_blocos_voluntariado`.
- **Quem grava:** o gestor de U (`GESTAO`) e o administrador, sem a trava `voluntariado` de cima (`exigirSemTrava(c, U, 'voluntariado')`). As mesmas regras da rota de hoje.
- **As frases da tela:**
  - na escala herdada sem marca própria: `Segue o <sigla de quem decide>`;
  - com marca própria: `Marca desta unidade`;
  - a frase de cima do painel não muda.
- **Não tocar** nos arquivos da 6.234, que está em curso na DESENVOLVIMENTO: `escala/elegibilidade.ts`, `lote.ts`, `grade/dia.ts`, `pre-escala.ts` e `ciclo-do-mes.ts`.
- Nomes fictícios nos testes.

## Review Focus

1. **Três níveis:** o 2º GB é a dona e marca "sim"; a 1ª SB desliga; a seção abaixo da 1ª SB herda o "não" da 1ª SB.
2. **A trava "Voluntariado" do 2º GB:** a 1ª SB não grava (409 "Travado por…"), e os blocos da 1ª SB voltam ao "sim" da dona. Tirar a trava devolve o "não".
3. **Os blocos do militar** (a tela do voluntariado e a lista do mês) mudam com a marca da unidade dele, e não com a da dona.
4. **A dona muda a coluna depois:** a unidade sem marca própria acompanha, e a com marca própria fica com a dela.
5. **A escala adaptada** nasce com a marca que valia para quem adapta.

---

### Task 1: A tabela, a marca que vale e a rota

**Files:**
- Create:
  - `apps/api/banco/migracoes/0113_marca_de_blocos.sql`;
  - `apps/api/src/voluntariado/marca-dos-blocos.ts`.
- Modify:
  - `apps/api/src/voluntariado/leitura.ts`: a `blocosDaSecao` troca `e.monta_blocos_voluntariado` por `marcaDosBlocosSql('e.id', '$3')`;
  - `apps/api/src/cadastros/escalas.ts`: na `listaDeEscalas`, `montaBlocosVoluntariado` passa a ser a marca que vale para `u`, e entra o campo novo; a rota nova;
  - `apps/api/src/cadastros/adaptacao.ts`: o insert usa a marca que vale para a unidade que adapta;
  - `pacotes/contratos/src/escalas.ts`.
- Test: `apps/api/test/marca-dos-blocos.test.ts`, novo.

**Interfaces:**
- Produces:
  - `export function marcaDosBlocosSql(escala: string, unidade: string): string`: a expressão SQL boolean da marca que vale, com a regra do Global Constraints.
  - `export async function marcaQueVem(c: Consulta, escalaId: string, unidadeId: string): Promise<{ monta: boolean; deSigla: string }>`: a marca que U receberia sem a linha dela, e a sigla de quem a decide (a unidade da linha que vale acima de U, ou a dona).
  - `LinhaEscala.blocosDe?: string | null`: na escala herdada, a sigla de quem decide a marca que vale. É `null` quando a marca é de U: U é a dona, ou tem linha própria que vale.
  - A rota `PATCH /api/unidades/:u/escalas/:id/blocos-do-voluntariado`, com o corpo `MarcaDeBlocos`. Ela:
    - quando U é a dona, atualiza a coluna, como a rota de hoje;
    - quando não é, exige que a escala esteja entre as que U vê (`listaDeEscalas(c, U)`), e senão responde 404;
    - com `montaBlocos` igual a `marcaQueVem(...).monta`, apaga a linha de U;
    - senão, grava a linha (upsert, com `definida_por`);
    - responde com a `LinhaEscala` de U.
  - A rota de hoje, `/escalas/:id/blocos-do-voluntariado`, continua igual.

- [ ] **Step 1: Os testes que falham.** O cenário tem o 2º GB, a 1ª SB e uma seção abaixo dela. A escala é do 2º GB, com um serviço que considera o voluntariado em 08–20, e a marca da dona é "sim".
  - `a 1ª SB desliga só para ela`: o PATCH da 1ª SB com `false` dá 200. Os blocos da 1ª SB ficam sem o corte de 08–20, e os do 2º GB continuam com ele.
  - `a seção abaixo herda a marca da 1ª SB`: os blocos da seção ficam sem o corte, e a linha dela vem com `blocosDe = '1ª SB'`.
  - `voltar ao valor de cima apaga a marca própria`: o PATCH com `true` apaga a linha (conferir a tabela), e depois a dona desligar a coluna faz a 1ª SB acompanhar.
  - `a trava Voluntariado do 2º GB recusa e guarda`: a 1ª SB tem marca "não"; o 2º GB trava. O PATCH da 1ª SB dá 409, e os blocos da 1ª SB voltam a ter o corte. Tirar a trava devolve o "não".
  - `só o gestor grava`: o escalante da 1ª SB recebe 403.
  - `escala que a unidade não vê dá 404`
  - `a dona grava pela rota nova a coluna, como a rota de hoje`
  - `a adaptação nasce com a marca que valia`: com a 1ª SB em "não", a adaptação da 1ª SB nasce com `monta_blocos_voluntariado = false`.
  - `a lista do painel`: para a 1ª SB, `montaBlocosVoluntariado` é a marca que vale para ela, e `blocosDe` vem `null` com linha própria e `'2º GB'` sem ela.
- [ ] **Step 2:** `pnpm --filter api test marca-dos-blocos` falha.
- [ ] **Step 3:** Implementar. A migração entra em `PASTA_MIGRACOES`, como as outras.
- [ ] **Step 4:** O arquivo novo passa, e também `pnpm --filter api test voluntariado escalas adaptacao travas heranca`.
- [ ] **Step 5:** Commit: `6.236: a marca "Entra nos blocos" por unidade (migração 0113), com a trava de cima`

### Task 2: O painel Voluntariado

**Files:**
- Modify:
  - `apps/web/src/api/escalas.ts`: `marcarBlocosDaUnidade(unidadeId, escalaId, montaBlocos)` → PATCH da rota nova;
  - `apps/web/src/routes/_app/configuracoes-da-escala.tsx`, na `BlocosDoVoluntariado`:
    - o interruptor da escala herdada deixa de vir desligado: vale `disabled={!podeMudar || salvando}`;
    - a gravação usa `marcarBlocosDaUnidade(unidadeId, …)`;
    - abaixo dos serviços, na herdada, vem a linha `Segue o <blocosDe>` ou `Marca desta unidade`.
- Test: o teste do painel em `apps/web/src/__testes__`, o que já cobre a `BlocosDoVoluntariado` (procurar por "Entra nos blocos"), com casos novos.

**Interfaces:**
- Consumes: a rota e `LinhaEscala.blocosDe` (Task 1).

- [ ] **Step 1: Os testes que falham**
  - Na escala herdada, o interruptor fica ligado para o gestor e mostra `Segue o 2º GB`.
  - O clique manda o PATCH `/api/unidades/<u>/escalas/<id>/blocos-do-voluntariado`.
  - Com `blocosDe: null`, aparece `Marca desta unidade`.
  - Com a trava de cima (`useTravadoPor` não nulo), o interruptor fica desligado, como hoje.
- [ ] **Step 2:** Os testes falham.
- [ ] **Step 3:** Implementar, com a skill frontend-design: uma linha de apoio no padrão da lista, sem elemento novo.
- [ ] **Step 4:** O teste do painel passa.
- [ ] **Step 5:** Commit: `6.236: o painel Voluntariado deixa a unidade de baixo decidir a marca da escala herdada`

### Task 3: A regra, a decisão e a verificação

**Files:**
- Modify:
  - `docs/negocio/regras/cotas-voluntariado-permutas.md`: a regra dos blocos do voluntariado. Procurar por "blocos"; se não houver regra, criar a **RN-168**, ou a próxima livre depois da RN-167 da 6.234, conferindo o `LEIAME.md`;
  - `docs/negocio/regras/LEIAME.md`;
  - `docs/decisoes.md`.

- [ ] **Step 1: O texto da regra**

  > **A marca "Entra nos blocos" por unidade (6.236, decisão de 16/12/2026).** A escala de cima entra nos blocos do voluntariado das unidades de baixo com a marca que vale para cada uma: a dela, se marcou; senão, a da unidade acima mais próxima que marcou; senão, a da dona. A unidade de baixo muda a marca de uma escala herdada só para ela (o gestor ou o administrador), e voltar ao valor de cima apaga a marca própria. A trava "Voluntariado" de uma unidade de cima impede a mudança e deixa as marcas de baixo guardadas, sem valer; tirar a trava as devolve. A adaptação nasce com a marca que valia para quem adapta.
- [ ] **Step 2: A linha de `docs/decisoes.md`**, com as colunas Data | Decisão | Onde está:

  `| 16/12/2026 | A unidade de baixo decide a marca "Entra nos blocos" das escalas herdadas, a menos que a de cima trave o Voluntariado (vale a mais próxima que marcou; a trava de cima guarda as marcas de baixo) (pedido do usuário pela SAC) | RN-168, entrega 6.236 |`
- [ ] **Step 3:** `pnpm test && pnpm typecheck && pnpm build:vercel` passam.
- [ ] **Step 4:** Commit: `6.236: a regra e a decisão`
