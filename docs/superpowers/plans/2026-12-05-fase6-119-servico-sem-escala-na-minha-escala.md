# 6.119: o serviço sem escala em Minha escala e nos próximos serviços — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** O militar vê em Minha escala e no cartão "Próximos serviços" da tela inicial as alocações de serviço lançado sem escala (o sobreaviso, por exemplo), menos o Expediente. Esses serviços não oferecem "Pedir permuta".

**Architecture:** a consulta dos serviços do militar (`SERVICOS_DO_MILITAR`, em `apps/api/src/escala/visualizacao-rotas.ts`) hoje faz `join escala` e `join escala_estado`, e por isso deixa de fora a alocação com `escala_id` nulo. Ela passa a usar `left join` nos dois e a aceitar a alocação sem escala. O contrato `MeuServico` ganha `escala: string | null` e `estado: EstadoVisivel | null` (os dois nulos no serviço sem escala), e o site trata o nulo. Sem migração.

**Tech Stack:** Hono, Postgres (PGlite nos testes), React, TanStack Query, Vitest.

**Spec:** linha 6.119 do roadmap (retorno da DESENVOLVIMENTO na 6.106, 4/12); a 6.106 (a marca `servico.sem_escala`, migração 0074) e a 0043 (`alocacao.escala_id` pode ser nulo).

## Global Constraints

- **Entra:** a alocação do militar com `escala_id` nulo, menos a do Expediente. O Expediente é o serviço fixo de nome "expediente" (`s.fixo and lower(btrim(s.nome)) = 'expediente'`, a mesma regra de `ehExpediente`).
- **Vale a alocação, não a marca de hoje:** a alocação sem escala entra mesmo que o cadastro do serviço deixe de ter a marca depois. É a mesma regra do Efetivo do dia, em `semEscalaDoDia`.
- **Aparece desde o lançamento.** O serviço sem escala não tem rascunho, prévia nem publicação: não sai etiqueta de estado nem "Pode mudar até o dia do serviço".
- **Sem permuta.** O botão "Pedir permuta" não aparece no serviço sem escala. A permuta desses serviços espera a decisão do usuário (linha 6.119 do roadmap).
- **O texto:** no lugar do nome da escala, "Sem escala". No lugar de "Guarnição a definir", nada.
- **As escalas de sempre não mudam:** a alocação com escala continua só quando a escala saiu do rascunho, com o estado dela.
- **Dados:** nada pessoal nos testes; nomes fictícios.

## Review Focus

1. **O militar de Expediente no mês todo:** Minha escala não ganha uma linha por dia de Expediente. O teste fica na Task 1.
2. **O sobreaviso das 20:00 às 08:00 lançado ontem:** aparece nos próximos serviços até as 08:00 de hoje, como qualquer turno que vira o dia. O teste fica na Task 1.
3. **Uma escala em rascunho no mesmo dia do sobreaviso:** o sobreaviso aparece e a escala em rascunho continua fora. Trocar `join` por `left join` não pode soltar o rascunho. O teste fica na Task 1.
4. **O cartão "Próximos serviços" com só um serviço sem escala:** ele aparece aceso se estiver acontecendo, sem a placa de prévia. O teste fica na Task 2.
5. **A permuta já pedida:** um serviço com escala que já está em permuta continua com "Em permuta, nº …", e o sem escala nunca mostra o botão. O teste fica na Task 2.

---

### Task 1: A API manda o serviço sem escala

**Files:**
- Modify: `apps/api/src/escala/visualizacao-rotas.ts` (`SERVICOS_DO_MILITAR`, `LinhaDoServico`, `comComposicao`)
- Modify: `pacotes/contratos/src/visualizacao.ts` (`MeuServico`)
- Test: o teste já existente das rotas `/eu/escala/:mes` e `/eu/proximos-servicos`. Ache-o com `git grep -ln "eu/escala" apps/api/test`.

**Interfaces:**
- Produces: `MeuServico.escala: string | null` e `MeuServico.estado: EstadoVisivel | null`. Os dois são nulos se, e somente se, a alocação é sem escala. Os outros campos ficam iguais. `guarnicao` e `funcao` vêm nulos, e `composicao` vem `[]`.

