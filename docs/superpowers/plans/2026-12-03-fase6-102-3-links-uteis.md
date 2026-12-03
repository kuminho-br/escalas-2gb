# 6.102.3: os links úteis — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** a tela inicial ganha, logo abaixo dos próximos serviços, o carrossel "Links úteis": os atalhos da própria pessoa para outros sistemas. Cada link tem nome, endereço e ícone (da galeria, iniciais com cor, ou um PNG enviado). Os links ficam no servidor e valem em qualquer aparelho.

**Architecture:**
- **Dados:** uma tabela nova (0070), `link_util`, por conta. O PNG fica na própria linha (`bytea`, até 100 KB), e não no depósito `arquivo`: o depósito é da unidade, e o ícone é da pessoa.
- **API:** as rotas ficam sob `/api/eu/links`, como os acessos da 6.102.2. Entram em `DO_REAL`, porque os links são da pessoa, e não dado de teste.
- **Tela:** um componente `LinksUteis` na tela inicial e a janela "Novo link".

**Tech Stack:** Hono + Postgres (migração 0070), zod em `pacotes/contratos`, React + TanStack Query, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-02-tela-inicial-v4-design.md`: as decisões 4, 8 e 10, a seção 5 (links úteis), "Dados novos" 3, as seções 14 e 15 e o critério de aceite 6. Mockup `docs/telas/refatoracao/inicio-v4/` (proposta F; `novoLinkE` em `inicio-v4.js`), só como guia.

## Global Constraints

- Migração `apps/api/banco/migracoes/0070_link_util.sql`: idempotente, numa transação, sem o prefixo do esquema. O teste roda a migração duas vezes.
- **Limites:**
  - até 20 links por pessoa;
  - nome de 1 a 40 caracteres;
  - endereço até 500 caracteres, só `http://` ou `https://` (a mesma regra de `MaterialNovo`);
  - PNG quadrado, de 32 a 256 px (lados com até 2 px de diferença contam como quadrados), até 100 KB (102 400 bytes).
- **Galeria** (14 ícones, nesta ordem, com o código guardado no banco e o nome que a leitura de tela ouve):
  - `documento` (FileText, "Documento"), `email` (Mail, "E-mail"), `portal` (Globe, "Portal"), `link` (Link, "Link"), `dinheiro` (Banknote, "Dinheiro"), `jornal` (Newspaper, "Jornal"), `telefone` (Phone, "Telefone");
  - `calendario` (CalendarDays, "Calendário"), `mapa` (Map, "Mapa"), `pasta` (Folder, "Pasta"), `escudo` (Shield, "Escudo"), `cruz` (Cross, "Cruz"), `chama` (Flame, "Chama"), `conversa` (MessagesSquare, "Conversa").
- **As 6 cores das iniciais:** `#8E1B1B`, `#2F6FB0`, `#2F8F5B`, `#6E56A8`, `#C08A1E`, `#4A5765`, com as iniciais em branco.
- **Textos exatos:**
  - o painel: `"Links úteis"`, `"Seus atalhos para outros sistemas"`, `"Adicionar"`, `"Editar"`, `"Concluir"`, `"Tirar {nome}"` (o "×", para a leitura de tela);
  - a janela: `"Novo link"`, `"Nome"`, `"Endereço"`, `"Ícone"`, `"Da galeria"`, `"Iniciais"`, `"Enviar imagem"`, `"Escolher um PNG"`, `"Quadrado, de 32 a 256 px, até 100 KB. O sistema ajusta ao tamanho do ícone."`, `"Adicionar link"`;
  - as recusas do PNG: `"A imagem tem {N} KB; o limite é 100 KB."`, `"A imagem tem {L}×{A} px; ela precisa ser quadrada, de 32 a 256 px."`, `"A imagem precisa ser PNG."`, `"Escolha um PNG, ou use a galeria ou as iniciais."`;
  - as outras recusas: `"Você já tem 20 links. Tire um para adicionar outro."`, `"Link não encontrado."`.
