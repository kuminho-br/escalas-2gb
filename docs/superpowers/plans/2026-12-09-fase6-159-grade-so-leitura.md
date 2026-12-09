# 6.159: a Grade geral só leitura na Visualização — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Tela: ativar também a skill `frontend-design:frontend-design`.

**Goal:** toda conta vê, na Visualização, a Grade geral de uma unidade num mês, só para ler, com os filtros e o painel do dia da Grade da Confecção e só o que a regra de visibilidade deixa ver.

**Architecture:** três rotas novas de leitura em `apps/api/src/escala/visualizacao-rotas.ts` reaproveitam `montarGradeDoMes`, `buscarNaGrade` e `montarPainelDoDia` e passam o resultado por um filtro novo (`apps/api/src/grade/grade-vista.ts`), que tira o que a conta não pode ver e o que é da Confecção. No site, uma rota nova reaproveita a `TabelaDaGrade`, que ganha uma opção para esconder PJES e Diárias, e um painel do dia novo, só de leitura. Sem migração.

**Tech Stack:** Hono, Postgres (PGlite nos testes), React, TanStack Router e Query, Vitest.

**Spec:** o mockup aprovado em 09/12/2026, seção "Grade só leitura (159)" de `docs/telas/refatoracao/visualizacao/` (`index.html`, `visualizacao.css` e `visualizacao.js`; a função `telaGrade` e o `painelDoDia`), na branch `docs-manual-visualizacao`. A decisão está em `docs/decisoes.md`, 09/12/2026, item 159.

## Global Constraints

- **Depende da 6.158:** o trilho e a tela `/efetivo-da-corporacao?dia=&unidade=` vêm dela. Começar só depois que a 6.158 estiver na `main`.
- **A visibilidade** é a de `visibilidadeDoMes` (`apps/api/src/escala/visibilidade.ts`):
  - a escala publicada, retificada ou remessada, de qualquer unidade, aparece;
  - a prévia aparece só para a unidade e as de baixo, e com a marca de prévia;
  - o rascunho nunca aparece.
- **O serviço sem escala** segue a regra `VISIVEL` da própria `visualizacao-rotas.ts`: aparece, menos o Expediente.
- **Saem da Grade:**
  - o "Em lote" e as Permutas (o bloco vem com `permuta: null`);
  - a barra de saldo (sem `saldos`) e a cota;
  - a ficha ao clicar no nome (`aoAbrirFicha` não é passado);
  - os choques (`choques` e `paresDeChoque` vazios);
  - as colunas PJES e Diárias, que o mockup não tem;
  - o voluntariado (`horasPedidas: 0`, `horasTiradas: 0`).
- **O afastamento** chega à tela só como "Afastado": o `tipo` vem trocado por `'Afastado'` já na API, e o tipo não aparece em lugar nenhum, nem na dica.
- **O painel do dia** mostra o militar (patente, nome, matrícula, equipe, jornada e CNH), o dia, "Afastado" quando for o caso e os serviços visíveis (escala, serviço, turno, horário, guarnição, função e a marca de prévia). Não tem Trocar, Remover, Permutar, Adicionar, a linha do voluntariado nem a marca de voluntário PJES.
- **O dia do cabeçalho** é um link para `/efetivo-da-corporacao?dia=<data>&unidade=<u>`.
- **O trilho da Visualização** fica assim: Minha escala, Escalas, Grade, Efetivo do dia. A Grade entra entre Escalas e Efetivo do dia.
- **Fidelidade:** máxima ao mockup. Todo desvio vai na lista do resumo.
- **Testes:** só com nomes fictícios e militares com a marca `de_teste`.

## Review Focus

