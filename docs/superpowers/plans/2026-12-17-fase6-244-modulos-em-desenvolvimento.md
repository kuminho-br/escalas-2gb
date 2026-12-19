# 6.244 — Módulos publicados ou em desenvolvimento (item 218 da VALIDAÇÃO)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task (telas: ative também frontend-design:frontend-design). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** cada módulo fica publicado ou em desenvolvimento. O publicado aparece para todos. O em desenvolvimento aparece só para os administradores e as matrículas liberadas, e lá dentro usa os dados de teste (o espelho do Laboratório).

**Architecture:** três entregas, nesta ordem e sem paralelo entre elas. Cada uma pode ir ao ar sozinha.
- **6.244.1, o cadastro, inerte** (migração **0114**):
  - as tabelas `modulo_situacao` e `modulo_liberado`;
  - a tela de Configurações › Módulos;
  - o `eu` dizendo o que a pessoa vê.

  Nada muda para o usuário além da tela nova.
- **6.244.2, liga:** sem migração.
  - O site esconde o módulo em desenvolvimento de quem não está liberado.
  - A API do real recusa as rotas dele.
  - O Laboratório deixa de depender de `LABORATORIO_ABERTO`.
  - O modo de teste fica preso às rotas do módulo, com a faixa.
  - As Instruções e o Quiz voltam a ser montados sobre o espelho.
- **6.244.3, reorganiza:** sem migração.
  - O Quiz entra no menu das Instruções e a carta solta sai (ponto 5).
  - Os Retornos entram no Laboratório e a carta solta sai (ponto 6).

**Tech Stack:** Hono + Postgres (PGlite nos testes), zod em `pacotes/contratos`, React + TanStack Router/Query, Vitest.

**Spec:** item 218 do pool da VALIDAÇÃO, decidido pelo usuário em 17/12, com os pontos 1 a 10, transcritos abaixo.

## O que o usuário decidiu (item 218, 17/12)

1. Cada módulo é publicado ou em desenvolvimento. O publicado aparece normalmente; o em desenvolvimento só para os administradores e as matrículas que eles liberarem.
2. Em desenvolvimento não é dentro do Laboratório: o módulo aparece na tela inicial de quem foi liberado, mas lá dentro só usa os dados de teste (o espelho).
3. Ao abrir um módulo em desenvolvimento, a pessoa escolhe um perfil de teste, como no Laboratório; o sistema lembra a última escolha; uma faixa no alto diz "Em desenvolvimento: dados de teste" e deixa trocar de perfil; ao sair do módulo, volta à conta de verdade.
4. Em desenvolvimento hoje: Instruções (com o Quiz) e Ocorrências. O Laboratório fica sempre em desenvolvimento.
5. O Quiz entra no módulo Instruções: a carta "Quiz da instrução" sai da tela inicial; Salas, Acervo e Deficiências viram itens do menu das Instruções; os endereços de hoje continuam abrindo as mesmas telas. (O item 222 junta os dois acervos num "Acervo" só.)
6. Os Retornos do Laboratório viram item de dentro do Laboratório, só para os administradores; a carta solta sai.
7. O administrador marca cada módulo como publicado ou em desenvolvimento em Configurações, sem publicar o sistema.
8. A liberação por matrícula é módulo a módulo; o Laboratório entra na lista como mais um módulo.
9. O Laboratório reabre só para os administradores e os liberados; para os outros, nenhuma consulta a ele nem aos módulos em desenvolvimento.
10. O que já está gravado de verdade nas Instruções, no Quiz e nas Ocorrências fica guardado, sem aparecer; publicado, o módulo volta aos dados de verdade.

## Decisões da PLANEJAMENTO (17/12)

