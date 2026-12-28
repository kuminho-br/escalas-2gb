# 6.316 (urgente): quem escala na unidade edita o voluntariado do militar externo

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** o auxiliar administrativo (e o gestor, e quem tem a competência Escalas) da unidade que trouxe um militar de outra unidade passa a editar o voluntariado dele, enquanto o vínculo de externo estiver aberto.

**Architecture:** a regra fica num lugar só, `quemEdita` (`apps/api/src/voluntariado/edicao.ts`), que já serve a leitura, a gravação (`PATCH /militares/:id/voluntariado/:mes`) e o "Ver o voluntariado de". O site deixa de forçar "só para ver" no externo e passa a obedecer ao `podeEditar` da API, como faz com todo militar.

**Tech Stack:** Hono + Postgres (API), React (site), vitest.

**Spec:** decisão do usuário de 28/12/2026 (abaixo); revoga o "só para ver" do externo na tela Voluntariado da 6.247.

## A decisão (28/12/2026)

"O auxiliar edita o voluntariado dos externos." O usuário escolheu a opção A: quem escala na unidade que trouxe o militar edita o voluntariado dele **enquanto ele estiver trazido**, sem limitar aos dias do período do vínculo.

## Global Constraints

- Sem migração. Sem mudança no banco real.
- "Quem escala na unidade" é a mesma soma de sempre: `podeNoAssunto(c, usuarioId, 'escalas', { unidadeId: <unidade do vínculo> }, hoje)` com os níveis de `CADASTRO` (auxiliar administrativo = `escalante`, gestor, administrador), ou a competência Escalas sobre a unidade do vínculo. É a mesma regra que já deixa trazer e tirar o externo (`apps/api/src/cadastros/externos.ts`, `soQuemEscala`).
- "Enquanto estiver trazido": existe um `vinculo_externo` do militar numa unidade em que a conta escala, com `ate is null or ate >= hoje` (inclui o vínculo que começa no futuro, como a lista de externos da 6.121).
- Só o `vinculo_externo` (praças e operações). O `oficiais_externo` (6.313.2) fica de fora: a escala dos oficiais não usa voluntariado.
- O que já valia continua: o próprio militar, quem tem nível na lotação dele ou acima, a competência Escalas sobre a lotação, o administrador. A janela de edição (`janelaDeEdicao`), a recusa de quem não pode ser escalado no mês e o registro da alteração ("fica no registro, com o seu nome") não mudam.
- Textos sem jargão. Frase do motivo: `Você pode editar: o {posto} {nome} foi trazido de {origem} para a escala de {sigla}.` ({origem} = rótulo da lotação dele hoje; {sigla} = a unidade do vínculo).

## Review Focus

1. Vínculo terminado (ate < hoje): volta a "Só para ver" (a frase de sempre, `MSG_SO_PARA_VER`), e o PATCH responde 403.
2. Auxiliar de outra seção do mesmo GB, sem nível na unidade do vínculo nem competência sobre ela: continua só para ver (403 no PATCH).
3. Militar trazido para duas unidades: basta uma em que a conta escala.
4. O externo que também está lotado na árvore ou no alcance (aparece como lotado na lista): a regra antiga já decide; a nova não muda nada.
5. A lista "Ver o voluntariado de" (`militaresParaVer`) mostra `podeEditar` verdadeiro para o externo trazido pela conta (vem de `quemEdita`, sem código novo; só o teste).

---

### Task 1: a regra na API

**Files:**
- Modify: `apps/api/src/voluntariado/edicao.ts` (`quemEdita`)
- Test: `apps/api/test/voluntariado-dos-externos.test.ts` (novo; cenário fictício, matrículas de teste `1xxxxx-x` com a marca de teste como nos vizinhos; pode partir de `voluntariado-arvore-e-externos.test.ts`)

**Interfaces:**
- Produces: `quemEdita(c, usuarioId, militarId, hoje)` com a mesma assinatura e o mesmo retorno `{ podeEditar, motivo }`.

