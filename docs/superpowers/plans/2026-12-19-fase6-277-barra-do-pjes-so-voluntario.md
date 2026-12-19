# 6.277 — Grade: a barra de PJES só para quem é Voluntário PJES — Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Tela: ative também frontend-design:frontend-design.

**Goal:** Na Grade, a coluna PJES (fim da linha) mostra a barra só para quem tem o atributo Voluntário PJES. Quem não é voluntário hoje e tem PJES no mês mantém barra e contagem, cortadas por um risco vinho tracejado.

**Architecture:** A linha da Grade (`LinhaDaGrade`) ganha `voluntarioPjes: boolean`, lido do militar nas três consultas que já trazem `motorista` e `cnh` em `apps/api/src/grade/grade.ts`. O site decide o desenho numa função pura (`situacaoDaBarraPjes`) e a `BarraComparativa` ganha o modo "riscado".

**Tech Stack:** Hono + Postgres (API), React + Tailwind (site), vitest.

**Spec:** item 238 do Pool da validação (decisão do usuário de 19/12/2026). Não há spec à parte: este plano carrega a decisão.

## Global Constraints

- "Voluntário PJES" é o campo `militar.voluntario_pjes` de hoje, e não o de cada dia. Não importa quando ele deixou de ser.
- Sem migração.
- A coluna Diárias não muda, porque a diária não exige ser voluntário.
- A Grade da Visualização (`semFinais`) não tem as colunas finais e continua igual.
- Textos sem jargão. O vinho é o token `vinho-texto` que a barra já usa. Não pode haver cor literal.
- Nomes fictícios nos testes.

## Review Focus

1. **O voluntário com 0 PJES** continua com a barra vazia e o "0". Só quem não é voluntário perde a barra.
2. **Quem não é voluntário e tem 0 PJES:** a célula fica vazia, sem traço nem zero, e a coluna mantém a largura (`w-16 min-w-16 max-w-16`), sem desalinhar as linhas presas a partir de 1440 px.
3. **O máximo da coluna** (`maximosDaGrade`) continua contando todas as linhas, inclusive as riscadas. Quem fica sem barra tem 0 e não muda nada.
4. **As linhas do alcance, dos externos e da busca** também trazem `voluntarioPjes`. Nenhuma linha pode chegar sem o campo e sumir com a barra por engano: no site, o valor ausente conta como voluntário, para dados antigos em cache.
5. **O risco não pode esconder o número:** ele passa por baixo do número (`z-index`), e o número continua legível no tema escuro.

---

### Task 1: a linha da Grade traz `voluntarioPjes`

**Files:**
- Modify: `pacotes/contratos/src/grade.ts`. Em `LinhaDaGrade`, ao lado de `pjes`, entra `voluntarioPjes?: boolean`, com o comentário "o atributo Voluntário PJES do cadastro hoje (6.277): sem ele a barra de PJES some; com PJES no mês, ela fica riscada". É opcional, como os campos novos de outras entregas, para não mexer em todas as fixtures.
- Modify: `apps/api/src/grade/grade.ts`:
  - o tipo `Pessoa` (linha ~25) ganha `voluntarioPjes: boolean`;
  - as três consultas que hoje leem `m.motorista, m.cnh` (linhas ~115, ~179 e ~231) passam a ler também `m.voluntario_pjes`;
  - os três mapeamentos (linhas ~124, ~191 e ~239) passam o valor adiante;
  - o objeto da linha (linha ~372) leva `voluntarioPjes: p.voluntarioPjes`.
- Test: `apps/api/test/grade.test.ts`, ou o arquivo da Grade do mês que já monta as linhas (procure o que testa `pjes:` na linha).
- Test: `apps/api/test/trafego-grade.test.ts`.

**Interfaces:**
- Produz: `LinhaDaGrade.voluntarioPjes?: boolean`. A API sempre o envia.

- [ ] **Step 1: o teste que falha.** Na Grade do mês de uma seção com dois militares fictícios, SOUZA com `voluntario_pjes = true` e COSTA com `false`, a resposta traz `voluntarioPjes: true` na linha de SOUZA e `false` na de COSTA. O mesmo vale para uma linha de externo ou da busca, se o arquivo já tiver um cenário assim. Se não tiver, cubra pelo menos a linha do alcance.
- [ ] **Step 2:** rodar `pnpm --filter api exec vitest run test/<arquivo>`. Esperado: FAIL (o campo não existe).
- [ ] **Step 3:** implementar como acima.
- [ ] **Step 4:** rodar o teste de novo. Esperado: PASS.
- [ ] **Step 5: o tráfego.** Rodar `apps/api/test/trafego-grade.test.ts` e `trafego-grade-do-dia.test.ts`.
  - A coluna custa 1 byte por militar lido (o booleano), sem consulta nem linha a mais.
  - Os tetos de bytes podem estourar por pouco: "da seção" hoje é 116.000 e "da DivOp" 22.400. Se estourarem, meça e suba com a margem de sempre, com um comentário de quanto a coluna custa.
  - Os tetos de `consultas` e `linhas` **não** podem mudar. Se mudarem, a leitura foi feita do jeito errado.
- [ ] **Step 6:** rodar todos os `apps/api/test/trafego-*` e `migracao-*`, que a CI roda inteiros.
- [ ] **Step 7: commit.** `6.277: a linha da Grade traz o atributo Voluntário PJES`.

