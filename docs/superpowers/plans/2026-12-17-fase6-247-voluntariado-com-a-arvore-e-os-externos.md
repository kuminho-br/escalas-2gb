# 6.247 — A tela Voluntariado com a árvore inteira e os externos (item 224)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task, com frontend-design:frontend-design na tarefa 2. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** na tela Voluntariado da Confecção, a lista da esquerda mostra:
- os militares da unidade e de todas as de baixo;
- os do alcance da competência Escalas;
- os externos puxados para as escalas da árvore, num bloco "só para ver".

Os grupos "Já lançados" e "Faltam lançar" saem, e a lista passa a ser agrupada por seção.

**Architecture:**
- A rota `GET /api/unidades/:u/voluntariado/:mes` passa a montar a lista com três origens, numa leitura do rastreio e numa do vínculo externo:
  - a subárvore da unidade;
  - o alcance da competência Escalas, com `alcancesDeEscalas` e `noAlcance` (`apps/api/src/escala/alcance-de-escalas.ts`);
  - os vínculos externos com destino na subárvore.
- Cada militar leva a seção e, se for externo, a unidade de origem.
- A edição não muda: o `PATCH` e o `quemEdita` (`voluntariado/edicao.ts`) já estão certos.

**Tech Stack:** Hono + PGlite, zod, React, Vitest.

**Spec:** o item 224 do pool da VALIDAÇÃO, decidido pelo usuário em 17/12. As decisões:
1. Quem tem poder hierárquico vê e edita a árvore inteira de baixo, sem entrar na unidade (no 2º GB, todos os militares das seções do 2º GB).
2. Quem tem a competência Escalas vê e edita os militares do alcance dela.
3. Os militares externos puxados para as escalas da unidade também aparecem, só para ver.
4. Saem os grupos "Já lançados" e "Faltam lançar" (agora o próprio militar marca). A lista fica agrupada por seção, com um subtítulo por seção (2º GB, 1ª SB, 2ª SB…).
5. Os externos ficam num bloco no fim, "De fora (só para ver)", com a unidade de origem e um cadeado no lugar do lápis.
6. A busca por nome ou matrícula continua no alto.

As fotos do pedido vêm da produção e têm nomes reais: não entram em nada. Nos testes, nomes fictícios.

## Global Constraints

- Sem migração. Sem RN nova: decisão na linha de `docs/decisoes.md`, e o texto da tela Voluntariado em `docs/` se houver um.
- **A seção de cada militar** é a lotação que cobre o maior trecho do mês, a mesma regra de `lotadosNoMes` (empate: a mais recente). O subtítulo é a sigla da unidade da lotação.
- **A ordem dos grupos:** primeiro a própria unidade do seletor; depois as de baixo e as do alcance, pela ordem de sigla do sistema (`porSigla` de `apps/api/src/arvore.ts`). O bloco "De fora (só para ver)" vem sempre no fim. Dentro de cada grupo, a ordem de hoje: nome de guerra e matrícula.
- **Repetido:** o militar que vem por duas origens aparece uma vez só. Vale a lotação, e não a de externo.
- **Externo:** `vinculo_externo` com `unidade_id` na subárvore de `:u` e período que toca o mês, de quem não está lotado na subárvore nem no alcance. Ele leva `externo: { origem: <sigla da lotação dele no mês> }`.
  - Na tela, o externo não abre em edição. O painel dele abre só para ver, com o cadeado, mesmo que o `quemEdita` diga que pode.
- **Os filtros de hoje** de quem entra (`PODE_SER_ESCALADO`, `SO_QBMG_OU_SEM_QUADRO`) continuam valendo nas três origens.
- **Os campos de hoje** da linha continuam: `lancado`, `dias`, `peloMilitar` e `correcoes`. A lista ainda mostra "N dias" e "Preenchido pelo militar".
  - **O tráfego:** a lista do CBMPE tem milhares de militares, e o banco é medido.
    - `dias` passa a ser calculado no banco (`count(distinct data)` por militar), sem trazer as faixas.
    - `horas`: se nenhuma tela lê `MilitarDoVoluntariado.horas` (confira com grep), ele sai do tipo. Se alguma lê, ele fica com a regra de hoje, a união das faixas, e você diz no resumo onde é lido.
- **Não toque nos arquivos das outras entregas abertas:**
  - 6.244.2: `lib/modulos.ts`, `laboratorio/*`, `api/cliente.ts`, `TelaInicial.tsx`, `cartas-da-inicial.ts`;
  - 6.246: `ProximosServicos.tsx`, `componentes/minha-escala/*`.

## Review Focus

