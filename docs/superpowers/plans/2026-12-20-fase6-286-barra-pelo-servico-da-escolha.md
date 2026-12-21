# 6.286 — Escolher militar: a barra segue o serviço da escolha — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Tela: ative também frontend-design:frontend-design. Sonnet high executa, Opus medium revisa (model explícito).

**Goal:** Corrigir a 6.282. No Escolher militar, a barra de PJES ou de diárias passa a depender do serviço pelo qual o militar vai ser escalado (a escolha), e não mais do cabeçalho da vaga. Em qualquer vaga, inclusive a ordinária com Pronto, Saldo e JES:
- a escolha de um serviço do tipo PJES mostra a barra de PJES do militar;
- a escolha de um serviço do tipo Diária mostra a barra de diárias;
- a escolha de Pronto, Saldo ou Expediente não mostra barra, e o cartão volta a dizer "Escolher".

**Architecture:**
- A API conta numa consulta só os PJES e as diárias do mês de cada candidato, mas só os tipos extras que existem na faixa.
- Cada serviço da escolha passa a levar o próprio tipo extra.
- O site desenha a barra do serviço escolhido no cartão (o que a etiqueta do serviço mostra), e ela troca ou some quando a pessoa troca o serviço na etiqueta.
- A ordem por "quem tirou menos" continua só onde a lista inteira tem uma escolha de um tipo só, como hoje.

**Tech Stack:** Hono + Postgres (API), React + TanStack Query (site), zod (contratos), vitest.

**Spec:** pedido do usuário pela SAC, de 20/12/2026, que corrige o item 240. A regra antiga está em `docs/decisoes.md:188` e no plano `docs/superpowers/plans/2026-12-20-fase6-282-barra-no-escolher-militar.md`. Esta entrega substitui esse plano no ponto da regra.

## Global Constraints

- **Ponto de decisão:** o tipo do serviço da escolha (`turno.tipo` do turno escolhido), e não a vaga.
  - `pjes`: barra de PJES;
  - `diaria`: barra de diárias;
  - os outros tipos (ordinário: Pronto, Saldo, Expediente): nenhuma barra.
- **A conta não muda:** é o mês inteiro do militar, em qualquer escala, unidade ou estado, como a Grade (`extrasDoMesDe`).
- **Uma consulta só** para todos os candidatos e os dois tipos (`s.tipo = any($3)`, agrupada por militar e tipo). Sem nenhum tipo extra na faixa, nenhuma consulta, como hoje.
- **Ordem (decisão da PLANEJAMENTO):** "quem tirou menos primeiro" só quando a faixa é toda de um tipo extra, a mesma condição de `tipoExtraDaFaixa` de hoje. Nas faixas com escolhas de tipos diferentes (Pronto, Saldo e JES), vale a ordem de antes: no turno, própria unidade, Pronto antes do Adm, antiguidade.
  - Justificativa: numa lista em que cada militar pode ter uma escolha diferente, ordenar pelo número de JES empurraria para baixo quem nem tem a escolha de JES, e a ordem do Pronto e do Saldo (antiguidade) é a que o escalante usa.
- **O máximo da barra é por tipo:** o maior número de PJES entre os candidatos para as barras de PJES, e o maior de diárias para as de diárias.
- **Quem tem mais de um serviço possível** (a etiqueta com troca, 6.260) mostra a barra só do serviço que está escolhido na etiqueta. Trocar para Pronto tira a barra e põe o "Escolher". Trocar para o JES põe a barra.
- **Acumulando:** a barra segue o serviço da alocação que ele já tem na faixa (é nela que acumula).
- **Em choque:** a barra segue o serviço que a placa mostra (o `s` de `ItemEmChoque`). A posição da barra na placa está **pendente de decisão do usuário** (ver "Decisão pendente"); o plano implementa a recomendada atrás de uma constante única.
- **Não muda:** dica `Tirou 3 PJES em dezembro` / `Tirou 1 diária em dezembro`, nome acessível `Escolher SOUZA, tirou 3 PJES` (e o "Escalar mesmo assim" na frente).
- O Trocar militar (`semExtras`) continua sem barra.
- Sem migração. Nomes fictícios nos testes (SOUZA, LIMA, COSTA).

## Decisão pendente (do usuário): onde fica a barra na placa do Em choque

Hoje (6.282) a barra fica na linha da unidade, à direita (`extra`, com `ml-auto`), e o usuário disse que o lugar está errado. Opções:

