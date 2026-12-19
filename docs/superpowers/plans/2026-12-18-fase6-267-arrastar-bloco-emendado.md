# 6.267: Efetivo por dia: arrastar quem emenda turnos para outra vaga, com o bloco inteiro

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task (frontend-design:frontend-design na Task 3). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Quem emenda turnos na mesma função passa a poder ser arrastado para outra vaga, levando junto o bloco inteiro. Numa vaga ocupada, a troca só acontece se o ocupante tiver o mesmo bloco. Os dois trocam por inteiro.

**Architecture:**
- **No site** (`lib/dar-funcao.ts`), a placa emendada deixa de ser `soSemFuncao`. Ela passa a caber numa vaga que cubra a faixa do bloco inteiro, e o plano da troca passa a gerar um movimento por alocação de cada lado.
- **No servidor**, `moverNoTurno` passa a aceitar dois militares em turnos diferentes desde que os dois tenham o mesmo conjunto de turnos. Cada movimento continua conferido no turno dele, e qualquer recusa desfaz tudo.

**Tech Stack:** Hono, zod, React, vitest.

**Spec:** item 234 do Pool da validação (`itens/234`, decisão do usuário de 18/12/2026). A foto do item tem dados reais e não entra no repositório.

## Global Constraints

**Frases exatas**
- `MSG_BLOCO_DIFERENTE = 'Ele não ocupa o mesmo bloco; tire-o da vaga antes.'`
- `msgNaoCobre(faixa) = \`Esta vaga não cobre o bloco todo dele (${faixa}).\``, com a faixa no formato curto das dicas (ex.: "08h às 08h"). A dica já tem uma função para isso: reusar.

**Onde vale e como fica o bloco**
- Vale só dentro da mesma escala e do mesmo dia.
- O bloco nunca se parte: a vaga que cobre só parte dele recusa.
- O destino "Alocados sem função" continua aceitando o bloco, como hoje.

**Regras da vaga**
- CNH, quadro de motoristas e o máximo da função são conferidos em cada turno do bloco, como hoje.
- Uma recusa em qualquer turno desfaz tudo.

**Desfazer**
- O Desfazer devolve o bloco inteiro: são os movimentos invertidos (`inverter`), sem mudança.

**Limites de movimentos**
- `MAX_MOVIMENTOS` passa de 4 para 8, porque a troca de dois blocos de 4 turnos dá 8 movimentos.
- O trecho que se pega continua limitado a 4 turnos: nova constante `MAX_TURNOS_DO_TRECHO = 4` em `contratos/escala-do-mes.ts`, e `MSG_TURNOS_DEMAIS` passa a comparar com ela.

**Acúmulo e placa**
- Quem tem acúmulo continua sem poder ser pego (`MSG_TIRE_O_ACUMULO`).
- A placa emendada deixa de ficar cinza ao ser pega.
- Durante o arrastar, a vaga que não serve fica apagada, como nas outras recusas.

**Documentação**
- `MSG_EMENDA` sai do código e dos testes, e com ela a trava de propósito da 6.97. A decisão nova vai numa linha de `docs/decisoes.md`.
- RN-176, se o arrastar tiver regra escrita em `docs/negocio/regras`. Achar com `grep -rln "6.97\|emenda" docs/negocio/regras`. Se não houver, só a decisão e a tela (`docs/telas/`).

## Review Focus

