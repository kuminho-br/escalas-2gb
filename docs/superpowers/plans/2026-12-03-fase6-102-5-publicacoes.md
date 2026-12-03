# 6.102.5: as publicações — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** a coluna da direita da tela inicial ganha "Publicações": textos maiores, com capa e documento ou link, que abrem grandes por cima da tela inicial e têm endereço próprio. O gestor e o auxiliar administrativo publicam para a unidade e as de baixo.

**Architecture:**
- **Dados:** duas tabelas novas (0071), `publicacao` e `publicacao_leitura`. A capa e o anexo usam o depósito `arquivo` (0057).
- **Quem vê:** os lotados hoje na unidade da publicação e nas de baixo, como no aviso.
- **Endereço:** a publicação aberta é uma rota filha da tela inicial (`/publicacoes/{endereço}`). A tela inicial fica montada por baixo.

**Tech Stack:** Hono + Postgres (migração 0071), zod em `pacotes/contratos`, React + TanStack Router/Query, Vitest.

**Spec:**
- `docs/ideias/publicacoes-e-missoes.md`: o modelo e as escolhas da CONCEPÇÃO nas publicações.
- `docs/superpowers/specs/2026-12-02-tela-inicial-v4-design.md`: as decisões 5 e 6, a seção 10, as seções 14 e 15 e o critério de aceite 8.
- Mockup `docs/telas/refatoracao/inicio-v4/` (proposta F), só como guia.

**Depende da 6.102.4** (a coluna da direita e `alcanceDeCadastro` em `acesso.ts`). Começar só depois de ela estar na `main`.

## Global Constraints

- Migração `apps/api/banco/migracoes/0071_publicacao.sql`: idempotente, numa transação, sem o prefixo do esquema. O teste roda a migração duas vezes. Se a 0071 já existir na `main`, usar o próximo número livre e avisar a PLANEJAMENTO.
- **Limites:** título até 120 caracteres; resumo até 200; texto até 20 000. Arquivo até 4 MB (`LIMITE_DO_ARQUIVO`), um por pedido.
- **Anexo:** nenhum ou um, por arquivo (os tipos do depósito) ou por link `http://` ou `https://` (a mesma validação de `MaterialNovo`), com nome.
- **Capa:** opcional, PNG ou JPG.
- **Textos exatos:**
  - o painel: `"Publicações"`, `"Publicar"`, `"Nova"`, `"Documento"`, `"Link"`, `"Ver todas as publicações"`;
  - a aberta: `"Publicação de {posto} {nome de guerra}, em {d/m/aaaa}, para {sigla} e abaixo"`, `"atualizada em {d/m/aaaa}"`, `"Abrir"`, `"Arquivo apagado"`, `"Copiar o endereço"`, `"Endereço copiado."`, `"Voltar à tela inicial"`, `"Aberta por {N} militares"` (1: `"Aberta por 1 militar"`), `"Editar"`, `"Retirar"`;
  - `"Esta publicação foi retirada."`, `"Publicação não encontrada."`, `"Você não tem nível de acesso nesta unidade."`.
- **O texto é corrido:** quebras de linha mantidas (`whitespace-pre-line`), sem formatação e sem HTML.
- **Painel de texto:** cantos arredondados; fecha com Esc e com o clique fora, e devolve o foco.
- Em 390 px a página não rola para o lado; tudo que se toca tem pelo menos 44 px.
- **Laboratório:** as rotas das publicações não entram em `DO_REAL`; no Laboratório vão ao espelho, como os avisos.
- **`retirada_por` fica fora de qualquer check** (o mesmo motivo da 6.102.4): apagar quem retirou não apaga a publicação de outro autor.
- Dados de teste fictícios. Nenhuma matrícula `990`.

## Escolhas deste plano

Da CONCEPÇÃO (o usuário mandou seguir): anexo único; capa opcional; endereço curto tirado do título, único e fixo; "Nova" enquanto a pessoa não abriu; altera e retira o autor ou quem tem nível de acesso na unidade da publicação ou numa de cima; limites de 120, 200 e 20 000; a unidade assessora publica em nome da assessorada; sem rascunho, agendamento, comentários ou reações.

