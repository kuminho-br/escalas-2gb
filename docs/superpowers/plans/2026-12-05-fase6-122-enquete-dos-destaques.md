# 6.122: Enquete dos destaques do 2º GB — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. As tarefas de tela (6 a 9) ativam também a skill `frontend-design:frontend-design`: o mockup é guia, e o plano pede que ele seja seguido **na íntegra** (pedido do usuário, 05/12/2026).

**Goal:** a votação dos destaques do 2º GB no sistema real: o militar do QBMG vota pelo celular num ritual de duas missões, o cartão da tela inicial pega fogo até ele votar, os oficiais acompanham ao vivo e veem o que mudou desde a última visita, e o administrador cadastra a enquete.

**Architecture:** uma migração com quatro tabelas (`enquete`, `enquete_categoria`, `enquete_voto`, `enquete_visto`); quem vota, quem pode ser votado, quem acompanha e a situação da conta são consultas sobre `rastreio` e `usuario`, sem tabela. A API fica em `apps/api/src/enquete/`, montada **só no real** (como as contas). O site ganha a carta da enquete no mosaico da tela inicial v4, a tela de votar (`/destaques`), o acompanhamento (`/destaques/acompanhamento`) e o cadastro (`/destaques/enquetes`), portando o CSS e o movimento do mockup.

**Tech Stack:** Postgres (PGlite nos testes), Hono, zod (`pacotes/contratos`), React + TanStack Router/Query, Tailwind + `estilo.css`, Vitest + Testing Library.

**Spec:**
- Regras e modelo: `docs/ideias/enquete-destaques.md` (CONCEPÇÃO, 13 decisões do usuário de 05/12/2026).
- Experiência (aprovada): `docs/superpowers/specs/2026-12-05-enquete-destaques-design.md` (DESIGN, 12 decisões).
- Mockup: `docs/telas/refatoracao/enquete/index.html`, `enquete.js` (as funções `votar`, `fogo`, `porCartao`, `votou`, `oficiais`) e `enquete.css`; base visual em `docs/telas/refatoracao/inicio-v4/` (o bloco `.ti` do `inicio-v4.css`).
- Imagens: `docs/telas/refatoracao/img/enquete-{operacional,administrativo}-{m,f}.jpg` (768×1152, pessoas fictícias; o usuário autorizou que entrem no sistema real).

## Global Constraints

- No sistema **real**: as rotas montam em `/api` só quando `opcoes.comContas` (como `rotasAcesso`); no Laboratório, `/api/lab/enquetes/*` não existe e a carta não aparece.
- Votam só os militares do quadro **QBMG** com período do rastreio de **hoje** numa unidade da árvore da enquete (a própria unidade e as de baixo). Lotação **de hoje** para votantes, candidatos e oficiais (proposta da CONCEPÇÃO, aceita).
- Candidatos: QBMG lotados hoje na árvore da enquete, com a **jornada** do rastreio de hoje igual à da categoria (`pronto` = destaque operacional, `adm` = destaque administrativo). A pessoa nunca aparece na própria lista.
- Um voto por votante e categoria; não muda e não se apaga (regra no banco). O votante nunca é o votado (regra no banco).
- Acompanham: os militares dos quadros **QOC** e **QOA** lotados hoje na árvore da enquete. O QBMG vê só o próprio voto e a participação ("N de M"), nunca ranking, apuração ou nomes de votantes.
- O voto é obrigatório **sem bloquear**: nada no sistema fica travado por falta de voto.
- Textos exatos: "Destaques do 2º GB", "Escolha os destaques do 2º GB", "Um militar do Pronto e um do Adm. Você vota uma vez só.", "Começar a votação", "Faltam N votos, e um deles é o seu.", "Missão 1 de 2" / "Missão 2 de 2", "Destaque operacional" / "Destaque administrativo", "Quem mais se destacou no serviço do Pronto." / "Quem mais se destacou no trabalho do Adm.", "Buscar pelo nome de guerra", "Trocar", "Confirmar o voto", "Depois de confirmar, o voto não muda.", "Você ajudou a escolher os destaques do 2º GB", "Você é um dos N militares do 2º GB que já votaram", "Voto registrado em dd/mm/aaaa, às hhhmm", "Você escolheu os destaques do 2º GB", "Voto obrigatório", "Escolha os seus. Faltam N votos.", "Voto registrado. N de M votaram.", "Acompanhe a votação: N de M votaram.", "Ninguém para escolher nesta categoria.", "A votação terminou em dd/mm.", "O voto não foi gravado. Tente de novo.", "Ainda não votaram", "Sem conta", "Conta não ativada", "Copiar a lista", "Votos", "Desde a sua última visita: +N votos", "Ver todos" / "Ver só os 10 primeiros", "Apuração parcial".
- Tempos do mockup (copiar, não reinventar): carimbo `enq-bate` 0,42 s `cubic-bezier(.5,0,.9,.4)`; tremor `enq-treme` 0,3 s com atraso de 0,28 s e clarão `enq-clarao` 0,5 s com atraso de 0,28 s; passagem de lado 1050 ms depois do carimbo; faixa `enq-corre` 0,95 s `ease-in`; brasão `enq-medalha` 0,9 s a partir de 0,7 s `cubic-bezier(.3,1.5,.5,1)`; `.enq-final` sobe 0,55 s a partir de 1,3 s, `.reg` 0,4 s a partir de 2,5 s; o voto da pessoa entra na barra 1900 ms depois de confirmar; troca de posição dos oficiais 1100 ms na volta e 600 ms ao vivo, `cubic-bezier(.2,.8,.2,1)`; barras `transition: width .9s cubic-bezier(.2,.8,.2,1)`; brilho dos totais `enq-brilha` 0,7 s; troca de tamanho da carta 560 ms `cubic-bezier(.2,.8,.2,1)`.
- Menos movimento (`prefers-reduced-motion: reduce`): sem chamas, sem tremor, sem faixa correndo; o carimbo aparece batido, a passagem é imediata, o final aparece pronto, as trocas de posição são diretas; o contorno em brasa da carta continua.
- Som: nenhum. A chave geral de som e vibração da tela inicial v4 ainda não existe no site e vem desligada; quando ela existir, o carimbo e o final ganham som numa entrega à parte.
- Toque: tudo o que se toca tem pelo menos 44 px.
- Sem dado pessoal real nos testes: nomes fictícios; o militar de teste tem a marca `de_teste`.

