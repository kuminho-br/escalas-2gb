# 6.283 — Tela inicial: o filtro de origem dos Avisos e das Publicações vira três fichas — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Tela: ative também frontend-design:frontend-design. Sonnet high executa, Opus medium revisa (model explícito).

**Goal:** No alto dos quadros Avisos e Publicações (e na página "Ver todas as publicações"), as três caixas de marcar do filtro de origem viram três fichas curtas numa linha só — Acima, Minha, Abaixo —, a ligada cheia e a desligada só no contorno.

**Architecture:** Só o componente `CaixasDoMural` muda por dentro (mesma assinatura: `origens`, `comAbaixo`, `aoMudar`, `rotulo`): troca os `Checkbox` por botões de alternar (`aria-pressed`). Quem usa o componente não muda. A regra de quem vê o filtro e a ficha Abaixo, a soma e a gravação na conta ficam como estão.

**Tech Stack:** React, Tailwind (tokens do sistema), vitest + Testing Library.

**Spec:** item 241 do Pool da validação (decisão do usuário de 19/12/2026; enviado pela VALIDAÇÃO em 20/12/2026).

> Nota: esta cópia foi refeita pela DESENVOLVIMENTO a partir do plano da PLANEJAMENTO lido em 20/12/2026, porque a pasta de rascunho original deixou de existir; o conteúdo é o mesmo.

## Global Constraints

- Rótulos visíveis exatos: `Acima`, `Minha`, `Abaixo`, nessa ordem, numa linha só (sem quebrar, inclusive no quadro estreito das Publicações e no celular de 390 px).
- Ligada: fundo cheio no vinho do sistema e texto claro. Desligada: só o contorno, fundo transparente. Um toque liga ou desliga.
- Dica e nome acessível: `Avisos das unidades acima` / `Avisos da minha unidade` / `Avisos das unidades abaixo` (e `Publicações …` no quadro das Publicações e na página delas); o leitor de tela lê também se está ligada (`aria-pressed`).
- A escolha continua somando e guardada na conta (o `aoMudar` de hoje). Quem não tem nível de acesso continua sem o filtro; a ficha Abaixo só para quem via a caixa "abaixo" (`comAbaixo`).
- Todas desligadas: no lugar de `Nenhum aviso.` / `Nenhuma publicação.`, a frase `Ligue uma das fichas para ver os avisos.` / `Ligue uma das fichas para ver as publicações.`.
- No tema escuro e sobre a foto do quadro de Avisos, a ficha tem fundo próprio (a desligada inclusive) para ficar legível.
- Alvo de toque: a altura de controle do sistema (`--altura-controle`), como as caixas de hoje.
- Só site; sem migração, sem API, sem contrato.

## Review Focus

1. **Quadro estreito** (Publicações na coluna lateral; celular): as três fichas cabem numa linha. Teste com a classe `flex-nowrap` e sem `flex-wrap`; conferência à vista no resumo.
2. **Teclado**: Tab passa pelas três, Espaço e Enter alternam. Teste.
3. **Todas desligadas**: a frase nova aparece, e "Nenhum aviso." não. Teste nos dois quadros.
4. **Sem `comAbaixo`**: só Acima e Minha. Teste.
5. **Sobre a foto dos Avisos e no tema escuro**: a desligada não some no fundo. Conferir no `tema-escuro` e à vista.

---

### Task 1: As fichas no CaixasDoMural, as frases de vazio e a documentação

**Files:**
- Modify: `apps/web/src/componentes/inicio/CaixasDoMural.tsx`
- Modify: `apps/web/src/componentes/inicio/QuadroDeAvisos.tsx` e `apps/web/src/componentes/inicio/PainelDePublicacoes.tsx` (só a frase de vazio quando `origens` está vazio); confira `apps/web/src/routes/_app/publicacoes.index.tsx` (se mostra "Nenhuma publicação." com o filtro, a mesma regra)
- Test: `apps/web/src/__testes__/mural-caixas.test.tsx` (atualizar: hoje procura caixas de marcar), `quadro-de-avisos.test.tsx`, `publicacoes-na-inicial.test.tsx` (conferir)
- Modify: `docs/decisoes.md` (linha de 20/12/2026, 3 colunas, no fim da tabela)

**Interfaces:**
- Consumes/Produces: `CaixasDoMural({ origens, comAbaixo, aoMudar, rotulo })` — a assinatura de hoje, sem mudança. Acrescentar só `assunto: 'avisos' | 'publicacoes'` se a dica precisar dele e o `rotulo` não bastar (o `rotulo` hoje é "Avisos vindos de…"; prefira derivar dele um prefixo `Avisos`/`Publicações` passado de quem chama, e diga no resumo qual escolheu).

