# 6.121: os militares trazidos como externos, numa entrega só — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fechar de uma vez o tema dos militares trazidos como externos:
- o período do vínculo passa a poder ser mudado;
- a unidade de cima vê os externos das unidades de baixo;
- a competência deixa de subir até o topo da árvore;
- o rótulo da lotação aparece nos externos;
- as equipes vão para Configurações da escala.

**Architecture:** API, contratos e site, **sem migração**: as colunas `vinculo_externo.desde` e `ate` já existem, e a tabela já recusa dois períodos sobrepostos (23P01). O teto da competência é um único trecho SQL em `acesso.ts`, usado em todo lugar que hoje faz o poder subir. Os externos de baixo entram em `montarGradeDoMes` só com o botão ligado.

**Tech Stack:** Hono, Postgres (PGlite nos testes), zod em `pacotes/contratos`, React + TanStack, Vitest.

**Spec:** linha 6.121 do roadmap (`docs/superpowers/plans/2026-11-16-roadmap-migracao.md`) e as decisões do usuário de 5/12 em `docs/decisoes.md`:
- a vigência do vínculo;
- itens 136, 137, 122 e 105 do pool da VALIDAÇÃO, grupo S "Visibilidade na hierarquia".

O texto completo dos itens está no Pool da validação (artefato da VALIDAÇÃO, coleção `itens/<num>`). A definição de "militar externo" e de "unidade subordinada" está no glossário (`docs/negocio/glossario.md`).

## Global Constraints

- **Sem migração.** Nada no banco real: os testes usam o PGlite. Só dados fictícios, nunca matrícula 990xxx-x.
- **Com o botão "Unidades subordinadas" desligado, a Grade sai igual à de hoje**, com o mesmo número de consultas. O teste de regressão da 6.111, que compara com a Grade gravada, tem de continuar passando sem mudar o que foi gravado.
- **Com o botão ligado, no máximo 2 consultas a mais** do que hoje, e nenhuma por unidade de baixo.
- **Vínculo (decisão do usuário, 5/12):**
  - o "desde" e o "até" podem ir para qualquer dia, inclusive passado, sem aviso nem confirmação;
  - o vínculo só muda a visibilidade do militar na unidade, e as alocações não mudam.
- **Teto da competência (item 137):** o poder sobe a partir da unidade que recebeu a competência (a dona) e para:
  - na unidade do alcance, se ela é a dona ou está acima dela;
  - na própria dona, se o alcance está abaixo dela;
  - senão, no ancestral comum mais próximo das duas.
  Exemplo: dona 1ª SB e alcance DA valem na 1ª SB, na DivOp e no 2º GB, e não acima.
- **Externos de baixo (item 136):** com o botão ligado, a unidade de cima vê os externos das unidades de baixo. São os trazidos por elas com vínculo em algum dia do mês e os que elas escalaram no mês, mesmo com o vínculo já terminado.
  - Em "Por unidade", cada um fica no grupo da unidade que o trouxe, com a marca "Externo". Não há grupo separado.
- **Textos da tela, exatamente:**
  - o botão: "Unidades subordinadas";
  - a marca: "Externo";
  - a ação: "Mudar período", com os campos "Desde" e "Até" e a dica "Vazio: até alguém tirar";
  - os botões: "Salvar período" e "Cancelar";
  - os erros: "O fim do período não pode ser antes do início." e "Este militar já tem outro período na escala de {sigla} nessas datas.".

## Review Focus

1. **Grade com o botão desligado:** tem de sair idêntica à de hoje. É o piloto de dezembro. O teste da 6.111 continua (Task 4).
2. **O mesmo militar externo em duas unidades de baixo, ou na da Grade e numa de baixo:** uma linha por unidade, cada uma com os serviços e o "fora do vínculo" daquela unidade (Task 4).
3. **Externo de uma unidade de baixo que é lotado em outra unidade de baixo:** ele fica só na linha da lotação, sem linha de externo. O serviço da outra unidade aparece com a marca de outra unidade, como hoje (Task 4).
4. **Competência dada a si mesma, ou cujo alcance é a própria dona:** o teto é a dona, e nada quebra (Task 3).
5. **O endereço antigo `/configuracoes?aba=equipes`, guardado nos favoritos:** leva à aba Equipes de Configurações da escala (Task 8).

