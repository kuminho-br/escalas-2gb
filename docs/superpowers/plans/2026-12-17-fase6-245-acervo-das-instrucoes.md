# 6.245 — O acervo de conteúdo das Instruções (item 222)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task (as tarefas de tela com frontend-design:frontend-design). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** um acervo só, em árvore de pastas que desce na hierarquia. O material é só link. Os baralhos do Quiz ficam dentro das pastas, e a instrução da semana aponta para o material do acervo.

**Architecture:** três entregas em sequência, cada uma com o seu PR.
- **6.245.1**, com a **migração 0115**: as tabelas, a árvore que desce, as pastas e os materiais, as tags fixas, a busca, o menu "Acervo", os baralhos nas pastas e a instrução apontando para o material.
- **6.245.2**, sem migração: adaptar o nome, a trava da adaptação e espalhar.
- **6.245.3**, sem migração: o reconhecimento do link e o aviso ao apagar o material.

A 0115 já cria todas as tabelas das três entregas, para uma só passagem pela DOMÍNIO e um DER só. Um módulo novo na API, `apps/api/src/acervo/`, com contrato em `pacotes/contratos/src/acervo.ts`. A visão de cada unidade é calculada pelo `caminho` (ltree), como nas Publicações (6.228) e na marca dos blocos (6.236).

**Tech Stack:** Hono + Postgres (PGlite), zod, React + TanStack Query/Router, Vitest.

**Spec:** item 222 do pool da VALIDAÇÃO, decidido pelo usuário em 17/12. São os pontos 1 a 19, citados aqui pelo número.

**Ordem com a 6.244** (Instruções e Ocorrências em desenvolvimento, item 218):
- A 6.245.1 entra **depois** da 6.244, porque as duas mexem no menu das Instruções (`apps/web/src/lib/modulos.ts`).
- O código da 6.245 não depende da 6.244. O ponto 19 (o acervo usa os dados de teste até a publicação) vem do mecanismo da 6.244, sem nada aqui.
- A migração desta entrega é a **0115**. A 0114 fica reservada à 6.244. Se a 6.244 não usar migração, a 6.245 continua com a 0115 e a 0114 fica sem uso.

## Global Constraints

- **Migração 0115**, idempotente, numa transação, sem `public.`; vale para o real e para o espelho.
  - Auditoria: o gatilho `auditoria_registro` com `registrar_auditoria()` em cada tabela nova. **Não redefinir** a função.
  - Toda tabela nova tem `id uuid`, porque a auditoria grava pelo id.
- **Apagar o Quiz de hoje (ponto 1, decisão da PLANEJAMENTO pelo que o usuário disse: "eram teste"):** a 0115 apaga, nesta ordem, `quiz_resposta`, `quiz_jogador`, `quiz_sessao`, `quiz_cartao`, `quiz_baralho` e `quiz_tema`.
  - Tira `quiz_baralho.tema_id` e dá `drop table quiz_tema`.
  - Põe `quiz_baralho.pasta_id uuid not null references acervo_pasta (id)`.
  - **Decisão do usuário (17/12):** "pode apagar tudo do quiz, era teste". Somem os temas, os baralhos, as sessões, os jogadores e as respostas (as Deficiências partem do zero).
- **Material só por link (ponto 16):**
  - não há envio de arquivo no acervo;
  - `POST /instrucoes/:id/materiais` deixa de aceitar arquivo e link solto: aceita só `{ acervoMaterialId }`;
  - os `instrucao_material` antigos, de link ou de arquivo, continuam abrindo como hoje (`GET /arquivos/:id` fica).
- **Tags fixas no código (ponto 10, exceção ao cadastro):**
  - `TAGS_DO_ACERVO = ['operacionalidade', 'administrativo', 'militarismo'] as const`;
  - rótulos "Operacionalidade", "Administrativo" e "Militarismo".
  - **Provisória:** a tag é opcional (zero ou mais) e o acervo filtra por tag. O usuário ainda vai conferir.