## Decisões leves da PLANEJAMENTO (o usuário confirma na volta)

1. **A fotografia do oficial** (decisão 9 da spec) é guardada no servidor como **o último voto que ele viu** (`enquete_visto.ate_ordem`), e não como JSON: a apuração "de antes" é recalculada dos votos com `ordem <= ate_ordem`. O site grava a marca a cada estado que mostra; assim "ao sair" vale mesmo se o navegador fechar sem aviso.
2. **Ao vivo:** consulta a cada 5 s com a tela visível (`refetchInterval: 5000`, sem consulta com a aba escondida). A tela de votar consulta a participação a cada 30 s.
3. **Categoria sem candidatos:** a missão mostra "Ninguém para escolher nesta categoria." com o botão "Seguir"; o voto vai sem essa categoria e conta como dado.
4. **Os grupos da participação:** cada unidade de lotação vira um grupo com o seu rótulo (6.92), menos as do tipo `secao_administrativa`, que se juntam em "Seções administrativas". Ordem: a da árvore.
5. **"N de M":** M = votantes de hoje + quem já votou e não é mais votante hoje; N = quem votou.
6. **Enquete de teste:** a enquete tem a marca `de_teste`. A de teste só tem militares `de_teste` (votantes, candidatos e oficiais); a real, só os que não são de teste. Assim a VALIDAÇÃO testa em produção sem tocar a votação real.
7. **Depois do encerramento**, a carta fica para os oficiais por 30 dias, com o resultado.
8. **Mais de uma enquete aberta na árvore da pessoa:** vale a de abertura mais recente.
9. **O cadastro** fica em `/destaques/enquetes`, só para o administrador: título, unidade, abertura, encerramento, de teste e as duas categorias (nome, jornada, arte). O modelo aceita mais categorias, mas a tela de votar é a de duas missões; o cadastro sempre cria duas.
10. **Rótulo do candidato:** "3º SGT **NUNES**" (a sigla do posto sem "BM") e, embaixo, o rótulo da lotação (6.92).

## Review Focus

1. **Voto duplo em dois aparelhos ao mesmo tempo:** o segundo recebe 409 e a tela mostra o cartão do voto, sem erro vermelho (Task 2, teste "voto já dado").
2. **O militar muda de lotação ou de jornada no meio da votação:** o voto já dado continua na apuração; o candidato que saiu da jornada deixa de aparecer na lista, mas os votos dele continuam contados (Task 2 e Task 3).
3. **Votar fora do prazo** (antes de abrir ou depois de fechar) recebe 409 "A votação não está aberta." e a tela mostra "A votação terminou em dd/mm." (Task 2 e Task 7).
4. **Oficial que volta depois de muitos votos** (centenas): a animação da volta não trava; o ranking anima só os 10 primeiros visíveis (Task 8).
5. **QBMG tentando ler a apuração** pela API direta: 403 em `/acompanhamento` e nenhuma rota do QBMG devolve votos de outros (Task 3).

---

## Arquivos

| Arquivo | Responsabilidade |
|---|---|
| `apps/api/banco/migracoes/0078_enquete.sql` | As quatro tabelas, as regras e a auditoria. Número: o próximo livre na hora de executar (se a 6.113 entrar antes, renumerar; os planos da 6.113, 6.115 e 6.116 também renumeram) |
| `pacotes/contratos/src/enquete.ts` (+ export em `index.ts`) | Esquemas zod e tipos de entrada e saída |
| `apps/api/src/enquete/quem.ts` | Consultas: enquete da pessoa, votantes, candidatos, oficiais, situação da conta, grupos |
| `apps/api/src/enquete/apuracao.ts` | Apuração, participação, "antes" pela marca do visto |
| `apps/api/src/enquete/rotas.ts` | As rotas `/enquetes/*` |
| `apps/api/src/rotas-do-sistema.ts` | Monta `rotasEnquete` só com `comContas` |
| `apps/api/test/enquete-*.test.ts` | Testes da API |
| `apps/web/public/enquete/*.jpg` | As quatro imagens, copiadas de `docs/telas/refatoracao/img/` |
| `apps/web/src/api/enquete.ts` | Consultas e gravações do site |
| `apps/web/src/componentes/enquete/` | `CartaDaEnquete.tsx`, `fogo.ts`, `TelaDeVotar.tsx`, `GavetaDeCandidatos.tsx`, `Acompanhamento.tsx`, `CadastroDeEnquete.tsx` |
| `apps/web/src/estilo-enquete.css` (importado em `estilo.css`) | O CSS do mockup, portado |
| `apps/web/src/routes/_app/destaques.tsx`, `destaques_.acompanhamento.tsx`, `destaques_.enquetes.tsx` | As três telas |
| `apps/web/src/componentes/inicio/CartaDoModulo.tsx`, `TelaInicial.tsx`, `apps/web/src/lib/cartas-da-inicial.ts` | O contorno ao passar o mouse e a carta da enquete no mosaico |
| `apps/web/src/__testes__/enquete-*.test.tsx`, `carta-do-modulo-contorno.test.tsx` | Testes do site |

---

### Task 1: O banco e os contratos

**Files:**
- Create: `apps/api/banco/migracoes/0078_enquete.sql`, `pacotes/contratos/src/enquete.ts`
- Modify: `pacotes/contratos/src/index.ts`
- Test: `apps/api/test/enquete-banco.test.ts`

