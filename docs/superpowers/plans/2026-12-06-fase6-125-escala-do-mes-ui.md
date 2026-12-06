# 6.125: a Escala do mês, revisão de UI/UX (permuta, indicadores, removidos e divisória) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Quatro problemas da tela Escala do mês, relatados pelo usuário, com as escolhas aprovadas com a DESIGN em 6/12 (1A, 2B, 3B, 4C):
1. na permuta, quem saiu e quem assume ficam separados (quem assume abaixo);
2. os indicadores da placa: o selo do Pronto aparece sempre, e o serviço e a cota não disputam espaço com o acúmulo;
3. os removidos saem da lista comprida: recolhidos no cabeçalho do turno ("N removidos"), abertos por cima da tela;
4. sem linha tracejada entre os turnos: cada cabeçalho de turno vira uma faixa cinza, igual empilhado ou lado a lado.

**Architecture:** só site, sem migração e sem API nova.
- `apps/web/src/componentes/Placa.tsx`: a permuta (1A) e os indicadores (2B).
- `apps/web/src/componentes/escala-do-mes/CardDaGuarnicao.tsx`: passa a quem assume e os indicadores para a placa, sem mudar a regra.
- `apps/web/src/componentes/escala-do-mes/DiaDaEscala.tsx`: o cabeçalho do turno, o "N removidos" que abre por cima (3B) e a divisória (4C).

**O mockup aprovado é quase um gabarito** (instrução do usuário de 6/12): `docs/telas/refatoracao/escala-do-mes/aprovada.html` (prancha 2 no Manual, versão 56). Seja o mais fiel possível a ele (disposição, medidas, cores, textos, selos, espaçamentos e comportamento), usando os componentes do site (`apps/web/src/componentes/ui/`) e a skill de design front-end. Só se afaste onde o software não permitir, e liste cada desvio no resumo, com o motivo.

**Tech Stack:** React, Tailwind, Vitest.

