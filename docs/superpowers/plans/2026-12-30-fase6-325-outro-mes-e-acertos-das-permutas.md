# 6.325: "Outro mês" no Registrar permuta e os acertos da 6.324 — Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Na Grade, o gestor registra a permuta com um serviço de outro mês por um botão "Outro mês", sem carregar a Grade do outro mês; junto, os sete acertos menores que a revisão da 6.324 deixou.

**Architecture:** Uma rota nova só de leitura, `GET /permutas/outro-mes`, devolve se a chave dos meses está ligada e os serviços de um dia (com o motivo de quem não pode, a mesma regra das opções da Grade). O `RegistrarPermuta` ganha um formulário pequeno (dia → militar → serviço) e guarda o serviço escolhido do outro mês, que não está nas linhas da Grade. A conferência e o registro não mudam: já aceitam serviços de meses diferentes com a chave ligada (6.324). Os acertos mexem na conferência do desfazer, nos avisos, no mural, na lista das permutas e em dois textos.

**Tech Stack:** API Hono + Postgres (`apps/api/src/permutas`), contratos zod (`pacotes/contratos`), site React + TanStack Query (`apps/web`).

**Spec:** item 276 do pool da VALIDAÇÃO (decisões do usuário de 30/12/2026) e os menores M1–M7 do resumo da 6.324; RN-87 e RN-88 em `docs/negocio/regras/cotas-voluntariado-permutas.md`; o plano anterior, `docs/superpowers/plans/2026-12-30-fase6-324-chaves-das-permutas.md`.

## Global Constraints

- Sem migração. Se alguma tarefa parecer precisar de uma, pare e avise a PLANEJAMENTO.
- Com a chave `PERMUTA_MESES_DIFERENTES` desligada, nada muda na Grade: o botão "Outro mês" não aparece e a rota recusa a busca por dia.
- O "Outro mês" é a exceção, não o caminho de sempre (palavras do usuário): é um link discreto, abaixo da busca pelo nome, e não um botão principal.
- O serviço já passado do próprio militar continua sem o botão "Permuta" na Minha escala; nesse caso quem registra é o gestor, pela Grade (decisão do usuário de 30/12). Nada muda na Minha escala.
- Nenhum teste antigo de permutas é editado, exceto se um acerto abaixo mudar a frase que ele espera; nesse caso, diga qual no resumo.
- Textos sem jargão, "ADM" em maiúsculas (o teste `textos-adm` confere), horário no formato "8h às 20h".

## Review Focus

1. Chave desligada (na seção e, entre seções, na unidade de cima): sem o link, e `GET /permutas/outro-mes?data=…` responde 400 com `MSG_MESES_DESLIGADA`.
2. Dia do mesmo mês do serviço que sai: recusado no site (texto abaixo do campo) e na API (400, `MSG_MESMO_MES`); os desse mês estão na Grade.
3. Escolher o serviço do outro mês e depois clicar "Trocar" no lado do colega: a janela volta à escolha e esquece o serviço do outro mês (a conferência não pode ficar com o id velho).
4. Entre seções com "Unidades subordinadas": o outro mês busca o dia na unidade de cima, com as chaves de cima, como as opções da Grade da 6.324.
5. Serviço do outro mês já numa permuta, com acúmulo (chave desligada), da escala dos oficiais ou do mesmo militar: a plaquinha aparece desabilitada, com o motivo na dica, e não é clicável.

---

### Tarefa 1: A rota do outro mês (API e contrato)

**Files:**
- Modify: `pacotes/contratos/src/permutas.ts` (tipo novo)
- Modify: `apps/api/src/permutas/permutas.ts` (função nova, motivo compartilhado)
- Modify: `apps/api/src/permutas/rotas.ts` (rota nova)
- Test: `apps/api/test/permutas-outro-mes.test.ts` (novo)

**Interfaces:**
- Produces (contratos):
  ```ts
  export type ServicoDeOutroMes = {
    alocacaoId: string; data: string; letra: string; inicio: string; fim: string; servico: string; cor: string; vaga: string | null;
    militar: { id: string; nome: string; matricula: string; unidadeSigla: string };
    motivo: string | null; // null = pode trocar
  };
  export type OutroMesDaPermuta = { ligada: boolean; servicos: ServicoDeOutroMes[] };
  ```
