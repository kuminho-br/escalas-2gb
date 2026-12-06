# 6.129: RN-03 nos dois sentidos, o Adm não tira Pronto — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Hoje o militar do Adm só é barrado do Pronto quando há choque com o expediente lançado. No fim de semana, no feriado e no Pronto B ele passa livre, e foi assim que o usuário viu um Adm escalado no Pronto pela Grade geral. A RN-03 passa a valer nos dois sentidos: o Adm não tira Pronto, e só o Adm tira Saldo. O Adm entra no turno do Pronto só pelo Saldo.

**Architecture:** sem migração.
- **Motor** (`pacotes/dominio/src/regras.ts`): a função nova `violacoesProntoAdm`, ao lado de `violacoesSaldo` (linhas 29–38). O Pronto se reconhece pelo nome, como o Saldo (`SERVICO_SALDO`). Isso é confiável porque o Pronto é serviço fixo, e o banco recusa mudar o nome de um fixo (migração 0020). Quem é Adm já chega em `ctx.adm`.
- **API** (`apps/api/src/escala/elegibilidade.ts`): em `avaliarFaixa`, a lista de motivos por turno (linhas ~267–283) ganha o motivo "Adm não tira Pronto", ao lado do motivo do Saldo. Com isso recusam também, porque usam a mesma avaliação, a lista "Escolher militar", o painel do dia, a gravação, a troca, a permuta e o lote. A implementação confere cada caminho.
- **A marca:** o Adm já lançado no Pronto não é apagado. Ele fica marcado em vermelho, pelo mesmo caminho que hoje marca as violações das regras da escala.

**Tech Stack:** TypeScript, Hono, Vitest.

