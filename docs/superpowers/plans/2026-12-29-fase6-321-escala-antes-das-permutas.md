# 6.321: o PDF da escala do mês e o ESE com a alocação de antes das permutas

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** o PDF da escala do mês (e a prévia) e a exportação para o ESE mostram cada serviço com quem estava nele **antes das permutas autorizadas**, na vaga original. A permuta continua no Efetivo do dia e na escala executada.

**Architecture:**
- **Leitura nova `antesDasPermutas`**, em `apps/api/src/permutas/`. Por alocação, ela devolve o militar, a guarnição e a função de antes da permuta autorizada. Só entra a alocação que ainda está como a permuta a deixou: é a mesma conferência do Desfazer.
- **Quem usa a leitura:**
  - `montarEscalaDoMes` ganha uma opção que troca as alocações pelo estado de antes, logo depois de lê-las, e o PDF da escala do mês a liga;
  - a leitura das alocações do ESE aplica a troca sempre.
- **O que não muda:** a tela Escala do mês, o Efetivo do dia, a Grade e a escala executada.

**Tech Stack:** Hono + Postgres (PGlite nos testes), TypeScript.

**Spec:** a decisão do usuário de 29/12/2026, enviada pela SAC (opção A), está abaixo. Não há documento de design à parte.

## O que o usuário decidiu (29/12, opção A)

1. **PDF da escala do mês.** Cada linha mostra quem estava alocado antes das permutas autorizadas, na vaga original. A coluna Serviço e o Resumo por militar seguem o mesmo: a permuta não conta para quem entrou.
2. **Script do ESE.** A exportação leva a mesma alocação original.
3. **Onde a permuta continua aparecendo.** No Efetivo do dia (tela e PDF). A escala executada (a remessa) continua mostrando quem de fato cumpriu, com a folha final de permutas.

**Decisões que esta muda, só no que toca a escala do mês:**
- 11/12: no resumo, "a permuta conta para quem entrou";
- 20/12 (item 244, 6.285): a coluna Serviço com "o de quem assume, na permuta".

**Decisão que ela combina com:** a de 28/11, em que a permuta não retifica a escala publicada.

O caso que mostrou o problema: o PDF de janeiro de 2027, gerado depois das permutas, diferia do lançado no ESE em 14 dias.

**Decisões pequenas da PLANEJAMENTO**, que a SAC deixou para o plano conferir. O executor não as muda; o usuário pode corrigir:

- **C1. A tela Escala do mês segue como está:** quem saiu fica riscado e quem entrou aparece (decisão de 01/12). A Grade, o Efetivo do dia e a escala executada também não mudam.
- **C2. Só a permuta autorizada e vigente volta atrás.** A pendente, a recusada, a cancelada e a desfeita não mudam nada: a desfeita já devolveu o serviço ao dono.
- **C3. A alocação só volta ao estado de antes enquanto está como a permuta a deixou.** É a mesma conferência do Desfazer (`desfazer` em `permutas.ts`): o militar novo, a guarnição e a função de depois, o mesmo dia e turno, e sem acúmulo.
  - Se o gestor mexeu no serviço depois, a mudança dele vale como está e não é tratada como permuta. Exemplos: trocou o militar, mudou a vaga ou pôs um acúmulo.
  - Cada alocação é conferida sozinha: se o gestor mexeu só numa das duas, a outra volta.
- **C4. Permuta de funções diferentes.** Quem entrou e ficou sem função não aparece no PDF; quem estava volta à função original.
  - Se o gestor pôs outro militar na vaga que ficou vazia, os dois aparecem nela: o original e o que o gestor pôs depois.
  - É o que o ESE também terá, porque a mudança do gestor continua valendo.
- **C5. A escala executada não liga a opção.** `documentoDaEscala` com `executada` continua com quem cumpriu.
- **C6. O ESE aplica a troca em toda exportação**, completa ou de diferença. Uma exportação gravada antes desta entrega com quem entrou (a de janeiro, se houver) gera na próxima diferença "tirar quem entrou, incluir o original".

## Global Constraints