**Interfaces:**
- Produces (SQL):
  - `enquete (id uuid pk, titulo text not null check (btrim(titulo) <> ''), unidade_id uuid not null references unidade, abre_em timestamptz not null, fecha_em timestamptz not null check (fecha_em > abre_em), de_teste boolean not null default false, criada_por uuid not null references usuario, criada_em timestamptz not null default now())`.
  - `enquete_categoria (id uuid pk, enquete_id uuid not null references enquete on delete cascade, nome text not null, ordem int not null, jornada text not null check (jornada in ('pronto','adm')), arte text not null check (arte in ('operacional','administrativo')), unique (enquete_id, ordem))`. O quadro dos candidatos é sempre QBMG (fixo, como a hierarquia de CNH): sem coluna.
  - `enquete_voto (id uuid pk, ordem bigint generated always as identity, enquete_id uuid not null references enquete, categoria_id uuid not null references enquete_categoria, votante_id uuid not null references militar, votado_id uuid not null references militar, votado_em timestamptz not null default now(), unique (categoria_id, votante_id), check (votante_id <> votado_id))`, índice `(enquete_id, ordem)`.
  - Gatilho `enquete_voto_imutavel` antes de `update or delete` em `enquete_voto`: `raise exception 'O voto não muda depois de confirmado.'`.
  - Gatilho que confere `categoria.enquete_id = voto.enquete_id`.
  - `enquete_visto (enquete_id uuid references enquete, usuario_id uuid references usuario, ate_ordem bigint not null, visto_em timestamptz not null default now(), primary key (enquete_id, usuario_id))`.
  - Gatilho `registrar_auditoria` em `enquete`, `enquete_categoria` e `enquete_voto` (não em `enquete_visto`: é marca de leitura).
  - A migração roda de novo sem erro (`if not exists`, `drop trigger if exists`), como as outras.
- Produces (contratos, `pacotes/contratos/src/enquete.ts`):
  - `ArteDaCategoria = z.enum(['operacional','administrativo'])`; `Jornada` reaproveitada se já existir no pacote.
  - `NovaEnquete = z.object({ titulo, unidadeId: uuid, abreEm: string datetime, fechaEm: string datetime, deTeste: boolean, categorias: z.array(z.object({ nome, jornada, arte })).length(2) })` com refine `fechaEm > abreEm` (mensagem "O encerramento precisa ser depois da abertura.").
  - `MudarPrazo = z.object({ abreEm, fechaEm })` com o mesmo refine.
  - `NovoVoto = z.object({ votos: z.array(z.object({ categoriaId: uuid, votadoId: uuid })).min(1).max(2) })`.
  - `PessoaDaEnquete = { id: string; posto: string; nomeGuerra: string; lotacao: string }` (posto sem " BM"; `lotacao` = rótulo 6.92).
  - `CategoriaDaEnquete = { id; nome; ordem; jornada; arte }`.
  - `Participacao = { votaram: number; total: number }`.
  - `MinhaEnquete = { enquete: { id; titulo; abreEm; fechaEm; aberta: boolean; encerrada: boolean }; papel: 'votante' | 'oficial'; categorias: CategoriaDaEnquete[]; participacao: Participacao; meuVoto: { votadoEm: string; escolhas: { categoriaId: string; votado: PessoaDaEnquete }[] } | null; sexo: 'M' | 'F' | null } | null`.
  - `Candidatos = { categoriaId: string; candidatos: PessoaDaEnquete[]; foraDaLista: boolean }[]` (`foraDaLista`: a própria pessoa seria candidata e foi tirada).
  - `SituacaoDaConta = 'ativa' | 'sem-conta' | 'nao-ativada'`.
  - `Acompanhamento = { participacao: Participacao; grupos: { nome: string; votaram: number; total: number }[]; apuracao: { categoriaId: string; ranking: { votado: PessoaDaEnquete; votos: number }[] }[]; faltam: (PessoaDaEnquete & { grupo: string; conta: SituacaoDaConta })[]; votos: { votante: PessoaDaEnquete & { grupo: string }; escolhas: { categoriaId: string; votado: PessoaDaEnquete }[]; votadoEm: string; ordem: number }[]; ultimaOrdem: number; antes: { ultimaOrdem: number; participacao: Participacao; grupos: …; apuracao: … } | null }`.
  - `MarcarVisto = z.object({ ateOrdem: z.number().int().nonnegative() })`.

- [ ] **Step 1: Escrever os testes do banco** em `enquete-banco.test.ts` (PGlite, como `ancora-do-ciclo.test.ts`):
  - `it('um voto por votante e categoria')`: o segundo insert com o mesmo `(categoria_id, votante_id)` falha com código `23505`.
  - `it('ninguém vota em si mesmo')`: `votante_id = votado_id` falha com `23514`.
  - `it('o voto não muda nem se apaga')`: `update` e `delete` em `enquete_voto` falham com a mensagem "O voto não muda depois de confirmado.".
  - `it('a categoria é da mesma enquete')`: voto com categoria de outra enquete falha.
  - `it('o encerramento é depois da abertura')`: `fecha_em <= abre_em` falha com `23514`.
  - `it('a ordem cresce')`: dois votos seguidos têm `ordem` crescente.
  - `it('a migração roda de novo')`: aplicar o arquivo duas vezes não dá erro.
- [ ] **Step 2: Rodar e ver falhar:** `pnpm --filter api test enquete-banco` → FAIL (tabela não existe).
- [ ] **Step 3: Escrever a migração e os contratos** com as interfaces acima.
- [ ] **Step 4: Rodar e ver passar:** `pnpm --filter api test enquete-banco` e `pnpm --filter contratos test` → PASS.
- [ ] **Step 5: Commit** `6.122: o banco e os contratos da enquete`.

### Task 2: Quem vota, quem é votado e o voto