**Spec:** a RN-03 com o texto novo em `docs/negocio/regras/servicos-e-guarnicoes.md` e as duas linhas de 06/12 em `docs/decisoes.md` (PR #481, texto da DOMÍNIO aprovado pelo usuário em 06/12). O caso de origem foi rastreado pelo SAC.

## Global Constraints

- **A regra:** um serviço Pronto com militar do Adm é violação da RN-03. A frase no motor é "Pronto não é para militar do Adm (RN-03)". O motivo de recusa, sem o código da regra, como o do Saldo, é "Adm não tira Pronto".
- **Trava a alocação, não o fechamento da escala,** como o choque. O escalante nunca é impedido de fechar a escala.
- **O dado que já está no banco não é apagado.** O Adm já lançado no Pronto aparece marcado em vermelho, como as outras violações das regras.
- **Os casos gravados não mudam:** é regra só do sistema novo. `pnpm --filter dominio test` passa sem `pnpm casos:gravar`. Por isso a função nova não entra na lista que os casos do protótipo conferem, se essa lista for a de `VERIFICACOES_ESCALA` e `violacoesDeRegras`. Confira antes; a decisão vai ao resumo. O teste da regra vai em `pacotes/dominio/test`.
- **O resto da 6.71:** o plano dela (`docs/superpowers/plans/2026-11-27-fase6-71-73-retorno-da-grade.md`, linhas ~49–50) previa o Adm como candidato ao Pronto A. Se isso entrou no código ou nos testes, sai.
- **A RN-71** (oficial do Adm emprestado ao Pronto) fica de lado e não abre exceção.
- **A conferência no banco real:** a consulta abaixo é só leitura e roda antes do deploy, **e só com a autorização do usuário**. Quem roda é a PLANEJAMENTO, não a DESENVOLVIMENTO. Confira antes os nomes das colunas no código (`escala.unidade_id`, `rastreio.jornada`, `desde`, `ate`). O resultado vai ao usuário.

```sql
select a.data, m.matricula, m.de_teste, u.sigla
  from alocacao a
  join servico s on s.id = a.servico_id
  join escala e on e.id = a.escala_id
  join unidade u on u.id = e.unidade_id
  join militar m on m.id = a.militar_id
  join rastreio r on r.militar_id = a.militar_id
   and r.desde <= a.data and (r.ate is null or r.ate >= a.data)
 where lower(btrim(s.nome)) = 'pronto' and r.jornada = 'adm'
 order by a.data;
```

- **Dados:** nada pessoal nos testes; matrículas no padrão de cada arquivo, nunca `990xxx-x`.

## Review Focus

1. **O Adm no Pronto num sábado, num feriado e no Pronto B,** onde não há expediente: ele é recusado com "Adm não tira Pronto". O teste fica na Task 2.
2. **O Adm no Saldo continua aceito,** e o Pronto continua aceito para o militar do Pronto. O teste fica na Task 2.
3. **O militar que mudou de jornada no meio do mês:** vale a jornada do dia da vaga, pelo rastreio daquele dia, como no Saldo. O teste fica na Task 2.
4. **A pré-escala (o lote) não lança o Adm no Pronto,** e a troca e a permuta não o põem lá. O teste fica na Task 2.
5. **O Adm já lançado no Pronto:** continua na escala e aparece marcado. Fechar a escala não é bloqueado. O teste fica na Task 3.

---

### Task 1: A regra no motor

**Files:**
- Modify: `pacotes/dominio/src/regras.ts`
- Test: `pacotes/dominio/test/regras-pronto-adm.test.ts`

**Interfaces:**
- Produces: `SERVICO_PRONTO = 'PRONTO'`, `ehPronto(servico: unknown): boolean` e `violacoesProntoAdm(alocs: AlocRegra[], ctx: ContextoRegras): Violacao[]`.

- [ ] **Step 1: Os testes que falham.**
  - `o Adm no Pronto é violação RN-03, com a frase`;
  - `o militar do Pronto no Pronto não é`;
  - `o Adm no Saldo não é`;
  - `o nome com caixa e espaços diferentes ainda é Pronto`.
- [ ] **Step 2:** Rode `pnpm --filter dominio test -- regras-pronto-adm`. Esperado: FALHA.
- [ ] **Step 3:** Implemente pelo modelo de `violacoesSaldo`.
- [ ] **Step 4:** Rode o teste e `pnpm --filter dominio test` inteiro. Esperado: PASSA, sem mudar nenhum caso gravado.
- [ ] **Step 5: Commit.** `6.129: o motor sabe que o Adm não tira Pronto`.

### Task 2: A recusa em todo lugar onde se escala

**Files:**
- Modify: `apps/api/src/escala/elegibilidade.ts` (os motivos por turno) e, se algum caminho não passar por `avaliarFaixa`, o arquivo dele (`alocacoes.ts`, `trocar.ts`, a permuta, o lote da pré-escala)
- Test: `apps/api/test/adm-fora-do-pronto.test.ts`; ajuste os testes que esperavam o Adm candidato ao Pronto (o resto da 6.71)

- [ ] **Step 1: Os testes que falham.**
  - Review Focus 1, 2, 3 e 4;
  - `"Escolher militar" no Pronto não oferece o Adm`, com o motivo "Adm não tira Pronto";
  - `gravar o Adm no Pronto direto pela API dá 400 com o motivo`.
- [ ] **Step 2:** Rode. Esperado: FALHA.
- [ ] **Step 3: Implemente.** O motivo entra logo depois do motivo do Saldo, no mesmo `else if`, usando `violacoesProntoAdm`. Depois, confira cada caminho de gravação, um por um, e anote no resumo por onde cada um passa.
- [ ] **Step 4:** Rode e rode `pnpm --filter api test`. Esperado: PASSA.
- [ ] **Step 5: Commit.** `6.129: o Adm não é escalado no Pronto`.

### Task 3: A marca do que já está lançado

**Files:**
- Modify: o ponto onde a API marca hoje as violações das regras da escala (ache com `git grep -n "violacoesDeRegras" apps/api/src`) e, se preciso, o site, para a marca em vermelho
- Test: `apps/api/test/adm-fora-do-pronto.test.ts`

- [ ] **Step 1: Os testes que falham.** Review Focus 5: um Adm gravado no Pronto direto no banco de teste aparece marcado, e fechar a escala passa.
- [ ] **Step 2:** Rode. Esperado: FALHA.
- [ ] **Step 3:** Implemente pelo mesmo caminho das outras violações. Não mude os casos gravados.
- [ ] **Step 4:** Rode. Esperado: PASSA.
- [ ] **Step 5: Commit.** `6.129: o Adm já lançado no Pronto fica marcado`.

### Task 4: Fechamento

- [ ] **Step 1:** Rode `pnpm test && pnpm typecheck && pnpm build:vercel`. Esperado: tudo verde. `pnpm --filter dominio test` passa sem regravar os casos.
- [ ] **Step 2:** Revisão pelo Opus medium. Envie a branch e o resumo à PLANEJAMENTO, com a lista dos caminhos de gravação conferidos. A consulta no banco real fica com a PLANEJAMENTO, só com a autorização do usuário.
