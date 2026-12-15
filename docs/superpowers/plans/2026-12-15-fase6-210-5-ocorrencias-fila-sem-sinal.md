# 6.210.5 — Ocorrências: a fila sem sinal — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Sem sinal, o registro de ocorrências continua funcionando. Cada coisa feita fica guardada no aparelho, com a hora do toque, aparece na tela com a etiqueta "Não enviado" e segue sozinha, na ordem, quando o sinal volta. Um envio repetido nunca grava duas vezes.

**Architecture:** O envio repetido é resolvido na API. Cada gravação das ocorrências pode levar o cabeçalho `X-Chave-Do-Pedido` (um uuid). A chave é reservada na mesma transação da gravação, na tabela `pedido_da_fila` (migração 0111). A repetição de uma chave já gravada responde 200, sem gravar de novo. As criações (ocorrência, andamento, empenho) aceitam o `id` gerado no aparelho, e por isso uma ocorrência criada sem sinal já pode receber o empenho e os horários na mesma fila. No site, a fila fica no `localStorage`, separada por usuário. Um provedor montado no `_app` envia os itens um de cada vez, e uma função pura deita os itens ainda não enviados sobre a última leitura do serviço: a tela mostra o servidor mais o que falta enviar.

**Tech Stack:** Hono + Postgres (PGlite nos testes), React + TanStack Query, zod (`pacotes/contratos`), Vitest.

**Spec:** `docs/ideias/ocorrencias.md`, item 17 ("Sem sinal: fila automática, como no AppSheet") e a terceira etapa sugerida. Mockup aprovado em 15/12: `docs/telas/refatoracao/ocorrencias/index.html`, seção `#sem-sinal`, com o código em `ocorrencias.js` (`faixaSinal`, `telaChefe`, `telaDespachoCel`, `fila`) e o estilo em `ocorrencias.css` (`.oc-semsinal`, `.oc-pend`, `.oc-ok`, `.oc-fila`). O mockup é quase gabarito: os desvios precisam vir listados.

## Global Constraints

- **Fora desta entrega:** abrir o aplicativo sem sinal (service worker e aplicativo instalado). Fica para a 6.210.6, que espera uma decisão do usuário sobre guardar no aparelho a cópia das ocorrências, com o estado das vítimas (LGPD). Por isso a lista mantém o texto do mockup: "Não feche o aplicativo antes disso."
- A fila guarda só o que a pessoa fez. Nenhuma cópia do serviço vai para o `localStorage`.
- Nenhuma chave e nenhum dado pessoal real em teste: nomes fictícios.
- **Migração 0111** (`0111_pedido_da_fila.sql`), idempotente, sem prefixo de esquema e sem auditoria: é registro técnico, como a 0110.
- A próxima regra livre é a do `docs/negocio/regras/LEIAME.md` ("A próxima regra nova é a RN-…"), conferida depois de mesclar a main.
- Textos sem jargão, com as frases exatas do mockup:
  - "Sem sinal." + "N registros guardados neste aparelho. Seguem sozinhos quando o sinal voltar." (com 1: "1 registro guardado");
  - sem nada guardado: "Você pode continuar: o que registrar fica guardado neste aparelho e segue sozinho quando o sinal voltar.";
  - "Ver o que falta enviar";
  - "N para enviar";
  - "Tudo enviado";
  - "Não enviado";
  - "Esperando sinal";
  - "Guardados neste aparelho. Seguem sozinhos, na ordem, quando o sinal voltar. Não feche o aplicativo antes disso.";
  - "Cada registro leva a hora do toque, e não a hora do envio.";
  - "Tentar agora".
- **Arquivos de outras entregas abertas:**
  - a 6.212 (DESENVOLVIMENTO 2) ainda não entrou e mexe pouco em `componentes/ocorrencias/` ("Assumir o despacho", a faixa do Histórico, "Reabrir" e "Voltou ao serviço", `useTrava.ts`) e em `apps/api/src/ocorrencias/painel.ts`. Nesses arquivos, mexa só no necessário;
  - nos arquivos da 6.210.3 (`CampoDoEndereco`, `MapaDeOcorrencias`, `MarcarNoMapa`, `lib/google-maps.ts`, `lib/coordenadas.ts`), nada.

