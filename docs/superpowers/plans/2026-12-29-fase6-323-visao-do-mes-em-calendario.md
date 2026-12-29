# 6.323: a Visão do mês do voluntariado em calendário

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** a Visão do mês da 6.319 troca a tabela por um calendário no molde do calendário do militar. Cada bloco tem a cor da concentração de livres, e o 0 fica em alerta. Com horários sobrepostos, a barra do dia é cortada em todo começo e fim de horário.

**Architecture:**
- **O motor:** `faixasDaVisao` passa a cortar o dia em todos os começos e fins dos blocos das seções. É a partição, e não mais a união de faixas que se sobrepõem.
- **A API:** não muda. Ela já conta livre quem cobre a faixa inteira, e a lista de uma célula aceita qualquer faixa.
- **O site:**
  - `VisaoDoMes.tsx` desenha a grade do mês em sete colunas, com a barra de cada dia e os blocos em largura pela duração;
  - uma função pura dá os três tons do mês e as faixas da legenda;
  - a lista ao lado (`LivresDaFaixa`), a chave "Só voluntários PJES" e o resto da tela não mudam.

**Tech Stack:** TypeScript (motor), React no site.

**Spec:** item 274 do pool da VALIDAÇÃO, decidido pelo usuário em 29/12. O usuário dispensou o mockup e confere as cores na validação.

## O que o usuário decidiu (29/12, item 274)

1. **A Visão do mês vira um calendário** nos moldes do calendário do militar.
2. **Cada bloco mostra a cor da concentração**, mais escuro para mais livres, e o número dentro quando cabe. O número sempre está na dica e no toque. O 0 fica no tom de alerta.
3. **Com horários sobrepostos, a barra do dia é uma só**, cortada em todo início e fim de horário (0h–7h, 7h–8h, 8h–19h…). Isso acontece na visão por uma unidade com várias seções, como o 2º GB.
   - Conta quem está livre no pedaço inteiro: quem marcou de 0h às 8h conta em 0h–7h e em 7h–8h.
   - Pela 1ª SB nada muda.
4. **A cor compara com o próprio mês:** três tons repartidos entre 1 e o maior número do mês na visão. A legenda mostra as faixas, por exemplo 1–2, 3–5, 6–9. Nada a configurar.
5. **Sem mockup:** a entrega vai direto à PLANEJAMENTO. O plano manda ativar a skill de design de telas, e as cores se conferem na validação.

Propostas da VALIDAÇÃO, aprovadas:

- O calendário substitui a tabela: a Visão do mês fica só com ele.
- **O molde:**
  - a grade do mês em sete colunas (domingo a sábado);
  - cada dia é um cartão com o número do dia e a barra;
  - a régua das horas e a largura de cada bloco pela duração, como no calendário do militar.
- **As cores:**
  - tons de uma cor só, do claro ao escuro;
  - o 0 num tom de alerta que não se confunde com eles, sempre com o "0" escrito;
  - a legenda embaixo traz as três faixas do mês e o 0;
  - o fim de semana e o feriado ficam com o fundo levemente cinza, como hoje.
- **Tocar no bloco** abre ao lado a lista dos livres daquele horário ("Livres em DD/MM, 8h às 20h"), como hoje, e o bloco escolhido leva o contorno. No pedaço cortado, a lista é a de quem está livre no pedaço inteiro.
- **A chave "Só voluntários PJES"** continua e refaz as cores, os números e as faixas da legenda.
- **O leitor de tela** lê, em cada bloco, o dia, o horário e o número ("09/12, 8h às 20h: 6 livres").
- **No celular**, os dias ficam um embaixo do outro, cada um com a sua barra, como o calendário do militar no celular. Tocar abre a lista no lugar da visão, como hoje.
- **O resto da 6.319 fica como está:**
  - quem conta: livre no horário inteiro, sem escala nem rascunho e sem afastamento;
  - os trazidos de outra unidade, só nos dias de vínculo;
  - o botão no Voluntariado;
  - só leitura.

Decisões pequenas da PLANEJAMENTO (o executor não muda; o usuário pode corrigir):

- **E1. A conta dos três tons**, com `max` o maior número de livres do mês na visão (com a chave, o maior de `livresPjes`):
  - o tom 1 vai de 1 a ⌊max/3⌋;
  - o tom 2 vai de ⌊max/3⌋+1 a ⌊2·max/3⌋;
  - o tom 3 vai de ⌊2·max/3⌋+1 a max.
  - O maior número sempre fica no tom mais escuro. A legenda só mostra as faixas que têm número: com `max` 9, "1–3", "4–6" e "7–9"; com `max` 2, "1" e "2"; com `max` 0, só o 0.
  - O exemplo do item ("1–2, 3–5, 6–9") era ilustrativo. A conta acima o substitui, com terços iguais.
- **E2. A régua segue o molde do calendário do militar.** No celular, ela fica parada no topo, com os horários dos cortes. No computador, o horário de cada bloco vai na dica e no nome acessível, como lá.
- **E3. O número dentro do bloco** aparece quando ele tem largura para dois algarismos, por consulta de contêiner, como o "hoje" do calendário do militar. Senão, o número fica só na dica e no nome.