- **O id do módulo** é o `IdModulo` do site (`apps/web/src/lib/modulos.ts`) mais `'laboratorio'`. A lista fica em `pacotes/contratos/src/modulos.ts`, `ID_DOS_MODULOS`. O `'quiz'` não tem situação própria: segue a de `'instrucoes'` (ponto 4, "Instruções (com o Quiz)"). `'configuracoes'` fica fora da lista: é sempre publicado.
- **Sem linha na tabela, vale o padrão do código** (`SITUACAO_PADRAO`): `instrucoes`, `ocorrencias` e `laboratorio` em desenvolvimento; o resto publicado. O Laboratório não pode ser publicado (ponto 4): a API recusa.
- **A lembrança do perfil é a linha que já existe em `laboratorio_sessao`** (uma por conta). Sair do módulo não apaga a linha. Ela só muda quando a pessoa escolhe outro perfil. O mesmo perfil vale no Laboratório e em todos os módulos em desenvolvimento.
- **Quem passa pelo guarda de `/api/lab`:** o administrador, ou a conta liberada em pelo menos um módulo em desenvolvimento. **Provisória:** o liberado só nas Instruções alcança também outras rotas do espelho, mas só vê dados de teste.
- **O modo preso ao módulo (o desenho é possível e reaproveita o que existe):**
  - Hoje o modo do Laboratório vive na aba (`sessionStorage`, `laboratorio/modo.ts`), e o `api/cliente.ts` manda o pedido para `/api/lab/…` com o cabeçalho.
  - Entra uma segunda chave na aba, `laboratorio:modulo`: em que módulo em desenvolvimento a aba está.
  - Com ela ligada, o cliente usa o espelho como no Laboratório.
  - Ao navegar para fora das rotas do módulo, o site sai do modo (`trocarDeMundo(false)`) e volta à conta real.
  - O Laboratório inteiro continua como hoje, valendo para o site todo, e é aberto pela carta dele.
- **As rotas do módulo no site:** `instrucoes` = `/instrucoes` e `/quiz`; `ocorrencias` = `/ocorrencias`.

## Global Constraints

- Migração só na 6.244.1: `apps/api/banco/migracoes/0114_situacao_dos_modulos.sql` (a última hoje é a 0113). Não redefina `registrar_auditoria`; só crie os gatilhos `auditoria_registro` nas duas tabelas, como a 0086 faz. A migração roda também no espelho: as tabelas nascem lá, sem uso.
- Textos exatos:
  - faixa: `Em desenvolvimento: dados de teste`, com os botões `Trocar de perfil` e `Voltar ao sistema`;
  - recusa do real (404): `Este módulo está em desenvolvimento.`;
  - recusa de publicar o Laboratório (400): `O Laboratório fica sempre em desenvolvimento.`;
  - Configurações: o título `Módulos`, a coluna `Situação` com as opções `Publicado` e `Em desenvolvimento`, e o bloco `Quem testa` (matrícula, com `Liberar` e `Tirar`).
- Ponto 9 é teste: quem não é administrador nem liberado não faz **nenhum** pedido a `/api/lab` nem às rotas de um módulo em desenvolvimento (Instruções, Quiz, Ocorrências), nem pela tela inicial nem pelas Missões.
- Ponto 10: nada se apaga. O real das Instruções, do Quiz e das Ocorrências fica no banco e volta a aparecer quando o módulo é publicado.
- Nomes fictícios nos testes; o militar de teste tem a marca `de_teste`.

## Review Focus

- **A fila sem sinal das Ocorrências** (`lib/fila-sem-sinal.ts`, 6.210.5): um item feito no modo de teste nunca pode ser reenviado ao real depois que a aba volta à conta de verdade, nem o contrário. A fila guarda o mundo do item (`'real' | 'espelho'`) e só envia no mesmo mundo.
- **A Missão automática da instrução** (`apps/api/src/missoes/automaticas.ts:29`): com as Instruções em desenvolvimento, a Missão "ler a instrução" não aparece para ninguém no real, e a consulta das instruções nem é feita.
- **Liberado que perde a liberação com o módulo aberto:** no pedido seguinte, o guarda de `/api/lab` recusa. O site sai do modo e leva a pessoa à tela inicial, sem tela quebrada.
- **Link direto para `/quiz/acervo`** de quem não está liberado: cai na tela inicial, sem pedido nenhum à API do módulo.
- **O administrador publica um módulo:** na volta à tela inicial, o módulo abre no real para todos, com o que já estava gravado. O `eu` muda e as consultas da aba são limpas.