### Task 2: a barra de PJES só para o voluntário, e o risco de quem deixou de ser

**Files:**
- Create: `apps/web/src/lib/barra-do-pjes.ts`.
- Modify: `apps/web/src/componentes/grade/BarraComparativa.tsx`.
- Modify: `apps/web/src/componentes/grade/TabelaDaGrade.tsx`, na linha ~349, só a célula da coluna PJES.
- Test: `apps/web/src/__testes__/grade-barra-do-pjes.test.tsx` (novo).
- Docs: `docs/decisoes.md` (linha de 19/12/2026, item 238) e, se existir, a descrição da Grade em `docs/telas/`.

**Interfaces:**
- Produz: `situacaoDaBarraPjes(l: { pjes: number; voluntarioPjes?: boolean }): 'barra' | 'riscada' | 'vazia'`:
  - `voluntarioPjes !== false` → `'barra'` (o ausente conta como voluntário);
  - não voluntário com `pjes > 0` → `'riscada'`;
  - não voluntário com `pjes === 0` → `'vazia'`.
- Produz: `dicaDoRisco(pjes: number): string`, que devolve `Deixou de ser voluntário PJES; tirou ${pjes} no mês.`
- Produz: a `BarraComparativa` ganha a prop opcional `riscada?: boolean` e a `dica?: string` (vai em `title` e no nome acessível).

- [ ] **Step 1: os testes que falham.**
  - `situacaoDaBarraPjes`:
    - `{pjes: 3, voluntarioPjes: true}` → `'barra'`;
    - `{pjes: 0, voluntarioPjes: true}` → `'barra'`;
    - `{pjes: 0, voluntarioPjes: false}` → `'vazia'`;
    - `{pjes: 3, voluntarioPjes: false}` → `'riscada'`;
    - `{pjes: 2}` → `'barra'`.
  - `dicaDoRisco(3)` → `'Deixou de ser voluntário PJES; tirou 3 no mês.'`.
  - Tela (render da `TabelaDaGrade` com três linhas fictícias: SOUZA voluntário com 3, COSTA não voluntário com 0, ALVES não voluntário com 3):
    - a célula PJES de COSTA não tem `[data-barra]` nem texto;
    - a de SOUZA tem a barra e o "3";
    - a de ALVES tem a barra, o "3" e um `[data-risco]`, com `title` igual a `dicaDoRisco(3)`;
    - as três células da coluna PJES têm a mesma classe de largura (`w-16`);
    - a coluna Diárias das três continua com a barra.
- [ ] **Step 2:** rodar `pnpm --filter web exec vitest run src/__testes__/grade-barra-do-pjes.test.tsx`. Esperado: FAIL.
- [ ] **Step 3: implementar.**
  - `barra-do-pjes.ts` com as duas funções.
  - Na `BarraComparativa`, com `riscada`, um `<span data-risco aria-hidden>` absoluto, centrado na vertical, da largura toda da barra, com `border-t-2 border-dashed border-vinho-texto`. Ele fica entre a barra (`data-barra`) e o número, que tem `relative z-10` e fica por cima. Com `dica`, o `title` e o `aria-label` do contêiner levam a frase.
  - Na `TabelaDaGrade`, a célula PJES mantém o `<td>` e as classes. Dentro dele:
    - `'vazia'` deixa a célula sem filho;
    - `'barra'` desenha a `BarraComparativa` de hoje;
    - `'riscada'` desenha a `BarraComparativa` com `riscada` e `dica={dicaDoRisco(l.pjes)}`.
- [ ] **Step 4:** rodar o teste. Esperado: PASS. Rodar também os testes que já existem da Grade (`grade*`, `tabela-com-rolagem`, `guarda-de-estilo`, `tema-escuro`), que não podem quebrar.
- [ ] **Step 5: docs.** Linha em `docs/decisoes.md`, no fim da tabela, nas 3 colunas:
  - data: `19/12/2026`;
  - decisão: "Na Grade, a barra de PJES só aparece para quem tem o atributo Voluntário PJES; quem não é voluntário hoje e tirou PJES no mês mantém a barra e a contagem, cortadas por um risco vinho tracejado, com a dica "Deixou de ser voluntário PJES; tirou N no mês." (item 238). A coluna Diárias não muda.";
  - onde está: o arquivo da tela da Grade, se houver, ou `apps/web/src/lib/barra-do-pjes.ts`.
- [ ] **Step 6:** `pnpm test && pnpm typecheck && pnpm build:vercel`.
- [ ] **Step 7: commit.** `6.277: a barra de PJES só para o voluntário e o risco de quem deixou de ser (item 238)`.

## Roteiro para a VALIDAÇÃO (no resumo)

1. Na Grade de uma seção, o voluntário PJES com PJES no mês tem a barra e o número.
2. O voluntário sem nenhum PJES tem a barra vazia e o "0".
3. Quem não é voluntário e não tirou PJES fica com a célula vazia, e a coluna não desalinha. Confira com 1440 px ou mais, quando a coluna fica presa à direita.
4. Tire o atributo Voluntário PJES de quem já tirou PJES no mês, no Pecúlio ou pela 6.272. Na Grade, a barra dele ganha o risco vinho tracejado, o número continua legível e a dica diz "Deixou de ser voluntário PJES; tirou N no mês.".
5. A coluna Diárias não muda.
6. Confira no tema escuro.
