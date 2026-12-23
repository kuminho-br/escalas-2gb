# 6.298 — Três acertos do pool (itens 259, 261 e 262) — plano

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task (com frontend-design:frontend-design nas telas). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** três decisões do usuário de 22/12, enviadas pela VALIDAÇÃO.
1. **Item 259 (da 6.295):** a folha impressa da Minha ficha mostra o voluntariado PJES como a tela.
2. **Item 261 (da 6.258):** sai a linha "N dias sem meta ficaram de fora" da Escala do mês.
3. **Item 262 (da 6.261):** o "Adicionar serviço neste dia" da Grade fecha depois de escalar.

**Architecture:** só o site. Não há migração nem mudança na API.

**Tech Stack:** React e Vitest com Testing Library.

**Spec:** o Pool da validação, itens 259, 261 e 262, com as decisões do usuário de 22/12 e as propostas da VALIDAÇÃO.

## Global Constraints

- **Não tocar** em `apps/api/`, `pacotes/` nem em `apps/web/src/routes/_app/cotas.tsx` e `apps/web/src/componentes/cotas/`. Esses arquivos são da 6.296 e da 6.297, em andamento.
- **Item 259, a folha:**
  - na linha "Voluntário PJES", o valor é "Sim" ou "Não";
  - quando há processo, embaixo vem o número dele;
  - para quem saiu (`!voluntarioPjes && voluntarioPjesSaiuEm`), vem também "Saiu em dd/mm/aaaa", e o processo e a data vão em cinza;
  - quem nunca foi voluntário (sem processo e sem data) sai só com "Não";
  - a regra de quando mostrar é a mesma do `DadoDaFicha.tsx` (linhas ~67 a 71). Ela vira uma função só, usada pelas duas telas.
- **Item 261:** a linha sai de `routes/_app/escala-do-mes.tsx` (~236). Os dias continuam sumindo como hoje. A Visualização e o PDF continuam sem esconder nenhum dia.
- **Item 262:**
  - com `ok: true`, o bloco do Adicionar serviço fecha (`setAdicionando(false)` no `PainelDoDia.tsx`) e aparece a confirmação `avisar({ texto: '1 serviço lançado.' })` ou `'N serviços lançados.'`, contando os itens enviados;
  - o aviso de antiguidade do adjunto (6.163), quando houver, continua, depois da confirmação;
  - com `ok: false` (choque ou outro erro), o bloco fica aberto, com a frase e as escolhas guardadas, como hoje;
  - para lançar outro, abre-se de novo pelo botão.

## Review Focus

1. **Quem voltou a ser voluntário.** Com `voluntarioPjes` verdadeiro e um processo novo, a folha mostra "Sim" e o processo, sem "Saiu em".
2. **Quem saiu antes de a data ser gravada** (com processo, sem `voluntarioPjesSaiuEm`). A folha mostra "Não" e o processo, como a tela.
3. **O cinza na impressão.** O cinza tem de aparecer no papel, sem depender do tema escuro. Use a mesma cor dos outros textos de apoio da folha.
4. **O Adicionar com o militar afastado** (a confirmação "mesmo afastado"). Ele também fecha ao dar certo.
5. **Escalar com a cota acabando** (409 com `falhas`). O bloco fica aberto e as falhas aparecem como hoje.

---

### Task 1: a folha da Minha ficha (item 259)

**Files:**
- Modify: `apps/web/src/componentes/minha-ficha/FolhaDaFicha.tsx` (~84) e `apps/web/src/componentes/minha-ficha/DadoDaFicha.tsx` (~67)
- Create: `apps/web/src/lib/voluntario-pjes.ts`, com `voluntarioPjesNaFicha(f): { valor: 'Sim' | 'Não'; processo: string | null; saiuEm: string | null; apagado: boolean }`
- Test: `apps/web/src/__testes__/voluntario-pjes.test.ts` e o teste da folha que já existe

- [ ] **Step 1:** os testes da função, com os quatro casos:
  - voluntário com processo → `{ 'Sim', processo, null, false }`;
  - saiu com data → `{ 'Não', processo, data, true }`;
  - saiu sem data → `{ 'Não', processo, null, true }`;
  - nunca foi → `{ 'Não', null, null, false }`.
  - O teste da folha confere "Saiu em 05/12/2026" no caso de quem saiu.
- [ ] **Step 2:** ver falhar. **Step 3:** implementar e usar a função nas duas telas. **Step 4:** testes verdes. **Step 5:** commit.

### Task 2: sai a linha dos dias de fora (item 261)

**Files:** `apps/web/src/routes/_app/escala-do-mes.tsx`, com o teste da Escala do mês que procura a frase (procure "ficaram de fora" em `__testes__`).

- [ ] **Step 1:** mudar o teste: com dias fora da cota, a frase não aparece e os dias continuam fora.
- [ ] **Step 2:** ver falhar. **Step 3:** tirar a linha. A variável `foraDaCota` fica se ainda for usada para esconder os dias. **Step 4:** testes verdes. **Step 5:** commit.

### Task 3: o Adicionar serviço fecha ao escalar (item 262)

**Files:** `apps/web/src/componentes/grade/PainelDoDia.tsx` (`escalarVarias`, ~45, e o `adicionando`, ~31), com o teste do painel do dia da Grade.

- [ ] **Step 1:** os testes:
  - lançar 2 serviços com sucesso fecha o bloco (o botão volta a `aria-expanded="false"`) e mostra "2 serviços lançados.";
  - com 409 de choque, o bloco fica aberto, com a frase e as escolhas.
- [ ] **Step 2:** ver falhar. **Step 3:** implementar. **Step 4:** testes verdes.
- [ ] **Step 5:**
  - a linha deste plano em `docs/superpowers/plans/LEIAME.md` (já existe): "em execução" vira "em produção (#)";
  - `pnpm test && pnpm typecheck && pnpm build:vercel` verdes;
  - commit.