---

## 6.244.1 — O cadastro (inerte)

### Task 1: As tabelas, o contrato e a leitura

**Files:**
- Create: `apps/api/banco/migracoes/0114_situacao_dos_modulos.sql`
- Create: `pacotes/contratos/src/modulos.ts` (e a exportação em `index.ts`)
- Create: `apps/api/src/modulos/situacao.ts`
- Test: `apps/api/test/situacao-dos-modulos.test.ts`

**Interfaces:**
- SQL:
  - `modulo_situacao (modulo text primary key, situacao text not null check (situacao in ('publicado','em_desenvolvimento')), mudado_por uuid references usuario(id), mudado_em timestamptz not null default now())`;
  - `modulo_liberado (modulo text not null, militar_id uuid not null references militar(id), liberado_por uuid references usuario(id), liberado_em timestamptz not null default now(), primary key (modulo, militar_id))`;
  - o `check` de `modulo` nas duas é a lista `ID_DOS_MODULOS`.
- Contratos:
  - `ID_DOS_MODULOS = ['escalas','peculio','visualizacao','meu-voluntariado','minha-ficha','estrutura','instrucoes','ocorrencias','laboratorio'] as const`;
  - `type IdDoModuloComSituacao`;
  - `SituacaoDoModulo = z.enum(['publicado','em_desenvolvimento'])`;
  - `SITUACAO_PADRAO: Record<IdDoModuloComSituacao, SituacaoDoModulo>`;
  - `MudarSituacao = z.object({ situacao: SituacaoDoModulo }).strict()`;
  - `LiberarMatricula = z.object({ matricula: z.string().trim().min(1) }).strict()`;
  - `type ModuloNaConfiguracao = { modulo; situacao; liberados: { militarId; posto; nomeGuerra; matricula }[] }`;
  - `type ModulosDoEu = { emDesenvolvimento: IdDoModuloComSituacao[]; liberado: IdDoModuloComSituacao[] }`.
- API (`modulos/situacao.ts`):
  - `situacoesDosModulos(c): Promise<Record<IdDoModuloComSituacao, SituacaoDoModulo>>`, uma consulta, com o padrão onde não há linha;
  - `modulosDoEu(c, usuarioId, hoje): Promise<ModulosDoEu>`. O `liberado` traz todos os em desenvolvimento quando a conta é de administrador, e senão os que têm linha para o militar da conta. São no máximo duas consultas.

- [ ] **Step 1: os testes que falham.**
  - `sem linha, vale o padrão`;
  - `a linha vence o padrão`;
  - `o administrador vê todos os em desenvolvimento`;
  - `o liberado vê só o módulo dele`;
  - `o militar comum: liberado vazio`;
  - `auditoria grava as duas tabelas`;
  - `a migração passa no espelho`: as tabelas existem em `laboratorio`.
- [ ] **Step 2: rodar e ver falhar.**
- [ ] **Step 3: implementar.**
- [ ] **Step 4: rodar e ver passar.**
- [ ] **Step 5: commit:** `6.244.1: a situação dos módulos e os liberados (0114)`.

### Task 2: As rotas de Configurações e o `eu`

**Files:**
- Create: `apps/api/src/modulos/rotas.ts`, montada só no real em `rotas-do-sistema.ts` (`if (opcoes.noReal)`)
- Modify: `apps/api/src/rotas/eu.ts` (o `eu` ganha `modulos: ModulosDoEu`) e `apps/web/src/api/eu.ts` (`EuDaApi.modulos?: ModulosDoEu`, opcional como os outros campos novos)
- Test: `apps/api/test/situacao-dos-modulos.test.ts`