**A. Ao lado do nome**, na linha do nome de guerra, à direita:
```
3º Sgt
SOUZA                         ▮▮▮▯▯ 3
123456-7
Já está em Pronto das 08h às 20h (Escala ordinária, 1ª SB).
[Tirar de Pronto e escalar aqui]
```

**B. Numa linha própria**, logo abaixo da frase do choque, à esquerda:
```
3º Sgt SOUZA · 123456-7
Já está em Pronto das 08h às 20h (Escala ordinária, 1ª SB).
▮▮▮▯▯ 3 PJES no mês
[Tirar de Pronto e escalar aqui]
```

**C. Na linha do botão**, à direita dele (no lugar onde, nos outros grupos, fica a ação). Sem o botão (quando não dá para resolver), ela fica sozinha na linha, à direita:
```
3º Sgt SOUZA · 123456-7
Já está em Pronto das 08h às 20h (Escala ordinária, 1ª SB).
[Tirar de Pronto e escalar aqui]               ▮▮▮▯▯ 3
```

**Recomendação: C.** Nos grupos Da unidade, Externos e Acumulando, a barra fica onde está a ação ("Escolher" ou "Acumular"). No Em choque, a ação é o botão, e pôr a barra ao lado dele mantém o mesmo padrão. A linha da unidade fica só com a unidade.

O plano implementa a C atrás da constante `POSICAO_DA_BARRA_NO_CHOQUE: 'nome' | 'linha' | 'botao' = 'botao'`, em `ItemEmChoque.tsx`. Trocar a decisão é mudar a constante.

## Review Focus

1. **Faixa Pronto + JES, militar com as duas escolhas:**
   - com a etiqueta no Pronto, o cartão diz "Escolher" e não tem barra;
   - ao trocar para o JES, aparece a barra de PJES;
   - a ordem da lista é a de antes.
   - Teste no site.
2. **Faixa Pronto + JES, militar só com o JES:** a barra aparece desde o início, sem trocar nada. Teste no site.
3. **Faixa com PJES e Diária na mesma vaga:** a barra de cada militar é a do tipo escolhido, e o máximo de cada barra é o do seu tipo. Teste no site.
4. **Uma consulta só, com os dois tipos:** a contagem não cresce com a lista (3 e 30 candidatos), e a faixa sem tipo extra não faz consulta. Teste na API.
5. **Em choque com dois serviços**, um que dá para resolver e outro que não: a barra é a do serviço que a placa mostra. Teste no site.

---

### Task 1: O tipo da escolha e a contagem dos dois tipos (API e contrato)

**Files:**
- Modify: `pacotes/contratos/src/escala-do-mes.ts`:
  - `ExtrasDoMes` (~203);
  - `Candidato.extrasDoMes` (~217);
  - os itens de `servicos` e `servicosSemVoluntariado` (~225, ~230);
  - `CandidatoEmChoque.servicos` (~263);
  - `Candidatos.acumular` (~271).
- Modify: `apps/api/src/escala/extras-do-mes.ts`
- Modify: `apps/api/src/escala/elegibilidade.ts` (`avaliarCandidatos`, ~433-513; `comServicos`; `comChoque`)
- Test: `apps/api/test/escolher-extras-do-mes.test.ts` (o da 6.282, a ajustar e ampliar)

**Interfaces:**
- Produces:
  - `export type TipoExtra = 'pjes' | 'diaria'` (contratos; o da API passa a importar daí).
  - `ExtrasDoMes = { pjes?: number; diaria?: number }`: as contagens dos tipos extras da faixa. Um tipo vem só se a faixa tem um turno dele, e o valor vale 0 quando ele não tirou nenhum.
  - Cada item de `Candidato.servicos`, `servicosSemVoluntariado` e `CandidatoEmChoque.servicos` ganha `tipoExtra?: TipoExtra`, que vem só quando o turno é PJES ou Diária.
  - `Candidatos.acumular[i]` ganha `tipoExtra?: TipoExtra`, do turno da alocação que ele já tem.
  - `tiposExtrasDaFaixa(turnos: { tipo: string }[]): TipoExtra[]`: os tipos extras presentes, sem repetir.
  - `extrasDoMesDe(c, militarIds, mes, tipos: TipoExtra[]): Promise<Map<string, ExtrasDoMes>>`: uma consulta, agrupada por `militar_id, s.tipo`. Com `tipos` vazio, não consulta.
  - `tipoExtraDaFaixa` fica como está, para a decisão da ordem.