## Decisões da PLANEJAMENTO (pequenas; vão ao usuário para revisar)

1. **O que entra na fila:**
   - entram: acionar, corrigir o acionamento, andamento, finalizar, reabrir, empenhar, marcar horário, desfazer horário, baixar e voltou ao serviço;
   - ficam fora: "Assumir o despacho" e "Quem estava na guarnição" (o `PUT /empenhos/:id/militares`), porque dependem do servidor na hora. Sem sinal, os dois avisam: "Sem sinal. Tente de novo quando o sinal voltar."
2. **A ordem:** quando a fila tem itens, toda ação nova entra atrás deles, mesmo com sinal, para nada passar na frente.
3. **A recusa na chegada** (outra pessoa finalizou antes, o prazo das 08h passou, a guarnição já voltou):
   - o item recusado nunca some calado. Vai para "Não entraram" na lista, com a frase da API, e sai só quando a pessoa toca em "Tirar da lista";
   - o envio segue com os seguintes;
   - a permissão é julgada na chegada, como hoje. O que for feito sem sinal antes das 08h e chegar depois pode ser recusado. Nesse caso, quem tem nível de acesso ou a competência Ocorrências corrige.
4. **Sem sinal** é o `navigator.onLine` falso, ou o último envio que falhou por conexão (status 0, inclusive o prazo de 20 s sem resposta). Com sinal, os itens da fila seguem: logo ao voltar (o evento `online`), a cada 30 s enquanto houver itens, e no "Tentar agora".
5. **A sessão termina no meio do envio (401):** a fila para e fica guardada. Ao entrar de novo, segue. Outra pessoa que entre no mesmo aparelho nunca envia a fila de quem saiu.
6. **Desfazer ou ajustar a hora de um toque ainda não enviado** muda o próprio item da fila (tira o item ou troca o `em`). Nada sai para a API.

## Review Focus

1. **A resposta perdida:** a API gravou e a resposta não chegou (prazo de 20 s). O reenvio com a mesma chave não pode gravar o andamento duas vezes, nem voltar como recusa "Este horário já foi registrado.", nem desfazer o horário anterior.
2. **A ordem:** com dois itens na fila, uma ação feita com sinal tem de ir atrás deles. Um horário nunca pode chegar antes do empenho criado sem sinal a que pertence.
3. **A releitura de 10 s com itens pendentes:**
   - o toque guardado não pode sumir da tela;
   - depois que o servidor tiver o item, ele não pode aparecer duas vezes: o andamento repetido na linha do tempo, a ocorrência em dobro.
4. **A recusa na chegada:** fica em "Não entraram" com a frase, os itens seguintes continuam saindo, e nada se perde calado.
5. **A sessão que termina com itens guardados:** o `descartarPendencias` e o redirecionamento para `/entrar` não apagam a fila. Ao entrar de novo, a mesma pessoa envia; outra pessoa, nunca.

---

### Task 1: A API grava uma vez só (migração 0111)

**Files:**
- Create: `apps/api/banco/migracoes/0111_pedido_da_fila.sql`
- Create: `apps/api/src/ocorrencias/repeticao.ts`
- Modify: `apps/api/src/ocorrencias/rotas.ts`:
  - o middleware vai depois de `sessao`;
  - `gravar` recebe a chave;
  - a baixa e a volta devolvem o `{ id }` de dentro da gravação.
- Modify: `apps/api/src/ocorrencias/ciclo.ts`. `acionar`, `registrarAndamento` e `empenhar` usam o `d.id` quando ele vier.
- Modify: `pacotes/contratos/src/ocorrencias.ts`:
  - `id: Id.optional()` em `NovaOcorrencia`, `NovoAndamento` e `NovoEmpenho`;
  - a linha das rotas no comentário do topo ganha o cabeçalho.
- Test: `apps/api/test/ocorrencias-fila.test.ts`, que usa `apoio-ocorrencias.ts`.

