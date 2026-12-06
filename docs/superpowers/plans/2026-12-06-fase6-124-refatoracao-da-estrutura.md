# 6.124: refatoração do módulo Estrutura (árvore recolhida, planilha única, caminho mínimo) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Refatorar o módulo Estrutura (rota `/estrutura`) com três objetivos do usuário: melhorar o uso, simplificar a configuração das unidades e preservar a integridade do modelo. Entram: a árvore abre recolhida; uma planilha só, para baixar e carregar, como formato oficial; e a posição da unidade expressa pelo "CAMINHO MÍNIMO", que segue o rótulo da lotação (6.92/6.114).

**Architecture:**
- **Sem mudança no banco.** `unidade.mae_id` e `unidade.caminho` continuam. O caminho mínimo é derivado deles.
- **Uma peça só para o caminho mínimo** (módulo novo em `apps/api/src/cadastros/`, ao lado de `rotulo-da-lotacao.ts`). Exportação, importação, prévia e tela usam a mesma função, como o rótulo.
- **Planilha:** a exportação e a importação ficam em `apps/api/src/importacao/` (novo arquivo `estrutura.ts`, com o modelo e a prévia), seguindo o contrato da planilha do Pecúlio (importação é contrato: prévia e erro linha a linha, sem tolerância a formatos antigos).
- **Árvore:** a tela (`apps/web`, rota `/estrutura`) só muda o estado inicial de abertura. A API não muda.
- **RN-134:** redação nova em `docs/negocio/regras/sistema-e-interface.md`, aprovada pela DOMÍNIO.

**Tech Stack:** Hono + Postgres (PGlite nos testes), React + TanStack Query, zod, Vitest.

**Spec:** envio da VALIDAÇÃO de 6/12 (item 1 do pool, decidido pelo usuário; escopo "uma refatoração do módulo, e não só uma planilha"). Linha 6.124 do roadmap. Regra base: RN-134 (`docs/negocio/regras/sistema-e-interface.md`).

## Global Constraints

Decisões do usuário, copiadas do envio:

1. **Árvore recolhida ao entrar.** Todas as unidades vêm recolhidas, menos o caminho da raiz até a unidade do cabeçalho (a em que o usuário está), que vem aberto.
2. **Uma planilha só** para baixar e carregar, como formato oficial. Colunas: identificação (SIGLA, NOME), TIPO (pelo nome do tipo), posição (CAMINHO MÍNIMO), vigência (DESDE, ATÉ; ATÉ preenchido extingue) e as colunas do endereço (vazio = vale o da unidade de cima). As competências ficam fora da planilha.
3. **CAMINHO MÍNIMO**, e não "UNIDADE DE CIMA". É a posição pela mesma lógica do rótulo da lotação, incluindo a própria unidade. Exemplo: o caminho interno é `CBMPE → DGO → DInter → 2º GB → DivOp → 1ª SB`; o caminho mínimo é `1ª SB / 2º GB` (a DivOp não aparece). Não há coluna de unidade de cima.
4. **Princípio:** a tela e a planilha mostram uma forma simplificada do que o sistema guarda, nunca um espelho do banco.
5. **RN-134 vira diretriz de modelagem**, não regra absoluta: tipos diferentes podem ter comportamentos próprios (ex.: Seção de Bombeiros × Seção administrativa). A DOMÍNIO valida a redação final.
6. **Tipos de seção fixos no código** (Seção de Bombeiros e Seção administrativa, ordem 5, como hoje). A DivOp pode ter as duas. Nenhuma marca ou propriedade nova no tipo agora.
7. **Débito técnico aceito:** o agrupamento das seções administrativas em `quem.ts` (por `codigo = 'secao_administrativa'`) fica como está. A refatoração não se estende a isso.
8. **Mover vale para todo o tempo** (a unidade guarda só a posição atual). Reorganizar a partir de uma data = extinguir e criar outra. Na planilha, uma linha que muda o CAMINHO MÍNIMO de unidade existente é um **"mover"**, e a prévia mostra o efeito: quem passa a alcançar e deixa de alcançar, competências, herança e rótulo.
9. **O código interno do tipo de unidade fica** (recomendação da VALIDAÇÃO, aceita pelo usuário). Revoga a parte da decisão de 6/12 com a DOMÍNIO que tirava esse código. **Pendente de confirmação do usuário:** essa decisão não está no `main` (só na branch da DOMÍNIO, não mesclada). A planilha e as telas mostram o tipo pelo nome.