**Spec:** item 140 do pool da VALIDAÇÃO (revisão de UI/UX da Escala do mês, por ordem do usuário); decisão de 06/12 em `docs/decisoes.md` (linha "Escala do mês, permuta, indicadores, removidos e divisória"); mockup aprovado na branch `docs-manual-escala-do-mes` (PR #469).

## Global Constraints

- **Escolha 1A (permuta):** quem saiu fica em cima da placa, com o selo "Saiu" e o nome riscado. Uma linha tracejada separa quem saiu de quem assume, e quem assume fica abaixo.
- **Escolha 2B (indicadores), com mudança de comportamento:** o serviço fica num selo no canto de cima, com a cota e também o Pronto. O acúmulo fica num selo cinza no canto de baixo. **Mudança de comportamento:** o Pronto passa a aparecer sempre (hoje às vezes não aparece), e o acúmulo não esconde mais o serviço nem a cota.
- **Escolha 3B (removidos):** saem do fim do dia. Cada turno com removidos mostra "N removidos" no cabeçalho. Ao tocar, a lista abre por cima da tela, sem empurrar os turnos. Turno sem removidos não mostra "0 removidos".
- **Escolha 4C (divisória):** nenhuma linha tracejada entre os turnos. O cabeçalho de cada turno (horário, letra, serviços e "N removidos") é uma faixa cinza, igual com os turnos empilhados ou lado a lado. Só aparência: a tela não precisa conferir onde cada turno caiu.
- **Medida:** em 390, 768, 1024 e 1440 px, a página não rola para o lado: `document.documentElement.scrollWidth <= window.innerWidth`.
- **Sem regra nova:** quem vai em cada vaga, a permuta autorizada e as travas são as mesmas. Só muda a apresentação.
- **Textos:** sem jargão. "Saiu", "N removidos", "Removidos" são os nomes.

## Review Focus

1. **Permuta sem quem assume** (a vaga ficou vazia depois da troca): só quem saiu aparece, sem linha tracejada e sem erro.
2. **Placa com Pronto, cota e acúmulo ao mesmo tempo** a 390 px: os três selos cabem, nada se corta, e o serviço continua legível.
3. **Turno sem removidos:** nenhum "0 removidos" nem cabeçalho extra.
4. **Lista de removidos aberta e a tela se mexe** (o turno muda, a pré-escala é gerada de novo): a lista fecha, sem deixar o foco perdido. Fecha com Esc e volta o foco ao botão "N removidos".
5. **Dia com um turno só:** a faixa cinza sai igual, sem divisória.

---

### Task 1: A permuta, quem saiu acima e quem assume abaixo (1A)

**Files:**
- Modify: `apps/web/src/componentes/Placa.tsx` (o bloco `permuta`, linhas ~39–90)
- Modify: `apps/web/src/componentes/escala-do-mes/CardDaGuarnicao.tsx` (o que passa para a placa, linha ~22)
- Test: `apps/web/src/__testes__/placa-permuta.test.tsx`

- [ ] **Step 1: Os testes que falham.**
  - `a permuta põe quem saiu acima, com o selo "Saiu" e o nome riscado`;
  - `quem assume aparece abaixo, separado por uma linha tracejada`;
  - Review Focus 1: a permuta sem quem assume mostra só quem saiu.
- [ ] **Step 2:** Rode `pnpm --filter web test -- placa-permuta`. Esperado: FALHA.
- [ ] **Step 3: Implemente.** Leia o `Placa.tsx` de hoje antes de mexer e confirme como a permuta aparece (a linha única com `<s>`). Mude para as duas linhas da escolha 1A. Ative a skill de design front-end e siga o mockup o mais fielmente possível.
- [ ] **Step 4:** Rode o teste. Esperado: PASSA.
- [ ] **Step 5: Commit.** `6.125: a permuta com quem saiu acima`.

### Task 2: Os indicadores da placa (2B)

**Files:**
- Modify: `apps/web/src/componentes/Placa.tsx` (serviço, cota e Pronto no canto de cima; acúmulo no canto de baixo)
- Modify: `apps/web/src/componentes/escala-do-mes/CardDaGuarnicao.tsx` (quando há acúmulo, passa o serviço e a cota também)
- Test: `apps/web/src/__testes__/placa-indicadores.test.tsx`

- [ ] **Step 1: Os testes que falham.**
  - `o Pronto aparece em toda placa de serviço do Pronto`;
  - `com acúmulo, o serviço e a cota continuam visíveis`;
  - `o acúmulo aparece num selo cinza no canto de baixo`;
  - Review Focus 2: os três selos cabem a 390 px, sem corte.
- [ ] **Step 2:** Rode. Esperado: FALHA.
- [ ] **Step 3: Implemente.** Antes de mudar, leia como o acúmulo hoje substitui o serviço: essa é a mudança de comportamento da escolha 2B, e a PR a descreve. Ative a skill de design front-end.
- [ ] **Step 4:** Rode. Esperado: PASSA.
- [ ] **Step 5: Commit.** `6.125: os indicadores da placa (serviço, cota e acúmulo)`.

### Task 3: Os removidos recolhidos no cabeçalho do turno (3B)

**Files:**
- Modify: `apps/web/src/componentes/escala-do-mes/DiaDaEscala.tsx` (o componente `Removidos`, linhas ~78–110, e o cabeçalho do turno)
- Test: `apps/web/src/__testes__/dia-da-escala-removidos.test.tsx`

- [ ] **Step 1: Os testes que falham.**
  - `o turno com removidos mostra "N removidos" no cabeçalho, e a lista não aparece fechada`;
  - `ao tocar, a lista abre por cima e fecha com Esc, com o foco de volta ao botão`;
  - `o turno sem removidos não mostra "0 removidos"`;
  - Review Focus 3 e 4.
- [ ] **Step 2:** Rode. Esperado: FALHA.
- [ ] **Step 3: Implemente.** A lista usa o componente de sobreposição que o site já tem (`apps/web/src/componentes/ui/`), para o foco e o Esc funcionarem como nos outros painéis. Ative a skill de design front-end.
- [ ] **Step 4:** Rode. Esperado: PASSA.
- [ ] **Step 5: Commit.** `6.125: os removidos no cabeçalho do turno`.

### Task 4: A divisória sai, e o cabeçalho do turno vira faixa cinza (4C)

**Files:**
- Modify: `apps/web/src/componentes/escala-do-mes/DiaDaEscala.tsx` (a linha tracejada, linha ~16 e ~38, e o cabeçalho do turno)
- Test: `apps/web/src/__testes__/dia-da-escala-faixas.test.tsx`

- [ ] **Step 1: Os testes que falham.**
  - `não há linha tracejada entre os turnos`;
  - `o cabeçalho de cada turno é uma faixa cinza, empilhado ou lado a lado`;
  - Review Focus 5: um turno só, com a mesma faixa.
- [ ] **Step 2:** Rode. Esperado: FALHA.
- [ ] **Step 3: Implemente.** Tire a classe `border-dashed border-encaixe` e a lógica que a escolhia (`divisor`). O cabeçalho ganha a faixa de fundo cinza do design system.
- [ ] **Step 4:** Rode. Esperado: PASSA.
- [ ] **Step 5: Commit.** `6.125: a divisória sai, e o turno vira faixa`.

### Task 5: Fechamento

- [ ] **Step 1:** Rode `pnpm test && pnpm typecheck && pnpm build:vercel`. Esperado: tudo verde.
- [ ] **Step 2:** Confira no site local com dados fictícios, em 1440, 768 e 390 px. Nada rola para o lado. Fotografe um dia com permuta, um com acúmulo e Pronto, e um com removidos aberto, e compare com a prancha aprovada, lado a lado; liste no resumo cada desvio, com o motivo.
- [ ] **Step 3:** Revisão pelo Opus medium. Envie a branch, o resumo e as fotos à PLANEJAMENTO. Diga que a mudança de comportamento da 2B (o Pronto sempre aparece, e o acúmulo não esconde o serviço) precisa de conferência da VALIDAÇÃO.