**Interfaces:**
- Produces (contratos): `export const CABECALHO_DA_CHAVE = 'x-chave-do-pedido';`, e os `id` opcionais acima.
- Produces (repeticao.ts):
  - `feitoAntes(banco: Consulta, chave: string, usuarioId: string): Promise<boolean>`;
  - `reservarChave(tx: Consulta, chave: string, usuarioId: string, rota: string, agora: Date): Promise<void>`. Se outra transação já gravou a chave, lança `JaFeito`. Na mesma chamada apaga as linhas com `feito_em` de mais de 7 dias;
  - `class JaFeito extends Error`;
  - o middleware `repetirSeJaFeito(banco)`:
    - a chave fora do formato uuid responde 400 "Chave do pedido inválida.";
    - a chave já feita por esta pessoa responde 200 `{ repetido: true }`;
    - a chave de outra pessoa responde 409 "Chave do pedido já usada.".

A migração:

```sql
create table if not exists pedido_da_fila (
  chave uuid primary key,
  usuario_id uuid not null references usuario (id),
  rota text not null,
  feito_em timestamptz not null
);
create index if not exists pedido_da_fila_feito_em on pedido_da_fila (feito_em);
```

Confira o nome da tabela de usuários nas migrações. A tabela guarda só a chave, quem, a rota e a hora: nada do corpo, porque o corpo traz as vítimas.

A reserva fica dentro da transação de `gravar`: `insert … on conflict (chave) do nothing returning chave`. Duas transações com a mesma chave ao mesmo tempo esperam uma pela outra no índice. A que chega depois não acha a linha nova e lança `JaFeito`, e `responder` devolve 200 `{ repetido: true }`. A recusa (a `Falha`) desfaz a transação e a reserva junto, e o reenvio da mesma chave roda de novo.

**Rotas com a chave:** todas as de escrita do ciclo:
- `POST /ocorrencias`;
- `PATCH /ocorrencias/:id`;
- os `POST` de `/andamentos`, `/finalizar`, `/reabrir` e `/empenhos`;
- `POST /empenhos/:id/horarios`;
- `DELETE /empenhos/:id/horarios/:horario`;
- `POST /guarnicoes/:id/baixa`;
- `POST /guarnicoes/:id/voltou`.

Sem o cabeçalho, nada muda.

- [ ] **Step 1: Escreva os testes, que falham.** Em `ocorrencias-fila.test.ts`:
  - `o andamento repetido com a mesma chave grava um só`: dois `POST /ocorrencias/:id/andamentos` com a mesma chave. Resultado: o primeiro 200 com a Ocorrencia, o segundo 200 `{ repetido: true }`, e `select count(*) from ocorrencia_andamento` dá 1;
  - `o desfazer repetido não tira o horário anterior`: marca `saiu_do_quartel` e `chegou_ao_local`, depois faz o `DELETE …/chegou_ao_local` duas vezes com a mesma chave. Resultado: `saiu_do_quartel` continua gravado;
  - `o horário repetido não volta como recusa`: o mesmo `POST …/horarios` duas vezes com a mesma chave. Resultado: as duas respostas são 200;
  - `a recusa não guarda a chave`: um andamento numa ocorrência finalizada dá 409. Reaberta a ocorrência, o mesmo pedido com a mesma chave grava (200 com a Ocorrencia);
  - `a ocorrência criada com o id do aparelho`: `POST /ocorrencias` com `id` dá 201 com esse id. O empenho com `id` e o horário nesse empenho também gravam;
  - `a chave de outra pessoa é recusada` (409) e `a chave inválida é recusada` (400);
  - `as chaves de mais de 7 dias são apagadas na próxima reserva`, com `dep.agora` adiantado 8 dias;
  - `sem o cabeçalho tudo segue como antes`: os testes de `ocorrencias-ciclo.test.ts` passam sem mudança.
- [ ] **Step 2:** `pnpm --filter api exec vitest run test/ocorrencias-fila.test.ts`. Esperado: FAIL.
- [ ] **Step 3:** Escreva a migração, `repeticao.ts`, os `id` opcionais, o middleware nas rotas acima (depois da `sessao`) e a reserva em `gravar`.
- [ ] **Step 4:** Rode `ocorrencias-fila`, `ocorrencias-ciclo`, `ocorrencias-acesso` e `ocorrencias-painel`. Esperado: PASS. O typecheck da api e dos contratos dá 0.
- [ ] **Step 5:** Faça o commit: `6.210.5: a API grava uma vez só (a chave do pedido, migração 0111) e aceita o id do aparelho nas criações`.

### Task 2: A fila, pura