**Integridade:** nenhum dado pessoal nos testes; sigla e nome fictícios; nada de unidade real no banco de teste.

## Review Focus

1. **A unidade do cabeçalho é a raiz:** a árvore abre só a raiz, sem erro. Teste na Task 1.
2. **Um caminho mínimo ambíguo** (duas irmãs com a mesma sigla em grupamentos diferentes): o caminho cresce para cima, como no rótulo, e a planilha recusa a linha que não aponta uma unidade só. Teste na Task 3.
3. **Uma linha de planilha que muda a posição de unidade com histórico:** é "mover", a prévia lista o efeito, e a unidade não é apagada. Teste na Task 4.
4. **Uma linha com ATÉ antes de DESDE, sigla repetida entre irmãs, ou TIPO que não existe:** erro na linha, sem gravar nada da planilha (tudo ou nada). Teste na Task 4.
5. **Extinguir pela planilha (ATÉ preenchido) de uma unidade com a árvore de baixo ativa:** a prévia avisa, e a extinção segue as regras da 6.25/6.45. Teste na Task 4.

---

### Task 1: A árvore recolhida ao entrar

**Files:**
- Modify: `apps/web/src/componentes/configuracoes/Estrutura.tsx` (o estado inicial dos nós abertos)
- Test: `apps/web/src/__testes__/estrutura.test.tsx`

- [ ] **Step 1: Os testes que falham.**
  - `ao entrar, só a raiz e o caminho até a unidade do cabeçalho estão abertos`;
  - `as unidades irmãs do caminho continuam recolhidas`;
  - Review Focus 1: a raiz sozinha, sem erro.
- [ ] **Step 2:** Rode `pnpm --filter web test -- estrutura`. Esperado: FALHA.
- [ ] **Step 3: Implemente.** O estado inicial é calculado a partir do caminho da unidade do cabeçalho (`caminho` da raiz até ela). Os demais nós começam fechados. A API não muda.
- [ ] **Step 4:** Rode o teste. Esperado: PASSA.
- [ ] **Step 5: Commit.** `6.124: a árvore abre recolhida`.

### Task 2: O caminho mínimo

**Files:**
- Create: `apps/api/src/cadastros/caminho-minimo.ts`
- Test: `apps/api/test/caminho-minimo.test.ts`

**Interfaces:**
- Produces: `caminhoMinimoDas(c: Consulta, unidadeIds: string[], hoje: string): Promise<Map<string, string>>`. Uma chamada por lista, como `rotuloDaLotacao`. O valor é o caminho de siglas como `"1ª SB / 2º GB"`, cresce para cima quando duas unidades iguais ficam lado a lado, e inclui a própria unidade.
- Consumes: as marcas do tipo (`aparece_na_lotacao` e `mostra_unidade_de_cima`), como no rótulo. A regra da lotação (6.92) é a mesma: a diferença é que o caminho mínimo nunca omite a própria unidade e não depende do tipo para nada além das marcas.

- [ ] **Step 1: Os testes que falham.** O exemplo do envio (`1ª SB / 2º GB`, com DivOp fora) e a ambiguidade do Review Focus 2.
- [ ] **Step 2:** Rode. Esperado: FALHA.
- [ ] **Step 3: Implemente.** Reaproveite a função do rótulo sem copiar a regra: se o rótulo já responde ao caso, o caminho mínimo é o rótulo com a própria unidade garantida. Decida isso ao ler `rotulo-da-lotacao.ts`, e registre a decisão no PR.
- [ ] **Step 4:** Rode. Esperado: PASSA.
- [ ] **Step 5: Commit.** `6.124: o caminho mínimo da unidade`.

### Task 3: A planilha de exportação e o modelo

**Files:**
- Create: `apps/api/src/importacao/estrutura.ts` (exportação, modelo e a leitura da planilha), `apps/api/src/importacao/estrutura-rotas.ts` (ou a rota no arquivo `rotas.ts` da importação, o que o padrão de `peculio` pedir)
- Modify: `apps/web/src/componentes/configuracoes/Estrutura.tsx` (botões "Baixar planilha" e "Carregar planilha")
- Test: `apps/api/test/estrutura-planilha.test.ts`

