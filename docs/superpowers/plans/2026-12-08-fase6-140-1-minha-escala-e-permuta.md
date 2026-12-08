# 6.140.1: a Minha escala refeita e o botão "Permuta" (caminhos 1 e 2A) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Primeira parte do item 157 (decidido pelo usuário em 08/12, com o mockup aprovado). A tela do militar é refeita, e o botão "Permuta" passa a abrir dois caminhos:
- **"Já combinei com um militar"** (caminho 1);
- **"Buscar quem pode trocar › Ver a lista"** (caminho 2A).

As listas mostram só o que passa na conferência completa, e o aceite do outro militar passa a ser sempre exigido, com confirmação. O mural (caminho 2B) é a 6.140.2, e o game feel é a 6.140.3.

**Architecture:** sem migração.
- **API** (`apps/api/src/permutas/permutas.ts` e `rotas.ts`):
  - `opcoesDoPedido` passa a conferir todos os candidatos antes de listar.
  - Uma resposta nova traz a lista do caminho 2A e o porquê quando nada serve.
  - O pedido do militar sempre começa em `aguardando_aceite`.
- **Site:**
  - `apps/web/src/routes/_app/minha-escala.tsx`, refeita;
  - componentes novos em `apps/web/src/componentes/minha-escala/` (o cartão do próximo serviço, a linha da lista, a guarnição que abre, as abas, a faixa, o cartão da troca em duas pontas, a janela "Permuta");
  - `componentes/permutas/PedirPermuta.tsx` e `MinhasPermutas.tsx` são substituídos;
  - o aviso da tela inicial.

**Tech Stack:** Hono + Postgres (PGlite nos testes), React + TanStack Router/Query, zod, Vitest.

**Spec:**
- **Item 157** do pool da VALIDAÇÃO (enviado em 08/12), com a modelagem aprovada pelo usuário em 08/12.
- **Mockup aprovado (quase gabarito):** `docs/telas/refatoracao/minha-escala/` (`index.html`, `minha-escala.css`, `minha-escala.js`), com as seções "O desenho", "O botão Permuta", "As regras à vista", "O aviso na tela inicial" e "O que muda". O selo amarelo marca o que muda de comportamento. Entra na main pelo PR deste plano.
- **Regras:** RN-86 a RN-88 em `docs/negocio/regras/cotas-voluntariado-permutas.md`.
- **Planos anteriores:** 6.86/6.87 e 6.109 (permutas), 6.119 (o serviço sem escala na Minha escala; ver abaixo) e 6.136 (o painel do próximo serviço, cujo desenho o destaque reaproveita).

**Depende da 6.119:** ela entra antes, porque mexe na mesma tela. Nesta tela refeita, o serviço sem escala aparece como a 6.119 manda: "Sem escala", sem etiqueta de estado e sem o botão "Permuta".

## Global Constraints

**A tela, pelo mockup:**
- o título com o mês por extenso e as setas ("Dezembro de 2026"); o mês fica no endereço, como hoje;
- a faixa do que espera o militar, em âmbar, só quando há algo a resolver. Nesta parte, só os pedidos que esperam o aceite dele ("1 permuta espera o seu aceite"). As ofertas do mural entram na 6.140.2;
- duas abas com contagem:
  - **Serviços** conta os serviços de hoje em diante;
  - **Permutas**, em âmbar, conta o que pede a ação do militar e, sem pendência, o total das permutas dele;
- **Serviços:**
  - o próximo serviço no cartão grande, no desenho do painel da 6.136, no tema claro;
  - os demais numa lista curta, cuja linha abre ao tocar;
  - a guarnição abre ao tocar, lugar a lugar, com "Você" em vinho; sem guarnição, "Guarnição a definir";
  - "Já passaram" fica recolhido no fim, com a contagem;
  - o botão "Permuta" em cada serviço de hoje em diante;
  - a permuta em curso vira uma etiqueta no lugar do botão ("Em permuta, nº 14");
- **Permutas,** com três seções e a contagem de cada uma:
  - "Esperando você", com Recusar e Aceitar;
  - "Mural", só na 6.140.2. Nesta parte, a seção não aparece;
  - "Suas permutas e ofertas", com a situação;
- **a troca em duas pontas,** "Você deixa" e "Você assume", na cor do serviço e com a vaga. No celular, uma ponta em cima da outra;
- **as situações e as cores** do mockup: Esperando você, Aguardando o militar, Aguardando o gestor, Autorizada, Recusada e Cancelada.