**Files:**
- Create: `apps/web/src/lib/fila-sem-sinal.ts`
- Test: `apps/web/src/__testes__/fila-sem-sinal.test.tsx` (o vitest do site só inclui `.tsx`)

**Interfaces:**
- Produces:

```ts
export type AcaoDaFila =
  | { tipo: 'acionar'; corpo: NovaOcorrencia & { id: string; acionadaEm: string } }
  | { tipo: 'alterar'; ocorrenciaId: string; corpo: AlteracaoDaOcorrencia }
  | { tipo: 'andamento'; ocorrenciaId: string; corpo: NovoAndamento & { id: string } }
  | { tipo: 'finalizar'; ocorrenciaId: string; corpo: FinalizacaoDaOcorrencia }
  | { tipo: 'reabrir'; ocorrenciaId: string }
  | { tipo: 'empenhar'; ocorrenciaId: string; corpo: NovoEmpenho & { id: string; empenhadaEm: string } }
  | { tipo: 'horario'; empenhoId: string; corpo: NovoHorario }
  | { tipo: 'desfazer'; empenhoId: string; horario: HorarioDaGuarnicao }
  | { tipo: 'baixar'; guarnicaoId: string; corpo: BaixaDaGuarnicao }
  | { tipo: 'voltou'; guarnicaoId: string };
export type ItemDaFila = { chave: string; feitoEm: string; acao: AcaoDaFila; recusa: string | null };
export type Pendentes = { ocorrencias: Set<string>; andamentos: Set<string>; empenhos: Set<string>; horarios: Set<string> /* `${empenhoId}:${horario}` */; guarnicoes: Set<string> };
export type ServicoNaTela = ServicoDeOcorrencias & { pendentes: Pendentes };
export function rotaDoItem(a: AcaoDaFila): { metodo: 'POST' | 'PATCH' | 'DELETE'; caminho: string; corpo?: unknown };
export function aplicarFila(servico: ServicoDeOcorrencias, itens: ItemDaFila[], catalogos: CatalogosDeOcorrencias | undefined): ServicoNaTela;
export function descricaoDoItem(item: ItemDaFila, servico: ServicoDeOcorrencias | undefined): string;
export function horaDoItem(item: ItemDaFila): string; // a hora do toque: acionadaEm, quando, encerradaEm, empenhadaEm, em; nas outras, feitoEm
export function tirarToque(itens: ItemDaFila[], empenhoId: string, horario: HorarioDaGuarnicao): ItemDaFila[] | null; // null: o toque não está na fila
export function ajustarToque(itens: ItemDaFila[], empenhoId: string, horario: HorarioDaGuarnicao, em: string): ItemDaFila[] | null;
```

`aplicarFila` deita, na ordem, só os itens sem `recusa` sobre a leitura do servidor e marca em `pendentes` o que cada um tocou. O item cujo alvo não está na leitura é pulado (fica na fila). O que a leitura já tem não se repete: a ocorrência, o andamento ou o empenho com o mesmo `id`, e o horário com a mesma hora. Para cada tipo, como o servidor faria:
- **acionar:** ocorrência nova no topo, com:
  - estado `acionada`, `diaDeServico` e `turnoDoMapa` pelo `diaDeServico`/`turnoDoMapa` do `dominio` sobre `acionadaEm`;
  - natureza, município e SB com os nomes dos catálogos;
  - `registradaPor: 'Você'`, sem empenhos e sem andamentos;
  - `pode` de quem despacha: tudo, menos reabrir e anular;
- **alterar:** os campos que vieram, com os nomes dos catálogos;
- **andamento:** a entrada no fim da linha do tempo (`registradoPor: 'Você'`), e o estado `em_andamento` se não estiver finalizada;
- **finalizar:** estado `finalizada`, com o encerramento montado do corpo (o motivo pelos catálogos);
- **reabrir:** estado `em_andamento`. O encerramento vai para `encerramentoAnterior`;
- **empenhar:** o empenho com a guarnição de `servico.guarnicoes`:
  - os `escalados` viram `militares`;
  - os tempos começam nulos;
  - `proximos` por `horariosSeguintes`;
  - `podeMarcar: true`;
  - o `desviarDe` marca o outro empenho como "desviada para…";
  - a guarnição fica empenhada;
