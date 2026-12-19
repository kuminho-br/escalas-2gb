# 6.235: Exportar as cotas com uma linha por militar em cada dia (Implementation Plan)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A janela "Exportar" da tela Cotas ganha a terceira forma da linha, "Uma linha por militar em cada dia". Cada linha é um militar, um dia e uma cota, e a coluna QT. COTAS soma os serviços dele naquele dia e naquela cota. É para o relatório de pagamento.

**Architecture:**
- **No contrato:** a forma nova `'dia'`.
- **Na API (`exportarCotas`):** um ramo novo agrupa os serviços da cota por militar e por dia (o `data` da alocação, que já é o dia do início). A linha leva a ficha e o serviço do primeiro serviço do dia, e a soma de `quantidadeDeCotas`.
- **No site:** o terceiro rádio, os grupos que cabem na forma e a nota.

**Tech Stack:** zod (contratos), Hono + ExcelJS (API), React (site), Vitest.

**Spec:** o item 216, pedido urgente do usuário em 16/12/2026, enviado pela VALIDAÇÃO. A exportação é a da 6.179 e da 6.179.1:
- `pacotes/contratos/src/exportacao-das-cotas.ts`;
- `apps/api/src/cadastros/exportar-cotas.ts`;
- `apps/web/src/componentes/cotas/ExportarCotas.tsx`.

## Global Constraints

- **O rótulo do rádio:** exatamente `Uma linha por militar em cada dia`. Ele entra como terceira opção, depois das duas de hoje. A forma marcada ao abrir continua "Uma linha por serviço prestado".
- **Os grupos que cabem na forma `'dia'`:** `militar`, `servico` e `dia`. `turno` e `soma` ficam desligados.
- **A frase da forma nova**, a mesma na recusa da API e na nota da janela:
  `'Na linha por militar em cada dia, o turno varia e as somas são do mês: saem a data e as cotas do dia.'`
- **As frases de hoje** passam a dizer "em cada cota" onde dizem "linha por militar", porque agora há duas linhas por militar:
  - `MSG_FORMA_MILITAR` e a nota da forma `militar`: `'Na linha por militar em cada cota, a data e o turno variam: saem o total de cotas e o número de serviços.'`
  - `MSG_FORMA_SERVICO` e a nota da forma `servico`: `'O total de cotas e o número de serviços só saem na linha por militar em cada cota.'`
- **A linha da forma `'dia'`:** a chave é militar + data + cota.
  - A coluna QT. COTAS é a soma de `quantidadeDeCotas(horas)` dos serviços da chave: dois de 12 h dão 2, e um de 24 h dá 2.
  - O dia é o `data` da alocação, isto é, o do início: o turno que passa da meia-noite conta no dia em que começa.
- **A ordem:** a unidade, como hoje; depois a prioridade da cota (`cotasMarcadas`); dentro da cota, o militar (`porAntiguidade`) e depois a data.
- **O que continua valendo:**
  - `umaCotaPorServico` (6.179.1): o serviço que duas cotas dão sai uma vez só;
  - o limite de 5.000 linhas, contado nas linhas já agrupadas;
  - as camadas de visão dos campos do militar.
- **Sem migração.** Nomes fictícios nos testes. As fotos do pedido são de produção e não entram em nada.

## Decisões tomadas no plano (da PLANEJAMENTO)

1. **A ficha e o serviço da linha** (lotação, SERVIÇO, TIPO, RÓTULO) são os do primeiro serviço do militar no dia, por data e hora. No mesmo dia a lotação é a mesma. O nome do serviço só difere se a mesma cota juntar o serviço de cima e a adaptação dele no mesmo dia: nesse caso fica o primeiro.
2. **A DATA vem marcada ao escolher a forma `'dia'`.** Hoje a DATA não vem marcada, e sem ela essa planilha não serve. Escolher a forma `'dia'` acrescenta a DATA às marcas, sem desmarcar nada. As marcas continuam guardadas entre as formas, como hoje.

## Review Focus

1. **Dois serviços de 12 h da mesma cota no mesmo dia** (o JES A e o JES B) saem numa linha só, com QT. COTAS = 2.
2. **JES e CPRH no mesmo dia** saem em duas linhas, na ordem da prioridade das cotas.
3. **O turno C das 20h às 08h do dia 10** sai com DATA 10/12, e não 11/12.
4. **O militar afastado num dia** tem AFASTADO NO DIA preenchido só na linha daquele dia.
5. **Duas cotas marcadas no mesmo serviço** (a de cima e a adaptada): o serviço sai uma vez, na cota da adaptada.

---

### Task 1: O contrato e a API

**Files:**
- Modify: `pacotes/contratos/src/exportacao-das-cotas.ts`:
  - `FormaDaExportacaoDasCotas = 'servico' | 'militar' | 'dia'`;
  - o `z.enum(['servico', 'militar', 'dia'])`;
  - os comentários do tipo e do pedido.
- Modify: `apps/api/src/cadastros/exportar-cotas.ts`:
  - `MSG_FORMA_DIA`, e as frases do Global Constraints;
  - a conferência dos grupos (`'dia'` com `turno` ou `soma` → 400 `MSG_FORMA_DIA`);
  - o ramo novo no laço das cotas;
  - o comentário do cabeçalho.