**O botão "Permuta"** (antes "Pedir permuta"):
- A janela abre com o serviço do militar no alto e dois cartões: "Já combinei com um militar" e "Buscar quem pode trocar".
- **Caminho 1,** em três passos: Militar → Serviço dele → Motivo.
  - O seletor traz só quem tem pelo menos um serviço que passa na conferência, e uma nota embaixo dele diz isso.
  - O botão diz "Enviar pedido a {patente} {nome}".
- **Caminho 2A, "Ver a lista":** todos os serviços que podem trocar com o do militar, com o nome de quem tem cada um. Ele escolhe um e escreve o motivo.
- **"Publicar no mural"** aparece no caminho 2, mas só funciona na 6.140.2. Nesta parte, o cartão do mural não aparece.
- **Sem nenhum serviço que sirva,** a janela diz que ninguém pode trocar e por quê: serviço igual, mesma duração, prévia ou publicada, de hoje em diante, fora de outra permuta.
- **A confirmação** fecha a janela num selo verde ("Pedido enviado a 3º Sgt VIEIRA"), com o que acontece em seguida.

**As regras:**
- O motivo é sempre obrigatório: o botão só acende com ele escrito, e o campo diz "(obrigatório)".
- **O aceite muda (RN-88):** no pedido feito pelo militar, o aceite do outro militar passa a ser sempre exigido.
  - O parâmetro `PERMUTA_PRECISA_ACEITE` deixa de valer para esse caminho e sai da tela Regras do processo. Os valores gravados ficam no banco, sem migração.
  - O registro pelo escalante ou pelo gestor, na Grade, continua sem aceite.
- **O aceite tem confirmação:** "Aceitar" abre "Confirmar o aceite?" no próprio cartão, com o que ele deixa e o que assume e o aviso de que só o gestor desfaz. Só a confirmação manda o pedido ao gestor.
- **Só escalas em Prévia ou Publicada, de hoje em diante.**
- **As regras de troca não mudam:** mesmo mês, duração, serviço e função, salvo os parâmetros; conferência completa de choque, afastamento, voluntário PJES e uma diária por dia.
- **Todas as listas mostram só o que passa na conferência completa,** conferida antes de listar.
- **Sempre "militar", nunca "colega",** em todos os textos da tela.

**A tela inicial:** o aviso "1 permuta espera o seu aceite", com a lâmpada, entra entre os avisos e leva à aba Permutas.

**Os serviços da escala dos oficiais** (a escala com a distribuição "rodada de cotas", JES e Saldo) não entram em permuta, por decisão do usuário de 08/12: a permuta mudaria o saldo de cada oficial. Eles não têm o botão "Permuta" e não aparecem em nenhuma lista de troca; a API recusa o pedido com "Os serviços da escala dos oficiais não entram em permuta.".

**Fora desta entrega:** a permuta entre meses ou entre unidades diferentes, como hoje.

**Mockup quase gabarito:** fidelidade máxima, com cada desvio listado ao fim e a razão dele. Ative a skill de design front-end.

**Documentos no mesmo PR:**
- a RN-88 reescrita (o aceite sempre exigido no pedido do militar; sem aceite no registro pela Grade);
- a linha de 08/12 em `docs/decisoes.md` já está no PR deste plano.

**Dados:** nada pessoal nos testes; nomes fictícios; nunca matrícula `990xxx-x`.

## Review Focus

1. **Um militar com serviços do mesmo serviço e da mesma duração, mas todos em choque com o militar que pede:** ele não aparece no seletor. O teste fica na Task 1.
2. **Pedido do militar numa unidade com `PERMUTA_PRECISA_ACEITE` desligado:** começa em `aguardando_aceite` mesmo assim. O registro pela Grade, na mesma unidade, vai direto a `aguardando_aprovacao`. O teste fica na Task 1.
3. **Aceitar sem confirmar:** fechar o cartão de confirmação não muda nada, e a situação continua "Esperando você". O teste fica na Task 3.
4. **O serviço de ontem, o serviço sem escala e o serviço da escala dos oficiais:** nenhum tem o botão "Permuta", e o dos oficiais não aparece nas listas de troca. O teste fica na Task 2.
5. **Uma unidade com 60 militares e 31 dias:** a lista do caminho 2A responde em menos de 2 s. Meça e anote no resumo. Se não couber, conferir um militar por vez é aceitável, desde que a lista só mostre o que passa. O teste de tempo fica na Task 1.

---

### Task 1: A API — só o que passa, a lista e o aceite sempre

**Files:**
- Modify: `apps/api/src/permutas/permutas.ts` (`opcoesDoPedido`, `registrar`), `apps/api/src/permutas/rotas.ts`, o contrato das permutas em `pacotes/contratos`, o cadastro do parâmetro em Regras do processo (ache com `git grep -n PERMUTA_PRECISA_ACEITE`)
- Test: `apps/api/test/permutas-pedido-do-militar.test.ts` (novo); ajuste os testes de 6.86/6.109 que dependem do parâmetro