- Produces (API): `servicosDeOutroDia(c: Consulta, alocacaoId: string, data: string | null, unidadeDaGrade?: string): Promise<OutroMesDaPermuta>` em `permutas.ts`, e `GET /permutas/outro-mes?alocacaoId=&data=&unidade=` em `rotas.ts`.
- Constantes novas exportadas em `permutas.ts`:
  - `MSG_MESES_DESLIGADA = 'A troca entre meses está desligada nesta unidade.'`
  - `MSG_MESMO_MES = 'Escolha um dia de outro mês: os deste mês estão na Grade.'`

- [ ] **Step 1: Escrever os testes que falham** (`permutas-outro-mes.test.ts`, no molde de `permutas-chaves.test.ts`, com militares `de_teste` e nomes fictícios):
  - `sem data, diz se a chave está ligada`: chave desligada → `{ ligada: false, servicos: [] }`; ligada → `{ ligada: true, servicos: [] }`.
  - `com a chave desligada, a busca por dia é recusada`: 400, `{ erro: MSG_MESES_DESLIGADA }`.
  - `dia do mesmo mês é recusado`: serviço em 2027-01-31, data 2027-01-15 → 400, `{ erro: MSG_MESMO_MES }`.
  - `traz os serviços do dia, com o motivo`: serviço que sai em 31/01; em 02/02, um Pronto livre do colega (motivo `null`), um já numa permuta (`MOTIVO_NUMA_PERMUTA`) e um do mesmo militar (`'O mesmo militar.'`); `militar.matricula` e `militar.unidadeSigla` preenchidos; ordenados por início do turno.
  - `qualquer outro mês vale`: data em 2027-05-10 com a chave ligada → 200 com os serviços desse dia.
  - `entre seções, busca na unidade de cima`: a Grade da unidade de cima, com a chave das seções e a dos meses ligadas nela → vêm os serviços do dia das duas seções; sem a gestão da unidade de cima, a `unidade` é ignorada (só a seção), como em `/permutas/opcoes`.
  - `quem só consulta não abre`: 403, como em `/permutas/opcoes`.
- [ ] **Step 2: Rodar e ver falhar** — `pnpm --filter api exec vitest run test/permutas-outro-mes.test.ts` → FAIL (rota inexistente).
- [ ] **Step 3: Implementar.**
  - Extraia o `motivo` de dentro de `opcoesDaPermuta` para uma função `motivoDaOpcao(x, minha, eu, k, mes, duracao): string | null` e use-a nas duas funções (o comportamento de `opcoesDaPermuta` não muda; `permutas-opcoes` e `permutas-grade` continuam verdes).
  - `servicosDeOutroDia`: as mesmas recusas do serviço que sai que `opcoesDaPermuta` faz (expediente, oficiais, numa permuta, acúmulo); a mesma decisão de `acima`/`chavesDeCima`/`entreSecoes`; `ligada = chaves.meses || (entreSecoes && chavesDeCima.meses)`. `data === null` → `{ ligada, servicos: [] }`. Com data: sem `ligada`, `Recusa(MSG_MESES_DESLIGADA)`; mesmo mês do serviço que sai, `Recusa(MSG_MESMO_MES)`.
  - A leitura do dia é uma consulta só, com o mesmo `select` de `alocacoesDoMes` mais `m.matricula` e a sigla da unidade da alocação, filtrada por `a.data = $2::date`. Não leia o mês inteiro. Pode generalizar `alocacoesDoMes` com um intervalo de datas, desde que as chamadas de hoje não mudem de resultado.
  - Rota: mesma checagem de acesso de `/permutas/opcoes` (CADASTRO na unidade do serviço; `unidade` só vale para quem tem GESTAO nela). `data` passa pelo `Data` dos contratos (ou regex `YYYY-MM-DD`); inválida → 400 `'Dia inválido.'`. Recusa → `resposta(c, e)` (400).
- [ ] **Step 4: Rodar e ver passar**, e também `permutas-opcoes`, `permutas-chaves`, `permutas-entre-secoes` e `trafego-efetivo-e-permutas`.
- [ ] **Step 5: Commit** — `6.325: a rota do outro mês (os serviços de um dia, com o motivo)`.

### Tarefa 2: O "Outro mês" no Registrar permuta (site)

**Files:**
- Modify: `apps/web/src/api/permutas.ts` (consulta nova)
- Modify: `apps/web/src/componentes/permutas/RegistrarPermuta.tsx`
- Modify: `apps/web/src/componentes/permutas/situacao.ts` (`diaComMes`)
- Modify: `apps/web/src/routes/_app/grade.tsx` (passa a unidade da Grade, como já faz para as opções)
- Test: `apps/web/src/__testes__/permutas-outro-mes.test.tsx` (novo)

