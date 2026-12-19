# 6.279 — O lote da Grade mais leve: o mapa lido uma vez — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** um dia de lote na Grade lê o mapa do lote uma vez por escolha (serviço, turno, vaga) e uma linha da Grade por clique, em vez de reler o mapa e a Grade inteira a cada clique.

**Architecture:** do lado do site, as gravações do lote deixam de invalidar `['lote']` e passam o militar para `atualizarQuemDependeDaEscala` (a Grade relê só a linha, como a 6.251). O mapa fica parado entre as escolhas, e o gancho `useLoteDaGrade` acerta localmente o que a tela consegue prever: a célula feita (já existe), a cota do mês e a vaga cheia do dia. O que a tela não prevê fica com o servidor, que confere cada gravação. A recusa vira item "Não gravado" no histórico e relê o mapa. Do lado da API, o mapa ganha só o que a conta local precisa: a frase da cota esgotada, e o máximo e os ocupados por dia da vaga escolhida.

**Tech Stack:** React 19 + TanStack Query (site), Hono + Postgres (API), Vitest + Testing Library.

**Spec:** a proposta da BACK-END de 19/12/2026, aprovada pelo usuário (na conversa da PLANEJAMENTO). O resumo está na seção "Decisões".

## Decisões (da proposta, aprovadas pelo usuário em 19/12)

- O mapa é lido ao ligar o lote e ao trocar o serviço, o turno, a vaga ou o modo. Os cliques de escalar, remover e desfazer do lote não o invalidam.
- Depois de um clique que deu certo, a tela acerta localmente:
  - a célula clicada, o que já existe hoje (`feitasDoEscalar` e `feitasDoRemover`);
  - a cota do mês, com "Resta da cota" e o travamento das livres quando ela acaba;
  - a vaga do dia, quando o lote tem vaga de função.
- A recusa do servidor vira um item no histórico, "Não gravado: <militar>, dia <d>, <motivo>". A célula trava com o motivo, e o mapa é relido porque ficou velho.
- Um botão "Atualizar o mapa" relê o mapa. **O texto e o lugar são provisórios**, para a DESIGN rever.
- Escalar, remover e desfazer no lote passam o militar da linha para `atualizarQuemDependeDaEscala`, sem `gradeInteira`.
- **Não se travam militares** enquanto um lote está em curso, por decisão do usuário. O 409 do servidor já cobre o conflito.

## Global Constraints

- Sem migração.
- Não tocar nos arquivos da 6.278, que a DESENVOLVIMENTO está fazendo: `pacotes/contratos/src/motoristas-do-dia.ts`, `apps/api/src/documentos/folha.ts` e `apps/api/src/documentos/efetivo-do-dia.ts`.
- Nenhuma frase nova sem jargão. O texto do item recusado é exatamente `Não gravado: ${quem}, dia ${dd}, ${motivo}`: `quem` é "SD ALFA", `dd` é o dia com dois dígitos e `motivo` é a frase do servidor sem o ponto final duplicado.
- Nomes fictícios nos testes.
- `docs/decisoes.md`: uma linha de 19/12/2026, com a coluna "Onde está" apontando para este plano.
- Antes de enviar: `pnpm test && pnpm typecheck && pnpm build:vercel`, mais os `apps/api/test/migracao-*` e `trafego-*`.
- Tela: invocar `frontend-design:frontend-design` antes da Task 5.

## Review Focus

1. **Clique rápido em mais de 10 militares diferentes:** `relerAsLinhas` (apps/web/src/api/grade.ts) cai na leitura inteira quando há mais de `MAXIMO_DE_MILITARES = 10` militares pendentes ao mesmo tempo. Isso é aceitável; o teste da Task 2 usa 3 militares e documenta o limite num comentário.
2. **Desfazer tudo depois de N cliques** não pode reler a Grade inteira N vezes nem o mapa N vezes. Ele relê as linhas dos militares e acerta a cota e a vaga localmente (Task 3).
3. **Cota liberada por um Desfazer:** a célula que o mapa travou com a frase exata da cota esgotada volta a ficar livre quando a conta local mostra sobra. Qualquer outra frase continua travada. O servidor confere de novo no clique.
4. **Trocar de modo (Escalar ↔ Remover) e voltar:** o mapa é relido, sem reaproveitar o cache velho (Task 2).
5. **Outra tela grava enquanto o lote está aberto,** por exemplo o painel do dia noutra aba: a invalidação geral de `['lote']` continua valendo para as gravações de fora do lote. Só as do próprio lote deixam de invalidar.

---

