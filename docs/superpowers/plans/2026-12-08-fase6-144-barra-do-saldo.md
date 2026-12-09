# 6.144: a barra do saldo do Adm em lâminas inclinadas — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Ativar a skill de design front-end (frontend-design) antes da Task 1: o mockup é quase gabarito.

**Goal:** A barra de cota de saldo do Adm passa a ser feita de segmentos, um por saldo, em lâminas inclinadas. É o item 30 do pool da VALIDAÇÃO; o mockup da DESIGN foi aprovado em 05/12, e o usuário escolheu a opção A em 08/12.

**Architecture:** só o site, sem API e sem migração. Muda um componente só, `CotaDeSaldo` (`apps/web/src/componentes/CotaDeSaldo.tsx`), que a Grade (`TabelaDaGrade.tsx`, na linha da matrícula da placa, desde a 6.112) e o "Escolher militar" (`EscolherMilitar.tsx`) já usam. A posição da barra não muda.

**Tech Stack:** React, Tailwind, Vitest + Testing Library.

**Spec:**
- **O mockup:** `docs/telas/refatoracao/barras/index.html`, com `barras.css` e `barras.js` ao lado. Está na branch `origin/docs-manual-barras` (commit `23e1b5a`), fora da main. Para ler: `git show 23e1b5a:docs/telas/refatoracao/barras/barras.css`.
  - Vale o estilo **B. Lâminas inclinadas** no tamanho **"Maior"**: as regras `.seg`, `.seg.B` e `.seg.sal`, e as de `.grande` para a barra pequena.
  - O script da página abre no estilo E. Isso não conta: a decisão do usuário está no fim da página.
- **A decisão de 05/12** (fim do mockup): lâminas inclinadas, 9 px de altura, segmentos de 7,5 px com 2 px de fresta, enchendo até a cota do mês. O que passa da cota entra em âmbar depois do último segmento, e a barra cresce para a direita, sem travar. A dica e o leitor de tela continuam com "2 de 6 saldos no mês".
- **A opção A, escolhida em 08/12:**
  - o segmento que acabou de entrar dá um clarão rápido, desligado para quem pede menos movimento;
  - com cota maior que 6, os segmentos afinam e a barra mantém o tamanho de seis.

## Global Constraints

- **Cores:** cheio em degradê vinho (`#C0392B` para `#8E1B1B`, de cima para baixo, como `.seg i.ch`), com o brilho fino em cima (34% da altura, branco a 38%).
  - O que passa da cota vai em âmbar, no mesmo desenho (`.seg i.ac`).
  - O vazio é só um contorno claro (`.seg i`: fundo `rgba(28,36,48,.11)` e contorno interno de 0,5 px `rgba(28,36,48,.16)`).
  - Usar os tokens do site quando houver (`vinho`, `pendencia`); quando não houver, os valores do mockup.
- **Forma:** cada segmento com `transform: skewX(-24deg)`; a barra com 2 px de folga nas pontas (`padding: 0 2px`), para a inclinação não ser cortada.
- **Medidas, com a cota de até 6:**
  - segmento de 7,5 px e fresta de 2 px;
  - a barra de seis segmentos mede 55 px, mais as folgas. A DESIGN escreveu 52 px, mas a soma dá 55, e vale a soma.
  - Com cota menor que 6 (ex.: 4), a barra fica com 4 segmentos de 7,5 px, mais curta.
- **Cota maior que 6:** a barra mantém os 55 px.
  - A largura do segmento é `(55 − (cota − 1) × fresta) / cota`.
  - A fresta é de 2 px até a cota 10 e de 1 px acima dela. Esta é uma decisão leve da PLANEJAMENTO: com 2 px, a cota 20 daria segmentos de menos de 1 px.
  - Os segmentos âmbar acima da cota têm a mesma largura dos outros.
- **Cota 0:** nenhum segmento vazio. Cada saldo do mês é um segmento âmbar de 7,5 px. Sem saldo, a barra não ocupa largura (ou fica vazia), mas continua com o rótulo "0 de 0 saldos no mês".
- **Texto (dica no `title` e `aria-label`, `role="img"`):**
  - dentro da cota: "2 de 6 saldos no mês";
  - acima dela: "8 de 6 saldos no mês (2 acima da cota)".
- **Clarão:** quando `feitos` aumenta com o componente já montado, o último segmento cheio pisca uma vez, como `@keyframes seg-entra` do mockup (0,5 s, ease-out).
  - Na primeira montagem não há clarão.
  - Com `prefers-reduced-motion` (`pedeMenosMovimento()` de `@/lib/transicao-login/regra`), não há animação.