1. **Prévia de outra unidade:** a conta de uma unidade irmã não vê a célula da prévia; a da própria unidade a vê tracejada. O teste da Task 1 cobre os dois lados.
2. **Rascunho:** nenhuma célula, nenhum serviço no painel e nenhum resultado na busca vem de escala em rascunho.
3. **Linha que fica vazia:** quem só tem serviço em rascunho continua na Grade, com a linha vazia, porque a lotação é pública. Ele não some.
4. **Tipo do afastamento:** nenhum campo da resposta (grade, busca e painel) traz "Férias", "LTS" etc. O teste procura o tipo cadastrado no JSON inteiro.
5. **Unidade inexistente ou id inválido:** a resposta é 404 com mensagem, e a tela mostra a mensagem.

---

### Task 1: as rotas de leitura

**Files:**
- Create: `apps/api/src/grade/grade-vista.ts`
- Modify: `apps/api/src/escala/visualizacao-rotas.ts`
- Modify: `pacotes/contratos/src/grade.ts`. Acrescentar:
  - `previa?: true` em `BlocoDaGrade`;
  - o tipo `PainelDoDiaVisto`.
- Test: `apps/api/test/grade-da-visualizacao.test.ts`

**Interfaces:**
- Produces (contratos):
  - `export type ServicoVisto = { escala: string; servico: { nome: string; cor: string }; letra: string; inicio: string; fim: string; guarnicao: string | null; funcao: string | null; previa: boolean }`
  - `export type PainelDoDiaVisto = { militar: { posto: string; nomeGuerra: string; matricula: string; equipe: string | null; jornada: 'pronto' | 'adm'; cnh: string[] }; data: string; afastado: boolean; servicos: ServicoVisto[] }`
- Produces (API, em `grade-vista.ts`):
  - `export async function gradeVista(c: Consulta, usuarioId: string, grade: GradeDoMes): Promise<GradeDoMes>`
  - `export async function linhasVistas(c: Consulta, usuarioId: string, mes: string, linhas: LinhaDaGrade[]): Promise<LinhaDaGrade[]>`, para a busca
  - `export async function painelVisto(c: Consulta, usuarioId: string, p: PainelDoDia): Promise<PainelDoDiaVisto>`
  - Os três buscam, numa consulta só, o `escala_id`, o `unidade_id` e o estado (`escala_estado`) de cada `alocacaoId`. Depois aplicam `visibilidadeDoMes` e marcam `previa`.
- Produces (rotas; todas com sessão; o `?abaixo=1` e o `?agrupar=equipe` iguais aos da Grade):
  - `GET /visualizacao/unidades/:u/grade/:mes`
  - `GET /visualizacao/unidades/:u/grade/:mes/busca?texto=`
  - `GET /visualizacao/unidades/:u/grade/:mes/militares/:militarId/dias/:data`

- [ ] **Step 1: os testes falhando.** Montar um mês com uma escala publicada da unidade A, uma prévia da A e um rascunho da A, e duas contas: uma lotada na A e uma lotada na irmã B.
  - A conta da A vê os blocos da publicada e os da prévia (com `previa: true`). Não vê os do rascunho.
  - A conta da B vê só os da publicada.
  - O afastamento de "Férias" chega com `tipo: 'Afastado'`, e `JSON.stringify(resposta)` não contém "Férias".
  - Sem `saldos`; `choques: []`; `permuta: null` em todo bloco; `horasPedidas: 0`.
  - A busca segue as mesmas regras.
  - O painel da conta B, num dia com publicada e prévia, traz um serviço só. O afastado vem com `afastado: true`.
  - `u` inexistente: 404.
- [ ] **Step 2:** rodar `pnpm --filter api test grade-da-visualizacao`. Esperado: FAIL.
- [ ] **Step 3:** implementar.
- [ ] **Step 4:** o mesmo comando. Esperado: PASS.
- [ ] **Step 5:** commit `6.159: a Grade da Visualização na API, só o que a conta vê`.

### Task 2: a tela

