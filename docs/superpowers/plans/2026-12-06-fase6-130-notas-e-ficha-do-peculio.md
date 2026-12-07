# 6.130: as notas do militar e a ficha do Pecúlio no estilo da Minha ficha — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Duas coisas, aprovadas pelo usuário com a DESIGN em 6/12 (item 48, escolhas 1B, 2A e 3B):
1. **As notas do militar.** Quem cuida do Pecúlio ou das Escalas escreve uma nota sobre o militar, com prazo, e pode lembrar pessoas e unidades. O lembrete vira Missão no painel de cada pessoa lembrada.
2. **A ficha refeita no estilo da Minha ficha (6.127).** A ficha do Pecúlio e a ficha das Escalas ganham:
   - sumário lateral fixo;
   - "Editar" por seção;
   - cadeado com "Quem muda: …";
   - os pedidos de mudança decididos no próprio campo.

**Depende da 6.127** (o "Em análise", o Assumir e o Largar por campo, e o estilo da Minha ficha). Comece da `main` depois do merge dela.

**Architecture:**
- **Banco:** migração `0085_notas_do_militar.sql` (use o próximo número livre; a 0083 é da 6.127 e a 0084 da 6.128). Ela cria:
  - `nota_do_militar`: `id`, `militar_id` (references militar), `texto` (1 a 200 caracteres: decisão leve minha, porque a nota vira texto de Missão, que tem limite de 200), `prazo date not null`, `modulo text check in ('peculio','escalas')`, `autor_id` (references usuario, sem nenhuma regra/check), `criada_em`, `encerrada_em`, `encerrada_por` (references usuario, sem check).
  - `nota_lembrete`: `id`, `nota_id` (references nota_do_militar on delete cascade), `tipo text check in ('pessoa','unidade')`, `militar_id` (a pessoa lembrada, quando `tipo = 'pessoa'`), `unidade_id` e `assunto text check in ('peculio','escalas')` (quando `tipo = 'unidade'`), `missao_id` (references missao).

  As tabelas têm o gatilho `registrar_auditoria`.
- **Missão:** cada lembrete cria uma missão `destino = 'lista'`, `modo = 'cada_um'`, com o texto da nota, o prazo da nota, a unidade de lotação do militar e o autor da nota. Os destinatários são resolvidos na hora:
  - a pessoa;
  - ou quem recebe o lembrete daquela unidade naquele assunto.

  "Cumprida" é o `cumprida_em` de `missao_destinatario`, já existente, e tira a Missão só de quem marcou. Encerrar a nota cancela as missões dela (`cancelada_em`). A contagem "2 pessoas, 1 cumpriu" sai dos destinatários de cada missão.
- **API:** `apps/api/src/notas/`, com `notas.ts` e `rotas.ts`.
- **Site:**
  - `apps/web/src/componentes/militares/FichaCompleta.tsx`, refeita, ou um componente novo de ficha que ela passa a usar;
  - o quadro de notas e a janela "Escrever nota";
  - `apps/web/src/routes/_app/militares.tsx` (o `ItemMilitar` não leva mais o externo a `/peculio/militar/$id`);
  - `apps/web/src/routes/_app/peculio_.militar.$id.tsx`.

**Tech Stack:** Hono + Postgres (PGlite nos testes), React + TanStack Query, zod, Vitest.

**Spec:**
- o envio da DESIGN de 06/12 (item 48);
- a prancha aprovada `docs/telas/refatoracao/ficha-do-peculio/index.html`, com `ficha-do-peculio.js` e `.css`, que reaproveita `../pecas.css` e `../minha-ficha/minha-ficha.css` (Manual, entrada "Ficha do Pecúlio e notas do militar");
- a linha de 06/12 em `docs/decisoes.md`;
- os planos da 6.127 e das Missões da 6.102.4.

## Global Constraints

**Fidelidade (pedido do usuário):** a prancha é quase um gabarito. Layout, textos, ordem das seções, estados e interações ficam iguais ao mockup. Todo desvio é listado ao fim da entrega, com o motivo, e nunca decidido em silêncio. Ative a skill de design front-end e confira tela a tela contra a prancha, por foto, também no celular (375/390 px, sem rolagem lateral).

