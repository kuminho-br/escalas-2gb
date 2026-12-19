# 6.240 — A cor ajustada em todo lugar e as sobras da 6.238

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task (tela: ative também frontend-design:frontend-design). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** duas coisas.
- Toda cor de serviço com texto por cima passa a ser mostrada pela cor ajustada (`corLegivel`), como o quadradinho da legenda e as cotas já fazem.
- Fechar os três menores adiados da 6.238.

**Architecture:** só o site. `apps/web/src/lib/cores.ts` (`corLegivel`) já existe. A cor salva no cadastro não muda: só a exibição.

**Tech Stack:** React, Vitest.

**Spec:**
- A pendência de `docs/pendencias.md`, "Da fase 5, entrega 4": "a etiqueta do serviço, a faixa e o quadradinho da placa (Escala do mês e Efetivo por dia), as faixas e amostras do Voluntariado, o `DiaCompacto` da Visualização e o calendário dos oficiais ainda mostram a cor salva, e não a ajustada das células (o quadradinho de legenda já é o ajustado)".
- A parte 6 do resumo da 6.238 (DESENVOLVIMENTO, 17/12).

## Global Constraints

- A cor do serviço é cadastro: nenhuma cor nova, nenhum tom escolhido à mão. Onde há texto ou ícone sobre a cor, o par é `corLegivel(cor)` → `{ fundo, texto }`. Onde a cor é só uma faixa ou um quadradinho sem texto, use também `corLegivel(cor).fundo`, para ficar igual à célula e à legenda.
- Sem migração, sem API.
- Se um dos lugares já usa a cor ajustada no código de hoje, não mude nada nele; só o teste.
- Não toque nos arquivos da 6.239 (DESENVOLVIMENTO 2): `componentes/militares/MarcaDeNota.tsx`, `api/notas.ts`, `componentes/grade/TabelaDaGrade.tsx`, `routes/_app/grade.tsx`.

## Review Focus

- **Cor clara (amarelo-claro, branco):** a etiqueta mostra o fundo clareado com o texto escuro, legível, igual à célula da Grade.
- **Tema escuro:** a cor ajustada é a mesma nos dois temas (vem da cor salva), e nenhum texto fica sem contraste.
- **Cor salva inválida ou vazia:** a tela não quebra. Use o mesmo cuidado que a legenda usa hoje.

---

### Task 1: A cor ajustada nos lugares da pendência

**Files:**
- Modify, onde a cor salva é desenhada direto (`style={{ background: …cor }}` ou parecido):
  - `componentes/escala-do-mes/CardDaGuarnicao.tsx` e `componentes/escala-do-mes/DiaDaEscala.tsx`
  - `componentes/efetivo-por-dia/AlocadosSemFuncao.tsx`, `LinhaDoTempoDaGuarnicao.tsx` e `SemEscala.tsx`, e a `Placa` (`componentes/Placa.tsx`), se o quadradinho da placa estiver nela
  - `componentes/voluntariado/CalendarioDoVoluntariado.tsx`
  - `componentes/visualizacao/DiaCompacto.tsx` e `CartaoDaGuarnicaoDoDia.tsx`
  - `componentes/oficiais/CalendarioDosOficiais.tsx`
- Test: `apps/web/src/__testes__/cor-ajustada-nas-telas.test.tsx` (novo)

- [ ] **Step 1: os testes que falham.** Use um serviço de cor `#FFE680` (clara: a `corLegivel` a clareia ou a mantém com texto escuro) e um de cor `#4FA3FF` (média: a `corLegivel` a escurece com texto branco). Para cada tela acima, o elemento da cor do serviço tem `background-color` igual a `corLegivel(cor).fundo`. Onde há texto por cima, a cor do texto é `corLegivel(cor).texto`.
- [ ] **Step 2: rodar e ver falhar.**
- [ ] **Step 3: implementar** trocando a cor salva por `corLegivel(cor)` em cada lugar.
- [ ] **Step 4: rodar e ver passar.**
- [ ] **Step 5: commit:** `6.240: a cor ajustada na etiqueta, na faixa e na placa (Escala do mês, Efetivo por dia, Voluntariado, Visualização, oficiais)`.

### Task 2: As sobras da 6.238

**Files:**
- Modify: `apps/web/src/componentes/militares/Rastreio.tsx` (~linha 239, `equipeSemSaber`)
- Test: `apps/web/src/__testes__/militares.test.tsx`
- Modify: `docs/pendencias.md`

- [ ] **Step 1: os testes que falham.**
  - `atualização em segundo plano falha com a lista já carregada: o Salvar continua ligado`.
  - `"Tentar de novo" que dá certo: o Salvar liga e o envio leva o id da equipe`.
- [ ] **Step 2: rodar e ver falhar** (o segundo pode já passar: fica como teste).
- [ ] **Step 3: implementar.** `equipeSemSaber` só vale quando `!equipes.data`.
- [ ] **Step 4: rodar e ver passar.**
- [ ] **Step 5:** em `docs/pendencias.md`, as listas que ficaram com ";" na última linha terminam em ".". Tire também a linha da cor salva, fechada pela tarefa 1.
- [ ] **Step 6:** `pnpm test && pnpm typecheck && pnpm build:vercel` → verde.
- [ ] **Step 7: commit:** `6.240: o Salvar da situação só desliga sem a lista; a pendência da cor sai`.