---

### Task 1: o período do vínculo, na API

**Files:**
- Modify: `pacotes/contratos/src/externos.ts`, `apps/api/src/cadastros/externos.ts`
- Test: `apps/api/test/externos.test.ts`

**Interfaces:**
- Produces:
  - `MudarPeriodoDoExterno = z.object({ desde: Data, ate: Data.nullable() })`, um esquema e um tipo;
  - `MilitarExterno` ganha `ate: string | null`, e `lotacaoSigla` vira `lotacao: string`. O valor desta tarefa ainda é a sigla; a Task 7 troca pelo rótulo;
  - `PATCH /api/unidades/:u/externos/:vinculoId`, com corpo `MudarPeriodoDoExterno`, devolve 200 com o `MilitarExterno` atualizado;
  - `GET /api/unidades/:u/externos` passa a listar os vínculos com `ate` vazio ou `ate >= hoje`, inclusive os que começam no futuro.

- [ ] **Step 1: testes**
  - `mudar o desde para um dia passado: 200, e o GET mostra o novo desde`: traz hoje, muda para `somarDias(hoje, -20)`, confere `desde`.
  - `mudar o desde para o futuro: o vínculo continua na lista`: `desde = somarDias(hoje, 5)`, e o GET ainda traz o vínculo.
  - `o até antes do desde: 400 "O fim do período não pode ser antes do início."`.
  - `dois períodos sobrepostos do mesmo militar na unidade: 409 "Este militar já tem outro período na escala de {sigla} nessas datas."`. Monte um vínculo antigo já fechado e mude o atual para cobrir os dias dele. A resposta é 409, nunca 500.
  - `as alocações não mudam`: lança uma alocação do externo, muda o desde para depois do dia dela e confere que a alocação continua no banco.
  - `quem não escala na unidade: 403 com a frase fixa`, `vínculo de outra unidade: 404 "Vínculo não encontrado."`.
- [ ] **Step 2:** rodar `pnpm --filter api test externos`. Esperado: FAIL.
- [ ] **Step 3:** implementar.
  - A permissão é a mesma `soQuemEscala`.
  - Qualquer vínculo da unidade pode ser mudado.
  - O erro 23P01 vira a frase do 409 por `respostaDoErroDoBanco`.
  - Ajustar quem usa `lotacaoSigla`: `apps/web/src/routes/_app/militares.tsx`, `MilitaresDeOutrasUnidades.tsx` e os testes deles.
- [ ] **Step 4:** PASS, e `pnpm typecheck`. **Step 5:** commit `6.121: o período do vínculo do externo muda pela API`.

### Task 2: "Mudar período" em De outras unidades

**Files:**
- Modify: `apps/web/src/api/externos.ts`, `apps/web/src/componentes/configuracoes/MilitaresDeOutrasUnidades.tsx`
- Test: `apps/web/src/__testes__/militares-de-outras-unidades.test.tsx`

**Interfaces:**
- Consumes: a rota PATCH e `MilitarExterno.ate` (Task 1).
- Produces: `mudarPeriodoDoExterno(queryClient, unidadeId, vinculoId, periodo: MudarPeriodoDoExterno): Promise<MilitarExterno>`, que chama `atualizarExternos` como trazer e tirar.

- [ ] **Step 1: testes**
  - A linha mostra "Desde dd/mm/aaaa"; com `desde` no futuro, mostra "A partir de dd/mm/aaaa"; com `ate`, acrescenta "até dd/mm/aaaa".
  - "Mudar período" abre "Desde" (já preenchido) e "Até" (vazio, com a dica "Vazio: até alguém tirar").
  - "Salvar período" envia `{ desde, ate: null }`. O erro da API aparece no formulário, e "Cancelar" fecha sem enviar.