Da PLANEJAMENTO:
1. **Em que unidade se publica:** a que está no alcance da conta com as de baixo (`alcanceDeCadastro` com `incluiAbaixo`). Assim a competência sobre uma unidade permite publicar em nome dela (a assessora), e uma competência que não inclui as de baixo não permite.
2. **Quem vê:** os lotados hoje na unidade e nas de baixo, mais o autor e quem pode alterar (para abrir o endereço da própria publicação).
3. **O endereço:** o título em minúsculas, sem acentos, com hífens no lugar do resto, até 80 caracteres; vazio vira `publicacao`; repetido ganha `-2`, `-3`… A publicação retirada guarda o endereço, e ele não se reaproveita.
4. **A lista da tela inicial:** as 4 mais novas; a primeira em destaque, com a capa. "Ver todas as publicações" leva a `/publicacoes`, com até 100, da mais nova para a mais velha.
5. **"Aberta por N militares"** aparece para quem pode alterar. Conta sem militar não registra leitura.
6. **Arquivos em dois passos:** primeiro a publicação, depois a capa e o anexo. Se um arquivo não subir, a publicação fica no ar, a janela continua aberta em edição e diz o que faltou.
7. **O arquivo de publicação** só se baixa pela rota da publicação; `/api/arquivos/:id` responde 404 para ele. Assim a retirada vale também para o arquivo.
8. **Endereço colado sem estar logado:** depois de entrar, a pessoa cai na publicação.
9. **Trocar o anexo** (por outro arquivo, por link ou por nenhum) apaga o arquivo antigo do depósito, na mesma transação. Tirar a capa também.
10. **Conta sem militar** não tem "Nova" (nunca registra leitura) e não conta em "Aberta por".

## Review Focus

1. **Endereço colado sem sessão:** entra e cai na publicação, e não no início. Teste `sem sessão o endereço volta depois de entrar` (T5).
2. **Retirada:** quem tem o endereço vê "Esta publicação foi retirada.", sem título, texto, capa nem anexo, e o arquivo não baixa. Teste `retirada não entrega conteúdo nem arquivo` (T2 e T3).
3. **Dois títulos iguais ao mesmo tempo:** as duas publicam, com endereços diferentes. Teste `títulos iguais ganham -2` (T2), com a tentativa de novo na violação do índice único.
4. **Link perigoso** (`javascript:`): recusado na gravação. Teste `o anexo por link só aceita http e https` (T2).
5. **Arquivo apagado do depósito:** a publicação continua, com "Arquivo apagado". Teste `apagar o arquivo deixa a publicação` (T1).

---

### Task 1: as tabelas, os contratos e o endereço

**Files:**
- Create: `apps/api/banco/migracoes/0071_publicacao.sql`, `pacotes/contratos/src/publicacoes.ts`, `apps/api/src/publicacoes/endereco.ts`
- Modify: `pacotes/contratos/src/index.ts`
- Test: `apps/api/test/migracao-0071.test.ts`, `apps/api/test/publicacoes-endereco.test.ts`

**Interfaces:**
- **`publicacao`:**
  - `id uuid pk`, `unidade_id → unidade`, `autor_id → usuario`;
  - `titulo` (1 a 120), `resumo` (1 a 200), `texto` (1 a 20000), `endereco text not null unique`;
  - `capa_id → arquivo on delete set null`;
  - `anexo_nome text`, `anexo_link text`, `anexo_arquivo_id → arquivo on delete set null`, `anexo_arquivo_apagado boolean not null default false`; check: no máximo um entre link, arquivo e apagado;
  - check: `anexo_nome` preenchido se e só se há link, arquivo ou "arquivo apagado";
  - `publicada_em timestamptz not null default now()`, `atualizada_em`, `retirada_em`, `retirada_por → usuario` (as rotas gravam as duas juntas; sem check, ver Global Constraints);
  - gatilho `before delete on arquivo`: o anexo que usava o arquivo fica `anexo_arquivo_apagado = true` (como o `instrucao_arquivo_apagado`);
  - gatilho `auditoria_registro`. Índice por `unidade_id` nas não retiradas.