- **Seletor numa SB sem nada abaixo:** a lista fica igual à de hoje, com um só grupo, o da SB.
- **Militar transferido no meio do mês** entre duas seções da árvore: aparece uma vez, na seção do maior trecho.
- **Externo que também está no alcance da competência:** aparece no grupo da lotação dele, editável, e não em "De fora".
- **Unidade de cima grande (DInter, CBMPE):** a rota faz um número de consultas que não cresce com o número de militares. Use o teto do teste de tráfego, na tarefa 1.
- **Busca:** filtra dentro de todos os grupos. Grupo sem ninguém depois da busca não aparece.

---

### Task 1: A API

**Files:**
- Modify: `apps/api/src/voluntariado/leitura.ts` (`voluntariadoDoMes` e uma leitura nova `militaresDaArvoreNoMes`; `lotadosNoMes` continua igual para quem já o usa)
- Modify: `pacotes/contratos/src/voluntariado.ts` (`MilitarDoVoluntariado`)
- Test: `apps/api/test/voluntariado-arvore-e-externos.test.ts`

**Interfaces:**
- `MilitarDoVoluntariado` ganha:
  - `secao: { unidadeId: string; sigla: string }`;
  - `externo?: { origem: string }`.
- `VoluntariadoDoMes` ganha `secoes: { unidadeId: string; sigla: string }[]`, na ordem dos grupos das Global Constraints, sem o bloco dos externos.
- `militaresDaArvoreNoMes(c: Consulta, unidadeId: string, mes: string): Promise<(LotadoNoCiclo & { secao: { unidadeId: string; sigla: string }; externo?: { origem: string } })[]>`

- [ ] **Step 1: os testes que falham.** A árvore fictícia é 2º GB › 1ª SB, 2ª SB, e a 6ª SB fica em outro ramo, com a competência Escalas da 1ª SB alcançando a 6ª SB.
  - `2º GB vê os seus e os das SBs, agrupados`: as `secoes` são `['2º GB', '1ª SB', '2ª SB']`, e cada militar tem a seção da lotação.
  - `1ª SB vê os seus e os do alcance da competência`: os da 6ª SB entram com a seção 6ª SB.
  - `externo trazido para a 1ª SB`: aparece com `externo.origem` e fica fora das `secoes`.
  - `externo que também está no alcance aparece como lotado`.
  - `transferido no mês aparece uma vez, na seção do maior trecho`.
  - `seletor na 2ª SB sem nada abaixo: igual a hoje` (os mesmos ids e campos de antes, mais a `secao`).
  - `dias continua igual`: com faixas sobrepostas no mesmo dia, conta 1 dia.
  - `tráfego`: com 200 militares na árvore, a rota faz no máximo N consultas (meça e fixe o N: não deve depender dos 200).
- [ ] **Step 2: rodar e ver falhar.**
- [ ] **Step 3: implementar.**
- [ ] **Step 4: rodar e ver passar.** Rode também os testes de voluntariado que já existem (`pnpm --filter api test voluntariado`), sem mudar as expectativas, fora os campos novos.
- [ ] **Step 5: commit:** `6.247: a lista do Voluntariado com a árvore, o alcance e os externos (API)`.

### Task 2: A tela

**Files:**
- Modify: `apps/web/src/componentes/voluntariado/ListaDoVoluntariado.tsx`
- Modify: `apps/web/src/routes/_app/voluntariado.tsx`: os comentários e o "próximo que falta lançar" do celular (linhas ~103 e ~110) perdem o sentido sem os grupos. Depois de salvar, o celular volta à lista, no mesmo lugar.
- Test: o teste da tela Voluntariado (`grep -rln "Já lançados\|Faltam lançar" apps/web/src/__testes__`)

- [ ] **Step 1: os testes que falham.**
  - um subtítulo por seção, na ordem de `secoes`;
  - sem "Já lançados" e sem "Faltam lançar";
  - o bloco "De fora (só para ver)" no fim, com a origem e o ícone de cadeado (`Lock`, `aria-label="Só para ver"`);
  - abrir um externo mostra o painel em só leitura;
  - a busca filtra em todos os grupos e esconde o grupo vazio;
  - "N dias" e "Preenchido pelo militar" continuam na linha.
- [ ] **Step 2: rodar e ver falhar.**
- [ ] **Step 3: implementar.** O subtítulo tem o mesmo estilo do título de grupo de hoje (`text-xs font-medium text-apagado`). Sem cor nova.
- [ ] **Step 4: rodar e ver passar.** Depois, `pnpm test && pnpm typecheck && pnpm build:vercel` → verde.
- [ ] **Step 5:** a linha em `docs/decisoes.md` (17/12, item 224).
- [ ] **Step 6: commit:** `6.247: a lista do Voluntariado por seção, com os externos só para ver (tela)`.
