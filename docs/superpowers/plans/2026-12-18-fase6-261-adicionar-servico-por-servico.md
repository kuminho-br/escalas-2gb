# 6.261 — "Adicionar serviço neste dia": um grupo por serviço e um Escalar por aba, tudo ou nada (item 231)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task, com frontend-design:frontend-design na tarefa 2. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** no painel do dia da Grade, a parte "Adicionar serviço neste dia" passa a ter:
- um grupo por serviço;
- a escolha do turno e da função numa linha;
- o "+ turno";
- um Escalar por aba, que lança tudo de uma vez ou nada, e mostra a lista do que falhou.

**Architecture:**
- **API:** uma rota nova, `POST /api/unidades/:u/grade/:mes/militares/:militarId/dias/:data/alocacoes`. Ela recebe as alocações escolhidas e, numa transação só, aplica cada uma pelo caminho de hoje: `escalar` (`apps/api/src/escala/alocacoes.ts`, ~linha 105) para quem tem escala, `escalarSemEscala` (~164) para o serviço sem escala.
  - Cada item roda num `SAVEPOINT`. Uma `Recusa` volta ao savepoint e entra na lista de falhas, e o resto continua sendo conferido.
  - No fim, se houver alguma falha, a transação inteira é desfeita, e a rota responde 409 com a lista.
  - Sem falha, a rota responde 201 com as linhas da Grade do militar, pela opção `soOsMilitares` da 6.251. Assim o site troca só a linha.
  - É o mesmo "confere tudo antes de gravar" do lote (`apps/api/src/escala/lote.ts`).
- **Site:** `apps/web/src/componentes/grade/AdicionarServico.tsx` é refeito, e o `PainelDoDia.tsx` usa a rota nova.
- Sem migração.

**Tech Stack:** Hono + PGlite, zod, React, Vitest.

**Spec:** item 231 do pool da VALIDAÇÃO, decidido pelo usuário em 18/12, com a correção dele:
- As abas Ordinário e Operações continuam. Dentro da aba, o grupo passa a ser o serviço (no Ordinário: Pronto, Saldo, JES, Expediente; nas Operações: CPRH, PE Seguro…), e não mais a escala. A separação maior, com espaço e fio, é entre um serviço e outro.
- Cada serviço tem o nome e, embaixo, duas listas na mesma linha: o turno do serviço (padrão "Sem turno") e a função (padrão "Sem função").
- O "+ turno", embaixo do serviço, acrescenta outro par de listas, para o mesmo serviço em mais de um turno do dia. Só aparece quando o serviço permite mais de um no dia: na Diária não aparece (RN-36).
- Há um botão Escalar por aba, que lança todas as alocações escolhidas de uma vez. As regras só são conferidas ao tocar em Escalar. O Escalar só lança se todas forem cumpridas (tudo ou nada); se não, diz quais estão sendo descumpridas.
- Não ter marcado o voluntariado não bloqueia. A etiqueta "não marcou" passa a ser a palavra "voluntário" riscada. Vale só nesta tela.

Propostas aprovadas junto:
- A lista de função fica desligada até escolher o turno, e mostra as vagas daquele turno: "Guarnição · Função" com mais de uma guarnição, só a função com uma. "Sem função" = sem guarnição.
- A linha em "Sem turno" não entra no Escalar. Sem nenhum turno escolhido, o Escalar avisa "Escolha ao menos um turno".
- **Quando falha:** nada é lançado. Aparece a lista do que falhou, uma linha por problema, com o serviço e o turno (ex.: "JES 20h–08h com Saldo 08h–20h no mesmo dia"). As escolhas ficam como estavam.
- **Depois de escalar,** as listas voltam ao padrão. As escolhas de uma aba ficam guardadas ao passar para a outra.

## Global Constraints

- **O contrato** (`pacotes/contratos/src/grade.ts`):
  - `NovasAlocacoesDoDia = z.object({ itens: z.array(z.object({ escalaId: Id.nullable(), turnoId: Id, guarnicaoId: Id.nullable(), funcaoId: Id.nullable(), unidadeId: Id.optional() })).min(1).max(MAX_ALOCACOES_DO_DIA), mesmoAfastado: z.boolean().optional(), justificativa: Justificativa.optional() })`;
  - `MAX_ALOCACOES_DO_DIA = 8`;
  - `FalhaDoDia = { indice: number; servico: string; faixa: string; motivo: string }`;
  - a resposta 409 é `{ erro: 'Nada foi lançado: confira o que falhou.', falhas: FalhaDoDia[] }`;
  - a resposta 201 é `{ alocacoes: string[]; linhas: LinhasDaGrade }`.
- **A porta e as regras:**
  - a porta é a do lançamento de hoje (`exigirPapel` de CADASTRO na unidade de cada item; a da Grade de cima com `unidadeId`, 6.121);
  - a escala da rodada recusa, como hoje;
  - a trava do passado (`comPassado`) vale para cada item, com a justificativa uma vez só;
  - o aviso do adjunto de dia (`avisoDoAdjunto`, RN-139) sai uma vez, depois de gravar.
