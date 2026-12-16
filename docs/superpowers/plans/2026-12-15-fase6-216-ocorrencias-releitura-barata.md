# 6.216: Ocorrências, a releitura barata (economia de tráfego) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** As releituras de 10 s das Ocorrências (o serviço, a Tabela, o Espelho e os Incêndios) leem do banco uma linha quando nada mudou, e não o serviço inteiro. A tela continua igual e ao vivo.

**Architecture:** As rotas passam a responder um campo `marca`, que a tela devolve no pedido seguinte (`?marca=`). A API calcula a marca do dia antes de tudo, numa consulta de uma linha. Se a marca é igual à recebida, a resposta é `{ semMudanca: true, marca }`, sem ler as ocorrências, o painel nem a pessoa. No site, a `queryFn` devolve o dado que já estava no cache. A marca inclui o bloco de 5 minutos do relógio: o que muda com a hora (quem está escalado agora, o despacho pela escala, a guarnição sem ninguém) aparece em até 5 minutos. O que muda nos dados aparece na releitura seguinte, de 10 s.

**Tech Stack:** Hono + Postgres (PGlite nos testes), React + TanStack Query, zod.

**Spec:** o pedido do usuário pelo SAC, em 15/12, para a entrega urgente de economia de egress, com a proposta (a) e (c) do SAC. A (b) fica de fora: com a marca, o intervalo de 10 s custa uma linha e não precisa crescer.

Fatos de hoje:
- `apps/web/src/api/ocorrencias.ts:12`: `DE_QUANTO_EM_QUANTO = 10_000`;
- `apps/web/src/api/ocorrencias-consultas.ts`: as três consultas do dia em andamento, com `aoVivo`;
- `apps/api/src/ocorrencias/rotas.ts`, `servicoDoDia`: a `versao` é um sha1 calculado depois de ler tudo.

## Global Constraints

- **A tela não muda.** Os testes de hoje das Ocorrências passam sem mudança. A `versao` continua no `ServicoDeOcorrencias` como está.
- **A resposta fica só na memória da tela.** Nada de `ETag` com cache do navegador: a resposta traz as vítimas e não pode ir para o disco do aparelho (a mesma razão da 6.210.6). As rotas continuam sem cache do navegador.
- **A marca é um md5 agregado** (`md5(string_agg(… order by id))`) dos ids e das horas de mudança, numa consulta que devolve uma linha. Nunca só o `max(atualizado_em)`: instâncias diferentes da hospedagem podem ter relógios um pouco diferentes.
- **O bloco de 5 minutos** é a hora de Recife arredondada para baixo em múltiplos de 5 minutos. A troca de serviço às 08h e as viradas de turno caem no começo de um bloco.
- **As planilhas (`/exportar`) ficam como estão.**
- **Sem migração.**
- **Arquivos da 6.210.5 (DESENVOLVIMENTO), que está aberta:**
  - em `apps/api/src/ocorrencias/rotas.ts`, mexa só na rota `GET /ocorrencias/servico` e em `servicoDoDia`. As rotas de escrita, o `gravar` e o `responder` são da 6.210.5;
  - em `apps/web/src/api/ocorrencias.ts`, mexa só em `consultaServico`;
  - em `pacotes/contratos/src/ocorrencias.ts`, só acrescente os tipos novos no fim da seção das saídas;
  - não mexa em `TelaDeOcorrencias.tsx` nem em `useHorarios.ts`.

## Review Focus

1. **A mudança feita por outra pessoa entre duas releituras:** andamento, horário, empenho, finalização, baixa, volta, assumir o despacho ou habilitado incluído ou tirado. Tem de mudar a marca. Uma linha de cada no teste.
2. **A ocorrência de outro dia que continua na tela** (aberta, ou com guarnição fora): a mudança nela também muda a marca. A marca usa o mesmo conjunto de candidatas de `servicoDoDia`.
3. **A troca de serviço às 08h** sem nenhuma gravação: a releitura das 08h00 traz o serviço novo inteiro (o bloco mudou).
4. **A marca recebida de outro dia ou de outra pessoa:** não pode devolver `semMudanca` de um dia diferente. A marca leva o dia dentro.
5. **O cache vazio** (primeira leitura, ou a tela que abriu depois de um `semMudanca`): o site nunca manda a marca sem ter o dado guardado. Se receber `semMudanca` sem dado guardado, pede de novo sem a marca.

---

### Task 1: A marca na API

**Files:**
- Create: `apps/api/src/ocorrencias/marca.ts`
- Modify:
  - `apps/api/src/ocorrencias/rotas.ts`: a rota `GET /ocorrencias/servico` e `servicoDoDia`, que passa a devolver a `marca` também;
  - `apps/api/src/ocorrencias/consultas.ts`: as rotas JSON `/ocorrencias/tabela`, `/ocorrencias/espelho` e `/ocorrencias/incendios-florestais`, e não as `/exportar`;
  - `pacotes/contratos/src/ocorrencias.ts` e `pacotes/contratos/src/ocorrencias-consultas.ts`: o `marca: string` nas quatro respostas e o tipo `SemMudanca = { semMudanca: true; marca: string }`. O parâmetro `marca` é opcional nas consultas.
- Test: `apps/api/test/ocorrencias-marca.test.ts`, novo