- **Uma consulta a mais**, qualquer que seja o número de alocações (`antesDasPermutas`, com `alocacao_id = any($1)`), no PDF e no ESE.
- **Sem migração e sem mudar contratos.** A tela não muda.
- **Os testes usam dados fictícios.** Os militares de teste são os de `entrarComo` ou `inserir`, como em `documentos-executada.test.ts` e `ese-exportacao.test.ts`. A permuta autorizada é montada à mão, como no teste da folha final: a linha em `permuta`, os dois itens em `permuta_item` e a alocação já com o militar novo.

## Review Focus

1. **A permuta autorizada com uma das duas alocações mudada pelo gestor** (C3): a mudada vale como está, e a outra volta ao original. (Tarefa 1)
2. **A permuta desfeita** (`situacao` 'desfeita', `vigente` false, a alocação já devolvida): o PDF fica igual ao de antes da permuta, sem nada em dobro. (Tarefa 1)
3. **Permuta de funções diferentes, com quem entrou sem função** (C4): no PDF, quem estava volta à função original e quem entrou não aparece em "Sem posto". (Tarefa 2)
4. **O Resumo por militar:** quem entrou pela permuta não ganha o serviço no resumo, e quem saiu continua com ele. (Tarefa 2)
5. **A exportação do ESE depois de uma permuta autorizada:** a completa leva a matrícula original. A diferença sobre uma exportação feita antes da permuta dá "Nada mudou" (409). (Tarefa 3)

---

### Task 1: A leitura de antes das permutas e a opção da escala do mês

**Files:**
- Create: `apps/api/src/permutas/antes-das-permutas.ts`
- Modify: `apps/api/src/escala/leitura.ts`: a assinatura de `montarEscalaDoMes` (linha 80) e o trecho logo depois da leitura das alocações (perto da linha 136, antes de `permutasAutorizadas`)
- Test: `apps/api/test/escala-antes-das-permutas.test.ts`

**Interfaces:**
- Produces:
  ```ts
  /** Como a alocação estava antes da permuta autorizada (6.321): o militar e a vaga originais. */
  export type AntesDaPermuta = {
    militarId: string; posto: string; nomeGuerra: string; matricula: string; motorista: boolean; cnh: CategoriaCnh[];
    guarnicaoId: string | null; guarnicao: string | null; funcaoId: string | null; funcao: string | null;
  };
  export async function antesDasPermutas(c: Consulta, alocacaoIds: string[]): Promise<Map<string, AntesDaPermuta>>;
  ```
  - A lista vazia não consulta. Só vêm as alocações que passam em C2 e C3.
  - A consulta, que é o centro da regra:
  ```sql
  select i.alocacao_id, mo.id as militar_id, po.sigla as posto, mo.nome_guerra, mo.matricula, mo.motorista, mo.cnh,
         i.guarnicao_original_id as guarnicao_id, g.nome as guarnicao, i.funcao_original_id as funcao_id, f.nome as funcao
    from permuta_item i join permuta p on p.id = i.permuta_id join alocacao a on a.id = i.alocacao_id
    join militar mo on mo.id = i.militar_original_id join posto_grad po on po.id = mo.posto_grad_id
    left join guarnicao g on g.id = i.guarnicao_original_id left join funcao f on f.id = i.funcao_original_id
   where i.alocacao_id = any($1::uuid[]) and i.vigente and p.situacao = 'autorizada'
     -- C3: só enquanto a alocação está como a permuta a deixou (a conferência do Desfazer); depois de outra mudança, vale como está
     and a.militar_id = i.militar_novo_id and a.guarnicao_id is not distinct from i.guarnicao_depois_id and a.funcao_id is not distinct from i.funcao_depois_id
     and a.data = i.data and a.turno_id = i.turno_id
     and not exists (select 1 from alocacao_acumulo x where x.alocacao_id = a.id)
  ```
- **A opção da escala do mês.** `montarEscalaDoMes(c, escalaId, mes, usuarioId, unidadeId, opcoes: { antesDasPermutas?: boolean } = {})`.
  - Com `antesDasPermutas`, logo depois da leitura das alocações e antes das permutas, dos afastamentos e dos acúmulos, cada alocação do mapa troca de dados. Mudam `militarId`, `posto`, `nomeGuerra`, `matricula`, `motorista`, `cnh`, `guarnicaoId` e `funcaoId`.
  - A alocação trocada não leva a marca `permuta`: ela já está como antes.
  - A ordem dentro da função (6.180) é a da leitura. O plano aceita que o original troque de posição só pelo posto, sem ordenar de novo.
  - Sem a opção, nada muda. As chamadas de hoje não passam o parâmetro.