**Interfaces:**
- Produces: `GET /api/estrutura/planilha` (a planilha, com as colunas da decisão 2) e `GET /api/estrutura/planilha/modelo` (só o cabeçalho e uma linha de exemplo fictícia).
- Colunas, nesta ordem: `SIGLA`, `NOME`, `TIPO`, `CAMINHO MÍNIMO`, `DESDE`, `ATÉ`, `ENDEREÇO` e as colunas do endereço que a planilha já usa hoje (ver `caminho-da-unidade.ts` e o endereço da ficha).

- [ ] **Step 1: Os testes que falham.** A exportação tem uma linha por unidade vigente, com o caminho mínimo do exemplo; o modelo tem só o cabeçalho e um exemplo fictício.
- [ ] **Step 2:** Rode. Esperado: FALHA.
- [ ] **Step 3: Implemente.** A exportação lê o caminho mínimo da Task 2, e o TIPO pelo nome (decisão 9).
- [ ] **Step 4:** Rode. Esperado: PASSA.
- [ ] **Step 5: Commit.** `6.124: a planilha da estrutura, exportação e modelo`.

### Task 4: A carga da planilha, com prévia e erro linha a linha

**Files:**
- Modify: `apps/api/src/importacao/estrutura.ts`
- Test: `apps/api/test/estrutura-carga.test.ts`

**Interfaces:**
- Produces: `POST /api/estrutura/planilha/previa` (devolve o que mudaria, com os erros de cada linha, sem gravar) e `POST /api/estrutura/planilha` (grava, só se a prévia não tem erro). Cada linha da prévia sai como: nova, sem mudança, **mover** (o caminho mínimo de uma unidade existente mudou), ou extinguir (ATÉ preenchido).

- [ ] **Step 1: Os testes que falham.** Um teste por Review Focus (3, 4 e 5), mais: a planilha inteira com um erro não grava nada (tudo ou nada); a "mover" lista o efeito; a extinção respeita o histórico.
- [ ] **Step 2:** Rode. Esperado: FALHA.
- [ ] **Step 3: Implemente.** A gravação segue a mesma função que a edição manual da árvore (`efeitoDeMover`, `conferirMovimento` e as travas de `estrutura.ts`), para a planilha não ter regra própria. A ordem: criar pais antes de filhos; extinguir por último.
- [ ] **Step 4:** Rode. Esperado: PASSA.
- [ ] **Step 5: Commit.** `6.124: a carga da planilha da estrutura`.

### Task 5: A tela no caminho da planilha

**Files:**
- Modify: `apps/web/src/componentes/configuracoes/Estrutura.tsx`
- Test: `apps/web/src/__testes__/estrutura-planilha.test.tsx`

- [ ] **Step 1: Os testes que falham.** O botão "Carregar" mostra a prévia antes de gravar; a prévia lista erros por linha e não deixa gravar com erro; a "mover" aparece com o efeito.
- [ ] **Step 2:** Rode. Esperado: FALHA.
- [ ] **Step 3: Implemente.** Ative a skill de design front-end para a prévia. Texto sem jargão, sem "CAMINHO MÍNIMO" como palavra técnica na tela: "Caminho" ou "Posição" (decidir com a DESIGN).
- [ ] **Step 4:** Rode. Esperado: PASSA.
- [ ] **Step 5: Commit.** `6.124: a prévia e a carga na tela`.

### Task 6: A RN-134 e o fechamento

**Files:**
- Modify: `docs/negocio/regras/sistema-e-interface.md` (RN-134, a redação nova da decisão 5), `docs/decisoes.md`, `docs/superpowers/plans/2026-11-16-roadmap-migracao.md`
- A DOMÍNIO valida a redação da RN-134 antes do merge.

- [ ] **Step 1:** Rode `pnpm test && pnpm typecheck && pnpm build:vercel`. Esperado: tudo verde.
- [ ] **Step 2:** Confira no site local com dados fictícios, em 1440 e 390 px: a árvore abre recolhida, a planilha baixa e carrega, a prévia mostra um "mover" com o efeito. Nada rola para o lado.
- [ ] **Step 3:** Revisão pelo Opus medium. Envie a branch e o resumo à PLANEJAMENTO. Se a carga tiver migração (não deve ter), avise.
