# 6.242 — Os blocos do voluntariado reconhecem o fixo da cadeia pelo nome (o JES do Ordinário no 2º GB)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** no Meu voluntariado, os blocos do dia de quem está no 2º GB passam a ser cortados também pelo JES do Ordinário, como já acontece para quem está no CBMPE. URGENTE (o usuário, 17/12, pela DEPURAÇÃO).

**Architecture:**
- **A causa:** `blocosDaSecao` (`apps/api/src/voluntariado/leitura.ts`) cruza por id duas listas: a composição da escala (`servicos_da_escala`, com o JES do CBMPE) e os serviços que a unidade enxerga pelo nome (`idsParaLeitura`, com o JES da DInter/1, o mais próximo). O JES não está nas duas, e sai dos blocos.
- **A correção:** o serviço da composição passa pela mesma regra das cotas, `fixoDaCadeiaSql` de `apps/api/src/cadastros/chave-da-cota.ts` (6.211, RN-111). Dele vêm os turnos e a opção "Considera o voluntariado". Não entra função nova no banco nem regra nova: é o mesmo trecho de SQL que as cotas usam.
- Sem migração.

**Tech Stack:** Hono, Postgres (PGlite nos testes), Vitest.

**Spec:** a mensagem da DEPURAÇÃO de 17/12, com o pedido do usuário. A causa foi confirmada pelo usuário e por um repro em banco de teste. **Decisão do usuário (alternativa A):** "para cada serviço da composição de uma escala marcada, vale o serviço de mesmo nome (fixo: Pronto, Saldo, JES, Expediente) que a unidade enxerga na própria cadeia, o mais próximo. Os horários e a opção 'Considera o voluntariado' vêm desse. [...] A marca 'Entra nos blocos' por escala e por unidade continua valendo igual."

## O que a PLANEJAMENTO conferiu: os outros lugares que cruzam a composição com o que a unidade enxerga pelo nome

Foram conferidos todos os usos de `servicos_da_escala` e de `idsParaLeitura(…'servico'…)` em `apps/api/src`.

- **Só `blocosDaSecao` cruza as duas listas.** É o defeito.
- **Usam a composição sozinha, sem cruzar:**
  - a escolha do militar (`escala/elegibilidade.ts` `turnosDaFaixa`);
  - o lote (`escala/lote.ts`);
  - a pré-escala (`escala/pre-escala.ts:130`) e as funções-padrão (`escala/funcoes-padrao.ts`);
  - a Grade (`grade/dia.ts:255`) e o Efetivo do dia (`efetivo/efetivo-do-dia.ts:46`);
  - as alocações (`escala/alocacoes.ts`), as rotas (`escala/rotas.ts:293`), a leitura (`escala/leitura.ts:81`), o Zerar do Pronto (`escala/zerar.ts:25`) e as escalas (`cadastros/escalas.ts:103`).

  Neles o JES é o da composição (o do CBMPE), e a escalação grava o turno dele. Não há defeito de cruzamento: nada some.
- **Pegam pelo nome entre os enxergados, sem cruzar com a composição:** o Expediente da pré-escala (`pre-escala.ts:883`) e o do Zerar (`zerar.ts:29`).
- **`servicosDoMilitarNoMes`** (`voluntariado/leitura.ts`) lê o serviço da alocação, com os horários e a opção dele. Não cruza nada.
- **Fica de fora desta entrega, mas o usuário precisa saber:** se o JES do CBMPE e o da DInter/1 tiverem **horários diferentes**, os blocos seguem o da DInter/1 e os turnos escalados seguem o do CBMPE. No repro, os dois têm 08–20 e 20–08. A saída seria a escolha do militar também usar o fixo da cadeia, o que muda qual serviço é gravado. Não entra sem decisão do usuário.

## Global Constraints

- Sem migração. Os ids gravados não mudam. Nomes fictícios nos testes.
- A equivalência é a de `fixoDaCadeiaSql`, sem cópia: o fixo de mesmo nome, sem caixa e sem espaços nas pontas, cuja dona está na cadeia da unidade (ela e as de cima). O mais próximo vence. O fixo ligado por adaptação segue o serviço em vigor.
- A marca "Entra nos blocos" (6.236, `marcaDosBlocosSql`) continua exatamente como está.
- RN-107: acrescentar ao texto que o serviço fixo da composição é reconhecido pelo nome na cadeia da unidade, como nas cotas (RN-111). Sem RN nova. Uma linha em `docs/decisoes.md` (17/12, alternativa A, "Onde está": `voluntariado/leitura.ts`, `blocosDaSecao`).
- Não toque fora de `apps/api/src/voluntariado/leitura.ts`, dos testes e das duas linhas de documentação.