**Files:**
- Create: `apps/api/src/enquete/quem.ts`, `apps/api/src/enquete/apuracao.ts`, `apps/api/src/enquete/rotas.ts`
- Modify: `apps/api/src/rotas-do-sistema.ts`
- Test: `apps/api/test/enquete-voto.test.ts`

**Interfaces:**
- Consumes: Task 1.
- Produces (`quem.ts`; todas recebem `c: Consulta`, `hoje: string` em `aaaa-mm-dd` de Recife):
  - `enqueteDaPessoa(c, usuarioId, agora: Date, hoje): Promise<{ enquete: LinhaDaEnquete; papel: 'votante' | 'oficial' } | null>`: a enquete cuja árvore contém a unidade do rastreio de hoje da pessoa, com `de_teste` igual ao `militar.de_teste` dela, já aberta e encerrada há no máximo 30 dias (antes de abrir, ninguém a vê); com várias, a de `abre_em` mais recente. Papel pelo quadro do rastreio de hoje: QBMG → votante; QOC ou QOA → oficial; outro ou sem quadro → `null`. Depois do encerramento, o votante recebe a enquete com `encerrada: true` (a carta some para ele e a tela de votar diz que terminou).
  - `votantes(c, enquete, hoje): Promise<{ militarId: string; unidadeId: string }[]>`: QBMG com rastreio de hoje na árvore, `de_teste` igual ao da enquete.
  - `candidatos(c, enquete, categoria, hoje): Promise<{ militarId; unidadeId }[]>`: votantes com `rastreio.jornada = categoria.jornada`.
  - `ehOficialDa(c, enquete, usuarioId, hoje): Promise<boolean>`: QOC ou QOA com rastreio de hoje na árvore.
  - `pessoas(c, militarIds: string[], hoje): Promise<Map<string, PessoaDaEnquete>>`: posto (`posto_grad.sigla` sem o sufixo " BM"), nome de guerra e `rotuloDaLotacao` da unidade de hoje.
- Produces (`apuracao.ts`):
  - `participacao(c, enquete, hoje): Promise<Participacao>` (decisão leve 5).
- Produces (rotas, todas com `exigirSessao`; montadas por `rotasEnquete(dep: { banco; auth; agora?: () => Date })` em `rotas-do-sistema.ts` dentro de `if (opcoes.comContas)`):
  - `GET /enquetes/minha` → `MinhaEnquete` (200 com `null` quando não há).
  - `GET /enquetes/:id/candidatos` → `Candidatos`, sem a própria pessoa; só para o votante dessa enquete (403 "Esta votação não é da sua unidade." para os outros). Ordem: nome de guerra, depois rótulo, com `localeCompare('pt')`.
  - `POST /enquetes/:id/voto` com `NovoVoto` → 201 com `MinhaEnquete`. Grava todas as escolhas numa transação com `comUsuario`. Recusas: 409 "A votação não está aberta." (fora do prazo); 409 "Você já votou." (já tem voto, inclusive a corrida pela `unique`, código 23505); 400 "Escolha um militar em cada categoria." (falta escolha de uma categoria que tem candidatos, ou sobra escolha); 400 "Este militar não pode ser votado nesta categoria." (votado fora dos candidatos de hoje, ou a própria pessoa); 403 "Esta votação não é da sua unidade." (não é votante).

- [ ] **Step 1: Escrever os testes** em `enquete-voto.test.ts`, com o padrão de `avisos.test.ts` (`montarApi`, `entrarComo`, relógio injetado, nomes fictícios). Cenário: GB com SB1 (pronto) e SEC-ADM (tipo `secao_administrativa`, adm); a enquete no GB, abre 2027-03-10 08:00 e fecha 2027-03-17 18:00 (Recife); categorias "Destaque operacional" (pronto, operacional) e "Destaque administrativo" (adm, administrativo). Pessoas: SDALFA e CBBETA (QBMG, SB1, pronto), SGTGAMA (QBMG, SEC-ADM, adm), TENDELTA (QOC, GB), SDFORA (QBMG, unidade fora do GB), SDTESTE (QBMG, SB1, `de_teste`).
  - `it('o votante vê a enquete com papel votante e sem voto')`: SDALFA → `papel: 'votante'`, `meuVoto: null`, `participacao: { votaram: 0, total: 3 }`.
  - `it('o oficial vê a enquete com papel oficial')` e `it('quem está fora da árvore não vê')` (SDFORA → `null`) e `it('o militar de teste não entra na enquete real')` (SDTESTE → `null`).
  - `it('a pessoa não aparece na própria lista')`: candidatos de SDALFA no operacional = `[CBBETA]`, `foraDaLista: true`; no administrativo = `[SGTGAMA]`.
  - `it('o candidato mostra posto sem BM e o rótulo da lotação')`: `{ posto: 'CB', nomeGuerra: 'CBBETA', lotacao: 'SB1 / GB' }` (o rótulo que `rotuloDaLotacao` der no cenário).
  - `it('vota nas duas categorias e o voto aparece em meuVoto')`: 201; `meuVoto.escolhas` com os dois; `participacao.votaram = 1`.
  - `it('voto já dado')`: o segundo POST de SDALFA → 409 "Você já votou.".
  - `it('votar em si mesmo')` → 400 "Este militar não pode ser votado nesta categoria.".
  - `it('falta uma categoria')` → 400 "Escolha um militar em cada categoria.".
  - `it('categoria sem candidatos')`: com SGTGAMA votando e SGTGAMA único do adm, o voto só com o operacional → 201.
  - `it('fora do prazo')`: relógio antes de abrir e depois de fechar → 409 "A votação não está aberta."; e `minha` → `null` antes de abrir, e `encerrada: true` depois de fechar, para o votante e para o oficial.
  - `it('o oficial não vota')` → 403.
  - `it('no Laboratório a rota não existe')`: `GET /api/lab/enquetes/minha` → 404.