**Interfaces:**
- Produces:
  - `marcaDoDia(c: Consulta, dia: string, agora: Date): Promise<string>`. Uma consulta, uma linha. Entram:
    - o md5 das ocorrências candidatas, pelo mesmo critério de `servicoDoDia` (o dia, mais as abertas e as com guarnição fora quando o dia é o de agora), com `id` e `atualizado_em`;
    - o md5 das baixas (`guarnicao_baixa`: `id`, `desde`, `voltou_em`) dos dois últimos dias, ou ainda abertas;
    - o md5 do despacho do dia (`despacho_assumido` do dia, e `despachante_habilitado` com `incluido_em` e `tirado_em`);
    - o dia e o bloco de 5 minutos.

    O resultado são esses itens passados por um sha1 curto (base64url).
  - O contrato do `?marca=`, nas quatro rotas:
    - igual à marca de agora: 200 `{ semMudanca: true, marca }`, depois só da sessão. Não lê `pessoa`, ocorrências, painel nem catálogos;
    - diferente, ou ausente: a resposta de hoje, com o campo `marca`.

- [ ] **Step 1: Escreva os testes, que falham.** Em `ocorrencias-marca.test.ts`, com `apoio-ocorrencias.ts`:
  - `sem mudança, a releitura com a marca não lê o serviço`. Com o `noPedido` do medidor, a releitura faz no máximo as consultas da sessão mais uma, e a resposta é `{ semMudanca: true }`;
  - `cada mudança muda a marca`: andamento, horário, empenho, finalizar, reabrir, baixar, voltou, assumir, habilitado incluído e tirado (Review Focus 1). Uma asserção por item: a marca de depois é diferente da de antes;
  - `a ocorrência de ontem ainda aberta muda a marca de hoje` (Review Focus 2);
  - `o bloco de 5 minutos muda a marca`: `dep.agora` em 07h59 e depois em 08h00, sem gravação (Review Focus 3);
  - `a marca de outro dia não serve`: o `?dia=` de ontem com a marca de hoje traz a resposta inteira (Review Focus 4);
  - `a Tabela, o Espelho e os Incêndios respondem semMudanca com a marca`, e a planilha ignora o parâmetro;
  - `sem a marca, tudo como antes`: os testes de hoje passam.
- [ ] **Step 2:** `pnpm --filter api exec vitest run test/ocorrencias-marca.test.ts`. Esperado: FAIL.
- [ ] **Step 3:** Implemente `marca.ts`, as rotas e os contratos.
- [ ] **Step 4:** Rode `ocorrencias-marca`, `ocorrencias-ciclo`, `ocorrencias-consultas`, `ocorrencias-painel` e `ocorrencias-acesso`. Esperado: PASS. O typecheck da api e dos contratos dá 0.
- [ ] **Step 5:** Faça o commit: `6.216: a marca do dia nas Ocorrências (a releitura sem mudança lê uma linha)`.

### Task 2: O site manda a marca

**Files:**
- Modify: `apps/web/src/api/ocorrencias.ts` (só `consultaServico`) e `apps/web/src/api/ocorrencias-consultas.ts` (as três consultas)
- Test: `apps/web/src/__testes__/ocorrencias-marca.test.tsx`, novo

**Interfaces:**
- Consumes: o `marca` e o `SemMudanca` da Task 1.

A `queryFn` lê o que já está guardado com a mesma chave (`queryClient.getQueryData(queryKey)`; o contexto da `queryFn` do TanStack v5 traz o `client`, e, se a versão instalada não trouxer, a fábrica recebe o `queryClient`). Se houver dado guardado, manda `?marca=` com a marca dele. Na resposta `semMudanca`, devolve o próprio objeto guardado, o mesmo objeto, para a tela não redesenhar. Recebeu `semMudanca` sem dado guardado: pede de novo sem a marca (Review Focus 5). O intervalo de 10 s e o `aoVivo` ficam como estão.

- [ ] **Step 1: Escreva os testes, que falham:**
  - `a segunda leitura manda a marca e mantém a tela`: o `fetch` falso responde `semMudanca` e o objeto do cache é o mesmo (`toBe`);
  - `a resposta nova troca a tela`;
  - `sem dado guardado, não manda a marca`;
  - `semMudanca sem dado guardado pede de novo sem a marca`;
  - o mesmo nas três consultas da Tabela, do Espelho e dos Incêndios.
- [ ] **Step 2:** `pnpm --filter web exec vitest run src/__testes__/ocorrencias-marca.test.tsx`. Esperado: FAIL.
- [ ] **Step 3:** Implemente.
- [ ] **Step 4:** Rode `ocorrencias-marca`, `ocorrencias-despachante`, `ocorrencias-chefe`, `ocorrencias-formularios`, `ocorrencias-consultas`, `ocorrencias-mapa` e `consultas`. Esperado: PASS. O tsc do site dá 0, e depois `pnpm build:vercel`.
- [ ] **Step 5:** Faça o commit: `6.216: o site manda a marca e mantém a tela quando nada mudou`.

### Task 3: A regra

**Files:**
- Modify: `docs/negocio/regras/ocorrencias.md`, na RN que trata do tempo real das Ocorrências (procure "10 s" ou "relê"). Se não houver, acrescente uma frase à RN-157, a da tela do despachante: "A tela relê a cada 10 s; quando nada mudou, a API responde só que nada mudou. O que muda com a hora (quem está escalado agora) aparece em até 5 minutos."
- Modify: `docs/medidor-de-trafego.md`, uma linha: as rotas das Ocorrências com `semMudanca` aparecem com poucos bytes por chamada.

- [ ] **Step 1:** Escreva e rode os guardas e as varreduras.
- [ ] **Step 2:** Faça o commit: `6.216: a regra da releitura barata`.

## Roteiro para a VALIDAÇÃO

1. Deixe a tela do despachante aberta por 1 minuto sem gravar nada. Em outro aparelho, registre um andamento: em até 10 s ele aparece na primeira tela.
2. No outro aparelho, baixe uma guarnição: em até 10 s ela aparece indisponível na primeira.
3. No dia seguinte, em Configurações › Tráfego do banco, a rota `/api/ocorrencias/servico` mostra muitas chamadas com poucos MB.
