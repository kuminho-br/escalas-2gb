# 6.185 A vaga opcional na linha da função (Efetivo por dia) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** No Efetivo por dia, a vaga opcional ocupa o buraco da linha onde cabe (o horário vazio fica na mesma linha de quem está na função), em vez de ir sempre para uma linha só dela.

**Architecture:** Correção só no domínio (`linhasDaGuarnicao`): as vagas opcionais com número entram na mesma distribuição de quem ocupa e das faltas. A linha fina da função sem limite continua separada. Sem migração, sem mudança de contrato; a tela só é conferida.

**Tech Stack:** TypeScript, Vitest (`pacotes/dominio`), React (conferência em `apps/web`).

**Spec:** o defeito relatado pelo usuário em 13/12 (pela DEPURAÇÃO): no cartão PE-Seguro, "os horários vazios estão ficando numa linha abaixo"; o esperado é "o horário vazio na mesma linha onde ele está". Base: plano da 6.134 (`2026-12-07-fase6-134-guarnicao-sem-limite.md`) e a decisão de 07/12 em `docs/decisoes.md` (a vaga opcional aparece sempre). RN-11 não muda.

## Global Constraints

- Regra só do sistema novo: teste em `pacotes/dominio/test`, sem `casos:gravar`.
- A ativação, as faltas e o número de vagas opcionais não mudam; muda só em que linha cada trecho é desenhado.
- A linha fina da função sem limite (`opcional` com `aberta: true`) continua numa linha só dela, por último.
- Nomes fictícios nos testes.

## Review Focus

1. Mínimo 0 e máximo 1 com dois militares em horários separados (o caso do usuário): uma linha só, com a vaga opcional no buraco e no fim.
2. Mínimo 1 e máximo 2 com um militar só em parte do dia e a falta no resto: a opcional cobre o horário todo, não cabe na linha de quem está e fica na linha de baixo (como hoje; o teste "as vagas opcionais vêm depois das ocupadas e das faltas" continua passando sem mudança).
3. Duas opcionais no mesmo trecho (`quantas: 2`) com um buraco numa linha ocupada: uma vai para o buraco, a outra abre linha própria; nenhuma some.
4. A madrugada de ontem (6.133): a linha que mistura quem vem de ontem, quem está hoje e a opcional continua com a faixa vazia e o pontilhado certos em `LinhaDaRegua` (a linha mista não é "só opcionais").
5. A unidade só de consulta: a linha mista (ocupado + opcional) continua visível; só a linha fina some para ela.

---

### Task 1: A vaga opcional entra na distribuição das linhas

**Files:**
- Modify: `pacotes/dominio/src/linhas-do-tempo.ts:117-123` (`linhasDaGuarnicao`)
- Test: `pacotes/dominio/test/linhas-do-tempo.test.ts` (bloco "as vagas opcionais (6.134)")

**Interfaces:**
- Consumes: `distribuir`, `Opcional`, `TrechoDaLinha` (já existem no arquivo).
- Produces: `linhasDaGuarnicao` com a mesma assinatura; só a ordem e o agrupamento das linhas mudam.

- [ ] **Step 1: Escrever os testes que falham** (no bloco "as vagas opcionais (6.134)", com `HORARIO_DIA = [{ inicio: 0, fim: 1680 }]`, 00h às 28h, como no cartão do usuário)