- [ ] **Step 2: Rodar e ver falhar** (`pnpm --filter api test enquete-voto` → 404 nas rotas).
- [ ] **Step 3: Implementar** `quem.ts`, `participacao`, as três rotas e a montagem.
- [ ] **Step 4: Rodar e ver passar.**
- [ ] **Step 5: Commit** `6.122: quem vota, quem é votado e o voto`.

### Task 3: O acompanhamento dos oficiais e a marca do visto

**Files:**
- Modify: `apps/api/src/enquete/apuracao.ts`, `apps/api/src/enquete/rotas.ts`, `apps/api/src/enquete/quem.ts`
- Test: `apps/api/test/enquete-acompanhamento.test.ts`

**Interfaces:**
- Consumes: Task 2.
- Produces:
  - `situacaoDaConta(c, militarIds): Promise<Map<string, SituacaoDaConta>>`: sem `usuario` ou `usuario.ativo = false` → `sem-conta`; `senha_provisoria_ate is not null` → `nao-ativada`; senão `ativa` (o mesmo critério de `instrucoes/painel.ts`).
  - `grupoDe(c, unidadeIds, hoje): Promise<Map<string, string>>` (decisão leve 4).
  - `acompanhamento(c, enquete, usuarioId, hoje): Promise<Acompanhamento>`: ranking por categoria em ordem de votos (desc), empate pelo nome de guerra; todos os votados (o site corta nos 10); `faltam` ordenados por grupo e nome; `votos` do mais novo para o mais velho; `antes` calculado dos votos com `ordem <= enquete_visto.ate_ordem` (null se o oficial nunca marcou).
  - `GET /enquetes/:id/acompanhamento` → `Acompanhamento`; 403 "Só os oficiais acompanham a votação." para quem não é oficial da enquete (inclusive o QBMG votante).
  - `POST /enquetes/:id/visto` com `MarcarVisto` → 204; grava `greatest(ate_ordem atual, novo)` (a marca nunca volta); `ateOrdem` maior que a última ordem da enquete é cortado nela.

- [ ] **Step 1: Escrever os testes** (mesmo cenário da Task 2, com mais quatro votantes fictícios: um sem conta, um com senha provisória, dois ativos):
  - `it('o QBMG não lê a apuração')` → 403 com a frase.
  - `it('ranking por votos e empate pelo nome')`.
  - `it('quem falta, com a situação da conta')`: `sem-conta`, `nao-ativada` e `ativa` nos três casos.
  - `it('os grupos juntam as seções administrativas')`: o grupo de SGTGAMA é "Seções administrativas"; o de SDALFA é o rótulo da SB1.
  - `it('antes é null na primeira visita')`; `it('depois de marcar o visto, antes mostra o estado daquela marca')`: marca com 1 voto, chegam mais 2, `antes.participacao.votaram = 1` e `participacao.votaram = 3`.
  - `it('a marca nunca volta')`: marcar 3 e depois 1 deixa 3.
  - `it('o candidato que mudou de jornada continua com os votos')`: muda o rastreio de CBBETA para adm; os votos dele continuam no ranking operacional e ele sai da lista de candidatos do operacional.
- [ ] **Step 2: Rodar e ver falhar.**
- [ ] **Step 3: Implementar.**
- [ ] **Step 4: Rodar e ver passar.**
- [ ] **Step 5: Commit** `6.122: o acompanhamento dos oficiais e a marca do visto`.

### Task 4: O cadastro da enquete (administrador)

**Files:**
- Modify: `apps/api/src/enquete/rotas.ts`
- Test: `apps/api/test/enquete-cadastro.test.ts`

**Interfaces:**
- Produces:
  - `GET /enquetes` → `{ id, titulo, unidadeSigla, abreEm, fechaEm, deTeste, votaram, total }[]`, só para o administrador (`ehAdministrador`, o mesmo teste das outras rotas de administrador); 403 "Só o administrador cadastra enquetes." para os outros.
  - `POST /enquetes` com `NovaEnquete` → 201 `{ id }`; grava enquete e as duas categorias numa transação (`comUsuario`).
  - `PATCH /enquetes/:id/prazo` com `MudarPrazo` → 200; recusa 409 "A votação já terminou." se `fecha_em` atual já passou.
  - Não há rota de apagar: enquete com voto não se apaga.

- [ ] **Step 1: Testes:** `it('só o administrador cadastra')`, `it('cria a enquete com as duas categorias')`, `it('o encerramento antes da abertura é recusado')` (400 com a frase do contrato), `it('muda o prazo')`, `it('não muda o prazo depois de terminada')`.
- [ ] **Step 2: Ver falhar. Step 3: Implementar. Step 4: Ver passar.**
- [ ] **Step 5: Commit** `6.122: o cadastro da enquete`.

### Task 5: O contorno das cartas da tela inicial ao passar o mouse (pedido da DESIGN)

**Files:**
- Modify: `apps/web/src/componentes/inicio/CartaDoModulo.tsx`, `apps/web/src/estilo.css`
- Test: `apps/web/src/__testes__/carta-do-modulo-contorno.test.tsx`

**Interfaces:**
- Produces: a classe utilitária `.carta-com-contorno` em `estilo.css`, usada pela `CartaDoModulo` e pela carta da enquete (Task 6).

O mockup (`inicio-v4.css`, linhas 315, 318, 330 e 331): `transition: filter .2s, transform .2s`; em `:hover` e `:focus-visible`, `filter: drop-shadow(0 0 1px rgba(255,255,255,.8)) drop-shadow(0 8px 18px rgba(226,72,58,.35))`. O filtro fica na carta (o pai), não na arte recortada, para o contorno seguir o chanfro.