### Task 1: API — o mapa traz a frase da cota esgotada e a contagem da vaga por dia

**Files:**
- Modify: `pacotes/contratos/src/escala-do-mes.ts:347` (tipo `MapaDoLote`)
- Modify: `apps/api/src/escala/lote.ts` (`mapaDoLote`, final da função, ~l.180)
- Test: `apps/api/test/lote-da-grade.test.ts`

**Interfaces:**
- Produces:
  - `MapaDoLote.cota: { quantidade: number; usadas: number; fraseEsgotada: string } | null`;
  - `MapaDoLote.vaga?: { maximo: number | null; ocupados: Record<string, number> }`, presente só quando o pedido trouxe `guarnicaoId` e `funcaoId`. As chaves de `ocupados` são 'aaaa-mm-dd', e só os dias com algum ocupante entram.

- [ ] **Step 1: testes que falham** em `lote-da-grade.test.ts`:
  - `it('o mapa traz a frase da cota esgotada, a mesma da recusa ao escalar')`: com cota de JES cadastrada no mês, `mapa.cota.fraseEsgotada` é igual a `fraseDaRecusa('esgotada', { nomeDoServico: 'JES', data: '<mês>-01' })`.
  - `it('com vaga, o mapa traz o máximo da função e quantos ocupam a vaga em cada dia')`: com uma guarnição de máximo 1 em Motorista e um militar fictício já no dia 5, `mapa.vaga` é `{ maximo: 1, ocupados: { '<mês>-05': 1 } }`.
  - `it('sem vaga, o mapa não traz vaga')`: `mapa.vaga` é `undefined`.
- [ ] **Step 2:** rode `pnpm --filter api exec vitest run test/lote-da-grade.test.ts`. Espera-se FAIL.
- [ ] **Step 3: implemente** em `mapaDoLote`:
  - `fraseEsgotada` sai de `fraseDaRecusa('esgotada', { nomeDoServico: turno.servico, data: \`${mes}-01\` })`, de `cadastros/cota-do-servico.ts`.
  - `vaga` sai de `funcao.maximo` e do mapa `ocupados` que já existe, filtrado pela chave da vaga, só quando `funcao` existe.
  - Nenhuma consulta nova: `ocupados` já é lido quando há `vaga`.
- [ ] **Step 4:** rode o mesmo comando e também `trafego-grade.test.ts` e `trafego-leitura.test.ts`. Espera-se PASS. Se algum teto de bytes do mapa mudar, suba o teto com a medida e anote quanto no resumo.
- [ ] **Step 5:** commit `6.279: o mapa do lote traz a frase da cota esgotada e a contagem da vaga por dia`.

### Task 2: site — as gravações do lote não releem o mapa nem a Grade inteira

**Files:**
- Modify: `apps/web/src/api/escala-do-mes.ts`:
  - `atualizarQuemDependeDaEscala` (l.28), `gravando` (l.93) e `guardar` (l.80);
  - `escalarNoLote` (~l.322), `removerAlocacao` (l.160), `desfazerEscalada`, `voltarAoTurno` e `devolverRemocao`.
- Modify: `apps/web/src/api/lote-da-grade.ts` (o `staleTime` do mapa)
- Modify: `apps/web/src/componentes/grade/lote/useLoteDaGrade.ts`: `ligar`, `mudar`, `escalarNa`, `removerNa` e `desfazerUm`.
- Test: `apps/web/src/__testes__/grade-lote.test.tsx` e `apps/web/src/__testes__/grade-rele-so-a-linha.test.tsx`.

**Interfaces:**
- Produces:
  - `type DoLote = { militarId: string }`;
  - `escalarNoLote(qc, escalaId, unidadeId, d)`: passa `[d.militarId]` e não invalida `['lote']`;
  - `removerAlocacao(qc, alocacaoId, opcoes?: { doLote?: DoLote })`: a opção `gradeInteira` **sai**;
  - `desfazerEscalada(qc, id, vaga, doLote?: DoLote)`, `voltarAoTurno(qc, id, vaga, doLote?: DoLote)` e `devolverRemocao(qc, remocaoId, doLote?: DoLote)`: com `doLote`, passam `[militarId]` e não invalidam `['lote']`.
  - Por dentro: `atualizarQuemDependeDaEscala(qc, militares?, prontas?, opcoes?: { manterOLote?: true })`.
- Consumes: Task 1 (nenhuma dependência de tipo aqui).