- [ ] **Step 1: Write the failing tests** em `mural-caixas.test.tsx` (troque os testes das caixas pelos das fichas):
  - `mostra três fichas numa linha: Acima, Minha, Abaixo`: `getAllByRole('button')` dentro do grupo → textos `['Acima', 'Minha', 'Abaixo']`; o grupo não tem `flex-wrap`.
  - `a ficha ligada tem aria-pressed true e a desligada false`.
  - `um toque liga ou desliga e soma`: com `['minha']`, clicar em Acima chama `aoMudar(['minha', 'acima'])`; clicar em Minha chama `aoMudar([])`.
  - `Espaço e Enter alternam` (com `userEvent.keyboard`).
  - `o nome acessível diz a origem do quadro`: `getByRole('button', { name: 'Avisos das unidades acima' })`; no das Publicações, `'Publicações da minha unidade'`.
  - `sem comAbaixo não há a ficha Abaixo`.
  - Nos quadros: `todas desligadas: "Ligue uma das fichas para ver os avisos."` (e não `Nenhum aviso.`); idem nas Publicações; com alguma ligada e nada a mostrar, continua `Nenhum aviso.`.
- [ ] **Step 2: Run to verify they fail** — `pnpm --filter web exec vitest run src/__testes__/mural-caixas.test.tsx src/__testes__/quadro-de-avisos.test.tsx src/__testes__/publicacoes-na-inicial.test.tsx` → FAIL.
- [ ] **Step 3: Implement**
  - `CaixasDoMural`: `const FICHAS = [{ origem: 'acima', texto: 'Acima', dica: 'das unidades acima' }, { origem: 'minha', texto: 'Minha', dica: 'da minha unidade' }, { origem: 'abaixo', texto: 'Abaixo', dica: 'das unidades abaixo' }]`; cada uma um `<button type="button" aria-pressed={ligada} title={`${prefixo} ${dica}`} aria-label={…}>`; o grupo `flex flex-nowrap gap-1.5`; ficha com `rounded-full border px-3 min-h-[var(--altura-controle)] text-apoio font-medium`, ligada `bg-vinho text-white border-vinho`, desligada `bg-superficie/80 border-vinho-texto/40 text-vinho-texto` (o fundo próprio sobre a foto e no escuro). Use os tokens que o sistema já tem (`guarda-de-estilo` recusa cor solta); se um nome acima não existir, use o equivalente e diga no resumo.
  - Foco visível no padrão do sistema (`foco.test`).
  - As frases de vazio nos dois quadros (e na página, se couber), só quando `origens.length === 0`.
- [ ] **Step 4: Run to verify they pass** — o mesmo comando → PASS; rode também `guarda-de-estilo`, `tema-escuro`, `foco`, `tela-inicial-*`, `inicio*` e `publicacoes*`.
- [ ] **Step 5:** `docs/decisoes.md`, no fim da tabela: `| 20/12/2026 | Na tela inicial, o filtro de origem dos Avisos e das Publicações deixa as três caixas de marcar e vira três fichas numa linha só, Acima, Minha e Abaixo (a ligada cheia, a desligada só no contorno); continuam somando, a escolha fica na conta, e com todas desligadas o quadro diz "Ligue uma das fichas…" (item 241, 6.283). | [Plano 6.283](superpowers/plans/2026-12-20-fase6-283-fichas-de-origem-no-mural.md) |` — e copie este plano para `docs/superpowers/plans/` (linha no LEIAME dos planos, se ele já tiver a tabela).
- [ ] **Step 6: Verificação final** — `pnpm test && pnpm typecheck && pnpm build:vercel`.
- [ ] **Step 7: Commit** — `git add apps/web/src/componentes/inicio/ apps/web/src/__testes__/mural-caixas.test.tsx apps/web/src/__testes__/quadro-de-avisos.test.tsx apps/web/src/__testes__/publicacoes-na-inicial.test.tsx docs/decisoes.md docs/superpowers/plans/ && git commit -m "6.283: o filtro de origem do mural vira três fichas"`

## Roteiro para a VALIDAÇÃO (no resumo)

1. Tela inicial, conta com nível de acesso: no alto de Avisos e de Publicações, três fichas numa linha (Acima, Minha, Abaixo); a ligada cheia em vinho, a desligada só no contorno; no quadro estreito e no celular continuam numa linha.
2. Um toque liga ou desliga; o que aparece soma as origens ligadas; recarregar mantém a escolha.
3. Desligar todas: "Ligue uma das fichas para ver os avisos." (ou "as publicações").
4. Sem nível nas unidades de baixo: só Acima e Minha. Sem nível de acesso: nenhum filtro.
5. Tema escuro e sobre a foto dos Avisos: as fichas legíveis.