- [ ] **Step 2:** FAIL.
- [ ] **Step 3:** implementar com a skill de design front-end (frontend-design:frontend-design), no padrão das linhas de hoje. "Mudar período" só aparece para quem pode trazer e tirar, a mesma condição do botão "Tirar".
- [ ] **Step 4:** PASS. Conferir no site local com dados fictícios, a 1440 e a 390 px. **Step 5:** commit `6.121: Mudar período na aba De outras unidades`.

### Task 3: o teto da competência (item 137)

**Files:**
- Modify:
  - `apps/api/src/acesso.ts`: `podeNoAssunto` e `alcancesDe`;
  - `apps/api/src/escala/alcance-de-escalas.ts`: `competenciasDeEscalas` e `noAlcanceNoPeriodo`;
  - `apps/api/src/cadastros/competencias.ts`: `competenciasDaUnidade`.
- Test: create `apps/api/test/teto-da-competencia.test.ts`

**Interfaces:**
- Produces: `poderDaCompetenciaChega(n: string, uk: string, al: string): string` em `acesso.ts`, exportado. Os argumentos são os apelidos SQL de três unidades: a que recebe o poder, a dona da competência e o alcance. O trecho é este:

```ts
`${n}.caminho @> ${uk}.caminho and (case when ${al}.caminho @> ${uk}.caminho then ${al}.caminho
   when ${uk}.caminho @> ${al}.caminho then ${uk}.caminho else lca(${al}.caminho, ${uk}.caminho) end) @> ${n}.caminho`
```

O `lca` do ltree devolve o prefixo comum mais longo, sem contar o caminho inteiro de nenhuma das duas. Por isso os dois `when` vêm antes dele.

Ele troca o `n.caminho @> uk.caminho` (ou equivalente) nos cinco lugares. Onde a consulta ainda não junta a unidade do alcance, ela passa a juntar.

- [ ] **Step 1: testes**, numa árvore fictícia. Acrescente com `inserir` as unidades que faltarem na árvore de teste até ter CBMPE > DGO > DInter/1 > 2º GB > (DivOp > 1ª SB) e (DA).
  - **Dona 1ª SB, alcance DA, com as de baixo:**
    - `competenciasDeEscalas` traz o alcance DA na 1ª SB, na DivOp e no 2º GB, e não traz na DInter/1, na DGO nem no CBMPE;
    - `competenciasDaUnidade(CBMPE)` não lista essa competência, e `competenciasDaUnidade(2º GB)` lista.
  - **Alcance acima da dona** (dona 1ª SB, alcance DivOp): vale na 1ª SB e na DivOp, e não vale no 2º GB.
  - **Alcance abaixo da dona** (dona DivOp, alcance 1ª SB): vale só na DivOp.
  - **Alcance igual à dona:** vale só na dona.
  - `alcancesDe` de quem tem nível só na DInter/1 não traz a DA com origem `'competencia'`.
  - **`podeNoAssunto` não muda:** quem tem nível no CBMPE continua podendo no militar da DA, pela hierarquia. É o que mostra que acima do teto a posição já dá o poder.
- [ ] **Step 2:** FAIL. **Step 3:** implementar. Rode a bateria da API inteira: as competências da 6.93 a 6.104 têm muitos testes, e algum que esperava a subida até a raiz muda. Mude só esses, com o motivo no commit.
- [ ] **Step 4:** PASS. **Step 5:** commit `6.121: o poder da competência para no alcance ou no ancestral comum`.

### Task 4: os externos das unidades de baixo na Grade (item 136)

**Files:**
- Modify: `pacotes/contratos/src/grade.ts`, `apps/api/src/grade/grade.ts`
- Test: create `apps/api/test/grade-externos-de-baixo.test.ts`; keep `apps/api/test/grade-outras-unidades.test.ts` and the 6.111 regression test green.

**Interfaces:**
- Produces: `LinhaDaGrade.externo?: true`. Ela vale para toda linha de externo, inclusive a do grupo "Externos" de hoje. Com o botão desligado, só o campo é novo; o resto da linha fica igual.