- O endereço abre numa aba nova (`target="_blank"`, `rel="noopener noreferrer"`).
- **Tema escuro**, como o resto da tela inicial: painel de cantos chanfrados.
- **Menos movimento** (`pedeMenosMovimento()` ou `prefers-reduced-motion`): no modo de edição, os ícones não tremem.
- **Toque:** tudo que se toca tem pelo menos 44 px de altura. Em 390 px a página não rola para o lado; o carrossel rola por dentro.
- Dados de teste fictícios. Nenhuma matrícula `990`.

## Escolhas deste plano (da PLANEJAMENTO)

1. **O PNG fica na linha do link**, e não no depósito: o depósito pede uma unidade dona e entra na conta da unidade; o ícone é da pessoa e sai junto com o link. O servidor confere o tamanho pelo cabeçalho do PNG (os 8 bytes da assinatura e as medidas do bloco `IHDR`), sem biblioteca de imagem.
2. **"O sistema ajusta ao tamanho do ícone"** é a tela: a imagem é mostrada em 48 px (`object-contain`). O servidor não redimensiona.
3. **As iniciais** saem do nome na hora de salvar: a primeira letra da primeira palavra e a da última (uma palavra só: as duas primeiras letras), em maiúsculas. Palavras de até 2 letras em minúsculas ("da", "de", "do") não contam. Ficam guardadas: mudar o nome depois não as muda.
4. **Editar:** no modo de edição, o "×" tira o link na hora, sem pedir confirmação: refazer é fácil. A ordem é a de criação; o link novo vai para o fim. **Fora desta entrega:** mudar a ordem e editar um link (para corrigir, tira e põe de novo).
5. **Lugar na tela:** entre os próximos serviços e os módulos (decisão 4). No Laboratório também aparece, com os links do real (`DO_REAL`).
6. **Quem vê:** toda conta, mesmo sem militar. Começa só com "Adicionar" (decisão 10).
7. **Os ícones da galeria** usam o `lucide-react`, que o site já usa.

## Review Focus

1. **Arquivo que diz ser PNG e não é** (um JPG renomeado, ou um texto): o servidor recusa com "A imagem precisa ser PNG.", mesmo que a tela deixe passar. Teste `o servidor confere a assinatura e as medidas do PNG` (T1).
2. **Endereço `javascript:`** ou sem esquema (`www.sei.pe.gov.br`): recusado com a mensagem do campo. Teste `o endereço só aceita http e https` (T1).
3. **Dois cliques em "Adicionar link"** (rede lenta): grava um só. O botão fica ocupado durante a gravação. Teste `o envio duplo grava um link só` (T3).
4. **Falha ao carregar os links:** o painel não aparece, sem erro na tela, como o dos avisos. Teste `sem resposta da API o painel some` (T2).
5. **Conta de outra pessoa:** tirar ou ler o ícone de um link que não é da conta responde 404. Teste `cada conta só vê e tira os seus` (T1).

---

### Task 1: a tabela, o contrato e as rotas

**Files:**
- Create: `apps/api/banco/migracoes/0070_link_util.sql`, `pacotes/contratos/src/links-uteis.ts`, `apps/api/src/rotas/links-uteis.ts`, `apps/api/src/rotas/png.ts`
- Modify: `pacotes/contratos/src/index.ts`, `apps/api/src/rotas/eu.ts` (monta as rotas em `/links`), `apps/web/src/laboratorio/modo.ts` (`'/api/eu/links'` em `DO_REAL`)
- Test: `apps/api/test/migracao-0070.test.ts`, `apps/api/test/links-uteis.test.ts`

**Interfaces:**
- **A tabela `link_util`:**
  - `id uuid pk default gen_random_uuid()`, `usuario_id uuid not null references usuario (id) on delete cascade`;
  - `ordem int not null`, `nome text not null` (1 a 40), `endereco text not null` (até 500);
  - `icone text not null check (icone in ('galeria','iniciais','imagem'))`;
  - `galeria text`, `iniciais text` (1 a 2 caracteres), `cor text`, `imagem bytea` (até 102 400 bytes);
  - check: `galeria` preenchida se e só se `icone = 'galeria'`; `iniciais` e `cor` se e só se `'iniciais'`; `imagem` se e só se `'imagem'`;
  - `criado_em timestamptz not null default now()`; índice `(usuario_id, ordem)`;
  - sem auditoria: é preferência da pessoa, como o acesso a módulo.