- [ ] **Step 1: testes que falham**:
  - Em `grade-lote.test.tsx`: `it('três cliques no lote leem o mapa uma vez e uma linha da Grade por clique, nunca a Grade inteira')`. Ligue o lote, clique em ANDRADE dia 5, BRAVO dia 6 e CORDEIRO dia 7, esperando cada um ficar 'feita'. Então:
    - `chamadasA(f, 'GET /api/escalas/e-1/mes/2026-12/lote')` é 1;
    - `chamadasA(f, 'GET /api/unidades/u-1sb/grade/2026-12')` é 1, a da abertura;
    - as leituras de `/grade/2026-12/linhas` são 3.
    - Acrescente a rota `GET /api/unidades/u-1sb/grade/2026-12/linhas` ao `api()` do arquivo, devolvendo a linha pedida.
  - `it('Remover no lote relê só a linha do militar')`: o DELETE seguido de 1 leitura de `/linhas` e nenhuma da Grade inteira.
  - `it('trocar o modo e voltar relê o mapa')`: Escalar → Remover → Escalar faz 2 leituras do mapa.
  - Em `grade-rele-so-a-linha.test.tsx`, o teste `'o lote (escalar e remover no lote), o Zerar e o afastamento que tira serviços leem a Grade inteira'` (l.189) passa a dizer que o lote relê só a linha e que o Zerar e o afastamento leem a Grade inteira. Troque a chamada `removerAlocacao(qc, 'a-1', { gradeInteira: true })` por `removerAlocacao(qc, 'a-1', { doLote: { militarId: 'm-1' } })`, com o id fictício do arquivo, e espere a leitura da linha.
- [ ] **Step 2:** rode `pnpm --filter web exec vitest run src/__testes__/grade-lote.test.tsx src/__testes__/grade-rele-so-a-linha.test.tsx`. Espera-se FAIL.
- [ ] **Step 3: implemente**:
  - `gravando(qc, pedido, militares?, opcoes?)` repassa `opcoes` a `guardar` e a `atualizarQuemDependeDaEscala`. No erro, quando `opcoes?.manterOLote`, não lê a Grade inteira: relê só `militares` (`atualizarAGrade(qc, militares)`) e **não** invalida `['lote']`, porque quem relê o mapa é o gancho (Task 4).
  - `consultaMapaDoLote`: `staleTime: Infinity` e `gcTime: 0`. As invalidações de fora do lote continuam relendo o mapa ativo.
  - Em `useLoteDaGrade`:
    - `ligar()` e `mudar()` chamam `queryClient.removeQueries({ queryKey: ['lote'] })` antes de mudar o estado. Assim a próxima leitura é sempre nova, mesmo para uma chave já vista.
    - `escalarNa`, `removerNa` e `desfazerUm` passam `{ militarId: linha.militarId }` (no desfazer, `item.militarId`).
- [ ] **Step 4:** rode o mesmo comando, mais `grade.test.tsx` e `lote.test.tsx`. Espera-se PASS.
- [ ] **Step 5:** commit `6.279: o lote relê só a linha do militar e não relê o mapa a cada clique`.

### Task 3: site — a cota e a vaga cheia acertadas na tela

**Files:**
- Modify: `apps/web/src/componentes/grade/lote/useLoteDaGrade.ts`: `estadoDaCelula`, `resta`, e o ajuste em `escalarNa` e `desfazerUm`.
- Create: `apps/web/src/componentes/grade/lote/ajustes-do-lote.ts`, com funções puras.
- Test: `apps/web/src/__testes__/grade-lote.test.tsx` e `apps/web/src/__testes__/ajustes-do-lote.test.ts` (novo).

**Interfaces:**
- Consumes: `MapaDoLote.cota.fraseEsgotada` e `MapaDoLote.vaga`, da Task 1.
- Produces, em `ajustes-do-lote.ts`:
  - `type Ajustes = { cota: number; vagaPorDia: Map<string, number> }`;
  - `ajustesVazios(): Ajustes`;
  - `restaDaCota(cota: MapaDoLote['cota'], a: Ajustes): number | null`, que devolve `quantidade - usadas - a.cota`, nunca abaixo de 0, ou null sem cota;
  - `vagaCheia(vaga: MapaDoLote['vaga'], data: string, a: Ajustes): boolean`, que compara `ocupados[data] + vagaPorDia(data)` com `maximo`; `maximo` null nunca enche;
  - `motivoAcertado(motivoDoMapa: string | null, ctx: { fraseEsgotada: string | null; resta: number | null; rotuloDaVaga: string | null; cheia: boolean }): string | null`.
