# 6.142: a escala dos oficiais pela publicação — cotas e saldo — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Compatibilizar o processo da escala dos oficiais com o processo geral, pelo pedido do usuário de 08/12: "precisamos adequar o processo de escalas dos oficiais ao processo geral de produção de escalas".

O mês dos oficiais deixa os passos próprios ("Abrir", "Fechar" e "Encerrar") e passa a seguir os estados de toda escala:
- **A publicação** congela as cotas e calcula o saldo do mês.
- **Cada retificação** recalcula o saldo.

**Architecture:** sem migração.
- As colunas `oficiais_mes.fechada_em` e `encerrada_em` continuam e passam a ser preenchidas pelas passagens de estado:
  - a primeira publicação preenche `fechada_em` e grava o saldo;
  - a remessa preenche `encerrada_em`.
- **Arquivos que mudam:**
  - `apps/api/src/escala/estado.ts` (`mudarEstado`): chama, para a escala com a distribuição "rodada de cotas", uma função nova do módulo dos oficiais;
  - `apps/api/src/oficiais/rotas.ts`: as rotas `fechar` e `encerrar` saem, e o cálculo do saldo vai para uma função reaproveitável;
  - `apps/web/src/routes/_app/oficiais.tsx`: saem os botões "Fechar" e "Encerrar".

**Tech Stack:** Hono + Postgres (PGlite nos testes), React, Vitest.

**Spec:**
- **As respostas do usuário de 08/12**, nas perguntas da PLANEJAMENTO, a pedido da DEPURAÇÃO:
  - **Quem monta:** só o gestor, como hoje.
  - **Os passos:** "ela vai passar a seguir os mesmos passos das outras escalas: rascunho, prévia, publicada, retificada e remessada. Após a publicação, os saldos começam a ser calculados, e retificações recalculam o saldo. As cotas param de mudar a partir da publicação."
  - **Permuta:** os serviços dos oficiais não entram em permuta, por ora (está na 6.140.1).
  - **A 6.141** segue como está, e esta vem depois dela.
- **As regras dos oficiais** em `docs/negocio/regras/escala-dos-oficiais.md`: RN-125 a RN-131 e a RN-117. A **RN-128** ("Três momentos do mês") é reescrita.
- **A 6.141,** que precisa estar na main antes.

## Global Constraints

**Os passos novos do mês dos oficiais:**
- **Abrir o mês** continua. É onde se marcam os participantes e a ordem, e onde as cotas passam a mudar sozinhas (RN-128). A escala está em rascunho.
- **Rascunho e prévia:** as cotas mudam sozinhas, como hoje antes de "Fechar" (participação, afastamento, JES).
- **A primeira publicação** faz o que "Fechar" e "Encerrar" faziam juntos, na mesma transação da passagem de estado:
  - as cotas param de mudar, e quem sai depois vira cobertura, como hoje com a escala fechada;
  - o saldo do mês é calculado e gravado (`oficiais_saldo`, tipo `mes`, e o de entrada de quem chega, pela regra de hoje).
- **A retificação recalcula o saldo:** ao republicar, o saldo do mês (tipo `mes`) é apagado e gravado de novo com a escala daquele momento. O saldo de entrada não é recalculado.
- **Remessada:** o saldo do mês não muda mais. Correções, só por ajuste no painel de saldo, com a frase de hoje para o mês encerrado.
- **"Fechar" e "Encerrar" saem** da tela e da API.

**Decisões leves, confirmadas pelo usuário em 08/12:**
- **O saldo é recalculado ao republicar,** e não a cada mudança. Enquanto a escala está em retificação, ela ainda não é a versão oficial, e o saldo é o da última publicação.
- **"Remessada" fecha o saldo,** no lugar do antigo "Encerrar".
- **Os meses já fechados ou encerrados pelo caminho antigo** continuam como estão. Ao chegar a um desses meses, a tela mostra o estado e o saldo gravado, sem recalcular.

**Quem faz:** só o gestor ou o administrador da unidade, em todas as passagens da escala dos oficiais (decisão do usuário; a 6.141 já trava a prévia).

**Fica igual:**
- a rodada de cotas e a ordem de antiguidade sugerida;
- o JES à mão;
- os dias vermelhos;
- o memorial, em que cada recálculo das cotas e do saldo guarda o motivo ("Publicou a escala", "Republicou a escala");
- o painel de saldo e os ajustes.

