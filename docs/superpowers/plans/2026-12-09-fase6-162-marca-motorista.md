# 6.162: a marca de motorista na Grade geral — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Tela: ativar também a skill `frontend-design:frontend-design`.

**Goal:** quem é do quadro de motoristas ganha, na placa da linha da Grade geral, um ícone (carro de passeio para a CNH B; carro de bombeiros para C, D ou E) com a letra da categoria mais alta logo depois.

**Architecture:** só tela. `motorista` e `cnh` já chegam em `LinhaDaGrade` (6.110). Uma função pura escolhe a marca; um componente desenha os dois ícones; a `TabelaDaGrade` põe a marca no canto de cima à direita da placa, acima da barra de saldo. Sem API, sem migração, sem regra nova do motor.

**Tech Stack:** React, Tailwind, Vitest + Testing Library.

**Spec:** mockup aprovado em 09/12/2026 — `docs/telas/refatoracao/motorista/` (`index.html`, `motorista.css`, `motorista.js`) na branch `docs-manual-visualizacao` (`git show origin/docs-manual-visualizacao:docs/telas/refatoracao/motorista/motorista.js`). Decisão: `docs/decisoes.md`, 09/12/2026, item 162.

## Global Constraints

- Fidelidade máxima ao mockup; todo desvio vai na lista do resumo à PLANEJAMENTO.
- Mostra a marca só quem tem `motorista === true` e alguma categoria B, C, D ou E em `cnh`. CNH só A, `cnh` vazio ou nulo, ou fora do quadro: sem marca (saída A, decisão do usuário).
- A categoria mais alta decide (ordem E > D > C > B; A não conta). B → carro de passeio; C, D ou E → carro de bombeiros.
- Os traçados SVG (viewBox 24 × 24, traço 2, pontas e junções redondas, sem preenchimento) são copiados **exatamente** das constantes `CARRO` e `BOMBEIRO` de `motorista.js`.
- Cor: o degradê vinho do segmento cheio da barra (de `#C0392B` em cima a `#8E1B1B` embaixo) no traço; a letra em `font-cond`, 700, 12 px, `text-vinho`.
- Tamanho na placa: ícone 18 × 16 px, marca com 16 px de altura, 3 px entre ícone e letra. Na tela cheia do celular (`cheia` e `max-md`): ícone 14 × 12 px, letra 11 px, 2 px de espaço; a barra continua escondida.
- Dica e nome acessível (`title` e `aria-label`, `role="img"`): `Motorista · CNH ${categorias do cadastro juntas por " e "} (${habilita})`, com `habilita` = B: "habilita B"; C: "habilita C e B"; D: "habilita D, C e B"; E: "habilita E, D, C e B" (texto do mockup).
- Ao passar o mouse (ou foco) na placa, o ícone da ficha aparece à esquerda da marca e a marca dá um passo de 2 px à direita (`transition` 150 ms); sem o passo para quem pede menos movimento.
- Nomes fictícios nos testes.

## Review Focus

1. **Externo com marca:** hoje a primeira linha do externo (6.121) ocupa também a coluna 2 da linha de cima (`col-end-3`). Com marca, a primeira linha volta a ocupar só a coluna 1 e o nome corta com reticências antes da marca (decisão da PLANEJAMENTO, desvio a listar). Sem marca, nada muda.
2. **CNH com categoria repetida ou fora da ordem** (`['C','A']`, `['b']`): a categoria mais alta continua decidindo; a dica lista as categorias como vieram do cadastro, em maiúsculas.
3. **Quem só consulta** (sem `aoAbrirFicha`, a placa é `div`): a marca aparece igual, sem o ícone da ficha.
4. **Tela cheia no celular:** a marca fica visível mesmo com a barra e a matrícula escondidas.
5. **Pronto sem barra:** a marca fica no mesmo canto de cima, e a linha de baixo continua só com a matrícula.

---

### Task 1: a marca (função pura e componente)

**Files:**
- Create: `apps/web/src/componentes/grade/MarcaDeMotorista.tsx`
- Test: `apps/web/src/__testes__/marca-de-motorista.test.tsx`

**Interfaces:**
- Produces:
  - `export type Marca = { icone: 'carro' | 'bombeiro'; categoria: 'B' | 'C' | 'D' | 'E'; dica: string }`
  - `export function marcaDeMotorista(l: { motorista: boolean; cnh: string[] | null }): Marca | null`
  - `export function MarcaDeMotorista({ linha, className }: { linha: { motorista: boolean; cnh: string[] | null }; className?: string }): JSX.Element | null` — `<span data-marca-de-motorista data-icone={icone} role="img" aria-label={dica} title={dica}>` com o `<svg>` e `<b>{categoria}</b>`. O degradê: um `<linearGradient>` dentro do próprio `<svg>`, com id de `useId()` (`stroke="url(#id)"`), para não depender de um `<defs>` global.