**Interfaces:**
- Produces:
  - `opcoesDoPedido(tx, minhaId, militarId | null, hoje)` devolve `militares` só com quem tem ao menos um serviço que passa;
  - `servicosQuePodemTrocar(tx, minhaId, hoje): Promise<{ servicos: (ServicoDoMilitar & { militar: { id: string; nome: string } })[]; porQueNenhum: string[] | null }>`;
  - a rota `GET /api/permutas/opcoes/:alocacaoId/lista`;
  - `registrar(..., 'militar')` sempre em `aguardando_aceite`.

- [ ] **Step 1: Os testes que falham.** Review Focus 1, 2 e 5; `a lista traz o nome do militar de cada serviço`; `sem nenhum serviço que sirva, porQueNenhum diz o porquê`; `o parâmetro de aceite não aparece mais em Regras do processo`.
- [ ] **Step 2:** Rode `npx vitest run test/permutas-pedido-do-militar.test.ts` em `apps/api`. Esperado: FALHA.
- [ ] **Step 3: Implemente,** reaproveitando `conferir(tx, a, b, false)`, que só lê.
- [ ] **Step 4:** Rode e rode `pnpm --filter api test`. Esperado: PASSA.
- [ ] **Step 5: Commit.** `6.140.1: as listas da permuta só com o que passa, e o aceite sempre`.

### Task 2: A tela refeita — a aba Serviços

**Files:**
- Modify: `apps/web/src/routes/_app/minha-escala.tsx`
- Create: `apps/web/src/componentes/minha-escala/` (o cartão do próximo, a linha, a guarnição, as abas, a faixa)
- Test: `apps/web/src/__testes__/minha-escala.test.tsx` (ajuste o que existir) e `minha-escala-servicos.test.tsx`

- [ ] **Step 1: Os testes que falham.**
  - `o título diz "Dezembro de 2026" e as setas trocam o mês no endereço`;
  - `o próximo serviço vem no cartão grande e os demais na lista curta`;
  - `a linha abre ao tocar e a guarnição mostra "Você"`;
  - `"Já passaram" começa recolhido, com a contagem`;
  - `a permuta em curso vira etiqueta no lugar do botão`;
  - Review Focus 4.
- [ ] **Step 2:** Rode. Esperado: FALHA.
- [ ] **Step 3: Implemente pelo mockup.**
- [ ] **Step 4:** Rode. Esperado: PASSA.
- [ ] **Step 5: Commit.** `6.140.1: a Minha escala refeita, aba Serviços`.

### Task 3: A aba Permutas, a janela "Permuta" e o aviso

**Files:**
- Create: os componentes da aba Permutas, do cartão em duas pontas e da janela "Permuta" em `componentes/minha-escala/`
- Modify: a tela inicial, para o aviso; retire `PedirPermuta.tsx` e `MinhasPermutas.tsx` se ninguém mais os usar
- Test: `apps/web/src/__testes__/minha-escala-permutas.test.tsx` e `minha-escala-janela.test.tsx`

- [ ] **Step 1: Os testes que falham.**
  - `a faixa e a aba Permutas contam o que espera o militar`;
  - `"Aceitar" abre "Confirmar o aceite?" com as duas pontas, e só a confirmação aceita`;
  - `o caminho 1 só lista quem tem serviço que serve`;
  - `o caminho 2A lista os serviços com o nome do militar`;
  - `sem nenhum serviço que sirva, a janela diz o porquê`;
  - `o motivo é obrigatório`;
  - `nenhum texto diz "colega"`;
  - `a tela inicial mostra o aviso e leva à aba Permutas`;
  - Review Focus 3.
- [ ] **Step 2:** Rode. Esperado: FALHA.
- [ ] **Step 3: Implemente pelo mockup.**
- [ ] **Step 4:** Rode e rode `pnpm --filter web test`. Esperado: PASSA.
- [ ] **Step 5: Commit.** `6.140.1: a aba Permutas e o botão Permuta com os dois caminhos`.

### Task 4: Fechamento

- [ ] **Step 1:** Reescreva a RN-88 (Global Constraints). Rode `pnpm test && pnpm typecheck && pnpm build:vercel`. Esperado: tudo verde.
- [ ] **Step 2:** No site local com dados fictícios, em 1440 e 390 px, refaça os cenários do mockup que valem nesta parte e fotografe ao lado do mockup.
- [ ] **Step 3:** Revisão pelo Opus medium. Envie a branch e o resumo à PLANEJAMENTO, com os desvios do mockup e o tempo do Review Focus 5.