**Interfaces:**
- `GET /api/modulos`: a lista de `ModuloNaConfiguracao`.
- `PUT /api/modulos/:modulo/situacao`: corpo `MudarSituacao`, resposta 204.
- `POST /api/modulos/:modulo/liberados`: corpo `LiberarMatricula`. Respostas: 201; 404 `Militar não encontrado.`; 409 `Esta matrícula já está liberada.`
- `DELETE /api/modulos/:modulo/liberados/:militarId`: 204.
- Todas as quatro só para o administrador da conta real (`exigirAdministradorRaiz`). As gravações vão com `comUsuario`.

- [ ] **Step 1: os testes que falham.**
  - `só o administrador`: 403 para o gestor;
  - `publicar o Laboratório: 400 com a frase`;
  - `liberar uma matrícula que não existe: 404`; `liberar duas vezes: 409`; `tirar: 204`;
  - `o eu traz modulos`: o administrador, o liberado e o comum, cada um com o seu;
  - `o eu do espelho` (`/api/lab/eu`): `modulos` vazio, sem erro.
- [ ] **Step 2: rodar e ver falhar.**
- [ ] **Step 3: implementar.**
- [ ] **Step 4: rodar e ver passar.**
- [ ] **Step 5: commit:** `6.244.1: as rotas dos módulos em Configurações e o eu com os módulos`.

### Task 3: A tela de Configurações › Módulos

**Files:**
- Create: `apps/web/src/componentes/configuracoes/SituacaoDosModulos.tsx` (junto de `ModulosEmEvidencia.tsx`, só para o administrador)
- Modify: `apps/web/src/routes/_app/configuracoes.tsx`, `apps/web/src/api/modulos.ts` (novo)
- Test: `apps/web/src/__testes__/situacao-dos-modulos.test.tsx`

- [ ] **Step 1: os testes que falham.**
  - a lista com o nome de cada módulo (o `nome` de `MODULOS`; "Laboratório" para o laboratório), o seletor `Situação` e o bloco `Quem testa`;
  - liberar e tirar uma matrícula;
  - o seletor do Laboratório só tem `Em desenvolvimento`;
  - o gestor não vê o bloco.
- [ ] **Step 2: rodar e ver falhar.**
- [ ] **Step 3: implementar.**
- [ ] **Step 4: rodar e ver passar.** Depois `pnpm test && pnpm typecheck && pnpm build:vercel` → verde.
- [ ] **Step 5:** em `docs/decisoes.md`, a linha `17/12/2026 | Cada módulo é publicado ou em desenvolvimento; o em desenvolvimento só aparece para administradores e matrículas liberadas, com os dados de teste; muda a decisão de 15/12 (6.213) de fechar o Laboratório, que reabre como módulo sempre em desenvolvimento (item 218) | modulos/situacao.ts, migração 0114`.
- [ ] **Step 6: commit:** `6.244.1: Configurações › Módulos (situação e quem testa); a decisão`.

## 6.244.2 — Liga

### Task 4: O real recusa e o espelho aceita

**Files:**
- Create: `apps/api/src/modulos/guarda.ts`
- Modify: `apps/api/src/rotas-do-sistema.ts`: no real, o guarda antes de `rotasInstrucoes`, `rotasQuiz` e `rotasOcorrencias`. No espelho, `rotasInstrucoes` e `rotasQuiz` voltam a ser montadas: tire o `if (opcoes.noReal)` das duas.
- Modify: `apps/api/src/laboratorio/rotas-lab.ts`, `laboratorio/rotas.ts` e `laboratorio/aberto.ts`: `laboratorioAberto()` dá lugar a `podeUsarOEspelho(c, usuarioId)`, que é administrador ou liberado em algum módulo em desenvolvimento. `LABORATORIO_ABERTO` e `LABORATORIO_FECHADO` saem de `contratos`.
- Modify: `apps/api/src/missoes/automaticas.ts`: com `instrucoes` em desenvolvimento, sem consulta das instruções e sem a Missão.
- Test: `apps/api/test/modulos-em-desenvolvimento.test.ts`. Os testes do Laboratório fechado (`grep -rln "LABORATORIO_FECHADO\|definirLaboratorioAberto" apps/api/test`) passam a montar o caso pelo liberado e pelo comum.