- O algoritmo de `motivoAcertado`, que o tipo não determina:
  ```
  se motivoDoMapa === null:
    se ctx.cheia e rotuloDaVaga → `${rotuloDaVaga} já preenchido`
    se ctx.resta === 0 e fraseEsgotada → fraseEsgotada
    senão null
  se motivoDoMapa === fraseEsgotada e ctx.resta > 0 → null      (o Desfazer liberou a cota)
  se motivoDoMapa === `${rotuloDaVaga} já preenchido` e !ctx.cheia → null   (o Desfazer liberou a vaga)
  senão motivoDoMapa
  ```

- [ ] **Step 1: testes que falham**:
  - Em `ajustes-do-lote.test.ts`, um `it` para cada ramo de `motivoAcertado`, mais `restaDaCota` com cota null e com ajuste maior que a sobra (dá 0), e `vagaCheia` com `maximo` null.
  - Em `grade-lote.test.tsx`, reescreva `'na terceira escalada a cota acaba e as livres travam, sem recarregar'` (l.150). O mapa passa a ser sempre o mesmo, `{ quantidade: 3, usadas: 0, fraseEsgotada: FRASE }`, sem o `mockImplementation` que o recalcula. Depois de 3 cliques, CORDEIRO dia 9 fica 'travada' com `title` FRASE, aparece "Resta da cota: 0.", e o mapa foi lido 1 vez.
  - `it('desfazer uma escalada devolve a cota na faixa e destrava as livres')`: continue o teste acima e desfaça o último pelo histórico. Aparece "Resta da cota: 1.", CORDEIRO dia 9 volta a 'livre', e o mapa foi lido 1 vez.
  - `it('com a vaga de máximo 1, escalar um no dia trava os outros do mesmo dia com "<rótulo> já preenchido"')`: use o mapa com `vaga: { maximo: 1, ocupados: {} }` e escolha "Vaga: Motorista, ABT". Clique ANDRADE dia 5: BRAVO dia 5 fica 'travada' com `title` 'Motorista, ABT já preenchido', e BRAVO dia 6 continua 'livre'.
- [ ] **Step 2:** rode `pnpm --filter web exec vitest run src/__testes__/ajustes-do-lote.test.ts src/__testes__/grade-lote.test.tsx`. Espera-se FAIL.
- [ ] **Step 3: implemente**:
  - O gancho guarda `ajustes` (estado), e eles zeram quando `dataUpdatedAt` de qualquer mapa da escolha muda, isto é, quando o mapa é relido.
  - `escalarNa` com sucesso soma +1 à cota quando `tipo === 'escalou'`, porque mover não gasta cota, como no servidor. Com `vagaDeFuncao`, soma +1 a `vagaPorDia[data]` nos dois tipos.
  - `desfazerUm` com sucesso de um 'escalou' ou 'moveu' faz o inverso, só se o item é da escolha atual (mesmo `turnoId` e mesma vaga). Fora da escolha, o próximo mapa já virá certo.
  - `estadoDaCelula` aplica `motivoAcertado` ao `doMapa` antes de `travadas`. `resta` usa `restaDaCota`.
  - A cota que conta é a da unidade da Grade, como hoje (`cota` em ~l.330).
- [ ] **Step 4:** rode o mesmo comando. Espera-se PASS.
- [ ] **Step 5:** commit `6.279: a cota e a vaga cheia acertadas na tela, sem reler o mapa`.

### Task 4: site — a recusa vira "Não gravado" no histórico e relê o mapa

**Files:**
- Modify: `apps/web/src/componentes/grade/lote/lote.ts`, onde o `estado` de `ItemDoHistorico` ganha `'nao-gravado'`.
- Modify: `apps/web/src/componentes/grade/lote/HistoricoDoLote.tsx`
- Modify: `apps/web/src/componentes/grade/lote/useLoteDaGrade.ts`, no `catch` de `escalarNa` e de `removerNa`.
- Test: `apps/web/src/__testes__/grade-lote.test.tsx`

**Interfaces:**
- Produces: `ItemDoHistorico.estado: 'feito' | 'desfeito' | 'nao-desfeito' | 'nao-gravado'`. O item 'nao-gravado' leva `erro` com a frase do servidor e não tem "Desfazer". Ele não conta em "Feitos neste lote" nem em `concluir`.

- [ ] **Step 1: testes que falham**:
  - Ajuste `'a recusa do servidor (a cota usada por outra pessoa) fica na faixa e trava a célula'` (l.179) e acrescente estas conferências:
    - abrindo o histórico, há o item com o texto `Não gravado: SD CORDEIRO, dia 08, A cota de JES em dezembro de 2026 acabou. Para escalar mais, aumente a cota na tela Cotas.`;
    - o mapa foi lido 2 vezes: uma ao ligar e outra depois da recusa;
    - a Grade inteira foi lida 1 vez, só a da abertura.
  - `it('o item não gravado não tem Desfazer e não conta nos feitos')`.