- **Contrato (`links-uteis.ts`):**
  - `LIMITE_DE_LINKS = 20`, `GALERIA` (os 14 códigos, na ordem dos Global Constraints), `CORES_DAS_INICIAIS` (as 6 cores);
  - `NovoLink = { nome, endereco, icone: {tipo:'galeria', galeria} | {tipo:'iniciais', cor} }` (o PNG vai por multipart; ver as rotas);
  - `LinkUtil = { id, nome, endereco, icone: {tipo:'galeria', galeria} | {tipo:'iniciais', iniciais, cor} | {tipo:'imagem'} }`;
  - `iniciaisDoNome(nome: string): string` (escolha 3), exportada para a tela mostrar a prévia igual ao que o servidor guarda.
- **`png.ts`:** `medidasDoPng(bytes: Uint8Array): { largura: number; altura: number } | null` (null se não é PNG).
- **As rotas** (cada uma confere a sessão com `conferirSessao`; a conta inativa ou com a senha provisória não passa):
  - `GET /api/eu/links` → `LinkUtil[]`, na ordem;
  - `POST /api/eu/links`:
    - em JSON (`NovoLink`) ou em multipart (campos `nome`, `endereco` e `imagem`);
    - responde 201 com o `LinkUtil`, que vai para o fim da ordem;
    - o 21º link é recusado com 409;
    - o PNG fora das regras é recusado com 400 e a frase do Global Constraints;
  - `DELETE /api/eu/links/:id` → 204; 404 se o link não é da conta;
  - `GET /api/eu/links/:id/imagem` → o PNG (`Content-Type: image/png`, `Cache-Control: private, max-age=86400`, `X-Content-Type-Options: nosniff`); 404 se o link não é da conta ou não tem imagem.

- [ ] **Step 1: Testes que falham:**
  - `a migração 0070 roda duas vezes`
  - `criar e listar na ordem de criação`
  - `as iniciais saem do nome`:
    - `iniciaisDoNome('Diário Oficial')` → `'DO'`;
    - `iniciaisDoNome('Portal da Transparência')` → `'PT'`;
    - `iniciaisDoNome('Escala do mês')` → `'EM'` (o "do" não conta);
    - `iniciaisDoNome('  SEI ')` → `'SE'`.
  - `o endereço só aceita http e https`
  - `o servidor confere a assinatura e as medidas do PNG`: com um PNG de 64×64 passa; recusa um de 300×120, um de 16×16, um JPG com o nome `.png` e um de 101 KB.
  - `o 21º link é recusado`
  - `cada conta só vê e tira os seus`
  - `apagar a conta leva os links`
- [ ] **Step 2:** `pnpm --filter api test migracao-0070 links-uteis`. Esperado: FAIL.
- [ ] **Step 3:** Implementar. Os PNGs dos testes se montam em memória: a assinatura, um `IHDR` com as medidas e um `IEND`.
- [ ] **Step 4:** PASS. **Step 5:** Commit `6.102.3: os links úteis da pessoa, com o ícone`.

### Task 2: o carrossel na tela inicial

Ativar a skill `frontend-design:frontend-design` nesta tarefa e na T3.

**Files:**
- Create: `apps/web/src/api/links-uteis.ts`, `apps/web/src/componentes/inicio/LinksUteis.tsx`, `apps/web/src/componentes/inicio/IconeDoLink.tsx`
- Modify: `apps/web/src/routes/_app/index.tsx` (entre os próximos serviços e os módulos), `apps/web/src/estilo.css` (o tremor do modo de edição)
- Test: `apps/web/src/__testes__/links-uteis.test.tsx`