**Interfaces:**
- `guardaDoModulo(banco, modulo: IdDoModuloComSituacao): MiddlewareHandler`: com o módulo em desenvolvimento, 404 com `Este módulo está em desenvolvimento.`. Uma consulta, a de `situacoesDosModulos`; ela pode ficar guardada no processo por 30 s, com `limparCacheDasSituacoes()` chamado pelo `PUT` da situação.

- [ ] **Step 1: os testes que falham.**
  - real com as Instruções em desenvolvimento: `GET /api/instrucoes…` e `/api/quiz…` dão 404 com a frase, também para o administrador. Publicadas: 200, com o que estava gravado (ponto 10).
  - real com as Ocorrências em desenvolvimento: 404; publicadas: 200.
  - `/api/lab/instrucoes…` com o liberado: 200, sobre o espelho.
  - `/api/lab/*` para o comum: 404 `Este módulo está em desenvolvimento.`, e o espelho não é consultado (o medidor `noPedido` conta zero consultas ao `laboratorio`).
  - as Missões do comum, com as Instruções em desenvolvimento: sem a de instrução.
- [ ] **Step 2: rodar e ver falhar.**
- [ ] **Step 3: implementar.**
- [ ] **Step 4: rodar e ver passar.**
- [ ] **Step 5: commit:** `6.244.2: o real recusa o módulo em desenvolvimento; o espelho atende o liberado; o Laboratório sem a constante`.

### Task 5: O site: quem vê, o modo preso ao módulo e a faixa

**Files:**
- Modify: `apps/web/src/lib/modulos.ts`. O `ve` de cada módulo com situação passa por `vePelaSituacao(eu, id)`: publicado, ou `eu.modulos.liberado` com o id. O `'quiz'` usa o de `'instrucoes'`. Sai o `!emLaboratorio()` das Instruções e do Quiz.
- Modify: `apps/web/src/lib/cartas-da-inicial.ts` (a carta do Laboratório passa por `vePelaSituacao(eu, 'laboratorio')`) e `laboratorio/modo.ts` (`laboratorioAberto` sai; entram `moduloEmTeste(): IdDoModuloComSituacao | null`, `entrarNoModulo(id, contaReal)` e `sairDoModulo()`)
- Create: `apps/web/src/laboratorio/useModoDoModulo.ts`, usado no `_app.tsx`
- Modify: `apps/web/src/laboratorio/Faixa.tsx` (o texto do modo do módulo) e `lib/fila-sem-sinal.ts` (o mundo do item)
- Test: `apps/web/src/__testes__/modulo-em-desenvolvimento.test.tsx` e os testes do Laboratório fechado (`grep -rln "definirLaboratorioAberto" apps/web/src/__testes__`)

**Interfaces:**
- `moduloDaRota(pathname: string): IdDoModuloComSituacao | null`: `/instrucoes*` e `/quiz*` dão `instrucoes`; `/ocorrencias*` dá `ocorrencias`; o resto, `null`.
- `useModoDoModulo()`. A cada troca de rota:
  - (a) Entrou na rota de um módulo em desenvolvimento, liberado e fora do modo: pergunta `GET /api/laboratorio/eu`. Com perfil, chama `entrarNoModulo` e `trocarDeMundo(true)`. Sem perfil, mostra o `EscolherPerfil` no lugar da tela, e a escolha grava pelo `PUT /api/laboratorio/perfil` que já existe.
  - (b) No modo do módulo e saiu para uma rota de fora: `trocarDeMundo(false)`, sem `DELETE /laboratorio/perfil` (a lembrança fica).
  - (c) Não liberado na rota do módulo: leva à tela inicial, sem pedido à API do módulo.