- **horario / desfazer:** o tempo gravado ou apagado, e `proximos` de novo por `horariosSeguintes`;
- **baixar / voltou:** a `baixa` e a `situacao` da guarnição.

- [ ] **Step 1: Escreva os testes, que falham.** Use uma leitura fictícia pequena: uma ocorrência e duas guarnições, "ABT 101" e "APH 202", em Caruaru.
  - `um toque guardado aparece e a releitura que já o tem não o repete`;
  - `a ocorrência criada sem sinal recebe o empenho e o horário da mesma fila`;
  - `o andamento com o id que o servidor já devolveu não aparece duas vezes`;
  - `o item recusado não entra na tela`;
  - `o item de uma ocorrência que saiu da leitura é pulado`;
  - `finalizar move para finalizada e reabrir devolve`;
  - `tirarToque e ajustarToque mexem só no item do toque`;
  - `descricaoDoItem` dá exatamente `ABT 101: "Chegou ao local" na ocorrência Incêndio em residência, Caruaru` e `Andamento na ocorrência Incêndio em residência, Caruaru`, como no mockup;
  - `rotaDoItem` dá o método e o caminho de cada tipo.
- [ ] **Step 2:** `pnpm --filter web exec vitest run src/__testes__/fila-sem-sinal.test.tsx`. Esperado: FAIL.
- [ ] **Step 3:** Escreva `lib/fila-sem-sinal.ts`.
- [ ] **Step 4:** Rode o mesmo teste. Esperado: PASS.
- [ ] **Step 5:** Faça o commit: `6.210.5: a fila sem sinal, pura (o que falta enviar sobre a leitura do servidor)`.

### Task 3: O envio

**Files:**
- Create: `apps/web/src/api/fila-sem-sinal.tsx`:
  - o `ProvedorDaFila`, com `useFila()`;
  - o armazenamento `fila-sem-sinal:<usuarioId>` no `localStorage`, em try/catch;
  - o laço de envio.
- Modify: `apps/web/src/api/cliente.ts`. `pedir` e `pedirUma` ganham um 4º parâmetro opcional, `opcoes?: { cabecalhos?: Record<string, string>; prazoMs?: number }`. O prazo usa `AbortSignal.timeout` e, estourado, vira `ErroApi(SEM_CONEXAO, 0)`, como a falha de rede. Sem `opcoes`, o comportamento é o de hoje.
- Modify: `apps/web/src/api/ocorrencias.ts`. `useAcoes` passa por `useFila().fazer`. As ações da Decisão 1 que ficam fora recusam sem sinal com a frase.
- Modify: `apps/web/src/routes/_app.tsx`. Monta o `ProvedorDaFila` com `eu.usuario.id`, por dentro do `ProvedorDeResposta`, para o aviso.
- Modify: `apps/web/src/componentes/ocorrencias/TelaDeOcorrencias.tsx`. `useServico` devolve `aplicarFila(…)` e os `pendentes`.
- Modify: `apps/web/src/componentes/ocorrencias/useHorarios.ts`. Desfazer e ajustar um toque guardado usam `tirarToque` e `ajustarToque` (Decisão 6).
- Test: `apps/web/src/__testes__/ocorrencias-sem-sinal.test.tsx`

**Interfaces:**
- Consumes: Task 2 inteira e o `CABECALHO_DA_CHAVE` da Task 1.
- Produces:

```ts
export type EstadoDoEnvio = { semSinal: boolean; itens: ItemDaFila[]; enviando: boolean };
export function useFila(): EstadoDoEnvio & {
  /** Com a fila vazia e sinal: envia na hora com a chave e devolve a resposta. Com itens na fila, sem sinal ou com falha de conexão: guarda e devolve null. A recusa (4xx) com sinal lança, como hoje. */
  fazer<T>(acao: AcaoDaFila): Promise<T | null>;
  tentarAgora(): void;
  tirarDaLista(chave: string): void;
  trocarItens(f: (itens: ItemDaFila[]) => ItemDaFila[] | null): boolean; // false: nada mudou
};
```

O valor padrão do contexto, sem provedor, envia direto, sem fila, e os testes de hoje seguem.