**Decisões do usuário (06/12):**
1. **1B, a ficha:** refeita no estilo da Minha ficha, com sumário lateral fixo em telas largas (≥ 900 px) e as seções empilhadas.
2. **2A, onde ficam as notas:** num quadro dentro da ficha. O prazo aparece no estilo de folha de calendário, âmbar quando atrasado.
3. **3B, escrever:** "Escrever nota" abre uma janela com:
   - o texto;
   - o prazo (não há validade);
   - "Lembrar", com sugestões de pessoas e de unidades.
4. **Quem a unidade lembra:** a nota é do militar e pode lembrar várias pessoas e unidades ao mesmo tempo. Numa unidade, recebe o lembrete:
   - no Pecúlio, quem cuida do Pecúlio da unidade ("Pecúlio da 1ª SB");
   - nas Escalas, o escalante ("Escalante da 1ª SB", com o subtexto "Quem escala na 1ª SB").
5. **O lembrete vira Missão** no painel de cada pessoa lembrada. "Cumprida" tira a Missão só de quem marcou, e a nota continua aberta. Numa unidade, a nota mostra quantos cumpriram ("2 pessoas, 1 cumpriu").
6. **Encerrar:**
   - a nota escrita no Pecúlio, encerra quem tem poder sobre o Pecúlio do militar;
   - a nota escrita nas Escalas, encerra quem escala o militar;
   - quem não pode encerrar vê "Quem … encerra esta nota.".
7. **Uma lista só:** as notas são as mesmas na ficha do Pecúlio e na das Escalas. Cada nota diz "Escrita por X no Pecúlio/nas Escalas em dd/mm".
8. **O militar não vê as notas,** nem na Minha ficha. As rotas recusam a conta do próprio militar.
9. **As notas não aparecem nas placas** da Grade nem da Escala do mês.
10. **A ficha refeita:**
    - "Editar" por seção grava direto, com Salvar e Cancelar;
    - a seção que a pessoa não pode mudar mostra um cadeado com "Quem muda: …";
    - os pedidos de mudança são decididos no próprio campo: Aprovar, Recusar (motivo de até 300 caracteres), Analisar, Assumir e Largar. Quem não pode decidir vê "Quem cuida do Pecúlio decide.";
    - a ficha das Escalas ganha o mesmo estilo;
    - **as Habilitações (motorista e CNH) são decididas tanto pelas Escalas como pelo Pecúlio** (item 144, decisão do usuário de 06/12): nos dois caminhos, o pedido do militar (6.116) e a edição direta da ficha (6.93.1). Hoje, na edição direta, o Pecúlio sozinho não muda motorista e CNH; passa a mudar. Isso substitui o que a prancha dizia (Habilitações só das Escalas).
11. **Mudança de comportamento:** a ficha aberta por Escalas › Militares não troca de módulo. Hoje o `ItemMilitar` (`routes/_app/militares.tsx`) leva o militar externo a `/peculio/militar/$id`, e isso deixa de acontecer. O alto da ficha mostra o módulo ("Pecúlio" ou "Escalas") e o "Voltar" para a lista de origem.
12. **A ficha aberta pela Grade** fica como está, em janela flutuante.

**Decisões leves minhas:**
- **Tamanho da nota:** o texto vai até 200 caracteres, porque vira o texto da Missão (`LIMITE_DA_MISSAO = 200`). Se a prancha permitir mais, a ficha mostra 200 e o contador avisa.
- **Quem recebe o lembrete da unidade:** é resolvido na hora em que a nota é escrita.
  - **No Pecúlio:** as contas com nível de acesso na própria unidade e as que recebem a competência de Pecúlio que alcança a unidade.
  - **Nas Escalas:** o escalante da unidade e quem recebe a competência de Escalas que a alcança.
  - **Quem fica de fora:** o administrador do sistema e as unidades de cima, para o lembrete não ir a todo o grupamento.
  - **Quem chega depois:** não recebe o lembrete.
  - Se o usuário quiser outra regra, é ajuste na função `quemCuidaDaUnidade`.