- [ ] **Step 1: Teste** `it('a carta tem o contorno no hover e no foco do teclado')`: a carta-link renderizada tem a classe `carta-com-contorno` e não tem mais `hover:brightness-110`; e um teste de CSS que lê `estilo.css` e confere a regra `.carta-com-contorno:hover, .carta-com-contorno:focus-visible` com os dois `drop-shadow` acima.
- [ ] **Step 2: Ver falhar.**
- [ ] **Step 3:** criar `.carta-com-contorno { transition: filter .2s; }` e a regra do hover/foco (fora de `prefers-reduced-motion`: o contorno não é movimento); trocar `hover:brightness-110` por `carta-com-contorno` na classe da carta. A subida continua em `motion-safe:hover:-translate-y-0.5`; o anel limão (`data-anel-interno`) continua.
- [ ] **Step 4: Ver passar.**
- [ ] **Step 5: Commit** `6.122: o contorno das cartas ao passar o mouse`.

### Task 6: A carta da enquete no mosaico

**Files:**
- Create: `apps/web/src/api/enquete.ts`, `apps/web/src/componentes/enquete/CartaDaEnquete.tsx`, `apps/web/src/componentes/enquete/fogo.ts`, `apps/web/src/estilo-enquete.css`
- Modify: `apps/web/src/estilo.css` (import), `apps/web/src/componentes/inicio/TelaInicial.tsx`, `apps/web/src/lib/cartas-da-inicial.ts`
- Test: `apps/web/src/__testes__/enquete-carta.test.tsx`

**Interfaces:**
- Consumes: `GET /api/enquetes/minha` (Task 2); `.carta-com-contorno` (Task 5).
- Produces:
  - `consultaMinhaEnquete = queryOptions({ queryKey: ['enquete', 'minha'], queryFn, staleTime: 30_000, retry: false })` em `api/enquete.ts`; erro ou 404 → a carta não aparece.
  - `EstadoDaCartaDaEnquete = 'pendente' | 'votado' | 'oficial'` e `estadoDaCarta(m: MinhaEnquete): EstadoDaCartaDaEnquete | null` (votante com a enquete encerrada → `null`; votante sem voto → `pendente`; votante com voto → `votado`; oficial → `oficial`; `null` → sem carta).
  - `cartasDaInicial(eu, emLaboratorio, acessos, enquete?: EstadoDaCartaDaEnquete | null)`: com `pendente`, a carta `'enquete'` entra **em primeiro, grande** (2×2), e as outras descem um lugar (a que era grande vira larga); com `votado` ou `oficial`, ela entra em primeiro com tamanho `normal` (`oficial`: `largo`, como o `g2` do mockup). `Carta['modulo']` ganha `'enquete'`, e a `CartaDaInicial` da `TelaInicial` desenha a `CartaDaEnquete` para ela. No Laboratório, nunca.
  - `iniciarFogo(carta: HTMLElement, fora: HTMLCanvasElement, dentro: HTMLCanvasElement): () => void` em `fogo.ts`: port fiel de `fogo()` e `tintas()` do mockup (mesmas três tintas, `M = 26`, nascimento `volta * .4 * dt`, brasas `4.5 * dt`, alphas `.32` fora e `.2` dentro, `globalCompositeOperation = 'lighter'`, pausa fora da tela); devolve a função que para. Não roda com menos movimento.

- [ ] **Step 1: Testes:**
  - `it('pendente: a carta é a primeira, grande, com Voto obrigatório e Faltam N votos')`: com `participacao { votaram: 214, total: 312 }`, o texto "Escolha os seus. Faltam 98 votos." e o losango "!" com `aria-label="Voto pendente"`.
  - `it('pendente com menos movimento: sem canvas de fogo e com a classe calmo')` (mock de `matchMedia`).
  - `it('votado: carta normal com "Voto registrado. 215 de 312 votaram." e o brasão')`.
  - `it('oficial: "Acompanhe a votação: N de M votaram." e leva a /destaques/acompanhamento')`.
  - `it('sem enquete ou com erro: nenhuma carta')`.
  - `it('as outras cartas descem um lugar quando a enquete é grande')` (teste puro de `cartasDaInicial`).
  - `it('a carta tem o contorno do hover')` (classe `carta-com-contorno`).
- [ ] **Step 2: Ver falhar.**
- [ ] **Step 3: Implementar.** A carta usa a casca da `CartaDoModulo` (chanfro, anel do foco, contorno), com o conteúdo do mockup (`porCartao()` e as classes `.enq-tile`, `.pendente`, `.votado`, `.oficial`, `.calmo`, `.recem` de `enquete.css`, portadas para `estilo-enquete.css` com as variáveis do tema da tela inicial). A troca de tamanho depois do voto anima com FLIP em 560 ms `cubic-bezier(.2,.8,.2,1)` (função `deslizar` do mockup), e o brasão acende com `enq-acende` 0,9 s; **sem animação de apagar o fogo**. Ícone `t-enquete` do mockup como componente SVG. Leva a `/destaques` (votante) ou `/destaques/acompanhamento` (oficial).
- [ ] **Step 4: Ver passar.**
- [ ] **Step 5: Commit** `6.122: a carta da enquete pegando fogo na tela inicial`.

### Task 7: A tela de votar

**Files:**
- Create: `apps/web/src/routes/_app/destaques.tsx`, `apps/web/src/componentes/enquete/TelaDeVotar.tsx`, `apps/web/src/componentes/enquete/GavetaDeCandidatos.tsx`, `apps/web/public/enquete/` (as quatro imagens)
- Modify: `apps/web/src/api/enquete.ts`, `apps/web/src/estilo-enquete.css`
- Test: `apps/web/src/__testes__/enquete-votar.test.tsx`

**Interfaces:**
- Consumes: `GET /enquetes/minha`, `GET /enquetes/:id/candidatos`, `POST /enquetes/:id/voto` (Task 2).
- Produces:
  - `consultaCandidatos(enqueteId)`, `votar(queryClient, enqueteId, votos)`; depois do voto, invalida `['enquete', 'minha']`. Participação: `refetchInterval: 30_000` enquanto a tela está aberta.
  - `TelaDeVotar({ minha }: { minha: NonNullable<MinhaEnquete> })` com o estado `fase: 'abertura' | 'm1' | 'm2' | 'revisao' | 'final'` em `data-fase`, como no mockup.
  - Imagem do lado: `/enquete/enquete-{arte}-{f|m}.jpg` pelo `minha.sexo` (`F` → `f`; `M` ou `null` → `m`).