- **Quem vê (ponto 4):** quem lê como a unidade L vê:
  - as pastas, os materiais e os baralhos cuja unidade dona é L ou uma acima (`dona.caminho @> L.caminho`);
  - os que uma unidade de L ou de cima espalhou (6.245.2).
  - Porta da leitura como L: o militar está lotado em L ou abaixo, ou a conta tem nível em L ou acima, ou tem a competência Instrução sobre L.
  - Quem monta em L vê também o que é das unidades abaixo de L, marcado "de baixo". É só para espalhar.
- **Quem monta (ponto 5):** `podeMontarAcervo(c, usuarioId, unidadeId, hoje)`:
  - `temPapel(…, GESTAO)` em `unidadeId` ou acima (`temPapelAcima`), ou `podeNoAssunto(…, 'instrucao', { unidadeId })`.
  - Ninguém altera nem apaga o que tem dona acima da unidade em que monta (ponto 13). A recusa é 403 `Esta pasta é de uma unidade acima.` (ou `Este material…`).
- **Quem criou (ponto 3):** pasta, material e baralho mostram `"<posto sem BM> <nome de guerra> · <sigla da dona>"`, com o mesmo trecho `NOME_DA_CONTA` das notas (`apps/api/src/notas/notas.ts`).
- **Ordem (ponto 12):** as pastas em ordem alfabética pelo nome que vale para quem lê (o adaptado, 6.245.2), sem caixa; os materiais pela `ordem` que o dono escolheu; os baralhos em ordem alfabética.
- **Carga só do que se abre (ponto 18):** a leitura de uma pasta traz os filhos diretos (subpastas, materiais e baralhos) com nomes, links, tags e "quem criou". Sem cartões, sem a contagem da árvore inteira.
- Nomes fictícios nos testes. As regras novas recebem a próxima RN livre ao implementar (o LEIAME diz RN-169 hoje; confira se a 6.244 usou). Uma linha em `docs/decisoes.md` por entrega.
- O DER é regenerado pela PLANEJAMENTO depois da 0115. A DESENVOLVIMENTO não mexe em `docs/der/`.

## Review Focus

- **A pasta de cima com coisas de baixo:** a 1ª SB cria uma subpasta e um material dentro de uma pasta do 2º GB.
  - Quem lê como 1ª SB vê tudo.
  - Quem lê como 6ª SB vê a pasta do 2º GB, mas não a subpasta nem o material da 1ª SB.
  - Quem monta no 2º GB os vê marcados "de baixo".
- **Outro ramo nunca entra:** nada da 6ª SB aparece para a 1ª SB, nem pela busca nem por id direto na URL (404, e não 403).
- **Apagar a pasta com filhos:** recusa com 409 `A pasta tem subpastas, materiais ou baralhos.` Nada some em cascata.
- **Trava ligada depois da adaptação:** o nome original volta na hora para a unidade que adaptou e para as de baixo. A adaptação fica guardada e volta ao destravar, como na marca dos blocos.
- **O espalhado apagado pela dona:** some para todos que o recebiam, e quem espalhou recebe o aviso (ponto 14).

---

## 6.245.1 — A árvore, o material por link, as tags, a busca, o menu e a instrução

### Task 1: A migração 0115

**Files:**
- Create: `apps/api/banco/migracoes/0115_acervo.sql`
- Test: `apps/api/test/migracao-0115-acervo.test.ts`