**Interfaces:**
- **`api/links-uteis.ts`:** `consultaLinks`, `criarLink(dados: NovoLink | FormData)` e `tirarLink(id)`; as duas gravações atualizam a consulta.
- **`IconeDoLink({ link, tamanho })`:** o ícone da galeria, as iniciais sobre a cor, ou a imagem (`/api/eu/links/{id}/imagem`, `object-contain`).
- **`LinksUteis`:**
  - **O painel:** cantos chanfrados, o título e o apoio, e o botão "Editar"/"Concluir" (`aria-pressed`).
  - **O carrossel:** cada link mostra o ícone (48 px) e o nome, com até duas linhas, e abre o endereço numa aba nova. O último encaixe é sempre "Adicionar".
  - **As setas** só aparecem quando há links fora da vista, e movem o carrossel uma tela por vez. A roda do mouse e o toque também rolam.
  - **No modo de edição:** cada link ganha o "×" (`"Tirar {nome}"`); os ícones tremem de leve (menos movimento: sem tremor); o link não abre. "Concluir" sai do modo, e o modo também acaba ao tirar o último link.
- **Sem resposta da API**, o painel não aparece.

- [ ] **Step 1: Testes que falham:**
  - `sem links mostra só Adicionar`
  - `o link abre em aba nova`: `target="_blank"` e `rel="noopener noreferrer"`.
  - `no modo de edição o x tira o link e o link não abre`
  - `as setas só aparecem com links fora da vista`: com `scrollWidth` maior que `clientWidth`, aparecem.
  - `menos movimento não treme`
  - `sem resposta da API o painel some`
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** PASS.
- [ ] **Step 5:** Commit `6.102.3: o carrossel dos links úteis na tela inicial`.

### Task 3: a janela "Novo link"

**Files:**
- Create: `apps/web/src/componentes/inicio/JanelaDoLink.tsx`
- Modify: `apps/web/src/componentes/inicio/LinksUteis.tsx` ("Adicionar" abre a janela)
- Test: `apps/web/src/__testes__/janela-do-link.test.tsx`

**Interfaces:**
- **`JanelaDoLink({ aoFechar })`:** um `Dialog`, nos moldes da `JanelaDoAviso`, com a prévia do ícone ao lado do título.
- **Campos:** "Nome" e "Endereço" (com o exemplo `https://…`), e o "Ícone", com três modos (`aria-pressed`):
  - "Da galeria": os 14 ícones, com o nome de cada um para a leitura de tela; o primeiro vem marcado;
  - "Iniciais": as 6 cores; a prévia usa `iniciaisDoNome`;
  - "Enviar imagem": "Escolher um PNG", com o apoio.
- **O PNG é conferido na tela antes de enviar:** o tamanho em bytes, e as medidas, carregando a imagem num `Image`. As frases são as do Global Constraints; o servidor confere de novo.
- **"Adicionar link":** fica ocupado durante a gravação. Ao concluir, fecha a janela, e o link novo aparece no fim do carrossel, rolado até ficar à vista. A recusa da API fica na janela, no campo certo quando a resposta traz `campos`.

- [ ] **Step 1: Testes que falham:**
  - `adicionar com ícone da galeria envia o JSON certo`
  - `adicionar com iniciais mostra a prévia e envia a cor`
  - `o PNG fora das regras mostra a frase e não envia`: um `File` de 120 KB e, com o `Image` falso, um de 300×120.
  - `imagem sem arquivo escolhido pede o PNG`
  - `o envio duplo grava um link só`: dois cliques seguidos fazem um POST.
  - `a recusa da API fica na janela`: 409 do limite de 20.
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** PASS.
- [ ] **Step 5:** Commit `6.102.3: a janela de novo link`.

### Task 4: verificação, revisão e envio

- [ ] `pnpm test && pnpm typecheck && pnpm build:vercel`, todos com saída 0.
- [ ] Rodar o site local com dados fictícios e conferir em 1440, 768 e 390 px: adicionar os três tipos de ícone, enviar um PNG errado, tirar links, passar de 7 links (as setas), dentro e fora do Laboratório, com menos movimento.
- [ ] No diff, nenhuma matrícula `990` e nenhum `.env`. A única migração é a 0070.
- [ ] Revisão final do branch com o Opus medium (model explícito). Corrigir os Critical e os Important, cada um com um teste que falhava antes.
- [ ] Push da branch `fase6-102-3-links-uteis`. Mandar à PLANEJAMENTO o resumo: as escolhas (com o custo, se erradas), o que ficou de fora de propósito e os minors adiados.