- **`publicacao_leitura`:** `publicacao_id → publicacao on delete cascade`, `militar_id → militar`, `aberta_em timestamptz not null default now()`, chave primária `(publicacao_id, militar_id)`. Sem auditoria: é uso.
- **`endereco.ts`:** `enderecoDoTitulo(titulo: string): string` e `enderecoLivre(c, base): Promise<string>`.
- **Contratos:**
  - `NovaPublicacao = {unidadeId, titulo, resumo, texto, anexoLink: {nome, link}|null}`;
  - `MudarPublicacao = {titulo?, resumo?, texto?, anexoLink?: {nome, link}|null, tirarCapa?: true, tirarAnexo?: true}`;
  - `AnexoDaPublicacao = {tipo:'link', nome, link} | {tipo:'arquivo', nome, mime, tamanho} | {tipo:'apagado', nome}`;
  - `ResumoDaPublicacao = {id, endereco, titulo, resumo, autor: {posto, nomeGuerra}, publicadaEm, temCapa, anexo: 'documento'|'link'|null, nova}`;
  - `PublicacaoAberta = {retirada: true} | {retirada: false, ...ResumoDaPublicacao sem anexo, texto, unidadeId, unidadeSigla, atualizadaEm: string|null, anexo: AnexoDaPublicacao|null, podeAlterar, abertaPor: number|null}`;
  - `ListaDePublicacoes = {publicacoes: ResumoDaPublicacao[], ondePublicar: {id, rotulo}[]}`.

- [ ] **Step 1: Testes que falham:**
  - `a migração 0071 roda duas vezes`
  - `apagar o arquivo deixa a publicação`
  - `o endereço sai do título`: `'Operação Verão 2027!'` → `'operacao-verao-2027'`; `'???'` → `'publicacao'`; título de 200 letras → no máximo 80.
  - `apagar militar leva as publicações dele`
  - `apagar quem retirou não apaga a publicação de outro autor`
- [ ] **Step 2:** `pnpm --filter api test migracao-0071 publicacoes-endereco`. Esperado: FAIL.
- [ ] **Step 3:** Implementar. Rodar também `apagar-militar` e `registros-alheios`.
- [ ] **Step 4:** PASS. **Step 5:** Commit `6.102.5: as tabelas das publicações e o endereço curto`.

### Task 2: publicar, listar, abrir, alterar e retirar

**Files:**
- Create: `apps/api/src/publicacoes/publicacoes.ts`, `apps/api/src/publicacoes/rotas.ts`
- Modify: `apps/api/src/rotas-do-sistema.ts`
- Test: `apps/api/test/publicacoes.test.ts`

**Interfaces:**
- Consome: `alcanceDeCadastro` (6.102.4), `temPapel`, os contratos e `enderecoLivre`.
- `GET /api/publicacoes?limite=` (padrão 100, máximo 100) → `ListaDePublicacoes`, sem as retiradas; `ondePublicar` segue a escolha 1.
- `POST /api/publicacoes` (`NovaPublicacao`) → 201 `{id, endereco}`; 403 fora do que a escolha 1 permite; 400 em unidade extinta.
- `GET /api/publicacoes/:endereco` → `PublicacaoAberta`; 404 para quem não vê; retirada devolve só `{retirada: true}` a quem a veria.
- `POST /api/publicacoes/:id/aberta` → 204; grava a leitura do militar da conta uma vez.
- `PATCH /api/publicacoes/:id` (`MudarPublicacao`) → 204; sem mudança não grava; com mudança, preenche `atualizada_em`. O endereço não muda. Escolha 9 para o anexo.
- `POST /api/publicacoes/:id/retirar` → 204.
- `PATCH` e retirar: 403 para quem não é o autor nem tem nível de acesso na unidade ou acima.
- `podeVerPublicacao(c, usuarioId, publicacaoId, hoje): Promise<boolean>` (escolha 2), usada pela T3.

- [ ] **Step 1: Testes que falham:**
  - `os lotados na unidade e abaixo veem; os de cima e os de outra não`
  - `a competência sobre a unidade permite publicar nela; sem as de baixo, não`
  - `títulos iguais ganham -2`
  - `o anexo por link só aceita http e https`
  - `Nova some depois de abrir`, e a segunda abertura não duplica.
  - `quem altera é o autor ou o nível de acesso da unidade ou de cima`
  - `retirada não entrega conteúdo nem arquivo`: a resposta é exatamente `{retirada: true}`.
  - `mudar o título não muda o endereço`
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** PASS.
- [ ] **Step 5:** Commit `6.102.5: publicar, listar, abrir, alterar e retirar`.