**Interfaces (as tabelas):**
- `acervo_pasta`: `id`, `unidade_id` (dona, not null), `pasta_pai_id` (null = raiz, `references acervo_pasta`), `nome` (`check char_length(btrim(nome)) between 1 and 80`), `criado_por` (`references usuario`, null quando a conta sai), `criado_em`. Índices: `(unidade_id)` e `(pasta_pai_id)`.
- `acervo_material`: `id`, `pasta_id` (not null), `unidade_id` (dona: a unidade de quem criou, que pode ser de baixo da dona da pasta, ponto 6), `titulo` (1 a 120), `link` (`check (link ~* '^https?://')`, até 2000), `descricao` (null ou até 300), `tags text[] not null default '{}'` com `check (tags <@ array['operacionalidade','administrativo','militarismo'])`, `ordem int not null default 0`, `criado_por`, `criado_em`. Índice `(pasta_id, ordem)`.
- `acervo_nome_adaptado` (6.245.2): `id`, `pasta_id` (`on delete cascade`), `unidade_id`, `nome` (1 a 80), `adaptado_por`, `adaptado_em`, `unique (pasta_id, unidade_id)`.
- `acervo_trava` (6.245.2): `id`, `pasta_id` (`on delete cascade`), `unidade_id` (quem travou), `travado_por`, `travado_em`, `unique (pasta_id, unidade_id)`.
- `acervo_espalhado` (6.245.2): `id`, `pasta_id` ou `material_id` (exatamente um, `check`, os dois com `on delete cascade`), `unidade_id` (quem espalhou), `espalhado_por`, `espalhado_em`. São dois `unique` parciais: `(pasta_id, unidade_id)` e `(material_id, unidade_id)`.
- `quiz_baralho`: o Quiz de hoje apagado, como nas Global Constraints; sai `tema_id`, entra `pasta_id`, e a tabela `quiz_tema` some.
- `instrucao_material`: entram `acervo_material_id uuid references acervo_material (id) on delete set null` e `material_apagado boolean not null default false`. O `check` passa a ser `(link is not null)::int + (arquivo_id is not null)::int + arquivo_apagado::int + (acervo_material_id is not null)::int + material_apagado::int = 1`. Há um gatilho `before delete on acervo_material`, como `instrucao_arquivo_apagado`, que marca `material_apagado = true`.

- [ ] **Step 1: o teste.**
  - a migração roda duas vezes sem erro;
  - as tabelas e os `check` existem (um material com `link = 'ftp://x'` é recusado, e uma tag `'outra'` também);
  - um `quiz_baralho` sem `pasta_id` é recusado;
  - apagar um `acervo_material` usado numa instrução deixa o `instrucao_material` com `material_apagado = true`.
- [ ] **Step 2:** escrever a 0115 e rodar o teste (`pnpm --filter api test migracao-0115`).
- [ ] **Step 3: commit:** `6.245.1: a migração 0115 (o acervo, os baralhos nas pastas, a instrução aponta para o material; o Quiz de teste apagado)`.

### Task 2: A leitura e a montagem na API

**Files:**
- Create: `pacotes/contratos/src/acervo.ts` (exportar no `index.ts`)
- Create: `apps/api/src/acervo/visao.ts`, `apps/api/src/acervo/acervo.ts`, `apps/api/src/acervo/rotas.ts` (montada onde as rotas das Instruções são montadas)
- Modify: `apps/api/src/quiz/acervo.ts`, `rotas-do-acervo.ts` e `deficiencias.ts`: os temas saem e o baralho ganha `pastaId`. As Deficiências agrupam pela pasta onde agrupavam pelo tema.
- Modify: `apps/api/src/instrucoes/rotas.ts` (`POST /instrucoes/:id/materiais` só com `{ acervoMaterialId }`; o material do acervo precisa ser visível para a unidade da instrução)
- Test: `apps/api/test/acervo.test.ts`, os testes do quiz e das instruções que já existem