**Files:**
- Create: `apps/web/src/routes/_app/grade-da-corporacao.tsx`, com a busca `?mes=&unidade=&abaixo=&equipes=&semAfastados=&cheia=`, nos nomes da Grade da Confecção.
- Create: `apps/web/src/componentes/visualizacao/PainelDoDiaVisto.tsx`
- Modify: `apps/web/src/api/visualizacao.ts`, com `consultaGradeDaCorporacao`, `consultaBuscaNaGradeDaCorporacao` e `consultaPainelDoDiaVisto`.
- Modify: `apps/web/src/componentes/grade/TabelaDaGrade.tsx`:
  - a propriedade `semColunasFinais?: boolean`, que esconde PJES e Diárias;
  - o bloco com `previa` tracejado na cor do serviço, como na legenda do mockup.
- Modify: `apps/web/src/componentes/grade/LegendaDaGrade.tsx`, se precisar dos itens "Em prévia" e "Afastado".
- Modify: `apps/web/src/lib/modulos.ts`:
  - o item "Grade" (`/grade-da-corporacao`, ícone da Grade da Confecção) entre "Escalas" e "Efetivo do dia";
  - `grade-da-corporacao` leva ao módulo `visualizacao`.
- Modify: `apps/web/src/lib/titulo-da-aba.ts`, com `'grade-da-corporacao': 'Grade'`.
- Test: `apps/web/src/__testes__/grade-da-corporacao.test.tsx`

**Interfaces:**
- Consumes: as rotas da Task 1.
- Reaproveita da Grade da Confecção, sem as partes que gravam:
  - `TabelaDaGrade`, `FaixaDaGrade` e `LegendaDaGrade`;
  - `buscaDaGrade` e `combinaComAsBuscas` (`@/lib/busca-da-grade`);
  - `afastadoNoMesTodo`;
  - `lerUnidadesDeBaixo` e `guardarUnidadesDeBaixo`;
  - a escolha da unidade de `escalas-da-corporacao.tsx`.
- Passa `aoMarcarDia={(d) => navigate({ to: '/efetivo-da-corporacao', search: { dia: d, unidade } })}`.

- [ ] **Step 1:** ler a seção 159 do mockup inteira e a `routes/_app/grade.tsx`. A Grade da Confecção é o padrão de comportamento dos filtros.
- [ ] **Step 2: os testes falhando.**
  - O trilho mostra "Minha escala, Escalas, Grade, Efetivo do dia", nessa ordem.
  - Os filtros estão lá: as duas buscas, "Unidades subordinadas", as equipes, "Esconder quem está afastado o mês todo" e a tela cheia.
  - Não há "Em lote", "Permutas", `[data-cota-de-saldo]` nem a coluna "PJES".
  - O nome do militar não é botão (`queryByRole('button', { name: /Abrir a ficha/ })` nulo).
  - O clique numa célula abre o painel com "Afastado" quando for o caso e os serviços, sem os botões "Trocar", "Remover", "Permutar" e "Adicionar serviço" e sem o texto "voluntariado".
  - O clique no dia 8 do cabeçalho navega para `/efetivo-da-corporacao?dia=2026-12-08&unidade=…`.
  - O bloco com `previa` tem a marca de prévia.
- [ ] **Step 3:** implementar, fiel ao mockup. No celular, o painel sobe como folha, como na Confecção.
- [ ] **Step 4:** rodar `pnpm --filter web test grade`. Esperado: PASS, inclusive as suítes da Grade da Confecção, que não podem mudar.
- [ ] **Step 5:** commit `6.159: a Grade só leitura na Visualização`.

### Task 3: conferência

- [ ] `pnpm test && pnpm typecheck && pnpm build:vercel` verdes.
- [ ] Rodar o site local com dados fictícios (uma publicada, uma prévia, um rascunho, um afastado o mês todo) e fotografar a Grade com uma conta da unidade e uma de fora, no computador e no celular. Pôr as fotos lado a lado com o mockup.
- [ ] Resumo à PLANEJAMENTO: a branch `fase6-159-grade-so-leitura`, o que foi feito e os desvios do mockup.