### Task 3: a capa e o anexo por arquivo

**Files:**
- Modify: `apps/api/src/publicacoes/rotas.ts`, `apps/api/src/instrucoes/rotas.ts` (escolha 7), `pacotes/contratos/src/publicacoes.ts`
- Test: `apps/api/test/publicacoes-arquivos.test.ts`

**Interfaces:**
- `POST /api/publicacoes/:id/capa` (multipart, campo `arquivo`) → 204; só PNG ou JPG (400 `"A capa precisa ser PNG ou JPG."`).
- `POST /api/publicacoes/:id/anexo` (multipart, campo `arquivo`) → 204; troca o anexo que houver.
- Os dois usam `guardarArquivo` na unidade da publicação e apagam o arquivo que saiu, na mesma transação. Pedem o mesmo poder do `PATCH`.
- `GET /api/publicacoes/:id/capa` (`Content-Disposition: inline`, `Cache-Control: private, no-store`, `X-Content-Type-Options: nosniff`) e `GET /api/publicacoes/:id/anexo` (download, os cabeçalhos de `/arquivos/:id`): pedem `podeVerPublicacao`; retirada: 404.
- `GET /api/arquivos/:id` responde 404 para arquivo que é capa ou anexo de publicação.

- [ ] **Step 1: Testes que falham:**
  - `enviar e baixar o anexo`
  - `a capa recusa PDF`
  - `arquivo acima de 4 MB é 400`
  - `trocar o anexo apaga o antigo`
  - `quem não vê a publicação não baixa`, inclusive por `/api/arquivos/:id`
  - `retirada não entrega conteúdo nem arquivo`: capa e anexo respondem 404.
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** PASS.
- [ ] **Step 5:** Commit `6.102.5: a capa e o anexo das publicações`.

### Task 4: a lista na tela inicial e "Todas as publicações"

Ativar a skill `frontend-design:frontend-design` nesta tarefa e na T5.

**Files:**
- Create: `apps/web/src/api/publicacoes.ts`, `apps/web/src/componentes/inicio/PainelDePublicacoes.tsx`, `apps/web/src/componentes/publicacoes/ItemDaPublicacao.tsx`, a rota `/publicacoes` (`apps/web/src/routes/_app/publicacoes.index.tsx`, ver a T5)
- Modify: a tela inicial (a coluna da direita, abaixo das missões), `apps/web/src/lib/titulo-da-aba.ts`
- Test: `apps/web/src/__testes__/publicacoes-na-inicial.test.tsx`

**Interfaces:**
- `consultaPublicacoes(limite)`, `publicar(dados)`, `mudarPublicacao(id, dados)`, `retirarPublicacao(id)`, `marcarAberta(id)`, `enviarCapa(id, arquivo)`, `enviarAnexo(id, arquivo)`.
- **`PainelDePublicacoes`:** o título e "Publicar" (quando `ondePublicar` não é vazio); a primeira em destaque, com a capa (sem capa, sem imagem); cada item com "Nova", o título, o resumo em até duas linhas, o autor, a data e "Documento" ou "Link"; "Ver todas as publicações". Cada item é um link para `/publicacoes/{endereço}`. Sem publicação e sem poder publicar, ou com falha na consulta, o painel não aparece.
- `/publicacoes` (título `"Publicações"`): a lista completa com o mesmo item. Vazia: `"Nenhuma publicação."`.

- [ ] **Step 1: Testes que falham:**
  - `a primeira vem em destaque e a lista tem no máximo 4`
  - `a marca Nova aparece só nas não abertas`
  - `quem não publica não vê Publicar`
  - `sem publicações o painel não aparece para quem não publica`
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** PASS.
- [ ] **Step 5:** Commit `6.102.5: as publicações na tela inicial`.

### Task 5: a publicação aberta, com endereço próprio, e a janela de publicar