**Interfaces:**
- Contratos:
  - `TAGS_DO_ACERVO`, `TagDoAcervo`, `ROTULO_DA_TAG: Record<TagDoAcervo, string>`;
  - `NovaPasta = { nome, pastaPaiId: Id | null }`;
  - `NovoMaterial = { pastaId, titulo, link, descricao?, tags: TagDoAcervo[] }`;
  - `MudarMaterial` (parcial);
  - `OrdemDosMateriais = { ids: Id[] }`;
  - `type QuemCriou = { pessoa: string | null; unidade: string }`;
  - `type PastaNoAcervo = { id; nome; nomeOriginal: string | null; adaptadoPor: string | null; dona: string; quemCriou: QuemCriou; deBaixo: boolean; espalhadaPor: string | null; podeMudar: boolean; travada: boolean }` (os campos de adaptar, travar e espalhar começam nulos ou falsos na 6.245.1);
  - `type MaterialNoAcervo = { id; titulo; link; descricao: string | null; tags: TagDoAcervo[]; quemCriou; deBaixo; espalhadoPor: string | null; podeMudar: boolean }`;
  - `type ConteudoDaPasta = { pasta: PastaNoAcervo | null; caminho: { id: string; nome: string }[]; pastas: PastaNoAcervo[]; materiais: MaterialNoAcervo[]; baralhos: { id: string; nome: string; quemCriou: QuemCriou }[] }`;
  - `type AchadoNoAcervo = { tipo: 'pasta' | 'material' | 'baralho'; id; nome; caminho: string }`.
  - As mensagens exatas: `MSG_PASTA_DE_CIMA = 'Esta pasta é de uma unidade acima.'`, `MSG_MATERIAL_DE_CIMA = 'Este material é de uma unidade acima.'`, `MSG_PASTA_CHEIA = 'A pasta tem subpastas, materiais ou baralhos.'`, `MSG_LINK = 'Use um link que comece com http:// ou https://.'`.
- API (`visao.ts`):
  - `VE_SQL(dona: string, unidade: string): string`, um trecho de SQL: dona acima ou igual, ou espalhado por uma unidade da cadeia. A parte do espalhado entra na 6.245.2: aqui só a dona.
  - `podeLerComo(c, usuarioId, unidadeId, hoje): Promise<boolean>`;
  - `podeMontarAcervo(c, usuarioId, unidadeId, hoje): Promise<boolean>`.
- Rotas (todas com `exigirSessao`; a unidade é o `:u` da URL, como nas Instruções):
  - `GET /api/unidades/:u/acervo?pasta=<id>` → `ConteudoDaPasta` (sem `pasta` = a raiz: as pastas raiz que L vê);
  - `GET /api/unidades/:u/acervo/busca?q=&tag=` → `AchadoNoAcervo[]`: no máximo 50, `q` com 2 caracteres ou mais, sem caixa e sem acento (`normalizar` de `dominio`);
  - `POST /api/unidades/:u/acervo/pastas`, `PATCH /api/acervo/pastas/:id` (o nome, o original da dona) e `DELETE /api/acervo/pastas/:id`;
  - `POST /api/unidades/:u/acervo/materiais`, `PATCH /api/acervo/materiais/:id`, `PUT /api/acervo/pastas/:id/ordem` e `DELETE /api/acervo/materiais/:id`.
  - A unidade dona do que se cria é sempre o `:u`. Criar dentro de pasta visível de cima vale (ponto 6).
- O `POST /quiz/baralhos` recebe `pastaId` no lugar de `temaId`. Saem `/quiz/temas*`.

- [ ] **Step 1: os testes que falham** (`acervo.test.ts`, com a árvore fictícia CBMPE › DInter/1 › 2º GB › 1ª SB / 6ª SB):
  - os cinco do Review Focus que cabem na 6.245.1;
  - `a raiz da 1ª SB tem as pastas raiz do CBMPE, da DInter/1, do 2º GB e da 1ª SB, em ordem alfabética`;
  - `o militar comum da 1ª SB lê e não monta` (403 nos POST);
  - `a SICT, com a competência Instrução sobre o 2º GB, monta no 2º GB`;
  - `material com tags fora da lista e link sem http são recusados` (400, `MSG_LINK`);
  - `reordenar materiais muda a ordem`;
  - `a busca acha pelo nome sem acento e filtra por tag`;
  - `a busca da 1ª SB não acha nada da 6ª SB`;
  - `apagar um material usado numa instrução passada: a instrução mostra "material apagado"`;
  - `a instrução só aceita material do acervo visível para a unidade dela` (400 no material da 6ª SB).