- [ ] **Step 1: Testes que falham (API)**
  - `'faixa Pronto + JES: cada serviço leva o tipoExtra e a contagem de PJES vem em extrasDoMes'`: o candidato com as duas escolhas recebe `servicos` com `{ nome: 'Pronto' }` (sem `tipoExtra`) e `{ nome: 'JES', tipoExtra: 'pjes' }`, e `extrasDoMes` igual a `{ pjes: 2 }` (SOUZA com 2 PJES no mês, um em outra unidade).
  - `'faixa Pronto + JES: a ordem é a de antes'`: LIMA, mais antigo e com 3 PJES, vem antes de SOUZA, com 0.
  - `'faixa só de PJES: a ordem por quem tirou menos continua'`: o teste da 6.282 continua passando.
  - `'faixa PJES + Diária: extrasDoMes traz os dois tipos'`: `{ pjes: 1, diaria: 0 }`.
  - `'acumular leva o tipoExtra do turno da alocação dele'`.
  - `'a faixa só do ordinário não consulta a contagem'`, mantido.
  - `'a contagem é uma consulta só com 3 e com 30 candidatos'`, mantido, agora numa faixa Pronto + JES.
- [ ] **Step 2: Rodar e ver falhar.** `pnpm --filter api exec vitest run test/escolher-extras-do-mes.test.ts`. Esperado: FAIL nos casos novos.
- [ ] **Step 3: Implementar**
  - Em `avaliarCandidatos`:
    - `tipos = opcoes.semExtras ? [] : tiposExtrasDaFaixa(turnos)`;
    - `tirados = tipos.length ? await extrasDoMesDe(...) : null`.
  - A ordem `ordemComExtras` só usa a contagem quando `tipoExtraDaFaixa(turnos)` não é nulo. Nesse caso a conta é a do tipo único, e o desconto do `noTurno` continua.
  - Em `comServicos` (e no `comChoque`), cada serviço ganha `tipoExtra` quando `t.turno.tipo` é `'pjes'` ou `'diaria'`.
  - `x.extrasDoMes = { [tipo]: n ?? 0 }` para cada tipo da faixa.
  - `acumular` recebe `tipoExtra` pelo `turnoId` da alocação, em `turnos.find`. A ordem do `acumular` segue a mesma regra: só ordena quando a faixa é de um tipo só.
- [ ] **Step 4: Rodar e ver passar.** O mesmo comando, mais `test/trafego-*.test.ts`. Nenhum teto deve mudar, e os tetos de consultas ficam iguais.
- [ ] **Step 5: Commit.** `6.286: a contagem por tipo e o tipo da escolha em cada serviço`.

### Task 2: A barra do serviço escolhido (site, Da unidade, Externos e Acumulando)

**Files:**
- Modify: `apps/web/src/lib/extras-do-mes.ts`
- Modify: `apps/web/src/componentes/escala-do-mes/EscolherMilitar.tsx` (`maximoDosExtras`, `barraDos`, `itemDe`, a lista do Acumulando)
- Test: `apps/web/src/__testes__/escolher-militar-extras.test.tsx` (o da 6.282)

**Interfaces:**
- Consumes: os campos da Task 1.
- Produces:
  - `extrasDaEscolha(extras: ExtrasDoMes | undefined, tipo: TipoExtra | undefined): { tipo: TipoExtra; quantidade: number } | null`;
  - `maximosDosExtras(candidatos): { pjes: number; diaria: number }`.
  - `dicaDosExtras` e `falaDosExtras` passam a receber `{ tipo, quantidade }` (o mesmo formato de hoje).

- [ ] **Step 1: Testes que falham (site)**, com os casos do Review Focus 1, 2 e 3:
  - `'Pronto + JES, as duas escolhas: com o Pronto na etiqueta, "Escolher" e nenhuma barra; trocado para o JES, a barra de PJES com a dica "Tirou 2 PJES em dezembro"'`.
  - `'só com o JES: a barra desde o início'`.
  - `'PJES + Diária: cada barra é do seu tipo, e o máximo também'` (o `aria-valuenow`/largura da barra de diárias não usa o maior de PJES).
  - `'Acumulando num serviço de JES mostra a barra; acumulando no Pronto, só "Acumular"'`.
  - `'o nome acessível segue a escolha: "Escolher SOUZA, tirou 2 PJES." só com o JES escolhido'`.
