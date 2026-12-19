# 6.253 — O quadro "Notas" em quadrados e a nota dentro do cartão de Escolher militar (item 228)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task, com frontend-design:frontend-design (é tela). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:**
- O quadro "Notas" passa a mostrar cada nota num quadrado.
- Nas listas de escolha, a nota e a faixa entram dentro do cartão do militar.

**Architecture:** só o site.
- `apps/web/src/componentes/militares/NotasDoMilitar.tsx` (o quadro).
- `apps/web/src/componentes/escala-do-mes/EscolherMilitar.tsx`, `grade/TrocarServico.tsx` e `escala-do-mes/ItemEmChoque.tsx` (a placa da lista).

Sem API e sem migração.

**Tech Stack:** React, Vitest.

**Spec e gabarito:** o mockup da DESIGN, item 228, em `docs/telas/refatoracao/notas/index.html`, nas partes `#quadro`, `#placa` e `#revisao`. Está no commit `2fbb135` da branch `docs-manual-visualizacao`; leia com `git show 2fbb135:…`. Segue a regra de 13/12: a DESIGN envia antes da revisão do usuário, e os provisórios seguem a recomendação dela. **Fidelidade máxima** ao mockup, com os desvios listados no resumo.

## O que muda (resumo da DESIGN)

**1. O quadro "Notas"** (na janela da Grade e na ficha da tela Militares)
- Cada nota vira um quadrado: três por linha na janela, dois no celular.
- À vista ficam:
  - o texto, até 4 linhas, com reticências;
  - o prazo vencido em cor de pendência ("venceu 15/12");
  - o sino do lembrete com a conta ("0 de 6"). Tocar no sino abre a lista de pessoas, e o quadrado passa a ocupar 2 lugares.
- Um botão **i** no canto de cima mostra quem escreveu, a data e o prazo. Na nota do Pecúlio, mostra também "só quem cuida do Pecúlio encerra" (e, nas Escalas, o paralelo da 6.248).
- O "Encerrar" fica no pé do quadrado, à direita. Ao tocar, o quadrado ocupa a largura toda, com o "O que foi feito".
- O "Escrever nota" sai do cabeçalho e vira o último quadrado, tracejado. Sem notas, ele fica sozinho, com "Nenhuma nota aberta.".
- Sai o friso escuro do alto do quadro, que na produção passa da borda da janela.
- As encerradas continuam recolhidas no pé.

**2. A placa da lista** (Escolher militar, nas Alocações e na Escala do mês; também no "Acumular", em `TrocarServico` e em `ItemEmChoque`)
- A `NotaNaLista` entra dentro do botão do cartão, como segunda linha, depois de um fio (`border-top`).
- A faixa vira a borda esquerda do próprio cartão: 5 px de vinho (`vinho-texto`, como a 6.249), na altura do cartão, cortada pelo raio. Ela sai do `<li>` (`FAIXA_DE_NOTA_NA_LISTA`), onde hoje desce além do cartão.
- A seleção de serviço fica centrada na altura do cartão.
- Quem não tem nota fica igual.

**Aprovado pelo usuário em 17/12:** os pontos que eram provisórios agora estão decididos, como a prancha mostra.

**Novo, também aprovado:** o texto visível "Escalar mesmo assim" sai do cartão, para economizar linha, e o cartão mostra "Escolher", como os outros.
- O nome acessível do botão continua "Escalar mesmo assim" (`aria-label`).
- O aviso de quem não marcou o voluntariado continua na chave, no alto da lista.
- Isto é leitura da DESIGN: o usuário mandou tirar o termo, sem dizer o que fica no lugar.

## Global Constraints

- Sem migração, sem API, sem RN nova. A linha de 17/12 (item 228) está na branch da DESIGN. Se ela não estiver na main, ponha uma linha só em `docs/decisoes.md`.
- O clique no cartão continua escalando, com a nota dentro dele. A nota não pode virar um botão dentro do botão.
- O tráfego não muda.
- **Base:** a origin/main depois da 6.251 (a Grade relê só a linha), porque as duas mexem perto da Grade.

## Review Focus

- **Nota com texto comprido:** corta em 4 linhas e o quadrado não cresce.
- **O sino aberto e o Encerrar aberto ao mesmo tempo:** o quadrado ocupa a largura toda, sem sobrepor os vizinhos.
- **Celular:** dois por linha, e o i abre e fecha pelo toque.
- **Cartão sem nota:** fica idêntico ao de hoje (o teste compara).
- **Leitor de tela:** o i tem nome acessível ("Detalhes da nota"), e o sino diz a conta.

---

### Task 1: O quadro em quadrados

**Files:**
- Modify: `apps/web/src/componentes/militares/NotasDoMilitar.tsx`
- Test: `apps/web/src/__testes__/notas-do-militar.test.tsx`

- [ ] **Step 1: os testes que falham.**
  - Um quadrado por nota aberta, com o texto limitado a 4 linhas (a classe).
  - O vencido aparece como "venceu dd/mm".
  - O sino com "X de N" abre a lista e alarga o quadrado.
  - O i mostra o autor, a data e o prazo, e o "só quem…".
  - O Encerrar fica no pé; aberto, ocupa a largura e tem "O que foi feito".
  - O "Escrever nota" é o último quadrado. Sem notas, aparece "Nenhuma nota aberta.".
  - Não há o friso do alto.
  - As encerradas ficam recolhidas.
- [ ] **Step 2:** rodar, implementar pela prancha, rodar. Acerte os testes da 6.248 que mudam e conte as trocas no resumo.
- [ ] **Step 3:** commit `6.253: o quadro de notas em quadrados (item 228)`.

### Task 2: A nota dentro do cartão

**Files:**
- Modify: `EscolherMilitar.tsx`, `TrocarServico.tsx`, `ItemEmChoque.tsx` e onde estiver `FAIXA_DE_NOTA_NA_LISTA` e `NotaNaLista`
- Test: `apps/web/src/__testes__/marca-de-nota.test.tsx`

- [ ] **Step 1: os testes que falham.**
  - A nota está dentro do botão do cartão, depois do fio.
  - A faixa é a borda esquerda do cartão, e não do `<li>`.
  - A seleção de serviço fica centrada.
  - Clicar na nota escala (é o mesmo botão).
  - O cartão sem nota fica igual.
  - Com a chave desmarcada, o cartão mostra "Escolher", e o `aria-label` continua "Escalar mesmo assim".
- [ ] **Step 2:** rodar, implementar, rodar. Depois `pnpm test && pnpm typecheck && pnpm build:vercel` → verde.
- [ ] **Step 3:** commit `6.253: a nota e a faixa dentro do cartão das listas de escolha`.