- [ ] **Step 1: Escrever os testes que falham.**
  - **Cenário:** a 1ª SB em novembro de 2026, com um serviço ordinário e um turno das 8h às 16h, como em `documentos-executada.test.ts`. Há uma guarnição com as funções Combatente e Motorista, e dois militares fictícios, ALFA e BRAVO.
  - **A permuta autorizada:** ALFA tinha o dia 3 (Combatente) e BRAVO, o dia 10 (Combatente). A permuta 7/2026 trocou os dois: a alocação do dia 3 agora é de BRAVO e a do dia 10, de ALFA, com os dois itens `vigente`.

  Os testes, um `it` cada:
  - `antesDasPermutas devolve o militar e a vaga de antes da permuta autorizada`: o mapa tem as duas alocações. A do dia 3 traz ALFA com a guarnição e a função originais; a do dia 10 traz BRAVO.
  - `a pendente, a recusada e a desfeita não voltam atrás` (C2): com a `situacao` de cada uma, o mapa vem vazio.
  - `a alocação mudada pelo gestor depois da permuta vale como está, e a outra volta` (C3):
    - um `update alocacao set militar_id = CHARLIE` na do dia 3 deixa só a do dia 10 no mapa;
    - o mesmo vale para a mudança de função e para um acúmulo posto na alocação.
  - `montarEscalaDoMes com antesDasPermutas mostra o original na vaga original, sem a marca da permuta`: no dia 3, o ocupante da vaga é ALFA, sem `permuta`.
  - `sem a opção, a escala do mês segue com quem entrou e a marca`: no dia 3, o ocupante é BRAVO, com `permuta.deixou` ALFA (como hoje).
  - `o tráfego: uma consulta a mais, qualquer que seja o número de alocações`: medido com `noPedido`, com 2 e com 40 alocações (20 permutas).
- [ ] **Step 2:** `pnpm --filter api test -- escala-antes-das-permutas` → FAIL.
- [ ] **Step 3: Implementar** a leitura e a opção.
- [ ] **Step 4:**
  - `pnpm --filter api test -- escala-antes-das-permutas`;
  - os vizinhos: `pnpm --filter api test -- permuta` e `pnpm --filter api test -- escala-do-mes`. A tela não muda.
  - Esperado: PASS.
- [ ] **Step 5: Commit:** `6.321: a leitura da alocação de antes das permutas e a opção da escala do mês`.

### Task 2: O PDF da escala do mês com a alocação de antes das permutas

**Files:**
- Modify: `apps/api/src/documentos/escala-do-mes.ts`: a chamada de `montarEscalaDoMes` em `documentoDaEscala` (linha 111)
- Modify: `apps/api/src/documentos/resumo-por-militar.ts`: só o comentário do topo, que hoje diz "o ocupante de uma permuta autorizada já é quem entrou, 6.97"
- Test: `apps/api/test/pdf-antes-das-permutas.test.ts`

**Interfaces:**
- **A chamada:** `montarEscalaDoMes(c, escalaId, mes, undefined, unidadeId, { antesDasPermutas: !executada })`, conforme C5.
- O resto do PDF não muda:
  - as linhas e a coluna Serviço já saem do ocupante;
  - o Resumo vem de `e.dias`;
  - a folha final da executada lê as permutas à parte.