**O laço:** um item de cada vez, pela ordem, com `prazoMs: 20_000` e a chave do item.
- 2xx: sai da fila e as consultas `['ocorrencias']` são relidas.
- Status 0 ou ≥ 500: para, marca `semSinal` e tenta de novo pelos gatilhos da Decisão 4.
- 401: para, sem apagar.
- Outro 4xx: grava `recusa` com a frase e segue.
- Quando a fila esvazia depois de ter tido itens, o aviso diz "Tudo enviado."

Os gatilhos, enquanto houver itens:
- `registrarPendencia('fila-sem-sinal', true)`, para o "Sair" perguntar;
- o `beforeunload`.

O `fazer` completa o corpo antes de guardar: `id` com `crypto.randomUUID()` nas criações, `acionadaEm` e `empenhadaEm` com a hora do toque quando vierem vazios. A ação feita com sinal também leva a chave: se a conexão cair no meio, ela vai para a fila com a mesma chave. Para quem chama, a resposta `null` quer dizer "guardado". O formulário fecha como numa gravação, com o aviso "Guardado neste aparelho. Segue quando o sinal voltar.".

- [ ] **Step 1: Escreva os testes, que falham.** Em `ocorrencias-sem-sinal.test.tsx`, com `fetch` falso e `navigator.onLine` trocável:
  - `sem sinal, o toque fica guardado com a hora do toque`. O item tem o `em` do clique, a tela mostra o horário e o `localStorage` tem o item;
  - `quando o sinal volta, os itens seguem na ordem e com a chave`. Os pedidos chegam na ordem de criação, com `x-chave-do-pedido`;
  - `com a fila cheia, a ação feita com sinal vai atrás`;
  - `a resposta perdida volta para a fila com a mesma chave` (o prazo estourado);
  - `a recusa vai para Não entraram e os seguintes continuam`;
  - `o 401 para o envio e não apaga a fila`: depois do redirecionamento, a fila de `fila-sem-sinal:<id>` continua lá;
  - `outra pessoa no mesmo aparelho não envia a fila de quem saiu`;
  - `desfazer um toque guardado tira o item sem chamar a API`;
  - `Assumir o despacho sem sinal avisa`, com "Sem sinal. Tente de novo quando o sinal voltar.".
- [ ] **Step 2:** `pnpm --filter web exec vitest run src/__testes__/ocorrencias-sem-sinal.test.tsx`. Esperado: FAIL.
- [ ] **Step 3:** Escreva o provedor, a opção nova de `pedir`, o `useAcoes`, o `_app` e o `useServico`, e as mudanças do `useHorarios`.
- [ ] **Step 4:** Rode `ocorrencias-sem-sinal`, `ocorrencias-despachante`, `ocorrencias-chefe`, `ocorrencias-formularios`, `acabamento-sessao` e `consultas`. Esperado: PASS. O tsc do site dá 0.
- [ ] **Step 5:** Faça o commit: `6.210.5: o envio da fila (na ordem, com a chave, sem perder nada na recusa nem na sessão que termina)`.

### Task 4: As telas, pelo mockup

**Files:**
- Create: `apps/web/src/componentes/ocorrencias/SemSinal.tsx`, com:
  - `FaixaSemSinal`;
  - `SeloNaoEnviado`;
  - `EstadoDoEnvioNoTopo`, a pílula "N para enviar" ou "Tudo enviado" do celular;
  - `ListaDoQueFaltaEnviar`.
- Modify:
  - `TelaDeOcorrencias.tsx`: a faixa no alto, no lugar do `AvisoDeVelho` quando estiver sem sinal;
  - `TelaDasGuarnicoes.tsx`: a faixa;
  - `CelularDoChefe.tsx`: a pílula no topo;
  - o cartão em `ColunasPorEstado.tsx` e `DetalheDaOcorrencia.tsx`: o selo, quando a ocorrência ou algo dela está em `pendentes`;
  - `LinhaDoTempo.tsx`: o selo na entrada do andamento pendente;
  - `TrilhoDosHorarios.tsx` e `GuarnicoesDoDia.tsx`: o selo no horário e na guarnição pendentes;
  - o CSS: `apps/web/src/estilo.css`, com os tokens do tema, e as classes do mockup adaptadas.
- Test: `ocorrencias-sem-sinal.test.tsx` (a mesma da Task 3) e `guarda-de-estilo`.

**Interfaces:**
- Consumes: `useFila()` e `ServicoNaTela.pendentes`.