Fiel ao `votar()` do mockup, peça por peça:
- **Estrutura:** `.ti.enq` com `.enq-topo` (link "Tela inicial", "Destaques do 2º GB" e `.enq-tropa` com "N de M militares já votaram" e a barra), `.enq-painel` com os dois `.enq-lado` (op à esquerda, adm à direita), entre eles `.enq-meio` com `.faixa` e o brasão `/brasao-2gb.png`; `.enq-voz` com `role="status"` para a leitura de tela.
- **Abertura:** "Escolha os destaques do 2º GB", "Um militar do Pronto e um do Adm. Você vota uma vez só.", botão "Começar a votação" e "Faltam N votos, e um deles é o seu.".
- **Missão:** o lado da vez cresce (`flex-grow` 0,7 s), a gaveta abre (`enq-gaveta`) com a busca "Buscar pelo nome de guerra" (sem acento, por nome de guerra) e a contagem ("N militares do Pronto. Você não aparece na lista." / "N militares com esse nome"; vazio: "Ninguém com esse nome no Pronto. Confira como se escreve o nome de guerra."). Cada linha: `<b><i>posto</i> NOME</b><small>lotação</small>`, botão de 50 px de altura. Setas ↑/↓ andam pela lista. A voz anuncia "Destaque operacional, escolha 1 de 2.".
- **Categoria sem candidatos** (decisão leve 3): "Ninguém para escolher nesta categoria." e o botão "Seguir".
- **Carimbo:** ao escolher, o selo (`.enq-cravo.bate` com `.enq-selo`: o nome da categoria, o nome e a lotação; botão "Trocar") bate em 0,42 s, o lado treme e clareia (`.treme`); a voz diz "Escolhido: CB NUNES, 1ª SB / 2º GB."; 1050 ms depois passa ao outro lado, ou à revisão se os dois estão escolhidos. "Trocar" (e tocar no lado travado) volta à missão dele até confirmar.
- **Revisão:** os dois lados acesos com os selos; no centro "Confirmar o voto" e "Depois de confirmar, o voto não muda."; a voz diz "Confira os dois nomes e confirme o voto.".
- **Confirmar:** grava; com sucesso, o grande final (`.enq.vivo`): faixa correndo, brasão como medalha, "Você ajudou a escolher os destaques do 2º GB", "Você é um dos N militares do 2º GB que já votaram" (começa em N−1 e vira N com `enq-brilha` e a barra crescendo 1900 ms depois), "Voto registrado em 05/12/2026, às 21h14", "Voltar à tela inicial". Em erro de rede ou 5xx: "O voto não foi gravado. Tente de novo." e as escolhas continuam. Em 409 "Você já votou.": a tela vira o cartão do voto.
- **Depois do voto (voltando):** o cartão do voto, "Você escolheu os destaques do 2º GB", os dois nomes, "Voto registrado em …" e a participação; nunca a apuração.
- **Encerrada ou sem enquete:** "A votação terminou em dd/mm." sem lista (votante que entra pelo endereço com a enquete já fechada); oficial que abre `/destaques` vai para `/destaques/acompanhamento`.
- **Celular primeiro** (`@media` do mockup): na missão, a imagem do lado da vez ocupa a tela e a gaveta sobe de baixo; na abertura, revisão e final, os dois lados um em cima do outro e a faixa vira horizontal (`enq-corre-h`).
- **Menos movimento:** o carimbo aparece batido, a passagem é imediata (0 ms), o final aparece pronto, o número já vem N.

- [ ] **Step 1: Testes** (com `vi.useFakeTimers` e `fetch` simulado, nomes fictícios):
  - `it('vota nas duas missões, revisa e confirma')`: começa, escolhe CBBETA, avança 1050 ms, escolhe SGTGAMA, revisão, "Confirmar o voto" → POST com as duas escolhas; aparece "Você ajudou a escolher os destaques do 2º GB" e "Voto registrado em".
  - `it('a busca ignora acento')`: "falcao" acha "FALCÃO".
  - `it('Trocar volta à missão antes de confirmar')`.
  - `it('as setas andam pela lista e Enter escolhe')`.
  - `it('a imagem segue o sexo')`: `sexo: 'F'` → `enquete-operacional-f.jpg`; `null` → `-m`.
  - `it('erro ao gravar mantém as escolhas')`.
  - `it('voto já dado em outro aparelho mostra o cartão do voto')`.
  - `it('categoria sem candidatos segue sem ela')`.
  - `it('a voz anuncia a missão, a escolha e o voto registrado')`.
  - `it('com menos movimento passa de lado sem esperar')`.
  - `it('o QBMG não vê ranking')`: nenhuma chamada a `/acompanhamento` e nenhum texto "Apuração".
- [ ] **Step 2: Ver falhar. Step 3: Implementar** (portar as seções 1 e "peças comuns" de `enquete.css` para `estilo-enquete.css`, mantendo nomes de classe e keyframes). **Step 4: Ver passar.**
- [ ] **Step 5: Commit** `6.122: a tela de votar em duas missões`.

### Task 8: O acompanhamento dos oficiais

**Files:**
- Create: `apps/web/src/routes/_app/destaques_.acompanhamento.tsx`, `apps/web/src/componentes/enquete/Acompanhamento.tsx`
- Modify: `apps/web/src/api/enquete.ts`, `apps/web/src/estilo-enquete.css`
- Test: `apps/web/src/__testes__/enquete-acompanhamento.test.tsx`

**Interfaces:**
- Consumes: `GET /enquetes/:id/acompanhamento`, `POST /enquetes/:id/visto` (Task 3).
- Produces: `consultaAcompanhamento(enqueteId)` com `refetchInterval: 5000` e `refetchIntervalInBackground: false`; `marcarVisto(enqueteId, ateOrdem)` chamado depois de cada estado mostrado (com `keepalive: true`), sem esperar resposta.