**Files:**
- Create:
  - `apps/web/src/componentes/publicacoes/PublicacaoAberta.tsx`, `apps/web/src/componentes/publicacoes/JanelaDaPublicacao.tsx`, `apps/web/src/componentes/inicio/TelaInicial.tsx`;
  - `apps/web/src/routes/_app/_inicio.tsx`: o layout sem caminho, que desenha a `TelaInicial` e o `<Outlet />`;
  - `apps/web/src/routes/_app/_inicio/index.tsx`: o `validateSearch` e o `beforeLoad` de hoje (o aviso e o redirecionamento `/?mes=…` → Grade);
  - `apps/web/src/routes/_app/_inicio/publicacoes.$endereco.tsx`: a publicação aberta;
  - a lista da T4 fica em `apps/web/src/routes/_app/publicacoes.index.tsx`, sem um `publicacoes.tsx` que viraria pai da aberta. Se o gerador de rotas recusar a divisão, parar e avisar a PLANEJAMENTO.
- Modify/Delete: `apps/web/src/routes/_app/index.tsx` (sai: o conteúdo vai para a `TelaInicial` e o `_inicio/index.tsx`), `apps/web/src/routes/_app.tsx` (escolha 8), `apps/web/src/lib/titulo-da-aba.ts`
- Test: `apps/web/src/__testes__/publicacao-aberta.test.tsx`

**Interfaces:**
- **Rotas:** `/` e `/publicacoes/{endereço}` dividem um layout sem caminho próprio que desenha a `TelaInicial`; navegar de uma para a outra não a desmonta (o tema escuro, a ordem das cartas e a rolagem ficam). `/publicacoes` continua uma tela à parte. O redirecionamento antigo `/?mes=…` → Grade continua.
- Abrir uma publicação não conta como entrada em módulo (6.102.2) nem dispara a volta.
- **`PublicacaoAberta`:** diálogo grande, por cima da tela inicial: a capa, a linha de quem publicou, o título, "atualizada em", o texto, o anexo (nome, tipo, tamanho e "Abrir"; link abre em aba nova com `rel="noopener noreferrer"`), "Copiar o endereço" (o endereço completo; se a área de transferência recusar, o endereço aparece selecionado num campo de texto) e "Voltar à tela inicial". Para quem pode: "Aberta por N militares", "Editar" e "Retirar" (com confirmação). Ao abrir, chama `marcarAberta` e a lista perde o "Nova". Fechar vai para `/`. Retirar fecha, vai para `/` e atualiza a lista.
- **`JanelaDaPublicacao`** (título `"Publicar"` ou `"Editar publicação"`): "Unidade" (as de `ondePublicar`; parada na edição), "Título", "Resumo", "Texto", "Capa (opcional)" e "Anexo": "Nenhum", "Arquivo" ou "Link" (nome e endereço). Segue a escolha 6. Ao publicar, abre a publicação nova.
- **Escolha 8:** em `_app.tsx`, sem sessão num endereço `/publicacoes/…`, o redirecionamento leva `voltar` com o caminho para `/entrar`.

- [ ] **Step 1: Testes que falham:**
  - `o endereço colado abre a publicação por cima da tela inicial`
  - `abrir e fechar não desmonta a tela inicial`
  - `Esc fecha e volta para o início`
  - `copiar o endereço copia o caminho completo`
  - `a retirada mostra só a frase`
  - `sem sessão o endereço volta depois de entrar`
  - `se o arquivo não sobe, a janela diz e a publicação fica`
  - `abrir uma publicação não conta acesso a módulo`
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** `pnpm --filter web test`. Esperado: PASS.
- [ ] **Step 5:** Commit `6.102.5: a publicação aberta, com endereço próprio`.

### Task 6: verificação, revisão e envio

- [ ] `pnpm test && pnpm typecheck && pnpm build:vercel`, todos com saída 0.
- [ ] Rodar o site local com dados fictícios e conferir em 1440, 768 e 390 px: publicar com capa e documento; colar o endereço numa aba sem sessão; editar; retirar; um militar de outra unidade.
- [ ] No diff, nenhuma matrícula `990` e nenhum `.env`. A única migração é a 0071.
- [ ] Revisão final do branch com o Opus medium (model explícito). Corrigir os Critical e os Important, cada um com um teste que falhava antes.
- [ ] Push da branch `fase6-102-5-publicacoes`. Mandar à PLANEJAMENTO o resumo: as escolhas (com o custo, se erradas), o que ficou de fora de propósito e os minors adiados.