- [ ] **Step 2: rodar e ver falhar.**
- [ ] **Step 3: implementar.**
- [ ] **Step 4: rodar e ver passar**, com os testes do quiz e das instruções acertados no lugar do tema.
- [ ] **Step 5: commit:** `6.245.1: o acervo na API (a árvore que desce, o material por link, as tags, a busca; o baralho na pasta; a instrução aponta para o material)`.

### Task 3: A tela do Acervo e o menu

**Files:**
- Create: `apps/web/src/routes/_app/instrucoes_.acervo.tsx` e `apps/web/src/componentes/acervo/` (`ArvoreDoAcervo.tsx`, `ConteudoDaPasta.tsx`, `JanelaDaPasta.tsx`, `JanelaDoMaterial.tsx`, `BuscaDoAcervo.tsx`)
- Create: `apps/web/src/api/acervo.ts`
- Modify: `apps/web/src/lib/modulos.ts` (o item "Acervo" no menu das Instruções, para todos; sai o "Acervo" do Quiz), `routes/_app/quiz/acervo` (passa a levar a `/instrucoes/acervo`), `componentes/quiz/Acervo.tsx` (os baralhos vêm da pasta), `componentes/instrucoes/MateriaisDaInstrucao.tsx` (escolher o material do acervo, com a busca, no lugar do link e do arquivo)
- Test: `apps/web/src/__testes__/acervo.test.tsx` e os testes do quiz e das instruções que já existem

- [ ] **Step 1: os testes que falham.**
  - a raiz lista as pastas, e abrir uma pasta pede só ela (um pedido por pasta aberta);
  - o caminho no alto volta às pastas de cima;
  - "quem criou" aparece em pasta, material e baralho;
  - quem não monta não vê "Nova pasta" nem "Novo material";
  - o filtro de tag e a busca;
  - o material abre o link em nova aba (o visor na tela é da 6.245.3);
  - na instrução, "Escolher do acervo" põe o material, e o material antigo de arquivo continua abrindo.
- [ ] **Step 2: rodar e ver falhar.**
- [ ] **Step 3: implementar.** Siga o jeito da tela do Acervo do Quiz de hoje (`componentes/quiz/Acervo.tsx`), sem desenho novo: pastas em lista com recuo e o conteúdo ao lado.
- [ ] **Step 4: rodar e ver passar.** Depois `pnpm test && pnpm typecheck && pnpm build:vercel` → verde.
- [ ] **Step 5:** a RN do acervo (descer, quem monta, só link, tags) e a linha em `docs/decisoes.md`. O glossário ganha **Acervo** e **Pasta do acervo**.
- [ ] **Step 6: commit:** `6.245.1: a tela do Acervo nas Instruções; a instrução escolhe o material do acervo`.

## 6.245.2 — Adaptar o nome, travar e espalhar (sem migração)

**Decisão do usuário (17/12), o ponto 8:** espalhar não copia e não muda a dona.
- A unidade de baixo continua dona.
- A de cima só replica o que um filho criou, para que a árvore dela, que antes não via, passe a ver.
- Adaptar é outro instituto, independente do espalhar. A de cima pode também adaptar o nome do que espalhou, pela mesma regra do adaptar: vale para ela e para as de baixo, mostra quem adaptou, e ela continua sem ser dona.
- Não há cópia em nenhum caso.

### Task 4: Na API

**Files:**
- Modify: `apps/api/src/acervo/visao.ts` e `acervo.ts`
- Modify: `apps/api/src/acervo/rotas.ts`
- Test: `apps/api/test/acervo-adaptar-espalhar.test.ts`