Fiel ao `oficiais()` do mockup:
- **Topo:** "Destaques do 2º GB" e "Votação aberta até 12/12, às 18h" (ou "A votação terminou em 12/12").
- **Participação:** o número grande, "de M votaram", a porcentagem, a barra geral e uma barra por grupo ("N de M").
- **Apuração parcial:** duas colunas (uma por categoria), ranking em barras com posição, nome (`posto` + NOME), lotação e votos; 10 primeiros e "Ver todos" / "Ver só os 10 primeiros"; os três primeiros com a posição em brasa; seta verde com quantas posições subiu (`.sobe`, `title="Subiu N posições"`).
- **Ainda não votaram:** contagem, filtro por grupo ("Todas" e os grupos, `aria-pressed`), marcas "Sem conta" (vermelho) e "Conta não ativada" (âmbar), "Copiar a lista" com o texto `Ainda não votaram nos destaques do 2º GB:\n` + uma linha por militar `POSTO NOME (lotação)[, sem conta|, conta não ativada]`; confirmação "Lista copiada: N nomes." ou "Não deu para copiar por aqui. Selecione os nomes na lista.".
- **Votos:** tabela nominal (Quem votou, Operacional, Administrativo, Quando) com busca sem acento por qualquer dos três nomes; no celular vira cartões (CSS do mockup); vazio "Nenhum voto com esse nome.".
- **Ao vivo:** a cada resposta nova, FLIP das linhas do ranking em 600 ms, as barras crescem (`data-w` → `width`), os totais mudados ganham `enq-brilha`, as linhas novas da tabela piscam (`.nova`).
- **A volta:** na primeira resposta da visita, se `antes` existe e `antes.ultimaOrdem < ultimaOrdem`, a tela desenha o `antes`, e no quadro seguinte anda até o de agora com FLIP de 1100 ms, setas de subida e "Desde a sua última visita: +N votos" (some depois de 6 s); sem `antes`, abre direto no de agora.
- **Menos movimento:** sem FLIP e sem crescimento das barras; os valores trocam direto.
- Quem não é oficial e abre o endereço vê "Só os oficiais acompanham a votação." (o 403 da API).

- [ ] **Step 1: Testes:**
  - `it('mostra participação, grupos, ranking, faltam e votos')`.
  - `it('Ver todos mostra além dos 10')`.
  - `it('as marcas da conta')`.
  - `it('Copiar a lista copia o texto do grupo filtrado')` (mock de `navigator.clipboard.writeText`) e `it('sem área de transferência mostra o aviso')`.
  - `it('na volta mostra Desde a sua última visita: +2 votos e a seta de quem subiu')`.
  - `it('marca o visto com a última ordem mostrada')`.
  - `it('a busca nos votos ignora acento')`.
  - `it('o QBMG vê a frase do 403')`.
- [ ] **Step 2: Ver falhar. Step 3: Implementar** (portar a seção 3 de `enquete.css`). **Step 4: Ver passar.**
- [ ] **Step 5: Commit** `6.122: o acompanhamento dos oficiais ao vivo e na volta`.

### Task 9: O cadastro da enquete no site

**Files:**
- Create: `apps/web/src/routes/_app/destaques_.enquetes.tsx`, `apps/web/src/componentes/enquete/CadastroDeEnquete.tsx`
- Modify: `apps/web/src/api/enquete.ts`, `apps/web/src/lib/modulos.ts` (item "Enquetes" no trilho das Configurações, só para o administrador)
- Test: `apps/web/src/__testes__/enquete-cadastro.test.tsx`

**Interfaces:**
- Consumes: `GET/POST /enquetes`, `PATCH /enquetes/:id/prazo` (Task 4).
- Produces: a tela no padrão das outras de Configurações (claras, com `Campo`): a lista (título, unidade, prazo, "N de M votaram", marca "De teste") e o formulário: Título, Unidade (`EscolherUnidade`), Abertura e Encerramento (data e hora), "Enquete de teste (só militares de teste)" e as duas categorias, já preenchidas com "Destaque operacional" (Pronto, arte operacional) e "Destaque administrativo" (Adm, arte administrativa), com o nome editável. "Mudar prazo" em cada enquete não terminada.

- [ ] **Step 1: Testes:** `it('só o administrador vê o item e a tela')`, `it('cria a enquete com as duas categorias padrão')`, `it('mostra o erro do encerramento antes da abertura no campo')`, `it('muda o prazo')`.
- [ ] **Step 2: Ver falhar. Step 3: Implementar. Step 4: Ver passar.**
- [ ] **Step 5: Commit** `6.122: o cadastro da enquete no site`.

### Task 10: Fechamento

**Files:**
- Modify: `docs/negocio/glossario.md` (termos "Enquete" e "Destaque do 2º GB"), a ajuda do site se a tela de Configurações tiver texto de ajuda por item (linha "Enquetes").

- [ ] **Step 1:** `TZ=UTC pnpm test && pnpm typecheck && pnpm build:vercel` → saída 0.
- [ ] **Step 2:** Conferir no site local com dados fictícios (`site-local-para-fotografar-telas`), a 1440, 768 e 390 px, a tela de votar (todas as fases), a carta nos três estados (com e sem menos movimento), o acompanhamento (ao vivo e na volta) e o cadastro: sem rolagem lateral e sem erro de console. Comparar lado a lado com o mockup do Manual.
- [ ] **Step 3:** Revisão final no Opus medium (modelo explícito), como nas outras entregas.
- [ ] **Step 4: Commit** e enviar o branch à PLANEJAMENTO com o resumo.

## Fora desta entrega

- O som do carimbo e do final (espera a chave geral de som e vibração da tela inicial v4).
- Mais de duas categorias na tela de votar.
- A enquete no Laboratório.
