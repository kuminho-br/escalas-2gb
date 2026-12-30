# 6.275: a planilha das alocações do mês (backup), pela Grade geral

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** um botão na Grade geral baixa um .xlsx com todas as alocações do mês da unidade, uma linha por alocação e os dados em colunas, para servir de backup. Não há importação.

**Architecture:**
- **A API:** a rota `POST /api/unidades/:u/grade/:mes/exportar` monta a planilha com ExcelJS, como a exportação das cotas (`cadastros/exportar-cotas.ts`, 6.179). A leitura é uma consulta só, com as alocações do mês, de todas as escalas e dos serviços sem escala.
- **O site:** o botão na Grade geral usa o `baixarArquivo` de `api/cliente.ts`.

**Tech Stack:** Hono, ExcelJS (já usado), React.

**Spec:** a modelagem com o usuário, em 30/12, está abaixo. A decisão de origem é a de 18/12: "o .xlsx da escala volta como entrega própria (6.275)".

## O que o usuário decidiu (30/12)

1. **Para que serve:** por enquanto, só backup.
2. **O formato:** uma linha por alocação, com os dados das alocações em colunas, e não com os textos do ESE.
3. **O alcance:** todas as escalas do mês da unidade, pela Grade geral.
4. **Importação:** não há. A 6.275 é só exportar.

Decisões pequenas da PLANEJAMENTO (o executor não muda; o usuário pode corrigir):

- **F1. As unidades da planilha são as que a Grade geral mostra:** a unidade escolhida e, com "Unidades subordinadas" ligada, as de baixo (o `abaixo` da GET da Grade).
- **F2. Quem baixa:** quem vê a Grade geral (`exigirLeituraDaEscala`), inclusive a unidade só de consulta. A escala é informação pública (decisão de 14/12).
- **F3. Entram todos os estados da escala**, do rascunho à remessada. A coluna Estado diz qual é.
- **F4. Cada alocação mostra quem está nela hoje.** A permuta autorizada vai na coluna Permuta, com o número e quem deixou o serviço. O acúmulo vai numa linha a mais, com a coluna Vaga como "Acumulada", para a guarnição e a função dele aparecerem.
- **F5. As colunas, nesta ordem:**
  1. Data (dd/mm/aaaa)
  2. Dia da semana ("seg")
  3. Início ("08:00")
  4. Fim ("20:00", com "24:00" na meia-noite)
  5. Turno (a letra)
  6. Serviço
  7. Tipo (Ordinário, PJES ou Diária)
  8. Escala ("Sem escala" no serviço sem escala)
  9. Estado (Rascunho, Prévia, Publicada, Retificada ou Remessada; vazio sem escala)
  10. Unidade (a sigla da unidade do mês)
  11. Guarnição
  12. Função
  13. Vaga (Principal ou Acumulada)
  14. Posto
  15. Nome de guerra
  16. Matrícula
  17. Equipe
  18. Permuta ("12/2026, deixou Sd FULANO")
  19. Afastamento (o tipo, se o militar manteve o serviço num afastamento)

  A planilha tem uma aba só, ALOCAÇÕES, com o cabeçalho do modelo das importações (`cabecalho` de `importacao/modelo.ts`) e a linha de cima parada. As linhas vão por data, início, unidade, escala, guarnição, função e antiguidade.
- **F6. O nome do arquivo** é `alocacoes-<sigla>-<aaaa-mm>.xlsx`, com a sigla sem espaços nem barras.

## Global Constraints

- **Uma consulta para as alocações** e, no máximo, mais três: os acúmulos, as permutas (`permutasAutorizadas`) e os afastamentos. O número de consultas não cresce com o número de alocações.
- **Sem migração e sem mudança no banco.**
- **O mês inválido** dá 400 com a frase de sempre ("Mês inválido: use o formato aaaa-mm."). A resposta leva `Cache-Control: no-store`, como a das cotas.
- **Os testes usam dados fictícios** e montam o cenário com os helpers dos testes da Grade (`grade-*.test.ts`).

## Review Focus

1. **O serviço sem escala** (o expediente): entra com "Sem escala" e o Estado vazio. (Tarefa 1)
2. **O turno que vira a meia-noite** (20h às 8h): sai na data em que começa, com o Fim "08:00". (Tarefa 1)
3. **O acúmulo:** a linha principal e a linha "Acumulada", sem o mesmo militar contado como dois serviços. (Tarefa 1)
4. **"Unidades subordinadas" desligada:** a planilha só traz a unidade escolhida. Ligada, traz também as de baixo, com a coluna Unidade. (Tarefa 1)
5. **O mês sem nenhuma alocação:** a planilha sai só com o cabeçalho, sem erro. (Tarefa 1)

---

### Task 1: A API monta a planilha

**Files:**
- Create: `apps/api/src/grade/exportar-alocacoes.ts`
- Modify: `apps/api/src/grade/rotas.ts` (a rota nova)
- Modify: `pacotes/contratos/src/grade.ts` (ou o arquivo da Grade nos contratos): `PedidoDaPlanilhaDaGrade = z.object({ abaixo: z.boolean().default(false) })`
- Test: `apps/api/test/grade-exportar-alocacoes.test.ts`