- [ ] **Step 2:** rode `pnpm --filter web exec vitest run src/__testes__/grade-lote.test.tsx`. Espera-se FAIL.
- [ ] **Step 3: implemente**. No `catch`:
  - mantenha `setAviso(frase)` e `travadas`;
  - acrescente ao histórico o item com `estado: 'nao-gravado'` e `erro: frase`;
  - chame `queryClient.invalidateQueries({ queryKey: ['lote', atual.escalaId] })` para reler o mapa da escolha.
  - No Remover a recusa também vira item, com o texto `Não gravado: ${quem}, dia ${dd}, ${motivo}`, e não relê o mapa, porque o Remover não usa mapa.
  - `HistoricoDoLote` mostra o item 'nao-gravado' com a classe de alerta já usada no 'nao-desfeito' e sem o botão.
  - `desfazerTudo` pula os itens 'nao-gravado', como já pula os que não estão 'feito'.
- [ ] **Step 4:** rode o mesmo comando. Espera-se PASS.
- [ ] **Step 5:** commit `6.279: a recusa no lote vira "Não gravado" no histórico e relê o mapa`.

### Task 5: site — o botão "Atualizar o mapa" (provisório) e os documentos

**Files:**
- Modify: `apps/web/src/componentes/grade/lote/FaixaDoLote.tsx`: a prop `aoAtualizarOMapa` e `CamposDoLote.atualizandoOMapa: boolean`.
- Modify: `apps/web/src/componentes/grade/lote/useLoteDaGrade.ts`: `atualizarOMapa()`, que chama `queryClient.invalidateQueries({ queryKey: ['lote', atual.escalaId] })`.
- Modify: `apps/web/src/routes/_app/grade.tsx`, para ligar a prop.
- Modify: `docs/decisoes.md`
- Test: `apps/web/src/__testes__/grade-lote.test.tsx`

- [ ] **Step 0:** invoque `frontend-design:frontend-design`. O botão segue o estilo dos outros botões secundários da faixa, com o mesmo tamanho de "Desfazer" e "Concluir". Ele aparece só no modo Escalar, com o texto **"Atualizar o mapa"** (provisório, para a DESIGN). Enquanto lê, fica desligado com "Atualizando…".
- [ ] **Step 1: teste que falha:** `it('Atualizar o mapa relê o mapa e mostra o que outro escalante lançou')`. Ligue o lote, troque a resposta do mapa para uma em que BRAVO dia 6 tem 'Já está neste turno.' e clique em "Atualizar o mapa". BRAVO dia 6 fica 'travada' com esse `title`, e o mapa foi lido 2 vezes.
- [ ] **Step 2:** rode o teste. Espera-se FAIL.
- [ ] **Step 3:** implemente.
- [ ] **Step 4:** rode `pnpm --filter web exec vitest run src/__testes__/grade-lote.test.tsx src/__testes__/lote.test.tsx`. Espera-se PASS.
- [ ] **Step 5:** em `docs/decisoes.md`, acrescente a linha de 19/12/2026. Texto: "O lote da Grade lê o mapa uma vez por escolha (ao ligar e ao trocar serviço, turno, vaga ou modo) e relê só a linha do militar a cada clique; a tela acerta a cota e a vaga cheia; a recusa do servidor vira "Não gravado" no histórico e relê o mapa; o botão "Atualizar o mapa" relê quando a pessoa quiser (texto provisório, para a DESIGN). Não se travam militares durante o lote (proposta da BACK-END, aprovada pelo usuário)." Na coluna "Onde está", o caminho `docs/superpowers/plans/2026-12-19-fase6-279-lote-da-grade-mais-leve.md` (copie este plano para lá).
- [ ] **Step 6:** commit `6.279: o botão Atualizar o mapa e a decisão`.

### Task 6: verificação final

- [ ] Rode `pnpm test && pnpm typecheck && pnpm build:vercel`, e também `pnpm --filter api exec vitest run test/trafego- test/migracao- --maxWorkers=1`. Espera-se saída 0 em todos.
- [ ] No resumo das 8 partes, diga:
  - quantas leituras do mapa e da Grade os testes da Task 2 mediram;
  - se algum teto de tráfego mudou, e quanto;
  - o que fica para a DESIGN: o texto e o lugar de "Atualizar o mapa".