- **O que não muda:**
  - `NumeroDaCota` ("2/6" no cartão da guarnição);
  - a barra escondida na tela cheia do celular (o `max-md:hidden` em `TabelaDaGrade.tsx`, que fica como está);
  - as barras do PJES e das Diárias (`BarraComparativa`).

## Review Focus

1. **Nome longo na placa da Grade:** a barra cresce de 28 px para cerca de 59 px, na coluna da direita da placa. A matrícula e o nome continuam cortando com reticências, e não vazam. Conferir a 1280 px e a 768 px com um nome de guerra longo e fictício.
2. **Muito acima da cota** (ex.: 14 de 6): a barra cresce para a direita, mas não pode empurrar a placa nem criar rolagem horizontal na coluna fixa. Com mais de 4 segmentos acima da cota, a barra mostra os 6 e mais 4 âmbar, e o resto fica só na dica. **Decisão leve da PLANEJAMENTO**, porque a coluna é fixa.
3. **O valor diminui** (o saldo foi tirado): sem clarão, e o segmento volta a ser só contorno.
4. **Trocar de mês ou de unidade** remonta a placa: não deve haver clarão em toda a Grade de uma vez.
5. **"Escolher militar":** a barra fica antes da matrícula, alinhada no meio da linha de texto `text-xs`.

---

### Task 1: a barra de segmentos

**Files:**
- Modify: `apps/web/src/componentes/CotaDeSaldo.tsx` (só `CotaDeSaldo`; `NumeroDaCota` fica)
- Modify: `apps/web/src/estilo.css` (o arquivo global de estilos), para `seg-entra` e o brilho do segmento
- Test: `apps/web/src/__testes__/cota-de-saldo.test.tsx`

**Interfaces:**
- `CotaDeSaldo({ feitos, total, className })` mantém a assinatura.
- Atributos para os testes:
  - a raiz com `data-cota-de-saldo` e `data-estado="dentro" | "acima"`, como hoje;
  - cada segmento com `data-segmento="cheio" | "vazio" | "acima"`;
  - o que acabou de entrar com `data-novo`.
- `data-enchimento` sai.

- [ ] **Step 1: Rewrite the tests**, trocando os de largura em porcentagem por:
  - `'2 de 6: seis segmentos, dois cheios e quatro vazios; rótulo "2 de 6 saldos no mês"'`;
  - `'8 de 6: oito segmentos, seis cheios e dois acima; rótulo "8 de 6 saldos no mês (2 acima da cota)"; data-estado acima'`;
  - `'14 de 6: dez segmentos à vista (6 cheios e 4 acima), e o rótulo diz 14 de 6 (8 acima da cota)'`;
  - `'cota 12: doze segmentos, e a largura somada com as frestas dá 55 px'`: ler o `style.width` dos segmentos e o `gap` da raiz;
  - `'cota 4: quatro segmentos de 7,5 px'`;
  - `'cota 0: 1 saldo dá um segmento acima; 0 dá nenhum, com o rótulo "0 de 0 saldos no mês"'`;
  - `'rerender de 2 para 3: o terceiro segmento ganha data-novo; de 3 para 2, nenhum; na montagem, nenhum'`;
  - `'com menos movimento pedido, o segmento novo não ganha data-novo'`: usar `vi.spyOn` em `pedeMenosMovimento`, como em `links-uteis.test.tsx`.

- [ ] **Step 2: Run** `pnpm --filter web test cota-de-saldo`. Expected: FAIL.

- [ ] **Step 3: Implement.**
  - Usar `useRef` com o `feitos` anterior para marcar o segmento novo.
  - Tirar o `data-novo` depois da animação (`onAnimationEnd`), para um re-render não repetir o clarão.
  - As medidas e as cores, como em Global Constraints.

- [ ] **Step 4: Run** `pnpm --filter web test cota-de-saldo grade escolher`. Expected: PASS.

- [ ] **Step 5: Conferir na tela** (site local com dados fictícios, como na memória da sessão): a Grade a 1280 px e a 768 px, uma linha do Adm com 2/6, 6/6 e 8/6, e o "Escolher militar". Comparar lado a lado com o mockup no estilo B, tamanho "Maior". Os desvios vão listados no resumo da entrega.

- [ ] **Step 6: Commit** `6.144: a barra do saldo em lâminas inclinadas (item 30)`.

### Task 2: verificação

- [ ] Run `pnpm test && pnpm typecheck && pnpm build:vercel`. Expected: tudo verde.
- [ ] Enviar a branch `fase6-144-barra-do-saldo` e o resumo à PLANEJAMENTO, com os desvios do mockup, se houver.