## Review Focus

- **O caso do usuário:**
  - Ordinário do CBMPE com o JES do CBMPE na composição, a DInter/1 com JES e Saldo próprios e a Operações do 2º GB com o PE Seguro.
  - No 2º GB, os blocos saem 00–06, 06–08, 08–18, 18–20, 20–24.
  - No CBMPE, os blocos ficam como hoje.
- **A marca desligada:** com "Entra nos blocos" desligada para o Ordinário (na dona ou na unidade, 6.236), os horários do JES saem dos blocos do 2º GB.
- **O mais próximo vence:** uma seção com o JES próprio, de outros horários, corta pelos horários dele, não pelos da DInter/1.
- **Outro ramo nunca entra:** o JES da 1ª SB ou da 6ª SB nunca corta os blocos do 2º GB.
- **"Considera o voluntariado" desligada no fixo da cadeia:** com a opção desligada no JES da DInter/1, ele não corta os blocos do 2º GB, mesmo que o do CBMPE a tenha ligada. A opção vem do serviço resolvido.

---

### Task 1: O cenário que falha

**Files:**
- Test: `apps/api/test/blocos-pelo-fixo-da-cadeia.test.ts`. Siga o arranjo de `blocos-por-opcao-do-servico.test.ts` e de `marca-dos-blocos.test.ts`, e a árvore CBMPE › DInter/1 › 2º GB › 1ª SB / 6ª SB que os testes da 6.211 já montam (`grep -ln "fixoDaCadeia\|chave-da-cota" apps/api/test`).

- [ ] **Step 1:** os cinco testes do Review Focus, todos com `blocosDaSecao(c, unidade, '2027-01')` e as faixas esperadas em `{ inicio, fim }` minutos (`00–06` = `{0, 360}`, e assim por diante).
- [ ] **Step 2:** rodar (`pnpm --filter api test blocos-pelo-fixo-da-cadeia`) e ver falhar o caso do usuário (os blocos saem 00–06, 06–18, 18–24).
- [ ] **Step 3: commit:** `6.242: o cenário do JES do Ordinário no 2º GB (falha)`.

### Task 2: A correção e os documentos

**Files:**
- Modify: `apps/api/src/voluntariado/leitura.ts` (`blocosDaSecao`)
- Modify: `docs/negocio/regras/cotas-voluntariado-permutas.md` (o texto da RN-107)
- Modify: `docs/decisoes.md`

- [ ] **Step 1: implementar.** Na consulta, os turnos vêm do serviço resolvido. Para cada `es.servico_id` da composição das escalas marcadas, o resolvido é `coalesce(${fixoDaCadeiaSql('es.servico_id', '$3')}, es.servico_id)`. A condição `s.ativo and s.considera_voluntariado` vale sobre o resolvido, e o filtro `= any(idsParaLeitura('servico'))` também. Forma sugerida: um `select distinct` dos ids resolvidos numa subconsulta (CTE), e depois a junção com `turno`.
- [ ] **Step 2: rodar e ver passar.** `pnpm --filter api test blocos` e `pnpm --filter api test marca-dos-blocos voluntariado adaptacao-no-mes cadastros-descem` → verde, sem mudar as expectativas antigas.
- [ ] **Step 3: o tráfego.** Se algum teste de tráfego do voluntariado subir, suba o teto em uma consulta no máximo e diga o porquê. A subconsulta é escalar, na mesma consulta, então não deve subir.
- [ ] **Step 4:** o texto da RN-107 e a linha de `docs/decisoes.md`.
- [ ] **Step 5:** `pnpm test && pnpm typecheck && pnpm build:vercel` → verde.
- [ ] **Step 6: commit:** `6.242: os blocos do voluntariado reconhecem o fixo da cadeia pelo nome (RN-107, como as cotas); a decisão`.