**Documentos no mesmo PR:**
- **A RN-128** reescrita com os passos novos;
- **as RN-127 e RN-129,** se citarem "Fechar" ou "Encerrar";
- **o glossário,** nos verbetes da escala dos oficiais;
- **a linha de 08/12 em `docs/decisoes.md`,** que a PLANEJAMENTO já pôs com este plano.

**Dados:** nada pessoal nos testes; nomes fictícios; nunca matrícula `990xxx-x`. Nada no banco real.

## Review Focus

1. **Publicar a escala dos oficiais pela primeira vez:** as cotas ficam congeladas e o saldo do mês é gravado. Um afastamento lançado depois não muda as cotas, e o oficial que sai vira cobertura. O teste fica na Task 1.
2. **Republicar depois de uma correção:** o saldo tipo `mes` é recalculado; o de entrada fica; o memorial ganha "Republicou a escala". O teste fica na Task 1.
3. **Lançar a prévia de novo, ou republicar sem mudança:** o saldo não é gravado duas vezes. O teste fica na Task 1.
4. **Remessada:** republicar é recusado com a frase de `estado.ts`, e o saldo não muda. O ajuste no painel de saldo continua. O teste fica na Task 1.
5. **Um mês fechado e encerrado pelo caminho antigo:** a tela abre sem erro e sem recalcular. O teste fica na Task 2.

---

### Task 1: A API — a publicação faz o fechamento e o saldo

**Files:**
- Modify: `apps/api/src/escala/estado.ts`, `apps/api/src/oficiais/rotas.ts` (e um módulo novo `apps/api/src/oficiais/publicacao.ts` para o cálculo do saldo que hoje está em `encerrar`)
- Test: `apps/api/test/oficiais-publicacao.test.ts`; ajuste os testes de `fechar` e `encerrar`

**Interfaces:**
- Produces:
  - `aoMudarEstadoDosOficiais(tx: Consulta, escalaId: string, mes: string, para: 'previa' | 'publicada' | 'republicar' | 'remessada', usuarioId: string): Promise<void>`, chamada por `mudarEstado` só para a escala com "rodada de cotas";
  - `gravarSaldoDoMes(tx, rodada, { entrada: boolean })`.

- [ ] **Step 1: Os testes que falham.** Review Focus 1 a 4; `as rotas fechar e encerrar não existem mais (404)`.
- [ ] **Step 2:** Rode `npx vitest run test/oficiais-publicacao.test.ts` em `apps/api`. Esperado: FALHA.
- [ ] **Step 3: Implemente,** movendo o cálculo de `encerrar` para `gravarSaldoDoMes` sem mudar a conta.
- [ ] **Step 4:** Rode e rode `pnpm --filter api test`. Esperado: PASSA.
- [ ] **Step 5: Commit.** `6.142: a publicação dos oficiais congela as cotas e calcula o saldo`.

### Task 2: A tela dos oficiais

**Files:**
- Modify: `apps/web/src/routes/_app/oficiais.tsx` e os componentes dela
- Test: `apps/web/src/__testes__/oficiais.test.tsx`

- [ ] **Step 1: Os testes que falham.**
  - `"Fechar" e "Encerrar" não aparecem`;
  - `com a escala publicada, a tela diz que as cotas estão congeladas e o saldo calculado`;
  - `remessada, a tela diz que correções são por ajuste no painel de saldo`;
  - Review Focus 5.
- [ ] **Step 2:** Rode. Esperado: FALHA.
- [ ] **Step 3: Implemente.** Os textos seguem os de hoje (MSG_COTA_FECHADA, MSG_ENCERRADO), ajustados para "publicada" e "remessada".
- [ ] **Step 4:** Rode e rode `pnpm --filter web test`. Esperado: PASSA.
- [ ] **Step 5: Commit.** `6.142: a tela dos oficiais pelos estados da escala`.

### Task 3: Fechamento

- [ ] **Step 1:** Reescreva a RN-128 e o que mais citar "Fechar" e "Encerrar" (Global Constraints). Rode `pnpm test && pnpm typecheck && pnpm build:vercel`. Esperado: tudo verde.
- [ ] **Step 2:** No site local com dados fictícios: abra o mês, lance, publique, corrija, republique e confira o saldo no painel.
- [ ] **Step 3:** Revisão pelo Opus medium. Envie a branch e o resumo à PLANEJAMENTO.