- [ ] **Step 2: Rodar e ver falhar.** `pnpm --filter web exec vitest run src/__testes__/escolher-militar-extras.test.tsx`.
- [ ] **Step 3: Implementar.**
  - Em `itemDe`, o tipo vem de `servicos.find((s) => s.turnoId === turnoId)?.tipoExtra`, e a barra e a fala usam `extrasDaEscolha(c.extrasDoMes, tipo)`.
  - No Acumulando, o tipo vem de `c.tipoExtra`.
  - O máximo é o de `maximosDosExtras` do tipo.
- [ ] **Step 4: Rodar e ver passar.** O mesmo comando, mais `src/__testes__/escala-do-mes*.test.tsx`.
- [ ] **Step 5: Commit.** `6.286: a barra segue o serviço da escolha`.

### Task 3: A barra no Em choque, na posição recomendada (C)

**Files:**
- Modify: `apps/web/src/componentes/escala-do-mes/ItemEmChoque.tsx`
- Modify: `apps/web/src/componentes/escala-do-mes/EscolherMilitar.tsx` (o que se passa ao `ItemEmChoque`)
- Test: `apps/web/src/__testes__/escolher-militar-extras.test.tsx`

**Interfaces:**
- `ItemEmChoque` passa a receber `barraDoServico?: (s: CandidatoEmChoque['servicos'][number]) => ReactNode` no lugar de `barra?: ReactNode`. Assim a barra segue o `s` que a placa mostra.
- `export const POSICAO_DA_BARRA_NO_CHOQUE: 'nome' | 'linha' | 'botao' = 'botao'`.

- [ ] **Step 1: Testes que falham.**
  - `'Em choque: a barra fica na linha do botão, à direita, e não na linha da unidade'`. Ela fica dentro do `[data-linha-da-acao]`, e o `extra` da placa tem só a unidade.
  - `'Em choque sem botão: a barra fica sozinha na linha da ação'`.
  - `'Em choque com dois serviços: a barra é a do serviço que a placa mostra'`.
- [ ] **Step 2: Rodar e ver falhar.**
- [ ] **Step 3: Implementar.**
  - A linha do botão vira `<div data-linha-da-acao className="flex flex-wrap items-center justify-between gap-2">`, com o botão (quando existe) e a barra.
  - Os ramos `'nome'` (a barra no `extra` da linha do nome) e `'linha'` (uma linha própria abaixo da frase) ficam escritos, atrás da constante, para a troca ser de uma linha.
  - Não mexer em `Placa.tsx`.
- [ ] **Step 4: Rodar e ver passar.** O mesmo arquivo, mais `src/__testes__/trocar*.test.tsx`: o Trocar usa `ItemEmChoque` sem barra e não pode mudar.
- [ ] **Step 5: Commit.** `6.286: a barra do Em choque na linha da ação (posição a confirmar)`.

### Task 4: Documentos e verificação

**Files:**
- Modify: `docs/decisoes.md` (linha nova no fim)
- Create: `docs/superpowers/plans/2026-12-20-fase6-286-barra-pelo-servico-da-escolha.md` (cópia deste plano)

- [ ] **Step 1: A linha nova em `docs/decisoes.md`.** Ela entra no fim, com 3 colunas e este texto:
  `| 20/12/2026 | Corrige a linha do item 240 (6.282): a barra de PJES ou de diárias do Escolher militar segue o serviço da escolha, e não a vaga. Em qualquer vaga, a escolha de um serviço do tipo PJES mostra os PJES do mês do militar, e a de Diária, as diárias; Pronto, Saldo e Expediente não mostram barra. Quem tem mais de um serviço mostra a barra do que está escolhido. "Quem tirou menos primeiro" só vale quando a vaga é toda de um tipo extra. A posição da barra no Em choque fica na linha do botão, provisória até a decisão do usuário (6.286). | [Plano da 6.286](superpowers/plans/2026-12-20-fase6-286-barra-pelo-servico-da-escolha.md) |`
- [ ] **Step 2: Verificação.** Rodar `pnpm test && pnpm typecheck && pnpm build:vercel`, mais `apps/api/test/migracao-*` e `trafego-*`. Esperado: tudo verde, e nenhum teto de tráfego muda.
- [ ] **Step 3: Commit.** `6.286: decisão e plano`, depois push e o resumo nas 8 partes.
  - Na parte 8, o roteiro de validação cobre os 5 itens do Review Focus.
  - Na parte 7, a posição da barra no Em choque fica como pendente do usuário, com as opções A, B e C.