- [ ] **Step 1: Os testes que falham.** No arquivo de teste das rotas, monte uma unidade de teste com um serviço ordinário "Sobreaviso" marcado `sem_escala`, com um turno de 20:00 às 08:00, e o serviço fixo "Expediente". Lance para o militar da conta:
  - um Sobreaviso no dia 10 (alocação com `escala_id` nulo);
  - o Expediente nos dias 10 e 11;
  - um serviço numa escala em rascunho no dia 10.

  Escreva os testes:
  - `minha escala traz o serviço sem escala, sem estado e sem escala`: `GET /eu/escala/<mes>` traz exatamente 1 serviço no dia 10, com `servico: 'Sobreaviso'`, `escala: null`, `estado: null`, `guarnicao: null`, `composicao: []`.
  - `o Expediente não entra`: nenhum serviço com `servico: 'Expediente'`.
  - `a escala em rascunho continua fora`: nenhum serviço da escala em rascunho.
  - `o sobreaviso que vira o dia aparece até acabar`: com `agora` em 11, 07:30, `GET /eu/proximos-servicos` traz o Sobreaviso do dia 10. Com `agora` em 11, 08:00, não traz.
- [ ] **Step 2:** Rode `pnpm --filter api test -- <arquivo>`. Esperado: FALHA nos quatro.
- [ ] **Step 3: A consulta.** Em `SERVICOS_DO_MILITAR`:
  - troque `join escala e` e `join escala_estado k` por `left join`;
  - quem chama acrescenta ao `where`: `(a.escala_id is not null and k.escala_id is not null) or (a.escala_id is null and not (s.fixo and lower(btrim(s.nome)) = 'expediente'))`. Ponha essa condição numa constante ao lado da consulta, para as duas rotas usarem a mesma;
  - confira se o filtro do rascunho hoje mora no `join escala_estado`, ou seja, se a linha de `escala_estado` só existe fora do rascunho. Se for assim, a condição `k.escala_id is not null` o mantém. Se mora num `where k.estado <> 'rascunho'`, mantenha esse `where` só para quem tem escala;
  - `LinhaDoServico.escala_id`, `escala` e `estado` passam a aceitar `null`;
  - em `comComposicao`, a linha sem `guarnicao_id` já não busca composição. Confira que a sem escala sai com `composicao: []`, sem consulta.
- [ ] **Step 4: O contrato.** Em `MeuServico`, `escala: string | null` e `estado: EstadoVisivel | null`, com o comentário: "nulos no serviço lançado sem escala (6.119)".
- [ ] **Step 5:** Rode os testes do Step 1 e `pnpm typecheck`. Esperado: os testes passam. O typecheck aponta os lugares do site que a Task 2 corrige.
- [ ] **Step 6: Commit.** `6.119: a API manda o serviço sem escala do militar`.

### Task 2: O site mostra o serviço sem escala

**Files:**
- Modify: `apps/web/src/routes/_app/minha-escala.tsx` (`Servico`)
- Modify: `apps/web/src/componentes/inicio/ProximosServicos.tsx`, `apps/web/src/lib/proximos-servicos.ts`, `apps/web/src/componentes/permutas/PedirPermuta.tsx` (o que o typecheck apontar)
- Test: os testes já existentes de Minha escala e de Próximos serviços em `apps/web/src/__testes__`

**Interfaces:**
- Consumes: `MeuServico` da Task 1.

- [ ] **Step 1: Os testes que falham.**
  - Em Minha escala, um `MeuServico` com `escala: null` e `estado: null` mostra a linha "Sem escala · <unidade>". Ele não mostra etiqueta de estado, "Guarnição a definir" nem o botão "Pedir permuta", nem quando o dia é futuro.
  - Um serviço com escala no mesmo dia continua com o botão.
  - Nos Próximos serviços, o serviço sem escala aparece sem a placa de prévia.
- [ ] **Step 2:** Rode `pnpm --filter web test -- <arquivos>`. Esperado: FALHA.
- [ ] **Step 3: Implemente.** Em `Servico`:
  - mostre a etiqueta só com `estado`;
  - escreva `s.escala ?? 'Sem escala'`;
  - esconda o bloco da guarnição quando `escala === null`;
  - mostre o botão de permuta só com `escala !== null`.

  Em `ProximosServicos`, `previa = s.estado === 'previa'` já dá falso com nulo; ajuste só o que o typecheck pedir. `PedirPermuta` nunca recebe serviço sem escala. Se o tipo exigir, estreite na entrada (`servico.escala` não nulo).
- [ ] **Step 4:** Rode os testes do Step 1, `pnpm test` e `pnpm typecheck`. Esperado: tudo passa.
- [ ] **Step 5: Commit.** `6.119: Minha escala e os próximos serviços mostram o serviço sem escala`.

### Task 3: Fechamento

- [ ] **Step 1:** Rode `pnpm test && pnpm typecheck && pnpm build:vercel`. Esperado: tudo verde.
- [ ] **Step 2:** Com o site local e dados fictícios, fotografe Minha escala e a tela inicial a 1440 e a 390 px, com um sobreaviso lançado sem escala.
- [ ] **Step 3:** Faça a revisão pelo Opus medium (`superpowers:requesting-code-review`, model explícito). Envie a branch e o resumo à PLANEJAMENTO.
