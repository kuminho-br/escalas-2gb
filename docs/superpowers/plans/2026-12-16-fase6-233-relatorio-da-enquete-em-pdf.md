# 6.233: o relatório da enquete em PDF (Implementation Plan)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** É o item 213 da VALIDAÇÃO, pedido do usuário em 16/12. O acompanhamento da enquete dos destaques ganha o botão "Baixar o relatório em PDF". O PDF traz:
1. o ranking total;
2. quem não votou, com a marca de quem está afastado;
3. a votação por unidade;
4. o relatório de votos, ou seja, quem votou em quem.

**Architecture:**
- O relatório usa os mesmos dados que o acompanhamento dos oficiais já mostra (`apps/api/src/enquete/apuracao.ts` e `quem.ts`). O acompanhamento já mostra ranking, quem falta com a situação da conta e votos nominais, como diz a spec da enquete, item 8.
- A rota nova monta o relatório para quem já vê o acompanhamento. Ninguém mais recebe esses dados.
- O PDF é gerado pelo mesmo gerador que os PDFs da escala usam. Procure em `apps/web/src/lib/documento-pdf.ts` e em `apps/api/src/documentos/` e use o que montar PDF com tabelas.
- Não se guarda o relatório em `documento_gerado`: ele não é documento de escala.

**Tech Stack:** Hono, React, o gerador de PDF de hoje, Vitest.

**Spec:**
- o pedido do usuário: o item 213, nas palavras dele, enviado pela VALIDAÇÃO;
- `docs/superpowers/specs/2026-12-05-enquete-destaques-design.md`. O item 8 diz que o acompanhamento dos oficiais tem participação, ranking, quem falta com a situação da conta e votos nominais;
- o plano `2026-12-05-fase6-122`.

## Global Constraints

- **Quem baixa:** quem vê o acompanhamento, e só essa pessoa. Use a mesma conferência da rota do acompanhamento. Os votos nominais já são vistos por esse público, então o relatório não abre nada novo. Quem não vê recebe 403.
- **Votação ainda aberta:** o relatório sai com a marca "Relatório parcial: a votação ainda está aberta.", e a data e a hora. Depois do encerramento, a marca é "Resultado final".
- **"Votação por unidade":** para cada unidade de lotação do eleitor, a participação ("votaram N de M") e o ranking dos votos dados pelos militares dela. É leitura da PLANEJAMENTO; a VALIDAÇÃO confere com o usuário.
- **Quem não votou:** sai por unidade, com a situação da conta. Quem estiver afastado no dia do relatório leva a marca "afastado (<tipo>, até dd/mm)".
- **Relatório de votos:** um militar por linha, com as duas escolhas dele (a operacional e a administrativa), na ordem de unidade e antiguidade.
- **Nomes reais nos testes:** nenhum.
- Sem migração. O PDF não leva matrícula além do que o acompanhamento já mostra.

## Review Focus

1. **Quem não vê o acompanhamento** recebe 403 na rota do relatório e não vê o botão.
2. **O voto nominal no PDF** é o mesmo que o acompanhamento mostra na tela. Compare os dois no teste.
3. **Uma categoria sem candidatos** sai como "Ninguém para escolher nesta categoria" e não quebra o ranking.
4. **O afastado que votou** não entra em "quem não votou". O afastado que não votou entra, com a marca.

### Task 1: a rota do relatório

**Files:** Modify `apps/api/src/enquete/rotas.ts`; Create `apps/api/src/enquete/relatorio.ts`, com a montagem das 4 partes; Modify `pacotes/contratos` (o tipo `RelatorioDaEnquete`). Test: `apps/api/test/enquete-relatorio.test.ts`.

- [ ] **Step 1:** Escreva os testes dos 4 pontos do Review Focus e das 4 partes, com uma enquete fictícia. Esperado: FAIL.
- [ ] **Step 2:** Implemente.
- [ ] **Step 3:** Rode os testes da enquete, `acesso-rotas` e `so-consulta`. Esperado: PASS.
- [ ] **Step 4:** Commit: `6.233: o relatório da enquete (ranking, quem não votou, por unidade e os votos)`.

### Task 2: o botão e o PDF

**Files:** Modify `apps/web/src/componentes/enquete/Acompanhamento.tsx` (o botão "Baixar o relatório em PDF"); Create o montador do PDF, ao lado do gerador de hoje. Test: o teste do acompanhamento, com o botão só para quem vê, e o PDF gerado com as 4 seções e a marca de parcial ou final.

- [ ] **Step 1:** Escreva os testes. Esperado: FAIL.
- [ ] **Step 2:** Implemente com a skill frontend-design. O PDF segue o visual dos PDFs da escala.
- [ ] **Step 3:** Rode os testes da enquete, as guardas, o tsc e o `pnpm build:vercel`. Esperado: PASS.
- [ ] **Step 4:** Uma linha em `docs/decisoes.md`: "16/12/2026 | Relatório da enquete em PDF para quem acompanha a enquete: ranking, quem não votou (com afastados), por unidade e os votos nominais; parcial com a votação aberta (item 213, pedido do usuário, pela VALIDAÇÃO) | Entrega 6.233". Commit: `6.233: Baixar o relatório da enquete em PDF`.

## Roteiro para a VALIDAÇÃO

1. Como oficial que acompanha a enquete, abra o acompanhamento e toque em "Baixar o relatório em PDF". O PDF traz as 4 partes.
2. Com a votação aberta, o PDF diz "Relatório parcial". Depois do encerramento, diz "Resultado final".
3. Confira se a "votação por unidade" é o que o usuário pediu: a participação e o ranking dos votos dados pelos militares de cada unidade.
4. Um militar afastado que não votou aparece com a marca "afastado".
5. Como militar comum, o botão não aparece.