- **Nota que ninguém recebe:** se uma unidade não tem ninguém para receber o lembrete, a janela avisa antes de gravar: "Ninguém cuida do Pecúlio da 1ª SB hoje".
- **Quem escreve:** quem pode ver a ficha naquele módulo e tem nível de acesso. É a mesma porta da ficha.

**Dados:** nada pessoal nos testes; nomes fictícios; matrículas no padrão de cada arquivo, nunca `990xxx-x`.

## Review Focus

1. **A conta do próprio militar** pede as notas dele pela API e recebe 403. A Minha ficha não as mostra. O teste fica na Task 1.
2. **Uma nota com uma pessoa e duas unidades:** cria três missões. Cumprir uma delas não encerra a nota nem tira a missão dos outros. O teste fica na Task 2.
3. **Encerrar a nota:** as missões abertas somem do painel de todos. As cumpridas continuam no histórico. O teste fica na Task 2.
4. **Quem não pode encerrar** vê "Quem … encerra esta nota." e recebe 403 na API. O teste fica nas Tasks 2 e 4.
5. **O militar externo aberto por Escalas › Militares:** fica nas Escalas, e o "Voltar" leva à lista de origem. O teste fica na Task 5.
6. **O prazo vencido:** a folha de calendário fica âmbar, e a Missão segue a regra de prazo das missões. O teste fica na Task 4.

---

### Task 1: O banco e a API das notas

**Files:**
- Create: `apps/api/banco/migracoes/0085_notas_do_militar.sql`, `apps/api/src/notas/notas.ts`, `apps/api/src/notas/rotas.ts` e `pacotes/contratos/src/notas.ts`
- Test: `apps/api/test/notas-do-militar.test.ts`

**Interfaces:**
- Produces:
  - `GET /api/militares/:id/notas`: as notas abertas e encerradas, cada uma com autor, módulo, prazo, lembretes com a contagem e `podeEncerrar`;
  - `POST /api/militares/:id/notas`, com `{ texto, prazo, modulo, lembrar: ({ pessoa: militarId } | { unidade: unidadeId })[] }`;
  - `POST /api/notas/:id/encerrar`;
  - `GET /api/militares/:id/notas/sugestoes?q=`: as pessoas e as unidades para o "Lembrar".

- [ ] **Step 1: Os testes que falham.**
  - `escreve uma nota no Pecúlio e outra nas Escalas, e as duas aparecem na mesma lista`;
  - `o texto com mais de 200 caracteres dá 400`;
  - `sem prazo dá 400`;
  - Review Focus 1.
- [ ] **Step 2:** Rode. Esperado: FALHA.
- [ ] **Step 3: Implemente.** A migração é idempotente e não usa o prefixo do esquema. As colunas que apontam para `usuario` ficam sem check.
- [ ] **Step 4:** Rode. Esperado: PASSA.
- [ ] **Step 5: Commit.** `6.130: as notas do militar no banco e na API`.

### Task 2: Os lembretes viram Missão

**Files:**
- Modify: `apps/api/src/notas/notas.ts`; use `apps/api/src/missoes/gravar.ts` para criar as missões, em vez de inserir à mão. Crie `quemCuidaDaUnidade(c, assunto, unidadeId, hoje): Promise<string[]>`.
- Test: `apps/api/test/notas-lembretes.test.ts`

- [ ] **Step 1: Os testes que falham.**
  - `lembrar a pessoa cria a missão para ela`;
  - `lembrar a unidade no Pecúlio cria a missão para quem cuida do Pecúlio dela, e não para o administrador nem para as de cima`;
  - `nas Escalas, para o escalante`;
  - `"2 pessoas, 1 cumpriu"`;
  - Review Focus 2, 3 e 4.
- [ ] **Step 2:** Rode. Esperado: FALHA.
- [ ] **Step 3: Implemente.** Encerrar a nota grava `encerrada_em` e cancela as missões dela, na mesma transação.
- [ ] **Step 4:** Rode e rode os testes das Missões. Esperado: PASSA.
- [ ] **Step 5: Commit.** `6.130: os lembretes da nota viram Missão`.

### Task 3: A ficha refeita (Pecúlio)

**Files:**
- Modify: `apps/web/src/componentes/militares/FichaCompleta.tsx` e as seções dela; `apps/web/src/routes/_app/peculio_.militar.$id.tsx`
- Test: `apps/web/src/__testes__/ficha-do-peculio.test.tsx`