## Global Constraints

- **A API e o banco não mudam.** O único arquivo de regra que muda é `faixasDaVisao`, no motor. Sem migração.
- **Os textos de hoje ficam:** "Visão do mês", "Só voluntários PJES", "Livres em DD/MM, 8h às 20h", "Ninguém livre neste horário." e "Toque num número para ver quem está livre.". O último passa a "Toque num horário para ver quem está livre.", porque nem todo bloco mostra o número.
- **Contraste.** O número sobre cada tom tem contraste de no mínimo 4,5:1 nos temas claro e escuro. A cor é uma só, que não é o vinho das marcações do calendário do militar nem o tom de alerta. Ela é escolhida com a skill de design, entre os tokens do site.
- **Testes do site** em arquivos `.test.tsx`: o vitest do site só inclui esses.

## Review Focus

1. **A visão pelo 2º GB, com os horários 0h–8h e 7h–19h:** a barra do dia mostra 0h–7h, 7h–8h, 8h–19h e assim por diante. Quem marcou de 0h às 8h conta nos dois primeiros pedaços. (Tarefas 1 e 2)
2. **A chave PJES muda o `max`:** as faixas da legenda e os tons se refazem, e o 0 que aparece ganha o alerta. (Tarefa 2)
3. **Mês com 0 em todos os blocos:** a legenda só mostra o 0, e não há divisão por zero. (Tarefa 2)
4. **Bloco estreito** (1 h de um dia de 24 h): sem o número dentro, mas com a dica, o nome e o toque que abre a lista. (Tarefa 2)
5. **Pela 1ª SB, os blocos e os números são os mesmos da 6.319.** (Tarefa 1)

---

### Task 1: O motor corta o dia em todo começo e fim de horário

**Files:**
- Modify: `pacotes/dominio/src/disponibilidade.ts` (`faixasDaVisao`)
- Modify: `pacotes/dominio/test/disponibilidade.test.ts` (o `describe('faixasDaVisao (6.319)')`)
- Modify: `apps/api/test/voluntariado-visao-do-mes.test.ts` (o teste "as faixas são a união dos blocos das seções da lista")

**Interfaces:**
- **`faixasDaVisao(blocosPorSecao: Faixa[][]): Faixa[]`** devolve `blocosDoDia` dos cortes: os inícios e os fins de todos os blocos, mais 0 e 1440, sem repetir e em ordem. Sem nenhuma seção, a lista é vazia.
- **A decisão A1 da 6.319 sai sozinha:** o bloco do dia inteiro não acrescenta cortes.

- [ ] **Step 1: Trocar os testes** (a 6.319 é substituída):
  ```ts
  const A = [{ inicio: 0, fim: 480 }, { inicio: 480, fim: 1200 }, { inicio: 1200, fim: 1440 }];
  const B = [{ inicio: 0, fim: 420 }, { inicio: 420, fim: 1140 }, { inicio: 1140, fim: 1440 }];
  expect(faixasDaVisao([A, A])).toEqual(A);
  expect(faixasDaVisao([A, B])).toEqual([
    { inicio: 0, fim: 420 }, { inicio: 420, fim: 480 }, { inicio: 480, fim: 1140 }, { inicio: 1140, fim: 1200 }, { inicio: 1200, fim: 1440 },
  ]);
  expect(faixasDaVisao([A, [{ inicio: 0, fim: 1440 }]])).toEqual(A);
  expect(faixasDaVisao([[{ inicio: 0, fim: 1440 }]])).toEqual([{ inicio: 0, fim: 1440 }]);
  expect(faixasDaVisao([])).toEqual([]);
  ```
  - **No teste da API**, a visão lida do 2º GB traz 0h–7h, 7h–8h, 8h–19h, 19h–20h e 20h–24h. A lida da 1ª SB traz os três blocos de sempre.
  - **Um teste novo na API:** `quem marcou de 0h às 8h conta nos dois pedaços cortados`. Lida do 2º GB, a contagem é 1 nas células de 0h–7h e de 7h–8h do dia. A lista dos livres de 7h–8h o traz.
- [ ] **Step 2:** `pnpm --filter dominio test -- disponibilidade` e `pnpm --filter api test -- voluntariado-visao-do-mes` → FAIL.
- [ ] **Step 3: Implementar** com `cortesDoDia`, ou com os cortes direto dos blocos, mais `blocosDoDia`.
- [ ] **Step 4:** os mesmos comandos → PASS. Rode também `pnpm --filter api test -- voluntariado`.
- [ ] **Step 5: Commit:** `6.323: a visão do mês corta o dia em todo começo e fim de horário das seções`.

### Task 2: O calendário da visão