- [ ] **Step 1: Escrever os testes que falham.** O `desenharFolhas` é capturado com `vi.mock`, como em `documentos-executada.test.ts`, e os blocos são lidos. O cenário é o da Task 1, com a escala publicada e o cadastro com `resumo_por_militar` e `servico_no_pdf` ligados.
  - `o PDF da escala publicada mostra o original na vaga original, nos dois dias`: a linha do dia 3 tem ALFA e a do dia 10, BRAVO. A coluna Serviço é a do serviço da alocação.
  - `o Resumo por militar não dá o serviço a quem entrou`: ALFA tem o dia 3 e BRAVO, o dia 10 (o inverso do que está hoje no banco).
  - `a prévia também mostra o original`: com a escala em prévia.
  - `a permuta de funções diferentes: quem estava volta à função original, quem entrou e ficou sem função não aparece` (C4). Na permuta, ALFA era Motorista e BRAVO entrou sem função (`funcao_depois_id` nulo). No PDF, o dia mostra ALFA em Motorista e nenhuma linha de BRAVO em "Sem posto".
  - `a vaga que ficou vazia e o gestor ocupou mostra os dois`: no cenário anterior, o gestor pôs CHARLIE como Motorista no mesmo turno. O PDF tem ALFA e CHARLIE na função.
  - `a escala executada continua com quem cumpriu` (C5): com `executada`, a linha do dia 3 tem BRAVO, e a folha final lista a permuta.
  - `a permuta desfeita não muda nada`: com a permuta desfeita e as alocações devolvidas, ALFA aparece no dia 3 uma vez só.
- [ ] **Step 2:** `pnpm --filter api test -- pdf-antes-das-permutas` → FAIL.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4:**
  - `pnpm --filter api test -- pdf-antes-das-permutas`;
  - os vizinhos: `pnpm --filter api test -- documentos` e `pnpm --filter api test -- pdf`.
  - Esperado: PASS.
- [ ] **Step 5: Commit:** `6.321: o PDF da escala do mês mostra quem estava alocado antes das permutas`.

### Task 3: O ESE com a alocação de antes das permutas

**Files:**
- Modify: `apps/api/src/ese/exportacao.ts`: em `lerAlocacoesParaOEse`, logo depois da consulta das alocações (perto da linha 90) e antes dos acúmulos e dos blocos
- Test: `apps/api/test/ese-antes-das-permutas.test.ts`

**Interfaces:**
- **Consumes:** `antesDasPermutas` (Task 1).
- **A troca:**
  - as linhas lidas (`rows`) passam pelo mapa;
  - a alocação que está nele troca `matricula`, `guarnicao_id`, `guarnicao`, `funcao_id` e `funcao` pelos de antes;
  - o resto da função segue igual, com os blocos, a absorção e o que falta marcar.
  - Fazer a troca na leitura garante que a conferência, a gravação e o script usem a mesma alocação original (C6).

- [ ] **Step 1: Escrever os testes que falham.** A montagem é a de `ese-exportacao.test.ts`: a OME, o ponto-base, o catálogo e as marcas, criados pelos mesmos helpers. O cenário de permuta é o da Task 1.
  - `a exportação completa leva a matrícula original de cada dia`: a linha do dia 3 tem a matrícula de ALFA, sem o hífen, e a do dia 10, a de BRAVO.
  - `a diferença sobre uma exportação feita antes da permuta dá "Nada mudou"`:
    - antes da permuta, a exportação completa é gravada;
    - depois, a permuta é autorizada à mão, como no cenário;
    - a conferência da diferença dá 409 com `MSG_NADA_MUDOU_NO_ESE`.
  - `uma mudança do gestor depois da permuta vai ao ESE`: com CHARLIE posto pelo gestor no dia 3, a diferença tem 1 a incluir (CHARLIE) e 1 a tirar (ALFA).
  - `a permuta de funções diferentes vai com a função original`: a linha de ALFA tem a função do ESE da função original (Motorista).
- [ ] **Step 2:** `pnpm --filter api test -- ese-antes-das-permutas` → FAIL.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4:**
  - `pnpm --filter api test -- ese-antes-das-permutas`;
  - os vizinhos: `pnpm --filter api test -- ese`.
  - Esperado: PASS.
- [ ] **Step 5: Commit:** `6.321: a exportação para o ESE leva a alocação de antes das permutas`.

### Task 4: Verificação final

- [ ] `pnpm test && pnpm typecheck`. Se a suíte inteira travar, rode os arquivos tocados e os vizinhos e diga o que rodou.
- [ ] `pnpm build:vercel`, com exit 0.
- [ ] Conferir o merge com a `origin/main` por `git merge-tree` antes de enviar.
- [ ] Revisão do branch (Opus), com estes focos:
  - a consulta contra C2 e C3;
  - a tela, a Grade, o Efetivo do dia e a executada sem mudança;
  - a Review Focus.