- **O turno que vem do dia anterior** (`vemDoDia`, 6.106): a placa de quem emenda 20h–08h do dia anterior com 08h–20h de hoje só se move no dia em que o bloco começa. Na linha de hoje, o trecho que continua não é pegável para outra vaga, para não mover a alocação de ontem sem querer; ele aparece como hoje. Teste na Task 2.
- **Troca com o ocupante na mesma vaga em um só turno do bloco** (ocupa 08h–20h, mas não 20h–08h): recusa com `MSG_BLOCO_DIFERENTE`. Teste nas Tasks 1 e 2.
- **Dois escalantes**: o ocupante mudou entre a leitura e o soltar. O servidor recusa com `MSG_ESCALA_MUDOU`, porque o `de` não bate, e a tela relê. Teste na Task 1.
- **O máximo da função num só turno**: a vaga cheia às 20h–08h e livre às 08h–20h recusa tudo e nada fica gravado. Teste na Task 1.
- **A Escala do mês também usa `dar-funcao.ts`**: os testes de arrastar dela (`escala-do-mes-arrastar.test.tsx`) continuam verdes sem mudança de comportamento.

---

### Task 1: O servidor aceita a troca de blocos iguais

**Files:**
- Modify:
  - `apps/api/src/escala/alocacoes.ts`, em `moverNoTurno`, por volta da linha 386;
  - `pacotes/contratos/src/escala-do-mes.ts` (`MAX_MOVIMENTOS = 8`, `MAX_TURNOS_DO_TRECHO = 4`).
- Test: `apps/api/test/mover-do-turno.test.ts`, com casos novos.

**Interfaces:**
- Produces:
  - `export const MSG_BLOCO_DIFERENTE` em `contratos/escala-do-mes.ts`, para a API e o site usarem a mesma frase;
  - `MAX_TURNOS_DO_TRECHO`.

- [ ] **Step 1:** Testes, com o banco de teste e nomes fictícios. Os militares A e B emendam 08h–20h e 20h–08h, em vagas diferentes da mesma escala:
  - os 4 movimentos (cada alocação de A para a vaga de B, e cada uma de B para a de A) passam, e as duas vagas trocam;
  - B só em 08h–20h, e C em 20h–08h: os movimentos que misturam turnos de conjuntos diferentes recusam com `MSG_BLOCO_DIFERENTE`, e nada muda no banco;
  - a vaga cheia no 20h–08h recusa a mudança inteira;
  - `de` desatualizado: `MSG_ESCALA_MUDOU`;
  - 8 movimentos aceitos pelo contrato, e 9 recusados.
- [ ] **Step 2:** Rodar `pnpm --filter api exec vitest run test/mover-do-turno.test.ts` e ver falhar.
- [ ] **Step 3:** Implementar. A linha `if (!doMesmoTurno && lidas.some(militar diferente)) throw …` vira:
  - agrupar as `lidas` por militar;
  - cada grupo tem o conjunto de chaves `escala|data|inicio|fim`;
  - se `!doMesmoTurno` e houver mais de um militar, todos os conjuntos precisam ser iguais; senão, `Recusa(MSG_BLOCO_DIFERENTE)`.
  - Continua valendo:
    - todos os movimentos são da mesma escala;
    - um militar só já é aceito em turnos diferentes;
    - a mesma faixa com militares diferentes também é aceita.
  - Atualizar o comentário da função: a troca de blocos é a nova exceção, decidida em 18/12.
- [ ] **Step 4:** Rodar o arquivo e `apps/api/test/mover-pela-hierarquia.test.ts` e ver passar.
- [ ] **Step 5:** Commit `6.267: o servidor troca dois blocos emendados iguais numa operação só`.

### Task 2: As regras do site (`dar-funcao.ts`)

**Files:**
- Modify: `apps/web/src/lib/dar-funcao.ts`.
- Test: `apps/web/src/__testes__/dar-funcao-regras.test.tsx`.

