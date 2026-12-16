# 6.231: Grade, modo Permutas, duas permutas no mesmo dia (Implementation Plan)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** No modo Permutas da Grade:
- quando um dia tem duas ou mais permutas diferentes, cada quadradinho passa a abrir a permuta dele;
- os quadradinhos param de ficar colados quando há permuta.

**Architecture:** Hoje cada dia de um militar é um botão só, e os quadradinhos A e B são só desenho dentro dele. O `aoEscolher` abre a primeira permuta que encontra.

Com a mudança, no modo Permutas e com duas ou mais permutas diferentes no dia, o dia vira um grupo com um botão por quadradinho. É o mesmo padrão `porQuadradinho` do Remover do lote (6.187) e da `CelulaDeEscolha` (6.85.1). Com uma permuta só no dia, ou com os dois quadradinhos na mesma permuta, nada muda.

Nos dias com dois ou mais quadradinhos e alguma permuta, abre-se um vão entre eles, sem mudar a largura da coluna.

**Tech Stack:** React, Vitest.

**Spec:** a decisão do usuário de 16/12, enviada pela DEPURAÇÃO (alternativa A nos dois pontos), com a causa lida no código:
- `apps/web/src/componentes/grade/TabelaDaGrade.tsx:317-319`, o `aoEscolher`;
- `CelulaDaGrade.tsx`, com o `porQuadradinho` e a `CelulaDeEscolha`;
- `MarcaDePermuta.tsx`, o círculo de 11 px a −5 px no canto;
- `apps/web/src/routes/_app/grade.tsx:145` e `:399`, o mapa de permutas e o `aoAbrir`.

## Global Constraints

- **Só o site.** Sem migração, sem mudar regra e sem mudar a API.
- **O nome acessível de cada quadradinho-botão** é "<serviço> do dia <d>: permuta nº <N>". Pelo teclado, o Tab alcança o segundo.
- **O espaço:**
  - nos dias com dois ou mais quadradinhos e alguma permuta, o vão entre eles fica em cerca de 6 px (20 + 20 + 6 = 46, que cabe nos 48 px da coluna);
  - se a marca de permuta ainda encostar no vizinho, ela entra cerca de 2 px;
  - a largura da coluna do dia não muda;
  - os números exatos se acertam na tela.
- **O que não muda:** fora do modo Permutas e no Remover do lote, nada muda.

## Review Focus

1. **Duas permutas no dia:** clicar no A abre uma, e clicar no B abre a outra. O contorno vinho do par aberto fica só no quadradinho certo.
2. **Uma permuta só no dia,** ou os dois quadradinhos na mesma permuta: o dia continua sendo um botão e abre como hoje.
3. **Fora do modo Permutas:** o dia continua sendo um botão, e o lote continua igual.
4. **No celular (390 px):** os dois botões têm área de toque suficiente. Se 20 px não bastar, a área de toque cresce sem crescer o desenho.

### Task 1: um botão por quadradinho com duas permutas, e o vão

**Files:**
- Modify: `apps/web/src/componentes/grade/TabelaDaGrade.tsx` (o `aoEscolher` passa a receber a alocação clicada), `CelulaDaGrade.tsx` (o grupo, no modo Permutas, quando houver duas ou mais permutas diferentes) e `MarcaDePermuta.tsx` (o recuo).
- Test: os testes da Grade no modo Permutas. Procure `permuta` em `__testes__/grade*`. Cubra os 4 pontos do Review Focus.

- [ ] **Step 1:** Escreva os testes. Esperado: FAIL no 1.
- [ ] **Step 2:** Implemente com a skill frontend-design, reaproveitando o `porQuadradinho`.
- [ ] **Step 3:** Rode os testes da Grade (`grade*`), as guardas, o tsc e o `pnpm build:vercel`. Esperado: PASS.
- [ ] **Step 4:** Commit: `6.231: na Grade, duas permutas no mesmo dia abrem cada uma pelo seu quadradinho, e os quadradinhos ganham o vão`.

## Roteiro para a VALIDAÇÃO

1. Na Grade, modo Permutas, num dia em que o militar tem a permuta 48 no A e outra no B:
   - clicar no A abre a 48;
   - clicar no B abre a outra;
   - o contorno vinho fica só no quadradinho clicado.
2. Os dois quadradinhos ficam separados, e a marca da permuta não cobre o vizinho.
3. Num dia com uma permuta só, abre como antes.
