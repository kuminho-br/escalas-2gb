# 6.297 — A tela Cotas refeita (item 265, com os 260, 263 e 264) — plano

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task, com frontend-design:frontend-design. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** a tela Cotas da prancha da DESIGN de 22/12:
- lista e detalhe lado a lado, com a régua de cada cota;
- o calendário fixo no detalhe, com o painel do dia, no lugar da janela flutuante;
- a barra "Salvar os dias";
- os dois "copiar" com nome próprio;
- a janela da cópia;
- "Sem cota neste dia";
- a quantidade 0.

**Architecture:**
- `routes/_app/cotas.tsx` fica só com o topo, a busca e o estado da página. A lista, a régua, o detalhe, o painel do dia, a barra e a janela da cópia viram componentes em `componentes/cotas/`.
- O rascunho dos dias sobe do `CalendarioDaCota` para o detalhe da cota, porque a barra e a troca de cota precisam dele.
- Os tasks 1 a 5 usam só a API de hoje. O task 6 usa a da **6.296** (DESENVOLVIMENTO) e só começa depois que ela estiver na `main`: a PLANEJAMENTO avisa, e então se faz `git merge origin/main` no branch.

**Tech Stack:** React, TanStack Router e Query, Tailwind, os componentes de `componentes/ui` e Vitest com Testing Library.

