# 6.229: o PDF gerado na Confecção, e os PDFs gerados na Visualização (Implementation Plan)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Item 211 do pool da VALIDAÇÃO, aprovado pelo usuário em 15/12:
- o "Gerar PDF" sai da Visualização e vai para a Confecção, na Escala do mês e no Efetivo do dia (por dia);
- só gera quem confecciona;
- a Visualização ganha "PDFs gerados", a lista da escala e do mês, ou do dia, com "Abrir";
- quem baixa vê a foto do que o gerador via, inclusive as prévias;
- o PDF que ficou para trás leva a marca "Desatualizado: a escala mudou depois".

**Architecture:** O que já existe e continua:
- o PDF guardado em `documento_gerado`, da migração 0091;
- o gerador (`documentos/escala-do-mes.ts` e `documentos/efetivo-do-dia.ts`).

O que muda:
1. **Quem gera:** a rota `POST /visualizacao/documentos` passa a exigir quem altera a escala ou o dia (veja as Global Constraints).
2. **A lista e a abertura:** a lista do histórico, que mostrava os 20 da unidade, vira uma lista por escala e mês, ou por unidade e dia. A abertura deixa de olhar as prévias (`podeVer`).
3. **"Desatualizado":** sai da tabela `auditoria`, que tem `antes` e `depois` em jsonb e o índice `(unidade_id, em)`. Uma mudança posterior a `gerado_em` nas linhas daquela escala e mês, ou daquele dia, marca o PDF.

Não há migração.

**Tech Stack:** Hono + Postgres (PGlite), React + TanStack Query, zod, Vitest.

**Spec:**
- a nota do item 211 do pool da VALIDAÇÃO, com a modelagem enviada em 15/12;
- a 6.161, que é o gerador de hoje;
- RN-118 e RN-121, em `docs/negocio/regras/estados-e-visualizacao.md`.

As decisões do usuário:
1. O gerador vai para a Confecção, na Escala do mês e no Efetivo do dia. Só gera quem tem nível de acesso e não está em "só consulta". O servidor recusa os outros.
2. Na Visualização, "Gerar PDF" sai e entra "PDFs gerados", só com a lista e "Abrir". A lista é daquela escala e mês, ou daquele dia.
3. O PDF é uma foto do que o gerador via, inclusive as prévias. A regra de hoje, em que a prévia só abre para quem a vê, deixa de valer. O PDF traz a marca "Prévia" e a hora em que foi gerado.
4. O PDF que ficou para trás ganha "Desatualizado: a escala mudou depois" (permuta, afastamento, retificação), além da hora.

Fatos de hoje (origin/main):
- `apps/api/src/escala/visualizacao-rotas.ts:182`, `POST /visualizacao/documentos`, que deixa qualquer conta gerar;
- `:210`, `GET /visualizacao/unidades/:u/documentos`, com os 20 da unidade;
- `:217`, `GET /visualizacao/documentos/:id/pdf`;
- `apps/api/src/documentos/historico.ts`, com `podeVer`, `historicoDaUnidade` e `documentoParaAbrir`;
- `apps/web/src/componentes/visualizacao/GerarPdf.tsx` e `PainelDoDocumento.tsx`, usados em `routes/_app/escalas-da-corporacao_.$id.tsx` e `routes/_app/efetivo-da-corporacao.tsx`.

## Global Constraints

- **Quem gera:**
  - na Escala do mês, a mesma conferência das rotas que alteram a Escala do mês (procure a de alocação);
  - no Efetivo do dia, a da Confecção do Efetivo por dia na unidade;
  - quem está em "só consulta" (`unidadesSoConsulta`) não gera.

  A recusa é 403 com "Só quem confecciona a escala gera o PDF." O botão também não aparece para quem não pode.
- **Quem vê a lista e abre o PDF:**
  - da escala, quem abre aquela escala na Visualização (a mesma conferência da página da escala);
  - do dia, quem abre o Efetivo do dia daquela unidade.

  Não há mais conferência de prévia: o PDF é a foto do que o gerador via, decisão 3.
- **O PDF traz no rodapé a hora em que foi gerado,** "Gerado em dd/mm/aaaa às hh:mm por <posto> <nome de guerra>", e a marca "Prévia" quando leva prévia. Confira o gerador de hoje: se já faz isso, fica como está.
- **"Desatualizado":**
  - da escala e mês: existe uma linha de `auditoria` com `em > gerado_em`, da unidade da escala, nas tabelas que mudam a escala no mês. São elas: as alocações, os acúmulos, as permutas e o estado do mês (a passagem de prévia a publicada ou retificada também marca). O `antes` ou o `depois` precisa apontar o `escala_id` dela e uma data do mês. Valem também os afastamentos que tocam o mês, de militares escalados nela no mês;
  - do dia: a mesma coisa, nas alocações do dia nas unidades daquela e nas de baixo, mais os afastamentos que tocam o dia;
  - o cálculo é uma consulta por lista, para todos os PDFs dela, e nunca uma por PDF. Use o índice `(unidade_id, em)`, filtrando `em` pelo `gerado_em` mais antigo da lista;
  - na lista, abaixo da hora: "Desatualizado: a escala mudou depois".
