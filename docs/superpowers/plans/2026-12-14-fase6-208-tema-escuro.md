# 6.208 O tema da conta: Padrão e Escuro (item 195, primeira entrega) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task, and frontend-design:frontend-design for every screen task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A conta escolhe o tema em "Minhas preferências": Padrão (a tela inicial escura e o resto claro, como hoje) ou Escuro (tudo escuro). A opção Claro vem na 6.208.1, com a tela inicial clara.

**Architecture:** Uma coluna nova na conta (migração 0108), lida no `/api/eu` e gravada pelo `PUT /eu/preferencias`, como o "Som e vibração" (0095). O site já troca as cores por `:root[data-tema='escuro']` (`apps/web/src/estilo.css:161`) e a tela inicial já liga o escuro (`apps/web/src/lib/tema-da-inicial.ts`): o tema da conta passa a decidir o `data-tema` em todas as telas, e as cores que só os módulos usam ganham o valor escuro.

**Tech Stack:** Hono, Postgres, zod, React, Tailwind, Vitest.

**Spec:** o mockup da DESIGN, **quase gabarito**: `docs/telas/refatoracao/temas/` (index.html, temas.css, temas.js), no branch `docs-manual-visualizacao` (commit 5524548), e a linha de 14/12 (item 195) em `docs/decisoes.md` nesse branch; publicado no Manual (artefato GNMQKUXn463nYqDLErXE6X, prancha "Temas claro e escuro"). O resumo aprovado pelo usuário veio da VALIDAÇÃO. O usuário aprovou o mockup como está em 15/12 (a seção "O que você decidiu" no fim da prancha, commit 95b9945): os pontos que eram provisórios são decisões.

## Global Constraints

- Migração **0108** (`0108_usuario_tema.sql`): `alter table usuario add column if not exists tema text not null default 'padrao' check (tema in ('padrao', 'claro', 'escuro'))`. O `claro` já entra no check, sem aparecer na tela (6.208.1).
- A escolha é da conta e vale em todo aparelho; muda na hora; se a gravação falhar, volta à anterior e avisa (como o "Som e vibração").
- **Sempre claros:** PDF e impressão (`@media print` e as telas de documento). **Sempre escuros:** os Destaques (a enquete e o acompanhamento) e a animação de entrada.
- As cores dos serviços vêm do cadastro e **não mudam** no escuro (decisão do usuário, 15/12); o texto sobre a cor é branco ou escuro, o que contrastar mais; quando o contraste da cor com o fundo do painel é menor que 3, entra uma borda fina (no exemplo: JES, PE Seguro e Defensoria).
- Fidelidade máxima ao mockup; listar os desvios. A DESIGN desenhou a Grade, a Escala do mês, o "Escolher militar" e as Preferências; as outras telas seguem as mesmas trocas de cor.
- **Base:** depois da 6.206 e da 6.207, que mexem em telas com cores fixas (o lote da Grade, o calendário do voluntariado, o calendário da cota). A PLANEJAMENTO avisa quando começar.
- Memória apertada: os testes afetados; a suíte completa fica com a CI.

## Review Focus

1. Escolher Escuro: todas as telas internas ficam escuras na hora; recarregar e entrar em outro aparelho mantém; Padrão volta ao de hoje (a inicial escura, o resto claro).
2. A gravação falha: o tema volta ao de antes e aparece o aviso.
3. No escuro: o vinho em texto, link e traço fino vira #F29C92; nos botões e selos cheios o vinho fica, com texto branco. As cores novas do mockup (`ocupado`, `afastado`, `selo-acumulo`, `faixa-do-turno`, `analise`, `aprovado`, `aprovado-fundo`, `fechada`, `ontem`) têm o valor escuro.
4. O que flutua (janela, menu, dica) tem o fio de 1 px no escuro; o texto sobre `tinta` passa a escuro; o foco do teclado é verde-limão no escuro e escuro no claro.
5. O PDF e a impressão saem claros com o tema Escuro ligado; os Destaques e a animação de entrada continuam escuros com o tema Padrão.