- [ ] **Step 1: testes que falham.** Cenário: GB com a 1ª SB e a 2ª SB; o militar EXTERNO lotado em outro ramo, com `vinculo_externo` na 1ª SB desde 01/12/2026 sem fim; contas: AUX1 (escalante na 1ª SB), AUX2 (escalante na 2ª SB), GESTOR1 (gestor na 1ª SB).
  - `quemEdita(AUX1, EXTERNO)` → `{ podeEditar: true, motivo: 'Você pode editar: o {posto} EXTERNO foi trazido de {origem} para a escala de 1ª SB.' }` (com os valores do cenário).
  - `quemEdita(GESTOR1, EXTERNO)` → `podeEditar: true`.
  - `quemEdita(AUX2, EXTERNO)` → `{ podeEditar: false, motivo: MSG_SO_PARA_VER }`.
  - vínculo com `ate` = ontem → `quemEdita(AUX1, EXTERNO).podeEditar === false`.
  - vínculo que começa amanhã → `podeEditar === true`.
  - pela rota: `PATCH /militares/{EXTERNO}/voluntariado/{mês atual}` como AUX1 grava (200) e o registro sai com o nome do AUX1; como AUX2, 403 com `MSG_SO_PARA_VER`.
  - `militaresParaVer(AUX1, 'EXTERNO')` traz o EXTERNO com `podeEditar: true`.
- [ ] **Step 2:** rodar `pnpm --filter api exec vitest run test/voluntariado-dos-externos.test.ts` e ver falhar.
- [ ] **Step 3: implementar.** Em `quemEdita`, depois do caminho do próprio militar e antes da recusa: se a regra antiga (`podeNoAssunto` pela lotação) negar, procurar os vínculos abertos do militar (`select ve.unidade_id, u.sigla from vinculo_externo ve join unidade u on u.id = ve.unidade_id where ve.militar_id = $1 and (ve.ate is null or ve.ate >= $2::date)`) e devolver o sim com a frase nova para o primeiro em que `podeNoAssunto(..., 'escalas', { unidadeId: ve.unidade_id }, hoje)` for verdadeiro (ordem: sigla). A origem é `rotuloDaLotacao` da lotação de hoje (`unidadeAtualDoMilitar`). Se nenhum servir, a recusa de sempre. A regra antiga, quando diz sim, continua com as frases dela.
- [ ] **Step 4:** o teste novo passa; rodar também `voluntariado-arvore-e-externos`, `voluntariado-sem-coleta`, `voluntariado-quem-marcou` e `externos` (os vizinhos).
- [ ] **Step 5: commit** `6.316: quem escala na unidade edita o voluntariado do externo trazido (API)`.

### Task 2: a tela obedece à API

**Files:**
- Modify: `apps/web/src/routes/_app/voluntariado.tsx` (linhas do `soParaVer` e do `dados=` que forçam o externo a só leitura)
- Modify: `apps/web/src/componentes/voluntariado/ListaDoVoluntariado.tsx` (título do bloco e o comentário)
- Test: `apps/web/src/__testes__/voluntariado-arvore-e-externos.test.tsx`

- [ ] **Step 1: testes que falham.**
  - Com a API respondendo `podeEditar: true` para o externo aberto: o calendário fica editável e o "Salvar" grava (a confirmação "Alterar o voluntariado de …?" aparece, como para qualquer outro).
  - Com `podeEditar: false` e `motivoDaEdicao` da API: o calendário fica só para ver e mostra a frase da API.
  - O bloco no fim da lista se chama "De outras unidades" (sai "(só para ver)").
- [ ] **Step 2:** ver falhar.
- [ ] **Step 3: implementar.** `soParaVer = eu.soConsulta` (o externo sai daqui); `dados={dados.data}` sem o `podeEditar: false` forçado. O bloco: `titulo="De outras unidades"`; o comentário do componente diz que o externo segue o `podeEditar` da API (6.316). O "N dias" do externo na linha continua escondido (não muda).
- [ ] **Step 4:** testes do Voluntariado no site passam (`pnpm --filter web exec vitest run src/__testes__/voluntariado`).
- [ ] **Step 5: commit** `6.316: a tela do Voluntariado edita o externo quando a API deixa`.

### Task 3: fechar

- [ ] Ajuda do "?" do Voluntariado: se ela disser que o externo é só para ver, trocar pela frase "Quem cuida da escala da unidade também marca o voluntariado de quem foi trazido de outra unidade." (procurar "só para ver" e "outra unidade" no texto da ajuda do voluntariado).
- [ ] `pnpm test && pnpm typecheck && pnpm build:vercel` (ou, se a suíte inteira travar no computador, os arquivos tocados e os vizinhos, e dizer isso no resumo).
- [ ] Resumo em 8 partes à PLANEJAMENTO, com o roteiro de validação na parte 7. Sem PR, sem banco real.