**Interfaces:**
- Produces:
  - `motivoDeNaoCaber(p, lugar)`: para `p.alocacoes`, compara a faixa do lugar com a do bloco (`p.inicio` até `p.fim`, com a virada da meia-noite em minutos). Se a faixa do lugar não contém a do bloco, devolve `msgNaoCobre(faixa do bloco)`. Fora isso, valem as mesmas regras de escala, dia e CNH. O `if (p.soSemFuncao) return MSG_EMENDA` sai.
  - `export function mesmoBloco(a: Pegavel, b: Pegavel): boolean`: os dois têm `alocacoes` com o mesmo conjunto de `escalaId|inicio|fim` no mesmo dia, ou nenhum dos dois emenda e vale a faixa de hoje.
  - `planoDaTroca(p, alvo)`:
    - se `p.alocacoes` ou `ocupante.alocacoes` existem e `!mesmoBloco`, devolve `{ recusa: MSG_BLOCO_DIFERENTE }`;
    - se não, gera um movimento por alocação de cada lado: as de `p` vão para o alvo; as do outro vão para `p.de`, ou para nulo se ele não couber lá.
    - O tipo do retorno ganha `recusa?: string`, e quem chama trata.
  - `Pegavel.soSemFuncao` sai do tipo, se nada mais o usar.

- [ ] **Step 1:** Testes:
  - o bloco 08h–20h + 20h–08h cabe na vaga 08h–08h;
  - não cabe na vaga 08h–20h, e o texto é `Esta vaga não cobre o bloco todo dele (08h às 08h).`;
  - a troca com o mesmo bloco gera 4 movimentos;
  - a troca com bloco diferente devolve `recusa`;
  - a troca de dois sem emenda continua igual à de hoje;
  - o `inverter` da troca de blocos devolve os 4 movimentos invertidos.
- [ ] **Step 2:** Ver falhar, implementar, ver passar. Commit.

### Task 3: A placa e o soltar

**Files:**
- Modify:
  - `apps/web/src/componentes/efetivo-por-dia/LinhaDoTempoDaGuarnicao.tsx`, linhas 135–166:
    - o ramo `if (emenda)` deixa de ser só `PlacaPegavel`. Ele ganha o `AlvoDaVaga` em volta, como a placa simples, para aceitar a troca. O `alvo` usa a faixa inteira do bloco;
    - o `pegavel` emendado perde `soSemFuncao`;
    - o trecho com `vemDoDia` não fica pegável.
  - `apps/web/src/componentes/dar-funcao/DarFuncao.tsx`:
    - `soltarNaVaga` na vaga vazia: com `p.alocacoes`, manda um movimento por alocação. O texto é `${p.nome} foi para ${a.lugar} nos ${nTurnos(n)} turnos.`;
    - a pergunta da troca: se o plano tem `recusa`, a vaga treme e o recado mostra a frase, sem pergunta;
    - a placa emendada pega deixa de ficar cinza (achar a classe ligada a `soSemFuncao` ou a `MSG_EMENDA`).
- Test:
  - `apps/web/src/__testes__/efetivo-por-dia-arrastar.test.tsx`: o bloco vai para a vaga vazia de 08h–08h e o pedido leva 2 movimentos; a troca com o mesmo bloco leva 4 movimentos; a troca com bloco diferente mostra o recado e não faz pedido; o Desfazer manda os inversos;
  - `apps/web/src/__testes__/dar-funcao.test.tsx`: remover as expectativas de `MSG_EMENDA`.

- [ ] **Step 1:** Escrever os testes, ver falhar, implementar (skill frontend-design:frontend-design) e ver passar.
- [ ] **Step 2:** Rodar também `escala-do-mes-arrastar.test.tsx` e `encaixe-ao-arrastar.test.tsx`. Os dois devem passar sem mudança.
- [ ] **Step 3:** Commit.

### Task 4: Documentação e verificação

- Modify:
  - `docs/decisoes.md`: "18/12/2026 · No Efetivo por dia, quem emenda turnos é arrastado com o bloco inteiro; a troca só com quem tem o mesmo bloco (substitui a trava da 6.97) · Onde está: …";
  - a regra, se houver (RN-176), e `docs/telas/` do Efetivo por dia.
- [ ] Rodar `pnpm test && pnpm typecheck && pnpm build:vercel`. Tudo verde.
- [ ] Commit, push e resumo nas 8 partes.