- `ItemDaFila` ganha `mundo: 'real' | 'espelho'`. O item antigo sem o campo vale como `'real'`. O envio só manda os itens do mundo da aba.

- [ ] **Step 1: os testes que falham.**
  - o comum não vê a carta das Instruções, do Quiz, das Ocorrências nem do Laboratório, e não faz pedido a `/api/lab` nem a `/api/instrucoes`, `/api/quiz` e `/api/ocorrencias` (o mock conta zero);
  - o liberado vê a carta. Ao abrir, sem perfil escolhe um; com perfil, entra direto. A faixa diz `Em desenvolvimento: dados de teste`, e os pedidos vão a `/api/lab/…`. Clicar em `Voltar ao sistema` ou ir à tela inicial volta ao real, e os pedidos voltam a `/api/…`;
  - `Trocar de perfil` abre o `EscolherPerfil`;
  - o link direto do comum para `/quiz/acervo` cai na inicial;
  - a fila: o item do espelho não é enviado no real, e o do real não é enviado no espelho.
- [ ] **Step 2: rodar e ver falhar.**
- [ ] **Step 3: implementar.**
- [ ] **Step 4: rodar e ver passar.** Depois `pnpm test && pnpm typecheck && pnpm build:vercel` → verde.
- [ ] **Step 5:** no glossário (`docs/negocio/glossario.md`), a situação de Instrução, Material da instrução, Aplicação, Quiz e Baralho passa de `Em uso, no Laboratório` para `Em desenvolvimento (só os liberados, com dados de teste)`. Entra o verbete `Módulo em desenvolvimento`, com o texto do ponto 1 e do ponto 2.
- [ ] **Step 6: commit:** `6.244.2: o módulo em desenvolvimento só para os liberados, com os dados de teste e a faixa; a fila sem sinal guarda o mundo`.

## 6.244.3 — Reorganiza

### Task 6: O Quiz dentro das Instruções e os Retornos dentro do Laboratório

**Files:**
- Modify: `apps/web/src/lib/modulos.ts`. O módulo `'quiz'` sai de `MODULOS`. Os itens `Salas` (`/quiz`), `Acervo` (`/quiz/acervo`) e `Deficiências` (`/quiz/deficiencias`) entram no trilho das Instruções, num bloco depois dos de hoje, com os mesmos `ve`. Os endereços de hoje continuam.
- Modify: `apps/web/src/lib/cartas-da-inicial.ts`, `lib/busca-da-inicial.ts` e `componentes/inicio/TelaInicial.tsx`: saem a carta `retornos` e a carta do Quiz. Os acessos guardados da carta do Quiz contam para a das Instruções.
- Modify: o trilho do Laboratório ganha `Retornos` (`/laboratorio/retornos`), só para o administrador.
- Test: os testes da tela inicial e dos trilhos

- [ ] **Step 1: os testes que falham.**
  - a inicial sem `Quiz da instrução` e sem `Retornos do Laboratório`;
  - o trilho das Instruções com `Salas`, `Acervo` e `Deficiências`;
  - `/quiz/acervo` abre a mesma tela, dentro do módulo Instruções (a faixa do modo vale nela);
  - `Retornos` no trilho do Laboratório, só para o administrador;
  - a busca da inicial acha "Quiz" e leva a `/quiz`.
- [ ] **Step 2: rodar e ver falhar.**
- [ ] **Step 3: implementar.**
- [ ] **Step 4: rodar e ver passar.** Depois `pnpm test && pnpm typecheck && pnpm build:vercel` → verde.
- [ ] **Step 5: commit:** `6.244.3: o Quiz no menu das Instruções; os Retornos dentro do Laboratório`.