- [ ] **Step 1: testes** (DivOp com 1ª SB e 2ª SB abaixo; nomes fictícios)
  - `com o botão, "Por unidade": o externo trazido pela 1ª SB aparece no grupo da 1ª SB, com externo: true e o serviço dela como serviço daqui`.
  - `o externo que a 1ª SB escalou no mês, com o vínculo já terminado, também aparece, com os dias sem vínculo em foraDoVinculo`.
  - `o externo da própria DivOp, em "Por unidade", fica no grupo da DivOp com a marca, e não há grupo "Externos"`.
  - `"Por equipe": os externos da DivOp e das de baixo ficam no grupo "Externos", cada linha com a unidadeSigla da unidade que trouxe`.
  - `o mesmo militar trazido pela 1ª SB e pela 2ª SB: duas linhas, uma em cada grupo` (foco 2).
  - `trazido pela 1ª SB e lotado na 2ª SB: só a linha da 2ª SB, sem marca, e o serviço da 1ª SB com deOutraUnidade` (foco 3).
  - `quem está no alcance da competência Escalas da DivOp não vira externo de baixo`.
  - `sem o botão, a Grade da DivOp não traz externo de baixo` (foco 1), e o teste de regressão da 6.111 passa sem mudar a gravação.
  - `com o botão, no máximo 2 consultas a mais que sem os externos de baixo`. Use a mesma contagem do teste de tempos da 6.111.
- [ ] **Step 2:** FAIL.
- [ ] **Step 3:** implementar.
  - Os vínculos passam a ser os de toda a árvore abaixo da Grade quando `abaixo` está ligado.
  - Os escalados vêm numa consulta das alocações das unidades de baixo no mês, com o mesmo filtro da Grade: sem escala ou com pré-escala, para militar sem outra linha.
  - A linha do externo de baixo é montada com `{ id, sigla }` da unidade dele, como as linhas lotadas de baixo. Assim o painel, o lote e o "fora do vínculo" agem na unidade da linha.
- [ ] **Step 4:** PASS. **Step 5:** commit `6.121: a unidade de cima vê os externos das de baixo`.

### Task 5: a marca "Externo" e o botão "Unidades subordinadas" no site

**Files:**
- Modify: `apps/web/src/componentes/grade/TabelaDaGrade.tsx`, `apps/web/src/routes/_app/grade.tsx` (o botão, na linha de `UnidadesDeBaixo`)
- Test: `apps/web/src/__testes__/grade-unidades-de-baixo.test.tsx` and `guarda-de-unidades.test.tsx` (o texto da exceção)

**Interfaces:**
- Consumes: `LinhaDaGrade.externo` (Task 4).

- [ ] **Step 1: testes**
  - A linha com `externo` mostra a marca "Externo" junto do nome, e a linha sem `externo` não mostra.
  - O botão chama-se "Unidades subordinadas", e lembra a escolha por unidade como hoje.
  - O resumo do dia (6.110) conta o externo de baixo como qualquer linha que a Grade mostra.
- [ ] **Step 2:** FAIL.
- [ ] **Step 3:** implementar com a skill de design front-end.
  - A marca é discreta, no estilo das etiquetas da Grade, e no celular não empurra a matrícula para fora.
  - Troque também a dica, a ajuda e o roteiro de testes do site que citam "Unidades de baixo".
- [ ] **Step 4:** PASS. Conferir no site local em 1440, 768 e 390 px, com externos de duas unidades de baixo. **Step 5:** commit `6.121: a marca Externo e o botão Unidades subordinadas`.

### Task 6: na linha de baixo, também as escalas da unidade da Grade (proposta da 6.111)

**Files:**
- Modify: `apps/api/src/grade/dia.ts` (`montarPainelDoDia`, `opcoesDoDia`) e o lote, se ele monta as escalas da linha à parte
- Test: `apps/api/test/grade-unidades-de-baixo.test.ts` (or the 6.111 painel test file)

**Interfaces:**
- Consumes: `daGrade`, como na 6.111.