**Spec:** a prancha `docs/telas/refatoracao/cotas/` (`index.html`, `cotas.css`, `cotas.js`), no branch `docs-manual-visualizacao`, commit `c348677` (leia com `git show c348677:<caminho>`, sem checkout), e a linha de 22/12 em `docs/decisoes.md` desse branch.
- A prancha é **quase gabarito**: fidelidade máxima a ela, e cada desvio vai listado no resumo da entrega, com o motivo.
- Os pontos "provisórios" da prancha (#revisao) entram como estão desenhados. O usuário revisa depois.
- Onde a prancha diz "Planilhas" e a mensagem da DESIGN diz "só o ícone", vale o **só o ícone** no celular (é o que o `cotas.js` desenha).

## Emenda de 22/12: a prancha aprovada

O usuário aprovou a prancha em 22/12 e os provisórios ficam decididos. A referência passa a ser o commit **`ac184a4`**, no lugar do `c348677`. Vieram duas mudanças, que valem sobre o resto deste plano:
1. **A reserva do dia não é mais um número na célula.**
   - O número do dia fica sempre no meio, do mesmo tamanho.
   - Embaixo dele vai a marca na cor do serviço: um traço por militar, até 8. Acima de 8, um número pequeno (10 px, na cor do serviço) antes de quatro traços.
   - O dia sem cota fica riscado e listrado, sem texto.
   - A legenda embaixo do mês: "reserva do dia, um traço por militar", sem cota, fim de semana e feriado.
   - O número exato fica no painel do dia.
   - Referência: `marcaDaMeta()` e `calendario()` em `cotas.js`; `.ct-marca`, `.ct-dia` e `.ct-legenda` em `cotas.css`.
   - O rótulo acessível: "Dia 10, reserva de 2" ou "Dia 10, sem cota".
2. **"Reserva" no lugar de "meta" em toda a tela.**
   - No painel: "Reserva do dia" e "Máximo".
   - No calendário: "Reservas: 26 de 26".
   - Na lista e na régua: "reserva de 26 em 13 dias".
   - "As reservas já usam todo o disponível do mês."
   - "Sem reservas, a cota vale para qualquer dia do mês."
   - "0 do mês, sem sobra: a cota não aceita reservas".
   - "Aumentar a reserva do dia N" e "Diminuir a reserva do dia N".
   - Só o texto muda.

## Global Constraints

- **Não tocar** em `apps/api/`, `pacotes/` nem `apps/web/src/api/cotas.ts` antes do task 6. São da 6.296.
- **A cor vem do cadastro do serviço** (`cota.cor`). A tela não inventa cores para os serviços.
- **O endereço guarda o mês e a cota:** `?mes=aaaa-mm&cota=<servicoId>`.
  - A cota é o serviço, para que trocar de mês mantenha a mesma cota quando ela existe no outro mês.
  - Sem `cota`, no computador abre a primeira da lista; no celular, abre a lista.
- **Larguras:** abaixo de 760 px, a lista e a cota são duas telas.
  - A cota tem no alto `‹ Cotas de <mês por extenso>`, que volta à lista.
  - O painel do dia sobe de baixo, como folha (`Sheet` ou `Dialog` de baixo, o que o projeto já tiver).
- **Os textos, exatos** (quando a prancha diverge, vale a prancha):
  - "Copiar cotas de <mês anterior>" (no topo) e "Copiar dias de <mês anterior>" (no calendário);
  - "N mudanças nos dias de <serviço>" (1: "1 mudança nos dias de <serviço>"), "Descartar" e "Salvar os dias";
  - a pergunta ao trocar de cota ou de mês com mudanças: "Descartar as mudanças?", com "Descartar" e "Continuar editando";
  - a régua: "26 de 26 escalados", "150 do mês + 6 de novembro", "metas 26 em 13 dias" (com ", 2 sem cota" quando há), ou "só o total, qualquer dia", e o selo "só a sobra". O texto da régua é "<escalados> de <disponível> escalados";
  - "Sem cota neste dia".
- **Quem só consulta** (`soConsulta`) e **a unidade travada por cima** (a trava `'cotas'`):
  - tudo à vista, sem os botões de mudar e sem a barra;
  - o painel do dia só para ler;
  - Exportar continua para todos.
- As regras das cotas **não mudam**: a soma das metas cabe no disponível (6.259) e o máximo não fica menor que a meta.
- A confirmação é na página (`Dialog`), nunca `window.confirm`.

## Review Focus

1. **Trocar de cota com mudanças.** Com o rascunho sujo, escolher outra cota na lista, mudar de mês ou voltar à lista no celular pergunta "Descartar as mudanças?". "Continuar editando" mantém tudo. Fechar a aba não precisa perguntar.
2. **O endereço com uma cota que não existe no mês** (`cota=` de um serviço sem cota em janeiro). No computador abre a primeira da lista; no celular, a lista. Nada quebra.
3. **A linha só da sobra** (`id === null`, quantidade 0). Ela aparece na lista com o selo "só a sobra" e abre o detalhe só para ler: sem editar nem remover, como hoje.
4. **Salvar com erro da API.** Se a soma das metas passa do disponível, ou se o dia sem cota tem gente (task 6), a barra mostra o erro, o rascunho fica, e a tela não volta ao que estava salvo.
5. **Leitor de tela e teclado.**
   - A régua tem `role="img"` e um `aria-label` com o texto inteiro.
   - Cada dia do calendário é um botão com o rótulo "Dia 10, meta 2" ou "Dia 10, sem cota".
   - Na lista, a cota escolhida tem `aria-current`.

---

### Task 1: a régua da cota

**Files:**
- Create: `apps/web/src/componentes/cotas/ReguaDaCota.tsx`, `apps/web/src/lib/regua-da-cota.ts`
- Test: `apps/web/src/__testes__/regua-da-cota.test.ts(x)`

**Interfaces:**
- Produces:
  - `medidasDaRegua(c: Cota): { escalados: number; doMes: number; sobra: number; sobraDe: string | null; disponivel: number; somaDasMetas: number; diasComMeta: number; diasSemCota: number; soSobra: boolean }`;
  - `textosDaRegua(m): { escalados: string; origem: string; metas: string }`;
  - `<ReguaDaCota cota={c} />`.
  - `escalados` é `distribuidas + usadaPeloSeguinte`, a mesma conta de `restantesPorServico`.
  - Um dia sem cota tem `maximo === 0`. Ele conta em `diasSemCota`, nunca em `diasComMeta`. (Até a 6.296 nenhum dia é assim, mas o teste já cobre.)

- [ ] **Step 1:** os testes de `medidasDaRegua` e `textosDaRegua`:
  - 150 do mês, sobra de 6 de novembro, 26 escalados e metas de 26 em 13 dias → "26 de 156 escalados", "150 do mês + 6 de novembro" e "metas 26 em 13 dias";
  - com 2 dias sem cota → "metas 26 em 13 dias, 2 sem cota" (1 dia com meta: "em 1 dia");
  - sem dias → "só o total, qualquer dia";
  - quantidade 0 com sobra → `soSobra`;
  - quantidade 0 sem sobra → o texto "0 do mês, sem sobra: a cota não aceita metas".
- [ ] **Step 2:** ver falhar. **Step 3:** implementar as funções e o componente, como `.ct-regua` da prancha:
  - o comprimento é o disponível;
  - a sobra fica listrada no fim;
  - o cheio, na cor do serviço, são os escalados;
  - o fio tracejado embaixo são as metas.
- [ ] **Step 4:** testes verdes. **Step 5:** commit.

### Task 2: lista e detalhe lado a lado, e o endereço

**Files:**
- Create: `apps/web/src/componentes/cotas/ListaDasCotas.tsx`, `apps/web/src/componentes/cotas/DetalheDaCota.tsx`
- Modify: `apps/web/src/routes/_app/cotas.tsx` (a busca ganha `cota`, e a tabela e as colunas Distribuídas e Dias saem)
- Test: `apps/web/src/__testes__/cotas.test.tsx` (o que já existe muda junto)

**Interfaces:**
- Produces:
  - `<ListaDasCotas cotas escolhida={servicoId | null} aoEscolher={(servicoId) => void} />`, em que cada linha tem o quadrado da cor, o nome, a prioridade e a régua;
  - `<DetalheDaCota cota soConsulta travada unidadeId aoEditar aoRemover />`, com o título, as ações (Editar, Remover) e o calendário (task 3).
  - O detalhe no computador é a coluna da direita; abaixo de 760 px, é a segunda tela.

- [ ] **Step 1:** os testes:
  - escolher uma cota na lista muda o endereço para `cota=<servicoId>` e abre o detalhe dela;
  - abrir a página com `cota=` de um serviço que não está no mês abre a primeira;
  - a escolhida tem `aria-current="true"`.
- [ ] **Step 2:** ver falhar. **Step 3:** implementar, com a largura pelo contêiner (`@container` ou `ResizeObserver`, o que o projeto já usa nos painéis da 6.281) e não pela janela, como a prancha.
- [ ] **Step 4:** testes verdes. **Step 5:** commit.

### Task 3: o calendário fixo, o painel do dia e a barra "Salvar os dias"

**Files:**
- Modify: `apps/web/src/componentes/cotas/CalendarioDaCota.tsx` (sai o `Popover` e o rascunho vem de fora)
- Create: `apps/web/src/componentes/cotas/PainelDoDia.tsx`, `apps/web/src/componentes/cotas/BarraDosDias.tsx`, `apps/web/src/componentes/cotas/useRascunhoDosDias.ts`
- Test: `apps/web/src/__testes__/calendario-da-cota.test.tsx` (o que já existe muda junto)

**Interfaces:**
- Produces:
  - `useRascunhoDosDias(cota): { rascunho, mudancas: number, mudarMeta(data, n), mudarMaximo(data, texto), acertarMaximo(data), marcarSemCota(data, sim: boolean), copiarDias(dias: DiaDaCota[]), descartar(), salvar(): Promise<void>, salvando, erro }`. `mudancas` conta os dias diferentes do salvo.
  - `<PainelDoDia data dia falta soLeitura aoMudarMeta aoMudarMaximo aoSairDoMaximo aoMarcarSemCota />` traz a meta com o menos e o mais, o máximo e a caixa "Sem cota neste dia".
    - Com a caixa marcada, a meta e o máximo se desligam.
    - Até o task 6, a caixa existe mas fica escondida atrás de `semCotaLigado = false`, uma constante local que o task 6 tira.
  - `<BarraDosDias mudancas servico aoDescartar aoSalvar salvando erro />` fica presa ao pé do detalhe.
  - O detalhe pergunta "Descartar as mudanças?" antes de trocar de cota ou de mês com `mudancas > 0`. Para isso, o detalhe expõe `temMudancas` à página por um callback.

- [ ] **Step 1:** os testes:
  - mudar a meta de dois dias mostra "2 mudanças nos dias de <serviço>";
  - "Descartar" volta ao salvo;
  - "Salvar os dias" chama `trocarDiasDaCota` com a lista e some a barra;
  - com mudanças, escolher outra cota pergunta, e "Continuar editando" mantém;
  - o erro da API fica na barra, e o rascunho também.
- [ ] **Step 2:** ver falhar. **Step 3:** implementar. A lógica de meta e máximo do `CalendarioDaCota` de hoje passa para o hook, sem mudar a regra.
- [ ] **Step 4:** testes verdes. **Step 5:** commit.

### Task 4: o topo, os nomes dos botões e o celular

**Files:**
- Modify: `apps/web/src/routes/_app/cotas.tsx`, `apps/web/src/componentes/cotas/CalendarioDaCota.tsx`
- Test: `apps/web/src/__testes__/cotas.test.tsx`

- [ ] **Step 1:** os testes:
  - o topo tem "Copiar cotas de <mês anterior>" e o calendário tem "Copiar dias de <mês anterior>", por extenso e em minúsculas, como "novembro";
  - abaixo de 760 px, Importar e Exportar são botões só de ícone, com `aria-label` "Importar planilha" e "Exportar planilha".
- [ ] **Step 2:** ver falhar. **Step 3:** implementar. O "Copiar cotas" ainda copia direto, como hoje, até o task 6.
- [ ] **Step 4:** testes verdes. **Step 5:** commit.

### Task 5: os outros estados

**Files:** `apps/web/src/routes/_app/cotas.tsx`, `ListaDasCotas.tsx` e `DetalheDaCota.tsx`, com os testes no `cotas.test.tsx`.

- [ ] **Step 1:** os testes:
  - o mês sem cotas mostra "Copiar cotas de <mês>" e "Adicionar cota";
  - o erro de carga mostra "Tentar de novo", que busca de novo;
  - a unidade travada mostra tudo, sem os botões de mudar e com o painel do dia só para ler;
  - as unidades de baixo (`consultaCotasAbaixo`) ficam num bloco recolhido sob a lista, que abre ao clicar.
- [ ] **Step 2:** ver falhar. **Step 3:** implementar, como os estados da prancha (#estados). **Step 4:** testes verdes. **Step 5:** commit.

### Task 6 (depois da 6.296 na `main`): sem cota, quantidade 0 e a janela da cópia

Antes de começar: `git fetch && git merge origin/main`. Confira que `diaSemCota`, `ItemDaCopiaDeCotas` e `EscaladosNoDia` existem em `contratos`.

**Files:**
- Modify: `apps/web/src/api/cotas.ts`, `PainelDoDia.tsx`, `useRascunhoDosDias.ts`, `CalendarioDaCota.tsx`, `routes/_app/cotas.tsx` (o `CotaDialogo` aceita 0)
- Create: `apps/web/src/componentes/cotas/JanelaDaCopia.tsx`
- Test: os testes dos tasks 3 e 4 e `apps/web/src/__testes__/janela-da-copia.test.tsx`

**Interfaces:**
- Consumes, da 6.296:
  - `GET /api/cotas/:id/escalados?data=` → `EscaladosNoDia`;
  - `GET /api/unidades/:u/cotas/copiar?de=&para=` → `ItemDaCopiaDeCotas[]`;
  - `POST …/copiar` com `itens`;
  - `diaSemCota`;
  - o `PUT /dias` com `{ minimo: 0, maximo: 0 }` no dia sem cota.
- Produces, em `api/cotas.ts`:
  - `escaladosNoDia(cotaId, data)`;
  - `consultaCopiaDeCotas(unidadeId, de, para)`;
  - `copiarCotas(unidadeId, de, para, itens?)`.

- [ ] **Step 1:** os testes do sem cota:
  - marcar a caixa num dia sem ninguém risca o dia no calendário (`aria-label` "Dia 10, sem cota"), desliga a meta e o máximo e conta como mudança;
  - num dia com escalados, a caixa não marca e o painel mostra a frase que vem da API, montada no cliente com `nomes` e `servico` nas mesmas regras da 6.296 (1, 2 ou 3, e "e mais N");
  - "Copiar dias de <mês>" leva também os dias sem cota.
- [ ] **Step 2:** os testes da quantidade 0 e da janela da cópia:
  - a cota de quantidade 0 sem sobra mostra no calendário "A cota não aceita metas: a quantidade é 0 e não veio sobra do mês anterior.", e o mais da meta fica desligado;
  - o `CotaDialogo` aceita 0;
  - a janela da cópia lista as linhas da leitura prévia;
    - a de serviço desativado aparece apagada, com o motivo, e não marca;
    - a que já existe aparece apagada, com "já existe em <mês>";
    - mudar a quantidade e desmarcar uma cota manda `itens` com o que ficou;
  - o botão da janela diz "Copiar N cotas", e com nada marcado fica desligado.
- [ ] **Step 3:** ver falhar. **Step 4:** implementar, tirar `semCotaLigado` e seguir a prancha (#copiar e #dia). **Step 5:** testes verdes.
- [ ] **Step 6:** a documentação:
  - na linha deste plano em `docs/superpowers/plans/LEIAME.md` (já existe), "em execução" vira "em produção (#)";
  - os textos da ajuda da tela Cotas, se citam "Copiar do mês anterior" ou a janela do calendário (procure em `apps/api/src/ajuda/textos-iniciais.ts`).
- [ ] **Step 7:** `pnpm test && pnpm typecheck && pnpm build:vercel` verdes e commit.