**Interfaces:**
- Consumes: `OutroMesDaPermuta`, `ServicoDeOutroMes` (Tarefa 1).
- Produces: `consultaOutroMes(alocacaoId: string, data: string | null, unidadeDaGrade?: string)` (queryOptions, chave `['permutas', 'outro-mes', alocacaoId, data, unidadeDaGrade ?? null]`, `staleTime: 0`); `diaComMes(data: string): string` → `"qui 05/02"`; prop nova `unidadeDaGrade?: string` no `RegistrarPermuta`.

**Comportamento (o que o teste prende):**
- Ao abrir a procura ("ou procure pelo nome", ou a janela aberta sem colega), a janela consulta `consultaOutroMes(sai, null, unidade)`. Com `ligada: false` (ou enquanto carrega, ou com erro), nada aparece.
- Com `ligada: true`, abaixo da busca pelo nome, um link discreto **"Outro mês"** (`variant="link"`, como "ou procure pelo nome").
- O link abre, dentro da mesma caixa da procura (sem outro diálogo), o campo **"Dia"** (`type="date"`). Um dia do mesmo mês mostra abaixo do campo "Escolha um dia de outro mês: os deste mês estão na Grade." e não busca. Um dia de outro mês busca `consultaOutroMes(sai, dia, unidade)`.
- Com o dia carregado: o campo **"Militar (nome de guerra ou matrícula)"** filtra só os militares que têm serviço naquele dia (mesma normalização da busca de hoje, `normalizarBusca`; matrícula só pelos dígitos). Sem nenhum serviço no dia: "Nenhum serviço neste dia."
- Escolhido o militar: os serviços dele no dia em plaquinhas, no molde das plaquinhas de hoje (cor do serviço, "Pronto A, 8h às 20h"). As de `motivo` não nulo ficam desabilitadas com o motivo na dica (`title`/tooltip de hoje). Clicar numa livre chama `aoEscolherColega(id)` e a janela guarda o `ServicoDeOutroMes` escolhido.
- O lado do colega mostra o serviço do outro mês com o mês: **"<posto e nome> deixa qui 05/02, Pronto A → assume …"**, e o lado de quem sai diz "assume qui 05/02, Pronto A". Entre seções, o nome leva a sigla, como hoje.
- "Trocar" no lado do colega esquece o serviço do outro mês (Review Focus 3). "Voltar" no formulário fecha o "Outro mês" e volta à busca de hoje.
- A conferência e os botões de gravar não mudam: usam os ids `sai` e `colega`.

- [ ] **Step 1: Escrever os testes que falham** (`permutas-outro-mes.test.tsx`, com a API simulada como em `permutas-grade.test.tsx`):
  - `sem a chave, não há "Outro mês"`.
  - `com a chave, o link abre o formulário e o dia do mesmo mês é recusado`.
  - `o dia de outro mês traz só os militares com serviço nele; o serviço com motivo fica desabilitado`.
  - `escolher o serviço mostra "deixa qui 05/02, Pronto A" e confere com o id dele` (a chamada de conferir recebe o id do serviço do outro mês).
  - `"Trocar" no colega esquece o serviço do outro mês`.
- [ ] **Step 2: Rodar e ver falhar** — `pnpm --filter web exec vitest run src/__testes__/permutas-outro-mes.test.tsx`.
- [ ] **Step 3: Implementar** (ative a skill frontend-design; tokens do tema, sem cor literal; alvo de toque de 44 px no celular, `max-sm:h-11`, como os botões vizinhos).
- [ ] **Step 4: Rodar e ver passar**, e também `permutas-grade`, `grade-permuta`, `grade-unidades-de-baixo`, `permutas-duas-no-dia`, `guarda-de-estilo`, `tema-escuro`, `so-consulta` e `levantamento-heranca`. Fotografe a janela no desktop claro e escuro e no celular, com dados fictícios.
- [ ] **Step 5: Commit** — `6.325: o "Outro mês" no Registrar permuta`.

### Tarefa 3: Os acertos da 6.324 (M1–M7)

**Files:**
- Modify: `apps/api/src/permutas/permutas.ts`, `apps/api/src/permutas/mural.ts`, `pacotes/dominio/src/parametros-sistema-novo.ts`, `apps/web/src/componentes/configuracoes/RegrasDasPermutas.tsx`
- Test: `apps/api/test/permutas-acertos-6-325.test.ts` (novo), `apps/web/src/__testes__/regras-das-permutas.test.tsx` (casos novos)

