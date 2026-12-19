# 6.248 — A marca das notas de escalas e o quadro "Notas" mais curto (item 223)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task, com frontend-design:frontend-design (é tela). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** trocar a bolinha da 6.237 pela etiqueta com o número e a faixa na borda. Só a nota das Escalas dá a marca. O quadro "Notas" fica com duas linhas por nota.

**Architecture:**
- API: a rota `POST /api/notas/marcas` passa a contar só `modulo = 'escalas'` (`apps/api/src/notas/notas.ts`, `marcasDeNota`).
- Site: refazer `componentes/militares/MarcaDeNota.tsx` e `componentes/militares/NotasDoMilitar.tsx` pela prancha.
- Sem migração.

**Tech Stack:** Hono + PGlite, React, Vitest.

**Spec e gabarito:** o mockup da DESIGN, item 223, em `docs/telas/refatoracao/notas/index.html` (com `notas.css` e `notas.js`), na branch `docs-manual-visualizacao`, commit `cd5dd7f` (`git show cd5dd7f:docs/telas/refatoracao/notas/index.html`). Está publicado no Manual, em "notas/". **Fidelidade máxima ao mockup:** os números, as cores e os textos vêm de lá, e cada desvio vai listado no resumo. A prancha foi enviada antes da revisão do usuário, como ele mandou em 13/12. Os quatro pontos provisórios seguem o que a prancha mostra por padrão.

## O que muda (resumo da DESIGN)