---

### Task 1: A coluna, o contrato e a rota

**Files:**
- Create: `apps/api/banco/migracoes/0108_usuario_tema.sql`
- Modify: `apps/api/src/rotas/eu.ts` (o `tema` no `/eu` e no `PUT /preferencias`), `pacotes/contratos/` (`PreferenciasDaConta` ganha `tema: 'padrao' | 'escuro' | 'claro'`, opcional na entrada para não quebrar o "Som e vibração")
- Test: o teste das preferências da conta e `migracao-0108.test.ts`

- [ ] **Step 1: Testes que falham:** ler e gravar o tema; o valor fora da lista → 400; quem nunca escolheu → `padrao`.
- [ ] **Step 2:** ver falhar; **Step 3:** implementar; **Step 4:** ver passar.
- [ ] **Step 5:** commit (`6.208: o tema da conta (migração 0108)`).

### Task 2: A escolha nas Preferências e o tema aplicado

**Files:**
- Modify: `apps/web/src/lib/tema-da-inicial.ts` (o tema da conta decide o `data-tema`: Escuro em toda tela; Padrão como hoje), a tela "Minhas preferências" (os três cartões do mockup, acima de "Animação de entrada"; nesta entrega só Padrão e Escuro), `apps/web/src/estilo.css` (`@media print` sempre claro; os Destaques e a animação sempre escuros)
- Test: `configuracoes-gerais.test.tsx`, `tema-escuro.test.tsx`

- [ ] **Step 1: Testes que falham:** Review Focus 1, 2 e 5.
- [ ] **Step 2:** ver falhar; **Step 3:** implementar com a skill de design front-end; **Step 4:** ver passar.
- [ ] **Step 5:** commit (`6.208: a escolha do tema nas Preferências`).

### Task 3: As cores escuras das telas internas

**Files:**
- Modify: `apps/web/src/estilo.css` (o bloco `:root[data-tema='escuro']` com as cores novas da seção "As cores de cada tema" do mockup) e os componentes com cor fixa que o `temas.css` mostra no bloco "o ESCURO nas telas internas" (as linhas e faixas da Grade, o fundo do dia na Escala do mês e os outros que aparecerem)
- Modify: o texto sobre a cor do serviço e a borda de contraste (uma função pura `corDoTextoSobre(cor): 'branco' | 'escuro'` e `precisaDeBorda(cor, fundo): boolean`, com o contraste WCAG)
- Test: `tema-escuro.test.tsx` (cada cor nova tem o valor escuro) e testes das duas funções

- [ ] **Step 1: Testes que falham:** Review Focus 3 e 4; as duas funções do contraste.
- [ ] **Step 2:** ver falhar; **Step 3:** implementar; **Step 4:** ver passar.
- [ ] **Step 5:** commit (`6.208: as cores escuras das telas internas`).

### Fim

- [ ] Regras (a das preferências da conta) e a linha da decisão de 14/12 (item 195), se o branch da DESIGN ainda não tiver entrado.
- [ ] Typecheck, build:vercel e os testes afetados; a suíte completa fica com a CI. DER regenerado.
- [ ] Fotografar a Grade, a Escala do mês, o "Escolher militar" e as Preferências nos dois temas (computador e celular, dados fictícios) e comparar com o mockup; listar os desvios.
- [ ] Revisão do Opus medium; push e o resumo à PLANEJAMENTO.

**Roteiro da VALIDAÇÃO (6.208):**
1. Configurações › Minhas preferências: os cartões Padrão e Escuro; escolher Escuro deixa todas as telas escuras na hora; abrir em outro aparelho mantém.
2. Padrão volta ao de hoje: a inicial escura, o resto claro.
3. Com Escuro: a Grade, a Escala do mês e o "Escolher militar" legíveis; as cores dos serviços iguais às do cadastro, com borda fina nas que se perdem no fundo.
4. Com Escuro: o PDF sai claro; os Destaques e a animação de entrada continuam escuros.