**O que cada acerto faz:**
- **M1 — Desfazer com acúmulo e a chave desligada depois:** o desfazer de uma permuta cujo serviço tem acúmulo, com `PERMUTA_COM_ACUMULO` desligada no dia do desfazer, é recusado com `MSG_ACUMULOS` (a frase de tirar os acúmulos), e não com a frase "Alguém mexeu num dos dois serviços". Com a chave ligada no dia, desfaz, e o acúmulo volta com o serviço.
- **M2 — Aviso repetido:** os avisos de uma permuta não se repetem. A mesma frase aparece uma vez só no registro, na conferência, nas listas do militar e no texto guardado em `permuta.aviso` (por exemplo, os dois serviços já passados no mesmo dia).
- **M3 — Mural com serviço passado:** publicar no mural um serviço que já passou é recusado, com ou sem a chave do serviço passado, com `MSG_MURAL_SERVICO_PASSADO = 'Serviço que já passou não vai ao mural.'`. A chave vale para o pedido pela lista, e a oferta do mural é para quem ainda vai tirar o serviço.
- **M4 — A permuta entre seções nas listas das seções:** `listar(unidade, mes)` traz também as permutas em que algum serviço é da unidade (pela `alocacao.unidade_id` dos itens), além das de `p.unidade_id`. A Grade da seção passa a marcar o serviço como pendente ou autorizado, como as outras. Autorizar, recusar e desfazer continuam só com o gestor da unidade da permuta (a de cima): o gestor da seção recebe 403. Confira o teto de consultas e de bytes de `trafego-efetivo-e-permutas`: a mudança é um `or exists` na mesma consulta, sem ida nova ao banco.
- **M5 — "desde" na janela:** a janela Regras das permutas escreve o "desde" igual à tabela de Regras do processo ("desde janeiro de 2027", "herdado do 2º GB", "padrão do sistema"). Copie o formato da tabela; não invente outro.
- **M6 — O rótulo de serviços diferentes:** o `PERMUTA_SERVICOS_DIFERENTES` passa a ter o rótulo "Permitir permutas entre serviços diferentes?" e a descrição "Desligado, só se troca o mesmo serviço (um Pronto por outro Pronto). Ligado, também se troca, por exemplo, um JES por um Pronto. A duração segue a regra das durações diferentes." (A chave e o padrão não mudam.)
- **M7 — Os testes que faltavam:** o desfazer com acúmulo e a chave desligada (M1), e o escalante (sem a gestão) da unidade de cima: registrar uma permuta entre seções → 403; abrir as opções com "Unidades subordinadas" → 200, só com a seção (o uso de hoje).

- [ ] **Step 1: Escrever os testes que falham**, um por acerto (M1 a M4 e M7 na API; M5 e M6 no site, em `regras-das-permutas.test.tsx`).
- [ ] **Step 2: Rodar e ver falhar.**
- [ ] **Step 3: Implementar.**
- [ ] **Step 4: Rodar e ver passar**, e também os vizinhos: `permutas`, `permutas-chaves`, `permutas-chaves-do-pedido`, `permutas-entre-secoes`, `permutas-mural`, `mural-posicao`, `minhas-permutas`, `pedido-do-militar`, `trafego-efetivo-e-permutas`, `escala/pdf/ese-antes-das-permutas`, `configuracoes`, `migracao-0055`, `textos-adm`; no site, `configuracoes`, `permutas-grade`, `grade`.
- [ ] **Step 5: Commit** — `6.325: os acertos da 6.324 (desfazer com acúmulo, avisos sem repetição, mural, lista da seção, textos)`.

### Tarefa 4: Fechamento

- [ ] Revisão do diff inteiro pelo Opus (medium), com o modelo explícito; corrija os Críticos e Importantes, cada um com teste visto falhar antes.
- [ ] `pnpm test && pnpm typecheck && pnpm build:vercel` (ou, se a suíte inteira travar na máquina, os arquivos tocados e os vizinhos, um por um, e diga isso no resumo).
- [ ] Envie a branch `fase6-325-outro-mes-e-acertos-das-permutas` e o resumo à PLANEJAMENTO: o que foi feito por tarefa, os desvios do plano, as decisões pequenas, os testes e o que ficou para decidir.