- **O motivo da falha** é a frase da `Recusa` que o caminho de hoje já dá. Só os choques entre dois itens do mesmo pedido ganham a frase com os dois: "<serviço> <faixa> com <serviço> <faixa> no mesmo dia". Isso sai da recusa de choque, porque o item anterior já está gravado no savepoint. Se a recusa de hoje não disser qual é o outro serviço, monte a frase na rota com o item anterior.
- **O "+ turno"** some quando o serviço é `tipo = 'diaria'` (RN-36, `apps/api/src/escala/elegibilidade.ts` ~334). A tela sabe o tipo pelo que as opções do dia já trazem. Se `OpcaoDeServico` não trouxer o tipo, ele entra no contrato (`tipo` no serviço) e em `opcoesDoDia` (`apps/api/src/grade/dia.ts` ~244).
- **Os botões de Escalar por turno saem.** Os outros caminhos do painel do dia (trocar, remover, permuta) não mudam.
- **Depois do 201,** o site troca as linhas pela resposta, com o mesmo `trocarAsLinhas` da 6.251 (`apps/web/src/api/grade.ts`), sem novo pedido. As outras invalidações de hoje continuam: cotas, efetivo do dia, lote e registro do passado.
- Sem RN nova: o tudo ou nada já é o do lote. Uma linha em `docs/decisoes.md` (18/12, item 231).
- **Base:** a origin/main com a 6.260 (o Escolher militar). As duas não tocam nos mesmos arquivos, mas a 6.260 vem antes por ordem.

## Review Focus

- **JES e Saldo no mesmo dia:** nada é lançado, e a lista diz os dois serviços e as faixas.
- **Pronto em dois turnos** (08h–20h e 20h–08h, pelo "+ turno"): os dois entram, se as regras deixarem.
- **A Diária:** não tem "+ turno". Duas diárias pelas duas abas no mesmo Escalar não acontecem, porque o Escalar é por aba. Uma diária já gravada mais uma nova dá a falha da RN-36.
- **Uma falha no 3º de 3 itens:** os 1º e 2º não ficam gravados. O teste confere o banco.
- **O afastado:** o aviso de hoje (`mesmoAfastado`) continua valendo para o pedido inteiro.

---

### Task 1: A rota que lança tudo ou nada

**Files:**
- Modify: `apps/api/src/grade/rotas.ts` e um módulo novo `apps/api/src/grade/lancar-no-dia.ts` (`lancarNoDia(tx, usuarioId, unidadeDaGrade, militarId, data, itens, opcoes): Promise<{ alocacoes: string[] } | { falhas: FalhaDoDia[] }>`)
- Modify: `pacotes/contratos/src/grade.ts`
- Test: `apps/api/test/grade-lancar-no-dia.test.ts`

- [ ] **Step 1: os testes que falham.**
  - Dois itens bons gravam os dois, e a resposta traz as linhas.
  - O choque entre itens do pedido dá 409 com a frase dos dois, e nada fica gravado.
  - A falha no último desfaz os anteriores.
  - A RN-36.
  - A escala da rodada.
  - A Grade de cima (`unidadeId`).
  - O passado sem justificativa.
  - Sem permissão, 403.
  - Mais de 8 itens dá 400.
  - O teto de consultas pelo `noPedido`, que cresce por item e não por militar da unidade.
- [ ] **Step 2:** rodar, implementar, rodar. Os testes antigos dos lançamentos (`grade-dia`, `lote-da-grade`, `grade-painel`) continuam verdes.
- [ ] **Step 3:** commit `6.261: lançar várias alocações do dia de uma vez, tudo ou nada (API)`.

### Task 2: A tela

**Files:**
- Modify: `apps/web/src/componentes/grade/AdicionarServico.tsx` e `PainelDoDia.tsx`
- Modify: `apps/web/src/api/grade.ts` (`lancarNoDia`)
- Test: `apps/web/src/__testes__/grade-painel.test.tsx`, ou um novo `adicionar-servico-por-servico.test.tsx`

- [ ] **Step 1: os testes que falham.**
  - Os grupos por serviço, com o fio entre eles.
  - O turno e a função na mesma linha; a função desligada até o turno.
  - O "+ turno" só onde o serviço permite.
  - "Escolha ao menos um turno".
  - Um só Escalar por aba.
  - A lista de falhas, mantendo as escolhas.
  - O sucesso volta ao padrão e troca só a linha (sem `GET /grade/:mes`).
  - O "voluntário" riscado (`line-through`), sem bloquear.
  - As escolhas guardadas ao trocar de aba.
- [ ] **Step 2:** rodar, implementar, rodar.
- [ ] **Step 3:** a linha em `docs/decisoes.md`. Depois, `pnpm test && pnpm typecheck && pnpm build:vercel` → verde.
- [ ] **Step 4:** commit `6.261: "Adicionar serviço neste dia" por serviço, com um Escalar por aba (item 231)`.