- [ ] **Step 1: testes**
  - Na linha de um militar da 1ª SB, aberta da Grade da DivOp, o painel oferece as escalas da 1ª SB e as da DivOp em que ele pode ser escalado. A elegibilidade é a mesma de quando a DivOp o escala sem o botão.
  - A opção da DivOp leva a sigla, por exemplo "Operação (DivOp)".
  - Lançar por ela grava `alocacao.unidade_id` da DivOp.
  - Sem `daGrade`, o painel não muda.
- [ ] **Step 2:** FAIL. **Step 3:** implementar, juntando as opções das duas unidades sem repetir o mesmo serviço e turno. **Step 4:** PASS. **Step 5:** commit `6.121: a linha de baixo também escala nas escalas da unidade da Grade`.

### Task 7: o rótulo da lotação nos externos (item 105) e a "Unidade de origem" (6.99)

**Files:**
- Modify: `apps/api/src/cadastros/externos.ts` (`lotacao` pelo rótulo), `apps/api/src/grade/grade.ts` (`origemDe` recebe o rótulo), `apps/api/src/grade/dia.ts` (`unidadeDeOrigem`)
- Test: `apps/api/test/externos.test.ts`, `apps/api/test/grade-outras-unidades.test.ts`, the painel test

**Interfaces:**
- Consumes: `rotuloDaLotacao(c, unidadeIds, hoje)` (6.92), que já cresce para cima quando dois rótulos ficam iguais.

- [ ] **Step 1: testes**
  - **Duas unidades de mesma sigla:** uma SPQ no 2º GB e outra no 3º GB, fictícias. O externo lotado numa delas aparece na lista como "SPQ / 2º GB", e o `origem` da linha dele na Grade começa por "SPQ / 2º GB · ".
  - **A "Unidade de origem" do painel (6.99):** é a lotação que cobre o dia, fora da unidade do painel e da árvore dela. Se nenhuma lotação de fora cobre o dia, ela não aparece.
    - Caso do 6.99: o militar sem lotação antes do dia 15 e lotado aqui desde o dia 15. No painel do dia 5, não aparece "Unidade de origem" com a própria unidade.
- [ ] **Step 2:** FAIL. **Step 3:** implementar. A Grade busca o rótulo de uma vez, com uma só chamada a `rotuloDaLotacao` para todas as origens. **Step 4:** PASS. **Step 5:** commit `6.121: o rótulo da lotação nos externos e a unidade de origem`.

### Task 8: as equipes em Configurações da escala (item 122)

**Files:**
- Modify: `apps/web/src/routes/_app/configuracoes-da-escala.tsx`, `apps/web/src/routes/_app/configuracoes.tsx`; links e textos que apontam para a aba Equipes de Configurações (`git grep -n "equipes" apps/web/src` e a ajuda em `apps/api/src/ajuda/textos-iniciais.ts`)
- Test: `apps/web/src/__testes__/configuracoes.test.tsx` and the Configurações da escala test

- [ ] **Step 1: testes**
  - Configurações da escala tem a aba "Equipes", depois de "Regras do processo", com `EquipesDaUnidade` e as mesmas regras de hoje:
    - quem gere é o gestor ou o administrador;
    - a herança, a trava e a âncora do ciclo (6.111) ficam como estão.
  - Configurações não tem mais a aba "Equipes".
  - `/configuracoes?aba=equipes` leva a `/configuracoes-da-escala?aba=equipes` (foco 5).
- [ ] **Step 2:** FAIL. **Step 3:** implementar.
  - O comentário "o tamanho do ciclo do Pronto fica na aba Equipes das Configurações" passa a dizer Configurações da escala.
  - A lista "De outras unidades" continua em Militares: a mudança dela não foi decidida.
- [ ] **Step 4:** PASS. **Step 5:** commit `6.121: as equipes vão para Configurações da escala`.

### Fim da entrega

- [ ] `TZ=UTC pnpm test`, `pnpm typecheck` e `pnpm build:vercel`, todos com saída 0.
- [ ] Revisão final no Opus medium.
- [ ] Mande o resumo no formato de sempre: FEITO, VERIFICAÇÃO, DECISÕES PARA O USUÁRIO com recomendação, ESCOLHAS MINHAS e FICOU DE FORA.