**Files:**
- Create: `apps/web/src/lib/tons-da-visao.ts`
- Modify: `apps/web/src/componentes/voluntariado/VisaoDoMes.tsx` (a tabela dá lugar ao calendário)
- Modify: `apps/web/src/routes/_app/voluntariado_.visao-do-mes.tsx` (só o que o calendário pedir: o texto do aviso e a legenda)
- Test: `apps/web/src/__testes__/tons-da-visao.test.tsx`; `apps/web/src/__testes__/voluntariado-visao-do-mes.test.tsx` (os testes da tabela passam a ser do calendário)

**Interfaces:**
- **Produces (lib):**
  - `tomDe(n: number, max: number): 0 | 1 | 2 | 3`, que dá 0 quando `n` é 0;
  - `faixasDosTons(max: number): { tom: 1 | 2 | 3; texto: string }[]`, só as faixas com número, com o texto "1–3" (travessão) ou "2" quando a faixa tem um número só (E1).
- **O calendário (`VisaoDoMes.tsx`):**
  - **No computador:** a grade em sete colunas (`grid-cols-7`), com os nomes curtos dos dias da semana e os brancos antes do dia 1, como em `CalendarioDoVoluntariado.tsx` (linhas 302–304). Cada dia é um cartão com o número e a barra (`flex h-7 rounded border`). Cada bloco é um `button` com `style={{ flex: fim - inicio }}`, a cor do tom e o número dentro, quando cabe (E3).
  - **No celular:** os dias ficam empilhados (`grid-cols-[3.5rem_1fr]`), com a régua dos cortes parada no topo, como no calendário do militar (linhas 285–300).
  - **O bloco:**
    - o `aria-label` e o `title` são "09/12, 8h às 20h: 6 livres", com "1 livre" no singular;
    - `data-tom` traz o tom e `data-zero` marca o 0;
    - o escolhido tem `aria-pressed` e o contorno;
    - tocar chama o mesmo `aoEscolher` de hoje.
  - **A legenda**, embaixo, traz as faixas de `faixasDosTons(max)` com a amostra de cada tom, e o "0" com a amostra do alerta.
  - **O fim de semana e o feriado** têm o fundo levemente cinza de hoje.

- [ ] **Step 1: Ativar a skill `frontend-design:frontend-design`.** O molde é o `CalendarioDoVoluntariado.tsx`. Escolha a cor dos tons pelos tokens do site, com o contraste dos Global Constraints nos dois temas.
- [ ] **Step 2: Escrever os testes que falham.**
  - **Em `tons-da-visao.test.tsx`:**
    - `tomDe(0, 9)` → 0, `tomDe(3, 9)` → 1, `tomDe(4, 9)` → 2, `tomDe(7, 9)` → 3 e `tomDe(9, 9)` → 3;
    - `faixasDosTons(9)` → `[{tom:1,texto:'1–3'},{tom:2,texto:'4–6'},{tom:3,texto:'7–9'}]`;
    - `faixasDosTons(2)` → `[{tom:2,texto:'1'},{tom:3,texto:'2'}]`;
    - `faixasDosTons(1)` → `[{tom:3,texto:'1'}]`;
    - `faixasDosTons(0)` → `[]`.
  - **Em `voluntariado-visao-do-mes.test.tsx`** (a tabela sai, o resto dos testes da 6.319 fica):
    - `o calendário: sete colunas, os dias no lugar da semana e a barra de cada dia com um bloco por faixa`;
    - `o bloco tem o nome com o dia, o horário e o número, e a largura pela duração`, conferindo `style.flex`;
    - `o tom segue o número, o 0 fica no alerta e a legenda mostra as faixas do mês e o 0`;
    - `a chave "Só voluntários PJES" refaz os tons e a legenda`;
    - `tocar num bloco abre a lista dos livres do horário dele`, que ainda pede `data`, `inicio` e `fim`;
    - `o bloco estreito não mostra o número, mas tem o nome e abre a lista`;
    - `no celular, os dias empilhados com a régua dos cortes`;
    - `sem ninguém livre no mês, a legenda só tem o 0`.
- [ ] **Step 3:** `pnpm --filter web test -- tons-da-visao voluntariado-visao-do-mes` → FAIL.
- [ ] **Step 4: Implementar.**
- [ ] **Step 5:**
  - `pnpm --filter web test -- tons-da-visao voluntariado-visao-do-mes`;
  - os vizinhos: `pnpm --filter web test -- voluntariado`.
  - Esperado: PASS.
- [ ] **Step 6: Commit:** `6.323: a Visão do mês vira um calendário com os tons da concentração de livres`.

### Task 3: Verificação final

- [ ] `pnpm test && pnpm typecheck`. Se a suíte inteira travar, rode os arquivos tocados e os vizinhos e diga o que rodou.
- [ ] `pnpm build:vercel` → exit 0.
- [ ] Fotografe a visão no tema claro e no escuro, pela 1ª SB e pelo 2º GB, com o site local na pasta da sessão e dados fictícios. Mande as fotos com o resumo: o usuário confere as cores na validação.
- [ ] Revisão do branch (Opus), com estes focos:
  - a Review Focus;
  - o contraste dos tons;
  - nada da API mudou além do teste.