**Interfaces:**
- **O nome que vale para quem lê como L:**
  - é a adaptação da unidade mais próxima de L, entre L e as de cima, que não esteja estritamente abaixo de uma unidade T que travou a pasta ou uma pasta acima dela (a trava vale para as subpastas, ponto 13);
  - sem adaptação, vale o nome da dona;
  - é o mesmo desenho do `marcaDosBlocosSql` (6.236, `apps/api/src/voluntariado/marca-dos-blocos.ts`), com um trecho de SQL `nomeQueValeSql(pasta, unidade)`.
  - `nomeOriginal` e `adaptadoPor` (`"<sigla>"`) vêm preenchidos quando o nome é adaptado.
- **Rotas:**
  - `PUT /api/unidades/:u/acervo/pastas/:id/nome {nome}`: só em pasta de dona estritamente acima de `:u`, por quem monta em `:u`. Com a trava ativa, é recusada (403 `A adaptação desta pasta está travada.`). Mandar o nome que já vale de cima apaga a linha.
  - `DELETE /api/unidades/:u/acervo/pastas/:id/nome`: volta ao nome de cima.
  - `POST` e `DELETE /api/unidades/:u/acervo/pastas/:id/trava`: por quem monta em `:u`, numa pasta que `:u` vê. Vale para as unidades estritamente abaixo de `:u`.
  - `POST /api/unidades/:u/acervo/espalhar {pastaId?|materialId?}` e `DELETE /api/acervo/espalhados/:id`: só o que tem dona estritamente abaixo de `:u` (ponto 8). A dona continua a de baixo, e `:u` não edita (os PATCH continuam recusados). O espalhado mostra `espalhadaPor`.
- **O aviso ao apagar o espalhado (ponto 14):** ao apagar uma pasta ou um material espalhado, cada pessoa que espalhou ganha uma Missão, pelo `gravarMissao` (`apps/api/src/missoes/gravar.ts`), destino a própria pessoa, sem prazo, com o texto `A pasta "<nome>" que você espalhou foi apagada pela <sigla da dona>.` (ou `O material "<título>"…`). É a mesma transação. **Provisória:** o aviso é uma Missão.

- [ ] **Step 1: os testes que falham.**
  - os dois do Review Focus (a trava ligada depois da adaptação; o espalhado apagado);
  - `a adaptação do 2º GB vale para a 1ª SB e não para a DInter/1`;
  - `a adaptação da 1ª SB vence a do 2º GB para a 1ª SB`;
  - `a trava da DInter/1 numa pasta do CBMPE derruba a adaptação do 2º GB nela e nas subpastas`;
  - `o 2º GB espalha a pasta da 1ª SB: a 6ª SB a vê, com "Espalhada pelo 2º GB", e não a muda`;
  - `não se espalha o que é de cima nem de outro ramo`;
  - `o espalhado muda quando a dona muda` (ponto 14).
- [ ] **Step 2: rodar e ver falhar.**
- [ ] **Step 3: implementar.**
- [ ] **Step 4: rodar e ver passar.**
- [ ] **Step 5: commit:** `6.245.2: adaptar o nome, travar a adaptação e espalhar no acervo`.

### Task 5: Na tela

**Files:**
- Modify: `apps/web/src/componentes/acervo/*` e `apps/web/src/api/acervo.ts`
- Test: `apps/web/src/__testes__/acervo.test.tsx`

- [ ] **Step 1: os testes que falham.**
  - a pasta adaptada mostra o nome e, embaixo, `Adaptada pela <sigla> · original: <nome>`;
  - a travada mostra `Adaptação travada pela <sigla>` e esconde "Adaptar nome";
  - o espalhado mostra `Espalhada pela <sigla> · de <sigla da dona>`;
  - quem monta vê "de baixo" e o botão "Espalhar"; quem não monta não vê;
  - "Adaptar nome", "Travar adaptação" e "Espalhar" ficam no menu da pasta.
