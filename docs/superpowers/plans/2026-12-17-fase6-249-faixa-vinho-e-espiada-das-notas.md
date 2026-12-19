# 6.249 — A marca da nota vira só a faixa vinho, com a espiada na Grade (item 223, versão 2)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task, com frontend-design:frontend-design (é tela). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** trocar a etiqueta com o número da 6.248 só pela faixa vinho na borda, pôr a espiada das notas na Grade do computador e mostrar a primeira nota à vista nas listas de escolha.

**Architecture:** só o site.
- A rota das marcas (`POST /api/notas/marcas`, só das Escalas desde a 6.248) não muda.
- Os textos da espiada vêm do `GET /api/militares/:id/notas` que já existe, pedido só ao abrir a espiada. A tela filtra as abertas de `modulo = 'escalas'`.
- O quadro "Notas" da 6.248 fica como está.
- Sem migração.

**Tech Stack:** React, TanStack Query, Vitest.

**Spec e gabarito:** o mockup novo da DESIGN, item 223, em `docs/telas/refatoracao/notas/index.html`, `notas.css` e `notas.js`, commit `946f0b0` da branch `docs-manual-visualizacao` (leia com `git show 946f0b0:…`). Ele substitui o `cd5dd7f` na parte da marca. **Fidelidade máxima:** os números, as cores e os textos vêm de lá, e os desvios vão listados no resumo.

## O que o usuário decidiu (17/12)

1. **A marca é só a faixa.**
   - Ela tem 5 px, na borda esquerda da placa do militar na Grade e do item nas listas de escolha (`EscolherMilitar`, `TrocarServico`, `ItemEmChoque`).
   - A cor é o vinho chapado (`var(--vinho)`), sem degradê.
   - A faixa vai de ponta a ponta da linha, com 3 px de folga em cima e embaixo e cantos de 3 px à direita.
   - Não ocupa o lugar do nome e não some em largura nenhuma, inclusive no celular em tela cheia (112 px).
   - A etiqueta com o número sai, e a bolinha também.
2. **A espiada, no computador, na Grade.**
   - Abre 500 ms depois de o mouse parar na placa de quem tem a faixa e fecha 250 ms depois de o mouse sair.
   - É um cartão de 300 px ao lado da coluna do militar, com o bico apontando para a linha.
   - O cabeçalho tem um traço vinho, "N notas das Escalas", e o posto e o nome à direita.
   - Mostra até três notas abertas das Escalas, cada uma com o texto e, embaixo, em cinza, "autor, data · prazo". O prazo vencido aparece como "prazo venceu em dd/mm", no tom de pendência. Com mais de três, uma linha "e mais N".
   - O pé diz "Clique no nome para abrir a ficha, com as notas no alto.". O clique continua abrindo a ficha.
   - **Tráfego:** a Grade segue só com a contagem e a primeira nota. Os textos vêm numa consulta só daquele militar, ao abrir a espiada.
3. **As listas de escolha.** A primeira nota fica à vista, numa linha embaixo da linha de informação do item, com:
   - o ícone de nota;
   - o texto cortado com reticências;
   - "prazo venceu em dd/mm" no tom de pendência, quando for o caso;
   - "+N", quando houver mais notas.
4. **O celular, na Grade.** Não há espiada. Tocar no nome abre a ficha com as notas no alto, como hoje.
5. **O leitor de tela.** O nome acessível da placa continua com ", nota aberta: " e o texto da primeira nota (`dicaDaNota`).
6. **Fica como está:**
   - só a nota aberta das Escalas dá a faixa e entra na espiada;
   - o quadro "Notas", com duas linhas por nota.

**Provisórios até o usuário rever:**
- a espera de 500 ms;
- a saída da folhinha do prazo;
- a lista do lembrete fechada;
- a nota à vista nas listas.

## Global Constraints

- Sem migração, sem mudança de API, sem RN nova.
- Acerte a linha de 17/12 do item 223 em `docs/decisoes.md` para a versão 2. A DESIGN diz que a dela já está atualizada na branch dela: deixe uma linha só.
- A cor `var(--vinho)` e as medidas vêm do `notas.css` do commit `946f0b0`. Se a guarda de estilo recusar algum valor, ponha a exceção para estes arquivos, como a 6.248 fez.
- A espiada não pede nada sem o mouse parar 500 ms. Tirar o mouse antes cancela o pedido, e a mesma espiada aberta de novo usa o cache do TanStack Query.
- Não toque nos arquivos do módulo e do Laboratório (`lib/modulos.ts`, `laboratorio/*`, `api/cliente.ts`, `rotas-do-sistema.ts`, `TelaInicial.tsx`, `cartas-da-inicial.ts`).

## Review Focus

- **Passar o mouse rápido por várias linhas** não abre nenhuma espiada nem faz pedido.
- **Militar só com nota do Pecúlio:** sem faixa e sem espiada.
- **Celular em tela cheia (112 px):** a faixa continua visível e o nome não perde espaço.
- **A espiada perto do fim da tela:** o cartão não sai da tela (vira para cima ou para o lado, como a prancha mostrar).
- **Teclado:** o foco na placa não abre espiada, porque a ficha já mostra as notas. O nome acessível continua o de hoje.

---

### Task 1: A faixa no lugar da etiqueta

**Files:**
- Modify: `apps/web/src/componentes/militares/MarcaDeNota.tsx`, `grade/TabelaDaGrade.tsx`, `escala-do-mes/EscolherMilitar.tsx`, `grade/TrocarServico.tsx`, `escala-do-mes/ItemEmChoque.tsx` e `componentes/Placa.tsx`
- Test: `apps/web/src/__testes__/marca-de-nota.test.tsx`

- [ ] **Step 1: os testes que falham.**
  - Não há mais etiqueta nem número, e a linha tem `data-faixa-de-nota`.
  - A faixa tem a classe do vinho e as medidas da prancha.
  - No celular em tela cheia a faixa está presente.
  - Nas listas, a linha da primeira nota aparece embaixo da informação, com o texto, o "prazo venceu em dd/mm" e o "+N", e o clique da linha continua escalando.
- [ ] **Step 2:** rodar e ver falhar.
- [ ] **Step 3:** implementar pela prancha.
- [ ] **Step 4:** rodar e ver passar. Acerte os testes da 6.248 que falavam da etiqueta e conte as trocas no resumo.
- [ ] **Step 5:** commit `6.249: a marca da nota é só a faixa vinho; a primeira nota à vista nas listas`.

### Task 2: A espiada na Grade

**Files:**
- Create: `apps/web/src/componentes/grade/EspiadaDasNotas.tsx`
- Modify: `grade/TabelaDaGrade.tsx`
- Test: `apps/web/src/__testes__/espiada-das-notas.test.tsx`

- [ ] **Step 1: os testes que falham** (com timers falsos).
  - Abre aos 500 ms e não antes. Fecha 250 ms depois de o mouse sair.
  - Sair antes dos 500 ms não faz o pedido de `/notas`.
  - Mostra só as abertas das Escalas, até três, com "e mais N".
  - O vencido aparece em tom de pendência.
  - O pé tem o texto exato.
  - No celular (sem `hover: hover`) não abre.
  - O clique no nome abre a ficha.
- [ ] **Step 2:** rodar e ver falhar.
- [ ] **Step 3:** implementar pela prancha.
- [ ] **Step 4:** rodar e ver passar. Depois `pnpm test && pnpm typecheck && pnpm build:vercel` → verde.
- [ ] **Step 5:** acerte a linha em `docs/decisoes.md` e faça o commit `6.249: a espiada das notas na Grade do computador`.