**Interfaces:**
- **Produces:** `planilhaDasAlocacoes(c: Consulta, unidadeId: string, mes: string, abaixo: boolean): Promise<{ arquivo: Uint8Array; nome: string }>`.
- **A rota:** `POST /unidades/:u/grade/:mes/exportar`, com o corpo `PedidoDaPlanilhaDaGrade`.
  - A guarda é `exigirLeituraDaEscala`.
  - Devolve o .xlsx com o `Content-Type` e o `Content-Disposition` da exportação das cotas (`cadastros/cotas.ts`, linha 196).
- **As unidades:** as mesmas que `montarGradeDoMes` usa com `abaixo`. Reaproveite a função que a Grade usa para achar as unidades de baixo; não monte a Grade inteira.

- [ ] **Step 1: Escrever os testes que falham.** O cenário fictício:
  - uma seção com uma escala publicada (Pronto, 8h às 20h, e 20h às 8h), uma em rascunho (JES, PJES) e um expediente sem escala;
  - um acúmulo, uma permuta autorizada e um afastamento mantido;
  - uma unidade de baixo com uma alocação.

  Os testes leem a planilha com ExcelJS:
  - `uma linha por alocação, com as colunas na ordem de F5`: o cabeçalho e uma linha conferida campo a campo;
  - `o serviço sem escala vai com "Sem escala" e o estado vazio`;
  - `o turno que vira a meia-noite sai na data em que começa, com o fim 08:00`;
  - `o acúmulo ganha a linha "Acumulada"`;
  - `a permuta e o afastamento vão nas colunas deles`;
  - `os estados: rascunho e publicada`;
  - `sem "abaixo", só a unidade escolhida; com "abaixo", também as de baixo`;
  - `o mês sem alocação sai só com o cabeçalho`;
  - `as rotas`:
    - 200 para quem escala e para a unidade só de consulta;
    - 403 sem nível;
    - 400 com o mês inválido;
    - o nome do arquivo `alocacoes-1aSB-2026-12.xlsx`, ou como a sigla sair limpa;
  - `o tráfego: as consultas não crescem com 200 alocações a mais` (`noPedido`).
- [ ] **Step 2:** `pnpm --filter api test -- grade-exportar-alocacoes` → FAIL.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4:**
  - `pnpm --filter api test -- grade-exportar-alocacoes`;
  - os vizinhos: `pnpm --filter api test -- grade` e `pnpm --filter api test -- cotas`;
  - Esperado: PASS.
- [ ] **Step 5: Commit:** `6.275: a API exporta as alocações do mês em planilha`.

### Task 2: O botão na Grade geral

**Files:**
- Modify: `apps/web/src/api/grade.ts` (ou onde está a consulta da Grade): `baixarPlanilhaDaGrade(unidadeId, mes, abaixo)` com `baixarArquivo`
- Modify: `apps/web/src/routes/_app/grade.tsx` (o botão na barra da Grade, ao lado do que já existe)
- Test: `apps/web/src/__testes__/grade-planilha.test.tsx`

**Interfaces:**
- **O botão:** "Baixar planilha", discreto. Fica ao lado das ações do mês, e não no painel do dia.
  - Manda o mês aberto e o `abaixo` da chave "Unidades subordinadas".
  - Enquanto baixa, mostra o botão desligado, com "Baixando…".
  - O erro aparece com `mensagemDe`, no padrão da tela.
  - Aparece para todos que veem a Grade geral (F2).

- [ ] **Step 1: Ativar a skill `frontend-design:frontend-design`.** Siga os botões que já estão na barra da Grade.
- [ ] **Step 2: Testes que falham:**
  - `o botão "Baixar planilha" pede o mês aberto`;
  - `com "Unidades subordinadas" ligada, pede abaixo: true`;
  - `a unidade só de consulta vê o botão`;
  - `o erro da API aparece`.
- [ ] **Step 3:** `pnpm --filter web test -- grade-planilha` → FAIL.
- [ ] **Step 4: Implementar.**
- [ ] **Step 5:**
  - `pnpm --filter web test -- grade-planilha`;
  - os vizinhos: `pnpm --filter web test -- grade`.
  - Esperado: PASS.
- [ ] **Step 6: Commit:** `6.275: a Grade geral baixa a planilha das alocações do mês`.

### Task 3: Verificação final

- [ ] `pnpm test && pnpm typecheck`. Se a suíte inteira travar, rode os arquivos tocados e os vizinhos e diga o que rodou.
- [ ] `pnpm build:vercel` → exit 0.
- [ ] Abra uma planilha gerada com dados fictícios e confira as colunas. Mande uma imagem dela com o resumo.
- [ ] Revisão do branch (Opus), com estes focos:
  - a Review Focus;
  - o tráfego;
  - a guarda de acesso.