- [ ] **Step 2: rodar e ver falhar.**
- [ ] **Step 3: implementar.**
- [ ] **Step 4: rodar e ver passar.** Depois `pnpm test && pnpm typecheck && pnpm build:vercel`.
- [ ] **Step 5:** a RN de adaptar, travar e espalhar, e a linha em `docs/decisoes.md`.
- [ ] **Step 6: commit:** `6.245.2: adaptar, travar e espalhar na tela do Acervo`.

## 6.245.3 — O link na tela e o aviso ao apagar (sem migração)

### Task 6: O reconhecimento do link (ponto 11)

**Files:**
- Modify: `pacotes/contratos/src/acervo.ts` (`tipoDoLink`)
- Create: `apps/web/src/componentes/acervo/VisorDoMaterial.tsx`
- Test: `pacotes/contratos/test/acervo-link.test.ts` e `apps/web/src/__testes__/visor-do-material.test.tsx`

**Interfaces:** `tipoDoLink(link: string): { tipo: 'youtube' | 'drive' | 'imagem' | 'pdf' | 'outro'; embutir: string | null }`.
- YouTube: `youtube.com/watch?v=`, `youtu.be/` e `youtube.com/shorts/` → `https://www.youtube-nocookie.com/embed/<id>`.
- Drive: `drive.google.com/file/d/<id>/…` → `https://drive.google.com/file/d/<id>/preview`.
- Imagem: termina em `.png`, `.jpg`, `.jpeg`, `.gif` ou `.webp`, sem contar a query.
- PDF: termina em `.pdf`.
- O resto: `outro`, com `embutir` nulo.

- [ ] **Step 1: os testes que falham.**
  - os casos de cada tipo, e um link do YouTube sem id → `outro`;
  - o visor põe `iframe` no YouTube, no Drive e no PDF, e `img` na imagem;
  - todos têm o botão `Abrir em nova aba`;
  - no Drive, a frase `Se não abrir, o arquivo precisa estar compartilhado como "qualquer pessoa com o link".`;
  - no PDF, se o `iframe` der erro de carga, fica só o `Abrir em nova aba`.
- [ ] **Step 2: rodar e ver falhar.**
- [ ] **Step 3: implementar.** Confira se o CSP do site (`vercel.json`, `frame-src`/`img-src`) deixa os três hosts. Se não deixar, acrescente `https://www.youtube-nocookie.com` e `https://drive.google.com` ao `frame-src` e diga no resumo. Não mexa em nada além dessas duas diretivas.
- [ ] **Step 4: rodar e ver passar.**
- [ ] **Step 5: commit:** `6.245.3: o material abre na tela (YouTube, Drive, imagem e PDF)`.

### Task 7: O aviso antes de apagar o material (ponto 15)

**Files:**
- Modify: `apps/api/src/acervo/rotas.ts` (`DELETE /api/acervo/materiais/:id`), `componentes/acervo/JanelaDoMaterial.tsx`
- Test: `acervo.test.ts` e `acervo.test.tsx`

- [ ] **Step 1: os testes que falham.**
  - API: sem `?confirmar=1`, um material usado em instrução com `fim >= hoje` responde 409 `{ erro: 'Este material está em instruções em andamento ou futuras.', instrucoes: [{ id, titulo, inicio, fim, unidade }] }`;
  - API: com `?confirmar=1`, apaga, e as passadas e as futuras mostram "material apagado";
  - sem uso em instrução que não acabou, apaga direto;
  - tela: a janela lista as instruções e pede "Apagar mesmo assim".
- [ ] **Step 2: rodar e ver falhar.**
- [ ] **Step 3: implementar.**
- [ ] **Step 4: rodar e ver passar.** Depois `pnpm test && pnpm typecheck && pnpm build:vercel`.
- [ ] **Step 5: commit:** `6.245.3: o aviso das instruções antes de apagar o material`.