Como no mockup:
- **A faixa:**
  - escura, no alto, com o ícone de sem sinal, `role="status"`, e o texto das Global Constraints;
  - com itens, o botão "Ver o que falta enviar";
  - com sinal e itens ainda saindo, "Enviando N registros…". Este texto é desvio: o mockup não tem esse estado;
- **A lista**, numa janela (`Janela.tsx`):
  - o título "N para enviar" e o parágrafo do mockup;
  - cada item com `horaDoItem` em "18h46", a `descricaoDoItem` e "Esperando sinal";
  - o rodapé "Cada registro leva a hora do toque, e não a hora do envio." com "Tentar agora", desligado sem sinal;
  - a seção "Não entraram", desvio necessário para a Decisão 3: cada recusado com a frase da API e o botão "Tirar da lista";
- **O selo** "Não enviado", pequeno, com ícone e texto, para não depender só da cor.

- [ ] **Step 1: Escreva os testes, que falham:**
  - `a faixa diz quantos estão guardados` ("2 registros guardados neste aparelho…");
  - `o cartão, o detalhe e a linha do tempo mostram Não enviado`;
  - `a lista mostra a hora do toque e Tentar agora`;
  - `a recusa aparece em Não entraram e Tirar da lista a remove`;
  - `o celular do chefe mostra 2 para enviar e depois Tudo enviado`;
  - `sem sinal, a faixa substitui o aviso de tela velha`.
- [ ] **Step 2:** Rode. Esperado: FAIL.
- [ ] **Step 3:** Implemente com a skill frontend-design, fiel ao mockup.
- [ ] **Step 4:** Rode `ocorrencias-sem-sinal`, `ocorrencias-despachante`, `ocorrencias-chefe`, `ocorrencias-consultas`, `guarda-de-estilo`, `guarda-de-unidades` e `estilo`. Esperado: PASS. Depois o tsc do site e `pnpm build:vercel`.
- [ ] **Step 5:** Faça o commit: `6.210.5: a faixa, o selo Não enviado e a lista do que falta enviar`.

### Task 5: A regra e o fecho

**Files:**
- Modify: `docs/negocio/regras/ocorrencias.md`, com a regra nova "Sem sinal" (o próximo número livre). O texto cobre:
  - o que entra na fila e o que fica fora;
  - a ordem;
  - a hora do toque;
  - a recusa em "Não entraram";
  - a sessão que termina;
  - a fila por pessoa;
  - "Não feche o aplicativo" até a 6.210.6;
  - a coluna "Confirmada (15/12/2026)", pela modelagem aprovada.

  Atualize também a linha "A próxima regra nova é a RN-…" do LEIAME.
- Modify: `docs/der/`. Regenere com `node docs/ferramentas/der/gerar-der.mjs`, como as outras migrações.

- [ ] **Step 1:** Escreva a regra e regenere o DER.
- [ ] **Step 2:** Rode os guardas e as varreduras do repositório: os testes de guarda de web e api e a busca de dado pessoal no diff.
- [ ] **Step 3:** Faça o commit: `6.210.5: a regra Sem sinal e o DER com a 0111`.

## Roteiro para a VALIDAÇÃO (depois do merge)

1. No celular, como chefe de uma guarnição empenhada, ligue o modo avião:
   - a faixa "Sem sinal." aparece;
   - marque "Saiu do quartel" e "Chegou ao local": os dois mostram "Não enviado", e a pílula diz "2 para enviar";
   - em "Ver o que falta enviar", os dois aparecem com a hora do toque.
2. Desligue o modo avião: em segundos, "Tudo enviado". Ao recarregar a tela, os horários são os do toque, e não os do envio.
3. Como despachante, sem sinal:
   - crie uma ocorrência, empenhe uma guarnição e registre um andamento;
   - volte o sinal: tudo entra, na ordem, sem nada em dobro.
4. Sem sinal, finalize uma ocorrência. Em outro aparelho, com sinal, reabra e finalize de novo com outro motivo. Volte o sinal no primeiro: a finalização dele aparece em "Não entraram", com a frase, ou entra por cima. Confira qual e diga se é o que você espera.
5. Sem sinal, toque em "Assumir o despacho": aparece o aviso "Sem sinal. Tente de novo quando o sinal voltar.".