- [ ] **Step 1: testes que falham** — `marcaDeMotorista`:
  - `{motorista:true, cnh:['B']}` → `{icone:'carro', categoria:'B', dica:'Motorista · CNH B (habilita B)'}`
  - `{motorista:true, cnh:['D']}` → `{icone:'bombeiro', categoria:'D', dica:'Motorista · CNH D (habilita D, C e B)'}`
  - `{motorista:true, cnh:['A','C']}` → `{icone:'bombeiro', categoria:'C', dica:'Motorista · CNH A e C (habilita C e B)'}`
  - `{motorista:true, cnh:['E']}` → categoria `'E'`, dica termina em `(habilita E, D, C e B)`
  - `{motorista:true, cnh:['b']}` → categoria `'B'`
  - `null` para `{motorista:true, cnh:['A']}`, `{motorista:true, cnh:[]}`, `{motorista:true, cnh:null}`, `{motorista:false, cnh:['D']}`
  - componente: com `['D']`, `getByRole('img', { name: 'Motorista · CNH D (habilita D, C e B)' })` existe, tem `data-icone="bombeiro"` e o texto `D`; com `['A']`, `container` vazio.
- [ ] **Step 2:** `pnpm --filter web test marca-de-motorista` → FAIL.
- [ ] **Step 3:** implementar. Os traçados vêm de `motorista.js` (copiar os `d` e os `circle` sem mudar números).
- [ ] **Step 4:** mesmo comando → PASS.
- [ ] **Step 5:** commit `6.162: a marca de motorista (o ícone e a categoria mais alta)`.

### Task 2: a marca na placa da Grade

**Files:**
- Modify: `apps/web/src/componentes/grade/TabelaDaGrade.tsx` (a placa, linhas ~240–262; `PrimeiraLinha`, linhas ~73–94)
- Test: `apps/web/src/__testes__/grade-nome-e-faixa.test.tsx` (novo `describe('a marca de motorista')`, usando os auxiliares `linha`, `grupo`, `gradeCom`, `tabela`, `linhaDe` do arquivo)

**Interfaces:**
- Consumes: `MarcaDeMotorista`, `marcaDeMotorista` (Task 1).

O canto de cima à direita (coluna 2, linha 1 da grade da placa) passa a ser um `<span data-canto className="col-start-2 row-start-1 flex h-4 items-center justify-end gap-1.5">` com o `IdCard` (só no botão, como hoje: opacidade 0 até o hover/foco) **e depois** a `MarcaDeMotorista`. A marca leva `transition-transform group-hover/nome:translate-x-0.5 motion-reduce:transform-none`. Na tela cheia (`cheia`), em `max-md`: o canto fica `max-md:row-span-2 max-md:self-center`, o ícone 14 × 12 e a letra 11 px. A barra de saldo continua na linha 2, sem mudança.

`PrimeiraLinha` recebe `comMarca: boolean`; o `col-end-3` (e o `pr-4`) do externo só valem quando `!comMarca`.

- [ ] **Step 1: testes que falham**:
  - motorista D com saldo: `within(linhaDe('MORAES')).getByRole('img', { name: /CNH D/ })` existe e a barra (`[data-cota-de-saldo]`) também; a marca está dentro de `[data-canto]`, e o `[data-icone-da-ficha]` vem antes dela no mesmo canto.
  - Pronto motorista E sem `saldos`: a marca existe, sem barra.
  - não motorista com saldo; motorista só A; motorista com `cnh: []`: `querySelector('[data-marca-de-motorista]')` nulo.
  - sem `aoAbrirFicha`: a marca aparece, sem `[data-icone-da-ficha]`.
  - `cheia` (passar `cheia` em `tabela`, ou um auxiliar novo): a marca não tem `max-md:hidden` nem ancestral com ele.
  - externo motorista C: `[data-nome-do-militar]` não tem `col-end-3`; externo não motorista continua com `col-end-3`.
- [ ] **Step 2:** `pnpm --filter web test grade-nome-e-faixa` → FAIL.
- [ ] **Step 3:** implementar.
- [ ] **Step 4:** `pnpm --filter web test grade` → PASS (todas as suítes da Grade, inclusive `grade-acabamento` e `guarda-de-estilo`).
- [ ] **Step 5:** commit `6.162: a marca de motorista na placa da Grade`.

### Task 3: conferência

- [ ] `pnpm test && pnpm typecheck && pnpm build:vercel` verdes.
- [ ] Rodar o site local com dados fictícios (motoristas B, D, A+C, E do Pronto, só A, sem CNH, não motorista) e fotografar a Grade no computador, no tablet (768 px) e no celular em tela cheia (390 px), lado a lado com o mockup.
- [ ] Resumo à PLANEJAMENTO: branch `fase6-162-marca-motorista`, o que foi feito e a lista de desvios do mockup (o do externo, do Review Focus 1, já entra nela).