- **Os textos são exatos:**
  - o botão da Visualização é "PDFs gerados";
  - a lista vazia diz "Ainda não há PDF desta escala neste mês." (no dia: "Ainda não há PDF deste dia.");
  - cada item mostra "Gerado em dd/mm às hh:mm por <posto> <nome>", a marca "Prévia" quando houver e o botão "Abrir".
- **A lista é do mais novo para o mais velho,** sem limite de 20.
- Sem migração. Não tocar em `apps/api/src/importacao/` nem em `pacotes/dominio/` (6.226). Também não tocar nos avisos, publicações e links (6.228).

## Review Focus

1. **A conta em "só consulta"** não gera, nem pela tela nem pela API (403).
2. **O militar comum abre um PDF com prévia gerado pelo escalante:** abre (decisão 3). O militar de outra unidade, que não abre aquela escala, recebe 404.
3. **A escala que passa de prévia a publicada depois do PDF:** o PDF fica "Desatualizado".
4. **Uma mudança em outra escala da mesma unidade, ou em outro mês, não marca o PDF.**
5. **A lista grande** (50 PDFs) faz um número fixo de consultas, não uma por PDF.

### Task 1: A API (quem gera, a lista por escala e dia, a abertura e o "Desatualizado")

**Files:**
- Modify: `apps/api/src/escala/visualizacao-rotas.ts` (o POST com a permissão; o GET da lista passa a `GET /visualizacao/documentos?escala=&mes=` e `?unidade=&dia=`; o PDF sem `podeVer` de prévia) e `apps/api/src/documentos/historico.ts` (sai `historicoDaUnidade` e entram `documentosDaEscala`, `documentosDoDia` e `desatualizados`)
- Modify: `pacotes/contratos`, onde `DocumentoNoHistorico` ganha `desatualizado: boolean`
- Test: os testes da 6.161 (procure `documentos` em `apps/api/test/`) e um novo, `pdf-na-confeccao.test.ts`, com os 5 pontos do Review Focus

- [ ] **Step 1:** Escreva os testes. Esperado: FAIL.
- [ ] **Step 2:** Implemente.
- [ ] **Step 3:** Rode os testes de documentos, `visualizacao*`, `acesso-rotas`, `so-consulta` e `isolamento-entre-unidades`. Esperado: PASS. Depois rode o typecheck.
- [ ] **Step 4:** Faça o commit: `6.229: o PDF só gerado por quem confecciona, a lista por escala e por dia, e o Desatualizado`.

### Task 2: As telas

**Files:**
- Modify:
  - a Escala do mês da Confecção e o Efetivo por dia: o "Gerar PDF", reaproveitando `GerarPdf.tsx`, movido para um lugar comum se for preciso;
  - `escalas-da-corporacao_.$id.tsx` e `efetivo-da-corporacao.tsx`: sai o "Gerar PDF" e entra "PDFs gerados";
  - `PainelDoDocumento.tsx`: abre só a lista, sem gerar.
- Test: os testes dessas telas, com:
  - o botão de gerar só para quem confecciona;
  - "PDFs gerados" abre a lista da escala e do mês;
  - a lista vazia;
  - a marca "Desatualizado";
  - "Abrir" baixa.

- [ ] **Step 1:** Escreva os testes. Esperado: FAIL.
- [ ] **Step 2:** Implemente com a skill frontend-design, seguindo o desenho de hoje do painel.
- [ ] **Step 3:** Rode os testes das telas tocadas e as guardas. Esperado: PASS. Depois o tsc e o `pnpm build:vercel`.
- [ ] **Step 4:** Faça o commit: `6.229: Gerar PDF na Confecção e PDFs gerados na Visualização`.

### Task 3: A regra e a decisão

**Files:**
- `docs/negocio/regras/estados-e-visualizacao.md`: o texto da RN que trata do PDF e da prévia (procure "PDF"; se não houver, use a próxima RN livre). Ele registra quem gera, quem vê, a foto com a prévia e o "Desatualizado".
- `docs/decisoes.md`: uma linha de 15/12, "PDF da escala: gerado na Confecção, só por quem confecciona; a Visualização lista os PDFs gerados da escala ou do dia; o PDF é a foto do que o gerador via, inclusive as prévias; o que ficou para trás leva Desatualizado (item 211, decisão do usuário, pela VALIDAÇÃO)". "Onde está": Entrega 6.229 e a RN.

- [ ] **Step 1:** Escreva o texto e rode os guardas e as varreduras.
- [ ] **Step 2:** Faça o commit: `6.229: a regra do PDF gerado na Confecção`.

## Roteiro para a VALIDAÇÃO

1. **Como escalante:** na Confecção › Escala do mês, toque em "Gerar PDF". O PDF sai com a hora e, se houver prévia, com a marca "Prévia".
2. **Na Visualização, na mesma escala e no mesmo mês:** "PDFs gerados" mostra esse PDF com "Abrir". Não há botão de gerar.
3. **Como militar comum:** abra o PDF com prévia. Ele abre.
4. **Volte à Confecção e faça uma permuta ou um afastamento no mês.** Na Visualização, o PDF aparece com "Desatualizado: a escala mudou depois".
5. **Como conta em "só consulta":** o botão "Gerar PDF" não aparece.
6. **No Efetivo do dia:** o mesmo, com "Gerar PDF" na Confecção e "PDFs gerados" na Visualização, só daquele dia.