- [ ] **Step 1: Os testes que falham.**
  - `sumário lateral em tela larga`;
  - `"Editar" libera só a seção, com Salvar e Cancelar, e grava direto`;
  - `a seção sem poder mostra o cadeado com "Quem muda: …"`;
  - `o pedido do militar aparece no próprio campo, com Aprovar, Recusar, Analisar, Assumir e Largar`;
  - `quem não decide vê "Quem cuida do Pecúlio decide."`;
  - `Habilitações: quem cuida das Escalas e quem cuida do Pecúlio editam e decidem o pedido` (item 144), com o teste da API na edição direta (`apps/api/src/cadastros/edicao-da-ficha.ts`) e na decisão do pedido.
- [ ] **Step 2:** Rode. Esperado: FALHA.
- [ ] **Step 3: Implemente,** pela prancha. Reaproveite os componentes da Minha ficha (6.127) e as rotas de decisão do pedido (6.116 e 6.127).
- [ ] **Step 4:** Rode e rode `pnpm --filter web test`. Esperado: PASSA.
- [ ] **Step 5: Commit.** `6.130: a ficha do Pecúlio no estilo da Minha ficha`.

### Task 4: O quadro de notas e a janela "Escrever nota"

**Files:**
- Create: `apps/web/src/componentes/militares/NotasDoMilitar.tsx`, `apps/web/src/componentes/militares/EscreverNota.tsx` e `apps/web/src/api/notas.ts`
- Test: `apps/web/src/__testes__/notas-do-militar.test.tsx`

- [ ] **Step 1: Os testes que falham.**
  - `o quadro mostra a nota com a folha de calendário do prazo`;
  - `"Escrita por X no Pecúlio em dd/mm"`;
  - `"Escrever nota" abre a janela com texto, prazo e "Lembrar"`;
  - `as sugestões trazem "Pecúlio da 1ª SB" e "Escalante da 1ª SB", com o subtexto`;
  - `a unidade sem ninguém avisa antes de gravar`;
  - `"Encerrar" só para quem pode`;
  - Review Focus 4 e 6.
- [ ] **Step 2:** Rode. Esperado: FALHA.
- [ ] **Step 3: Implemente,** pela prancha.
- [ ] **Step 4:** Rode. Esperado: PASSA.
- [ ] **Step 5: Commit.** `6.130: o quadro de notas e a janela de escrever`.

### Task 5: A ficha das Escalas no mesmo estilo, sem trocar de módulo

**Files:**
- Modify: `apps/web/src/routes/_app/militares.tsx` (`ItemMilitar`) e a rota da ficha das Escalas
- Test: `apps/web/src/__testes__/ficha-das-escalas.test.tsx`

- [ ] **Step 1: Os testes que falham.**
  - `a ficha das Escalas tem o mesmo estilo e o quadro de notas`;
  - `o alto mostra "Escalas" e "Voltar"`;
  - Review Focus 5;
  - `a ficha pela Grade continua em janela flutuante`.
- [ ] **Step 2:** Rode. Esperado: FALHA.
- [ ] **Step 3: Implemente,** pela prancha.
- [ ] **Step 4:** Rode. Esperado: PASSA.
- [ ] **Step 5: Commit.** `6.130: a ficha das Escalas, sem trocar de módulo`.

### Task 6: Fechamento

- [ ] **Step 1:** Rode `pnpm test && pnpm typecheck && pnpm build:vercel`. Esperado: tudo verde.
- [ ] **Step 2:** No site local com dados fictícios, em 1440 e 375/390 px:
  - escreva uma nota que lembra uma pessoa e uma unidade;
  - veja a Missão no painel da pessoa lembrada;
  - cumpra a Missão e depois encerre a nota;
  - abra a ficha pelas Escalas e pelo Pecúlio.

  Compare cada tela com a prancha, lado a lado, e liste cada desvio. Nada rola para o lado.
- [ ] **Step 3:** Revisão pelo Opus medium. Envie a branch, o resumo, as fotos e a lista de desvios à PLANEJAMENTO, dizendo que a 0085 precisa ser aplicada.