1. **A marca** substitui a bolinha.
   - Etiqueta cheia na tinta (#1C2430), com o ícone de nota e o número, letra branca de 12 px estreita e 18 px de altura.
   - Na Grade, fica no canto direito da placa, antes da marca de motorista, e não encolhe: quem corta é o nome. No celular em tela cheia (coluna de 112 px), fica em cima da marca de motorista e cai para 15 px.
   - A faixa tem 4 px na tinta, na borda esquerda da placa e do item nas listas de escolha.
   - **Provisório 1:** a etiqueta e a faixa juntas.
   - Nas listas de escolha, a etiqueta vem logo depois do nome.
   - **Provisório 2:** tocar na etiqueta mostra o texto da primeira nota numa linha embaixo do nome, sem abrir a ficha.
   - A dica e o nome acessível continuam os de hoje (`dicaDaNota`). Sem cor nova.
2. **A regra:** só a nota aberta escrita pelas Escalas dá a marca e entra no número. A do Pecúlio continua no quadro da ficha.
3. **O quadro "Notas"** (janela da Grade e tela Militares):
   - cada nota em duas linhas: na primeira, o texto e um "Encerrar" pequeno à direita; na segunda, em cinza, autor, data · prazo · lembrete;
   - o prazo: "sem prazo", "prazo 20/12, faltam 3 dias", ou "prazo venceu em 15/12" na cor de pendência;
   - **Provisório 3:** sai a folhinha do prazo;
   - **Provisório 4:** saem as etiquetas por pessoa. Fica "Lembrete: 0 de 6 cumpriram": a pessoa conta 1, e a unidade conta as pessoas dela. Fica verde quando todos cumpriram, e ao tocar abre a lista, uma pessoa por linha;
   - a nota do Pecúlio leva o selo "Pecúlio" antes do autor. Para quem não tem poder, a linha cinza termina com "só quem cuida do Pecúlio encerra";
   - o encerrar continua na própria linha, com "O que foi feito" opcional, e as encerradas ficam recolhidas no pé.

**Não mudam:**
- o tráfego da Grade (só a contagem e a primeira nota);
- a janela "Escrever nota";
- quem pode encerrar;
- a regra de que o próprio militar não vê as notas sobre ele.

## Global Constraints

- Sem migração e sem RN nova. Vai uma linha em `docs/decisoes.md` (17/12, item 223: só a nota das Escalas dá a marca). A DESIGN já pôs a linha da prancha; confira e não a duplique.
- A contagem "de 6 cumpriram" usa os dados que `NotaDoMilitar.lembretes` já traz. Se faltar o número de pessoas da unidade, ele entra no mesmo pedido de `notasDoMilitar`, sem consulta por nota.
- Nomes fictícios nos testes.
- Não toque nos arquivos da 6.244.2 e da 6.244.3 (DESENVOLVIMENTO 2): `lib/modulos.ts`, `laboratorio/*`, `api/cliente.ts`, `rotas-do-sistema.ts`, `TelaInicial.tsx`, `cartas-da-inicial.ts` e o guarda dos módulos.

## Review Focus

- **Militar com só nota do Pecúlio:** fica sem marca na Grade e nas listas, e o quadro da ficha mostra a nota com o selo "Pecúlio".
- **Nome comprido na Grade:** a etiqueta não encolhe e o nome corta com reticências (a 6.239 já tem o teste do corte).
- **Celular em tela cheia:** a etiqueta fica em cima da marca de motorista, com 15 px.
- **Lembrete de unidade:** a unidade conta pelas pessoas dela no total "de N".
- **Toque na etiqueta numa lista:** mostra a primeira nota e não escala o militar (o clique da linha continua escalando).

---

### Task 1: A regra das Escalas (API)

**Files:**
- Modify: `apps/api/src/notas/notas.ts` (`marcasDeNota`: `and modulo = 'escalas'`)
- Test: `apps/api/test/notas-marcas.test.ts`

- [ ] **Step 1:** o teste antigo `nota do Pecúlio também marca` vira `nota do Pecúlio não marca`. Acrescente `escalas e Pecúlio juntas: conta só as das Escalas, e a primeira é das Escalas`.
- [ ] **Step 2:** rodar e ver falhar.
- [ ] **Step 3:** implementar.
- [ ] **Step 4:** rodar e ver passar.
- [ ] **Step 5:** commit `6.248: só a nota das Escalas dá a marca (item 223)`.

### Task 2: A marca nova

**Files:**
- Modify: `apps/web/src/componentes/militares/MarcaDeNota.tsx`, mais os lugares que a usam:
  - `grade/TabelaDaGrade.tsx` (posição e faixa);
  - `escala-do-mes/EscolherMilitar.tsx`, `grade/TrocarServico.tsx` e `escala-do-mes/ItemEmChoque.tsx`;
  - `componentes/Placa.tsx`.
- Test: `apps/web/src/__testes__/marca-de-nota.test.tsx`

- [ ] **Step 1:** os testes que falham.
  - A etiqueta mostra o número de abertas, com `aria-label` igual ao de hoje.
  - Na Grade, ela vem antes da marca de motorista e a linha tem a faixa (`data-faixa-de-nota`).
  - Nas listas, ela vem depois do nome. Tocar nela mostra a primeira nota embaixo do nome e não chama o escalar.
  - No celular em tela cheia, a classe é a de 15 px.
- [ ] **Step 2:** rodar e ver falhar.
- [ ] **Step 3:** implementar pela prancha (`notas.css`: medidas e cores).
- [ ] **Step 4:** rodar e ver passar. Acerte os testes da 6.237 e da 6.239 que falavam da bolinha e conte cada troca no resumo.
- [ ] **Step 5:** commit `6.248: a etiqueta e a faixa da nota na Grade e nas listas`.

### Task 3: O quadro "Notas" curto

**Files:**
- Modify: `apps/web/src/componentes/militares/NotasDoMilitar.tsx`
- Test: `apps/web/src/__testes__/notas-do-militar.test.tsx`

- [ ] **Step 1:** os testes que falham.
  - Duas linhas por nota, e a segunda é `autor, dd/mm · prazo · Lembrete: X de N cumpriram`.
  - Os três textos do prazo ("sem prazo", "prazo dd/mm, faltam N dias", "prazo venceu em dd/mm"), com a classe de pendência no vencido.
  - O lembrete abre a lista de pessoas e fica verde quando todos cumpriram.
  - O selo "Pecúlio" e o "só quem cuida do Pecúlio encerra".
  - O "Encerrar" com "O que foi feito" continua.
  - As encerradas ficam recolhidas.
- [ ] **Step 2:** rodar e ver falhar.
- [ ] **Step 3:** implementar pela prancha.
- [ ] **Step 4:** rodar e ver passar. Depois, `pnpm test && pnpm typecheck && pnpm build:vercel` → verde.
- [ ] **Step 5:** commit `6.248: o quadro de notas em duas linhas por nota`.