- Test: `apps/api/test/exportar-cotas.test.ts`. Testes novos num `describe('uma linha por militar em cada dia', …)`, mais o acerto das frases nos testes que as conferem.

**Interfaces:**
- Produces: `forma: 'dia'` no `PedidoDeExportacaoDasCotas`, que o Task 2 usa.

- [ ] **Step 1: Os testes que falham.** Usar `forma: 'dia'` e as colunas `['NOME COMPLETO', 'DATA', 'QT. COTAS', 'AFASTADO NO DIA']`, mais `SERVIÇO` onde precisar.
  - `dois serviços de 12 h da mesma cota no mesmo dia dão uma linha com QT. COTAS 2`
  - `um serviço de 24 h dá uma linha com QT. COTAS 2`
  - `JES e CPRH no mesmo dia saem em duas linhas, a da cota de maior prioridade primeiro`
  - `o serviço das 20h às 08h conta no dia do início`: a DATA é o dia da alocação.
  - `a ordem dentro da cota é o militar (antiguidade) e depois a data`: dois militares com dois dias cada; espera-se A-d1, A-d2, B-d1, B-d2.
  - `AFASTADO NO DIA sai só na linha do dia do afastamento`
  - `recusa TURNO, INÍCIO e TOTAL DE COTAS na linha por dia`: 400, com a frase de `MSG_FORMA_DIA`.
  - `com a cota de cima e a adaptada marcadas, o serviço sai uma vez`: o cenário da 6.179.1, com `forma: 'dia'`.
  - `o limite conta as linhas agrupadas`: quatro serviços em três dias, com limite 3 pela chamada direta a `exportarCotas`, passam.
- [ ] **Step 2:** `pnpm --filter api test exportar-cotas` falha.
- [ ] **Step 3:** Implementar.
  - O ramo `'dia'` agrupa `servicos` num `Map` pela chave `${s.id}|${s.data}`, em que `s.id` é o id do militar.
  - O item é `{ s: primeiro do grupo por porDataEHora, cota, unidadeId: fonte.unidadeId, qt: soma de quantidadeDeCotas(horas(x)) }`.
  - Os itens se ordenam por `porAntiguidade(a.s, b.s) || data`.
  - A `celula` não muda: DATA, QT. COTAS e AFASTADO NO DIA já saem do item.
- [ ] **Step 4:** `pnpm --filter api test exportar-cotas` e `pnpm --filter contratos test` passam.
- [ ] **Step 5:** Commit: `6.235: exportar as cotas com uma linha por militar em cada dia (a API e o contrato)`

### Task 2: A janela

**Files:**
- Modify: `apps/web/src/componentes/cotas/ExportarCotas.tsx`:
  - `DA_FORMA.dia = new Set(['militar', 'servico', 'dia'])`;
  - `NOTA_DA_FORMA.dia` e as notas de hoje, com as frases do Global Constraints;
  - o terceiro rádio;
  - ao escolher `'dia'`, acrescentar `'DATA'` a `marcadas`;
  - o comentário de `DA_FORMA`.
- Test: `apps/web/src/__testes__/exportar-cotas.test.tsx`

**Interfaces:**
- Consumes: `FormaDaExportacaoDasCotas` com `'dia'` (Task 1).

- [ ] **Step 1: Os testes que falham**
  - Na abertura, o rádio `Uma linha por militar em cada dia` existe e não está marcado. O de hoje, `Uma linha por serviço prestado`, continua marcado.
  - Ao escolher a forma `'dia'`:
    - Turno e Soma aparecem como "(desligado)";
    - Militar, Serviço e Dia aparecem ligados;
    - a nota é a frase da forma `'dia'`;
    - o pedido sai com `forma: 'dia'` e com as colunas marcadas de Militar, Serviço e Dia, a DATA inclusive, sem INÍCIO, TÉRMINO e as somas.
  - Voltar a "Uma linha por serviço prestado" devolve INÍCIO e TÉRMINO como estavam, e a DATA fica marcada.
  - As notas das outras duas formas, com o texto novo.
- [ ] **Step 2:** `pnpm --filter web test exportar-cotas` falha.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** O teste passa.
- [ ] **Step 5:** Commit: `6.235: a janela Exportar das Cotas ganha a linha por militar em cada dia`

### Task 3: A decisão e a verificação

**Files:**
- Modify: `docs/decisoes.md`. Antes, conferir se o arquivo foi dividido por data.

- [ ] **Step 1: A linha**, com as colunas Data | Decisão | Onde está:

  `| 16/12/2026 | A exportação das cotas ganha a forma "Uma linha por militar em cada dia": uma linha por militar, dia (o do início do serviço) e cota, com QT. COTAS somando os serviços do dia; turno e somas desligados (item 216, pedido do usuário para o relatório de pagamento, pela VALIDAÇÃO) | Entrega 6.235 |`
- [ ] **Step 2:** `pnpm test && pnpm typecheck && pnpm build:vercel` passam.
- [ ] **Step 3:** Commit: `6.235: a decisão`