```ts
it('mínimo 0 e máximo 1: a vaga opcional fica no buraco da linha de quem está, não numa linha só dela', () => {
  proximo = 0;
  const f = aux(0, 1);
  const ocupacoes = [oc(AUXILIAR, 0, 480, 'm1|pronto'), oc(AUXILIAR, 960, 1440, 'm2|pronto')];
  const opcionais = avaliarOpcionais(HORARIO_DIA, [f], ocupacoes);
  expect(linhasDaGuarnicao([f], ocupacoes, [], opcionais)[0]!.linhas).toEqual([
    [
      { inicio: 0, fim: 480, tipo: 'ocupado', indices: [0] },
      { inicio: 480, fim: 960, tipo: 'opcional' },
      { inicio: 960, fim: 1440, tipo: 'ocupado', indices: [1] },
      { inicio: 1440, fim: 1680, tipo: 'opcional' },
    ],
  ]);
});

it('com um militar só no começo do dia, a vaga opcional segue na mesma linha até o fim', () => {
  proximo = 0;
  const f = aux(0, 1);
  const ocupacoes = [oc(AUXILIAR, 0, 480, 'm1|pronto')];
  expect(linhasDaGuarnicao([f], ocupacoes, [], avaliarOpcionais(HORARIO_DIA, [f], ocupacoes))[0]!.linhas).toEqual([
    [{ inicio: 0, fim: 480, tipo: 'ocupado', indices: [0] }, { inicio: 480, fim: 1680, tipo: 'opcional' }],
  ]);
});

it('duas opcionais no mesmo trecho: uma ocupa o buraco, a outra tem linha própria', () => {
  proximo = 0;
  const f = aux(0, 2);
  const ocupacoes = [oc(AUXILIAR, 0, 480, 'm1|pronto')];
  // avaliarOpcionais dá 0–480 com 1 e 480–1680 com 2; na segunda linha as duas opcionais vizinhas viram uma só
  expect(linhasDaGuarnicao([f], ocupacoes, [], avaliarOpcionais(HORARIO_DIA, [f], ocupacoes))[0]!.linhas).toEqual([
    [{ inicio: 0, fim: 480, tipo: 'ocupado', indices: [0] }, { inicio: 480, fim: 1680, tipo: 'opcional' }],
    [{ inicio: 0, fim: 1680, tipo: 'opcional' }],
  ]);
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `pnpm --filter dominio exec vitest run test/linhas-do-tempo.test.ts`
Expected: os três novos falham (as opcionais estão numa segunda linha); os de antes passam.

- [ ] **Step 3: Implementar em `linhasDaGuarnicao`**

Separar as opcionais com número (`quantas` não nulo) da linha fina (`quantas` nulo). As com número entram junto com quem ocupa e as faltas numa só chamada de `distribuir`; a linha fina continua em `distribuir` à parte, depois. Trocar o comentário da linha 117 por: "as vagas opcionais (6.134) entram no buraco da linha de quem ocupa quando cabem (13/12); a linha fina da função sem limite tem a linha dela, por último". A função sem nada (sem ocupado, falta nem opcional) continua fora.

- [ ] **Step 4: Rodar e ver passar**

Run: `pnpm --filter dominio exec vitest run test/linhas-do-tempo.test.ts`
Expected: PASS, inclusive "as vagas opcionais vêm depois das ocupadas e das faltas" e "mínimo 2 e máximo 4 com 2 ocupados" sem mudar uma linha deles.

- [ ] **Step 5: Commit**

```bash
git add pacotes/dominio/src/linhas-do-tempo.ts pacotes/dominio/test/linhas-do-tempo.test.ts
git commit -m "6.185: a vaga opcional no buraco da linha da função"
```

### Task 2: Conferir a API e a tela

**Files:**
- Test: `apps/api/test/efetivo-do-dia.test.ts` (bloco das opcionais, perto da linha 570)
- Conferir: `apps/web/src/componentes/efetivo-por-dia/LinhaDoTempoDaGuarnicao.tsx` (`LinhaDaRegua`: `fina`, `soOpcionais`, `faixaVazia`; o filtro da unidade só de consulta na linha 267)
- Test: `apps/web/src/__testes__/efetivo-vaga-opcional.test.tsx`

- [ ] **Step 1: Teste da API do caso do usuário.** No bloco das opcionais de `efetivo-do-dia.test.ts`, uma guarnição com uma função de mínimo 0 e máximo 1 e dois militares em horários separados: `g.funcoes[0].linhas` tem 1 linha, com os dois ocupados e as opcionais nos buracos. Usar os ajudantes do bloco (`definirMeta`, `alocar`, `card`, `opcionaisDe`) e um dia novo (`dia(704)` ou o próximo livre).
- [ ] **Step 2: Rodar os testes de efetivo da API** (`pnpm --filter api exec vitest run test/efetivo-do-dia.test.ts`); se algum teste existente contar linhas e mudar, conferir se a mudança é a esperada (a opcional subiu para o buraco) antes de ajustar, e listar no resumo.
- [ ] **Step 3: Conferir a tela sem mudar a regra dela.** A linha mista (ocupado + opcional) não é `fina` nem `soOpcionais`, então ganha a faixa vazia da madrugada como uma linha de quem ocupa; é o esperado. A unidade só de consulta continua vendo a linha mista (o filtro tira só a linha toda fina). Pôr em `efetivo-vaga-opcional.test.tsx` um teste: com uma função de linha mista, a vaga opcional aparece na mesma `[data-linha-da-regua]` do militar. Mudar o componente só se o teste mostrar defeito, e dizer no resumo.
- [ ] **Step 4: Rodar** `pnpm --filter web exec vitest run src/__testes__/efetivo-vaga-opcional.test.tsx src/__testes__/efetivo-por-dia.test.tsx`
Expected: PASS.
- [ ] **Step 5: Commit** (`6.185: a API e a tela com a vaga opcional na linha`).

### Fim

- [ ] `pnpm test && pnpm typecheck && pnpm build:vercel` (com a memória apertada: os pacotes um por vez).
- [ ] Revisão do Opus medium sobre o branch.
- [ ] Push do branch e o resumo à PLANEJAMENTO.

**Roteiro da VALIDAÇÃO (6.185):** no Efetivo por dia, numa guarnição com uma função de mínimo 0 e máximo 1 e dois militares em horários separados (o cartão do PE-Seguro de 13/12), a Motorista e a Chefe ficam numa linha só, com a "Vaga opcional" tracejada no horário vazio; soltar alguém nessa vaga ainda funciona; numa função de mínimo 1 e máximo 2, a vaga opcional do horário todo continua na linha de baixo; a função sem limite continua com a linha fina por último.
