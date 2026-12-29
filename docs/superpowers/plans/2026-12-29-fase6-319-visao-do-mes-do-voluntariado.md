# 6.319: Visão do mês do voluntariado

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** um botão "Visão do mês" na tela Voluntariado abre um calendário do mês. Ele mostra, em cada dia e em cada faixa, quantos voluntários estão livres. Tocar num número mostra quem são.

**Architecture:**
- **API: duas leituras novas, só de leitura.**
  - A visão do mês traz as faixas e a contagem por dia e faixa.
  - Os livres de uma faixa trazem a lista de uma célula.
- **A contagem é feita no banco.** A API só recebe os números, como a lista do Voluntariado já faz ao contar os dias. Assim não se trazem as marcações de milhares de militares, e o tráfego do banco não cresce com elas.
- **As faixas** são os blocos do dia de cada seção da lista (`blocosDaSecao`), unidos por uma função pura do motor.
- **No site:** uma tela nova em `/voluntariado/visao-do-mes`.

**Tech Stack:** Hono + Postgres (PGlite nos testes), zod/TypeScript em `contratos`, React + TanStack Router/Query no site.

**Spec:** item 271 do pool da VALIDAÇÃO, decidido pelo usuário em 29/12 (decisões e propostas aprovadas abaixo). Não há documento de design à parte; o que vale é este plano.

## O que o usuário decidiu (29/12, item 271)

1. **Só a contagem.** A célula mostra quantos voluntários há, sem comparar com vagas nem com a reserva do dia da cota.
2. **Conta só quem está livre.** O militar marcou a faixa e não está escalado nem afastado nela. O número cai conforme a escala é montada.
3. **A chave "Só voluntários PJES"**, no alto, refaz a contagem só com quem tem o atributo. A célula tem um número só.
4. **Tocar numa célula** abre ao lado a lista dos livres daquela faixa: posto, nome de guerra, seção e a marca PJES. Tocar num nome abre o calendário desse militar.
5. **Quem marcou só parte da faixa não conta** e não aparece na lista. Exemplo: marcou das 8h às 14h num bloco das 8h às 20h.
6. **A visão abre por um botão** na tela Voluntariado.

Propostas da VALIDAÇÃO, aprovadas com o envio:

- O botão fica ao lado do campo Mês e abre a visão no mesmo mês. Da visão se volta ao Voluntariado. O nome tocado na lista volta ao Voluntariado com o militar aberto.
- As faixas são os blocos do dia, os mesmos do calendário de cada militar. Se as seções da lista tiverem blocos diferentes, as colunas são a união deles.
- Entram as mesmas pessoas da lista do Voluntariado:
  - as seções da unidade escolhida e as de baixo;
  - os trazidos de outra unidade, nos dias de vínculo aberto.
- **"Escalado"** é qualquer serviço que pegue alguma parte da faixa, inclusive o de escala ainda em rascunho. No calendário de cada militar o rascunho continua sem ocupar (RN-146): isso **não muda**. **"Afastado"** é ter afastamento no dia.
- A célula com 0 livres fica destacada; as outras mostram só o número.
- A visão é só de leitura. Quem vê a tela Voluntariado vê a visão, inclusive a unidade só de consulta.
- No celular, os dias ficam um embaixo do outro, com as faixas em linha.

Decisões pequenas da PLANEJAMENTO (o executor não muda; o usuário pode corrigir):

- **A1. Quando o bloco do dia inteiro vira coluna.** A seção sem serviço que considera o voluntariado tem um bloco só, das 0h às 24h. Esse bloco só vira coluna quando nenhuma seção da lista tem outro bloco. Senão, toda visão com uma seção assim ganharia a coluna "0h às 24h", que quase ninguém cobre.
- **A2. O lotado conta no mês inteiro, como na lista.** Quem saiu da seção no meio do mês conta também depois de sair. Só o externo é contado nos dias do vínculo, porque assim foi decidido.
- **A3. A lista de uma célula vem na hora do toque**, por uma leitura própria. Mandar todas as listas na visão seria pesado na unidade grande.
- **A4. A ordem da lista ao lado** é a da lista do Voluntariado (por nome de guerra).

## Global Constraints

- **Contagem no banco.** Nenhuma das duas leituras traz as marcações (`disponibilidade`), as alocações ou os afastamentos para a API.
  - O número de consultas não cresce com o número de militares nem com o de marcações.
  - A visão do mês lê no máximo uma linha por dia e faixa na consulta da contagem.
- **Não muda nada fora da visão.** O calendário de cada militar, as travas e as gravações do voluntariado, a RN-146 e a lista do Voluntariado ficam como estão.
- **Os textos são exatamente estes:**
  - o botão e o título da tela: "Visão do mês";
  - a chave: "Só voluntários PJES";
  - a frase de apoio: "Livres: marcaram o horário inteiro e não estão escalados (nem em rascunho) nem afastados.";
  - o aviso sem célula escolhida: "Toque num número para ver quem está livre.";
  - a lista vazia: "Ninguém livre neste horário.";
  - o título da lista: "Livres em DD/MM, 8h às 20h". O horário sai de `horarioDoTurno`.
- Os horários aparecem como no calendário do militar ("8h às 20h", "20h às 24h"), por `horarioDoTurno` de `@/lib/horario`.
- Todos os dados de teste são fictícios, com matrículas `107xxx-x` nos testes da API, como em `voluntariado-arvore-e-externos.test.ts`.
- Sem migração.

## Review Focus

Casos que o pedido implica e que costumam falhar. Cada um tem teste na tarefa que cuida do código.

1. **Marcações que se encostam ou se sobrepõem.** As 8h–14h com as 14h–20h, ou as 8h–12h com as 10h–20h, cobrem o bloco das 8h às 20h: o militar conta. Na lista do Voluntariado já há marcações sobrepostas no mesmo dia. (Tarefa 2)
2. **Serviço que passa da meia-noite.** O Pronto das 20h às 8h do dia 4 ocupa o bloco das 0h às 8h do dia 5. O do último dia do mês anterior ocupa o dia 1. (Tarefa 2)
3. **Externo fora dos dias do vínculo.** Com o vínculo aberto do dia 10 ao dia 20, ele não conta no dia 5 nem no dia 25, mesmo tendo marcado. (Tarefa 2)
4. **Afastamento de um dia só** (início igual ao fim). Tira o militar só daquele dia. (Tarefa 2)
5. **A chave PJES com o zero.** Com a chave ligada, a célula que fica com 0 ganha o destaque. A lista ao lado mostra só quem tem o atributo. (Tarefa 3)

---

### Task 1: Contratos e motor: os tipos da visão e a união das faixas

**Files:**
- Modify: `pacotes/contratos/src/voluntariado.ts` (tipos novos no fim do bloco do voluntariado)
- Modify: `pacotes/dominio/src/disponibilidade.ts` (função nova)
- Test: `pacotes/dominio/test/disponibilidade.test.ts`

**Interfaces:**
- Produces (contratos):
  ```ts
  /** Uma coluna da Visão do mês (6.319): um bloco do dia de alguma seção da lista. "HH:MM"; fim "24:00" = fim do dia. */
  export type FaixaDaVisao = { inicio: string; fim: string };
  /** Um dia da visão: quantos estão livres em cada faixa, na ordem de `faixas`; `livresPjes` conta só quem tem o atributo "Voluntário PJES". */
  export type DiaDaVisao = { data: string; livres: number[]; livresPjes: number[] };
  /** `dias`: todos os dias do mês, em ordem (vazio quando não há ninguém na lista). */
  export type VisaoDoVoluntariado = { mes: string; faixas: FaixaDaVisao[]; dias: DiaDaVisao[] };
  /** Um militar livre numa faixa. `secao`: a sigla da seção da lotação dele no mês (a do externo é a de origem, como na lista). */
  export type LivreNaFaixa = { militarId: string; posto: string; nomeGuerra: string; secao: string; voluntarioPjes: boolean };
  ```
- Produces (dominio): `faixasDaVisao(blocosPorSecao: Faixa[][]): Faixa[]`, exportada pelo `index.ts` do pacote como as outras de `disponibilidade.ts`.
  - Junta os blocos de todas as seções sem repetir (o mesmo início e o mesmo fim) e os ordena por início e depois por fim.
  - Tira o bloco `{0, 1440}` quando há outro bloco (decisão A1).
  - Lista vazia dá lista vazia.

- [ ] **Step 1: Escrever os testes que falham** em `disponibilidade.test.ts`, num `describe('faixasDaVisao (6.319)')`:
  ```ts
  const A = [{ inicio: 0, fim: 480 }, { inicio: 480, fim: 1200 }, { inicio: 1200, fim: 1440 }];
  expect(faixasDaVisao([A, A])).toEqual(A);                                   // seções iguais: sem repetir
  expect(faixasDaVisao([A, [{ inicio: 0, fim: 420 }, { inicio: 420, fim: 1140 }, { inicio: 1140, fim: 1440 }]])).toEqual([
    { inicio: 0, fim: 420 }, { inicio: 0, fim: 480 }, { inicio: 420, fim: 1140 }, { inicio: 480, fim: 1200 }, { inicio: 1140, fim: 1440 }, { inicio: 1200, fim: 1440 },
  ]);                                                                          // blocos diferentes: a união, por início e fim
  expect(faixasDaVisao([A, [{ inicio: 0, fim: 1440 }]])).toEqual(A);          // A1: o dia inteiro sai quando há outro bloco
  expect(faixasDaVisao([[{ inicio: 0, fim: 1440 }]])).toEqual([{ inicio: 0, fim: 1440 }]); // só ele: fica
  expect(faixasDaVisao([])).toEqual([]);
  ```
- [ ] **Step 2: Rodar e ver falhar:** `pnpm --filter dominio test -- disponibilidade`. Esperado: FAIL, `faixasDaVisao` não existe.
- [ ] **Step 3: Implementar** `faixasDaVisao` e os quatro tipos acima.
- [ ] **Step 4: Rodar e ver passar:** `pnpm --filter dominio test -- disponibilidade` e `pnpm --filter contratos typecheck`. Esperado: PASS.
- [ ] **Step 5: Commit:** `6.319: os tipos da Visão do mês e a união das faixas das seções`.

### Task 2: API: a visão do mês e os livres de uma faixa

**Files:**
- Create: `apps/api/src/voluntariado/visao-do-mes.ts`
- Modify: `apps/api/src/voluntariado/rotas.ts` (duas rotas GET)
- Test: `apps/api/test/voluntariado-visao-do-mes.test.ts`

**Interfaces:**
- Consumes:
  - de `./leitura.ts`: `militaresDaArvoreNoMes(c, unidadeId, mes)` (as pessoas da lista, com `secao`, `voluntarioPjes` e `externo`), `blocosDaSecao(c, unidadeId, mes)` e `horaDe(min)`;
  - do motor: `faixasDaVisao` (Task 1) e `diasDoMes(mes)`;
  - de `contratos`: os tipos da Task 1 e `FaixaDeDisponibilidade`, para validar a faixa pedida.
- Produces:
  - `visaoDoMes(c: Consulta, unidadeId: string, mes: string): Promise<VisaoDoVoluntariado>`;
  - `livresNaFaixa(c: Consulta, unidadeId: string, faixa: FaixaDeDisponibilidade): Promise<LivreNaFaixa[]>`;
  - `contagemDoMes(c: Consulta, unidadeId: string, mes: string, gente: { lotados: string[]; externos: string[] }, faixas: Faixa[]): Promise<{ data: string; ordem: number; livres: number; livresPjes: number }[]>`. É a consulta da contagem, exportada para o teste do tráfego; `visaoDoMes` a usa;
  - `GET /api/unidades/:u/voluntariado/:mes/visao`, que devolve `VisaoDoVoluntariado`;
  - `GET /api/unidades/:u/voluntariado/:mes/visao/livres?data=AAAA-MM-DD&inicio=HH:MM&fim=HH:MM`, que devolve `LivreNaFaixa[]`.

**Regras das duas leituras:**
- **As pessoas** são as de `militaresDaArvoreNoMes`: os lotados entram como lotados e os que têm `externo` entram como externos.
- **As faixas da visão** são `faixasDaVisao` dos `blocosDaSecao` de cada seção distinta dos lotados. Os externos não trazem seção; é a mesma regra de `secoesDaLista`. As faixas saem em "HH:MM" por `horaDe`.
- **`dias` traz todos os dias do mês.** Cada um tem `livres` e `livresPjes` com um número por faixa, e 0 onde a consulta não trouxe linha.
- **Sem ninguém na lista**, a visão é `{ mes, faixas: [], dias: [] }`, sem consultar a contagem.
- **A contagem e a lista** usam a mesma CTE, com parâmetros (minutos, ids e datas). Ela vai abaixo porque é o centro da regra:
  ```sql
  with faixa as (select (n - 1)::int as ordem, inicio, fim from unnest($1::int[], $2::int[]) with ordinality as f(inicio, fim, n)),
  gente as (select id as militar_id, externo from unnest($3::uuid[], $4::boolean[]) as g(id, externo)),
  -- quem marcou a faixa inteira no dia: as marcações do dia unidas (as que se encostam e as que se sobrepõem) contêm a faixa
  cobertos as (
    select v.militar_id, v.data, f.ordem, f.inicio, f.fim
      from disponibilidade v join gente g on g.militar_id = v.militar_id join faixa f on v.inicio_min < f.fim and v.fim_min > f.inicio
     where v.data between $5::date and $6::date
     group by v.militar_id, v.data, f.ordem, f.inicio, f.fim
    having range_agg(int4range(v.inicio_min, v.fim_min)) @> int4range(f.inicio, f.fim)),
  livres as (
    select k.* from cobertos k join gente g on g.militar_id = k.militar_id
     where (not g.externo or exists (
              select 1 from vinculo_externo ve join unidade vu on vu.id = ve.unidade_id
               where ve.militar_id = k.militar_id and vu.caminho <@ (select caminho from unidade where id = $7)
                 and ve.desde <= k.data and (ve.ate is null or ve.ate >= k.data)))
       and not exists (select 1 from afastamento a where a.militar_id = k.militar_id and a.inicio <= k.data and a.fim >= k.data)
       -- qualquer alocação, da prévia em diante ou em rascunho, e o expediente sem escala: o turno que vira a meia-noite termina no dia seguinte
       and not exists (
             select 1 from alocacao a join turno t on t.id = a.turno_id
              where a.militar_id = k.militar_id and a.data between k.data - 1 and k.data
                and a.data + t.inicio < k.data + make_interval(mins => k.fim)
                and a.data + t.fim + case when t.fim <= t.inicio then interval '1 day' else interval '0' end > k.data + make_interval(mins => k.inicio)))
  ```
  - **Na visão**, a consulta termina em `select to_char(k.data, 'YYYY-MM-DD') as data, k.ordem, count(*)::int as livres, count(*) filter (where m.voluntario_pjes)::int as livres_pjes from livres k join militar m on m.id = k.militar_id group by k.data, k.ordem`. As datas `$5`–`$6` vão do dia 1 ao último dia do mês.
  - **Na lista**, a faixa é uma só e `$5 = $6` é o dia pedido. A consulta termina em `select k.militar_id from livres k`. As linhas viram `LivreNaFaixa` pelos dados de `militaresDaArvoreNoMes`, na ordem dela (decisão A4).
- **A guarda de acesso nas duas rotas** é `exigirLeituraDaEscala(c, u)`, a mesma da lista. Mês inválido dá 400 com a frase `MES_INVALIDO` já usada no arquivo.
- **Na rota da lista, a faixa pedida** passa por `FaixaDeDisponibilidade.safeParse({ data, inicio, fim })`.
  - Se falha, ou se `data` não é do mês do endereço, a resposta é 400 com `{ erro: 'Use um dia do mês e um horário válido.' }`.
  - A faixa não precisa ser uma das colunas da visão.

- [ ] **Step 1: Escrever os testes que falham** em `voluntariado-visao-do-mes.test.ts`.
  - **Cenário:** o mesmo esqueleto de `voluntariado-arvore-e-externos.test.ts` (`montarApi`, `inserir` e o helper `criar` com rastreio):
    - o 2º GB com a 1ª SB e a 2ª SB;
    - a 8ª SB num ramo de fora;
    - na 1ª SB, um serviço que considera o voluntariado, com turnos das 8h às 20h e das 20h às 8h, numa escala ativa, para que os blocos da 1ª SB sejam 0h–8h, 8h–20h e 20h–24h;
    - um militar `voluntario_pjes = true` e os outros `false`;
    - o mês de teste é dezembro de 2026.

  Os testes, um `it` cada (os nomes valem como estão):
  - `conta quem marcou a faixa inteira e não conta quem marcou só parte`: ALFA marca 480–1200 no dia 5 e BRAVO marca 480–840. A célula do dia 5, das 8h às 20h, tem `livres` 1, e a lista dela é `[ALFA]`.
  - `as marcações que se encostam ou se sobrepõem cobrem a faixa`: no dia 6, 480–840 + 840–1200; no dia 7, 480–720 + 600–1200. As duas células das 8h às 20h contam 1.
  - `escalado em qualquer parte da faixa não conta, inclusive em escala em rascunho`: há uma alocação das 8h às 20h do dia 8, numa escala **sem** linha em `escala_estado`. A célula do dia 8, das 8h às 20h, conta 0.
  - `o serviço que passa da meia-noite ocupa o começo do dia seguinte`: um turno das 20h às 8h do dia 4, e a marcação 0–480 do dia 5. A célula do dia 5, das 0h às 8h, conta 0.
  - `o serviço do último dia do mês anterior ocupa o dia 1`: um turno das 20h às 8h em 30/11, e a marcação 0–480 em 01/12. A célula conta 0.
  - `afastado no dia não conta, e o afastamento de um dia só tira só aquele dia`: um afastamento de 10/12 a 10/12 e marcações em 10/12 e em 11/12. A célula do dia 10 conta 0 e a do dia 11 conta 1.
  - `o externo só conta nos dias do vínculo aberto`: EXTERNO8 é da 8ª SB, com vínculo na 1ª SB de 10/12 a 20/12, e marca os dias 5, 15 e 25. Só o dia 15 conta. Na lista, `secao` é '8ª SB'.
  - `livresPjes conta só quem tem o atributo`: no dia 12, das 8h às 20h, dois livres, um deles PJES, dão `livres` 2 e `livresPjes` 1.
  - `as faixas são a união dos blocos das seções da lista`: a 2ª SB tem um serviço com turno das 7h às 19h. Lida do 2º GB, a visão traz 0h–7h, 0h–8h, 7h–19h, 8h–20h, 19h–24h e 20h–24h. Lida da 1ª SB, traz só os três blocos dela.
  - `dias traz todos os dias do mês, com zero onde ninguém está livre`: `dias.length` é 31. `dias[0]` tem `data` '2026-12-01'. Cada `livres` tem um número por faixa.
  - `sem ninguém na lista, a visão vem vazia`: numa unidade sem lotados, `{ mes, faixas: [], dias: [] }`.
  - `as rotas: quem escala e a unidade só de consulta leem; mês e faixa inválidos dão 400`:
    - `GET .../2026-12/visao` e `GET .../2026-12/visao/livres?data=2026-12-05&inicio=08:00&fim=20:00` dão 200 para `api.pedir('escalante', …)`;
    - as duas também dão 200 para a conta só de consulta, montada como em `so-consulta.test.ts`;
    - `api.pedir('semPapel', …)` dá 403, como a lista (`voluntariado.test.ts`);
    - `.../2026-13/visao` dá 400 com `MES_INVALIDO`;
    - `livres?data=2027-01-05&...` dá 400 com 'Use um dia do mês e um horário válido.';
    - `livres?...&inicio=20:00&fim=08:00` também dá 400.
  - `o tráfego: as consultas não crescem com os militares nem com as marcações`:
    - mede `noPedido(() => visaoDoMes(...))`, cria 200 militares com marcações em todos os dias e mede de novo: `consultas` é igual à de antes;
    - `noPedido(() => contagemDoMes(...))`, com os 200 militares, dá `consultas` 1 e `linhas` de no máximo `31 × faixas.length`.
- [ ] **Step 2: Rodar e ver falhar:** `pnpm --filter api test -- voluntariado-visao-do-mes`. Esperado: FAIL, `visaoDoMes` não existe.
- [ ] **Step 3: Implementar** `visao-do-mes.ts` com a CTE acima, e as duas rotas em `rotas.ts`, logo depois de `GET /unidades/:u/voluntariado/:mes`. O `r.use('/unidades/:u/voluntariado/*', sessao)` já cobre as rotas novas.
- [ ] **Step 4: Rodar e ver passar:**
  - `pnpm --filter api test -- voluntariado-visao-do-mes`;
  - os vizinhos: `pnpm --filter api test -- voluntariado`. A lista e o calendário não podem mudar.
  - Esperado: PASS.
- [ ] **Step 5: Commit:** `6.319: a API conta no banco os voluntários livres em cada dia e faixa, e lista os de uma faixa`.

### Task 3: Site: o botão no Voluntariado e a tela Visão do mês

**Files:**
- Modify: `apps/web/src/api/voluntariado.ts` (duas consultas)
- Create: `apps/web/src/routes/_app/voluntariado_.visao-do-mes.tsx` (endereço `/voluntariado/visao-do-mes`; o `routeTree.gen.ts` se refaz no build e entra no commit)
- Create: `apps/web/src/componentes/voluntariado/VisaoDoMes.tsx` (a grade no computador e os dias empilhados no celular)
- Create: `apps/web/src/componentes/voluntariado/LivresDaFaixa.tsx` (a lista ao lado)
- Modify: `apps/web/src/routes/_app/voluntariado.tsx` (o botão ao lado do campo Mês)
- Test: `apps/web/src/__testes__/voluntariado-visao-do-mes.test.tsx`

**Interfaces:**
- Consumes: as rotas e os tipos das Tasks 1 e 2.
- Produces:
  - `consultaVisaoDoMes(unidadeId: string, mes: string)`, com `queryKey: ['voluntariado', unidadeId, mes, 'visao']`;
  - `consultaLivresNaFaixa(unidadeId: string, faixa: FaixaDeDisponibilidade)`, com `queryKey: ['voluntariado', unidadeId, faixa.data.slice(0, 7), 'visao', faixa.data, faixa.inicio, faixa.fim]`.
  - As duas chaves começam por `'voluntariado'`, e o `alterarVoluntariado` já invalida esse começo ao salvar. Não é preciso mexer nele.

**Como a tela funciona:**
- **O endereço** é `/voluntariado/visao-do-mes?mes=AAAA-MM`.
  - Sem `mes`, vale a mesma regra do Voluntariado: o último mês visto (`mesLembrado`) ou, sem ele, o mês seguinte.
  - O primeiro trecho do endereço é `voluntariado`. Por isso a barreira do `_app` e o `TELAS_DE_LEITURA` já valem: o módulo é a Confecção, e a unidade só de consulta abre a tela.
- **O topo**, numa `Moldura` com título "Visão do mês" e `ajuda="voluntariado"`, traz:
  - o link "‹ Voluntariado", que leva a `/voluntariado?mes=`;
  - o `CampoDeMes`. Mudar o mês chama `lembrarMes` e navega, como no Voluntariado;
  - a chave "Só voluntários PJES", um `Checkbox` como o "Só quem marcou", que começa desligada;
  - a frase de apoio (Global Constraints).
- **No computador** há uma tabela: uma coluna por faixa e uma linha por dia.
  - O cabeçalho da coluna é `horarioDoTurno(inicio, fim)`.
  - A linha mostra o dia com dois dígitos e o dia da semana abreviado ("05 sáb"). O fim de semana tem o mesmo destaque do calendário do militar.
  - Cada célula é um botão com o número. O `aria-label` é "05/12, 8h às 20h: 3 livres", com "1 livre" no singular.
  - O número segue a chave: `livres` ou `livresPjes`.
  - O 0 tem destaque, com o tom de alerta já usado nas telas e `data-zero`.
  - A célula escolhida fica marcada, com `aria-pressed`.
  - Ao lado (`lg:grid-cols-[1fr_20rem]`) fica a lista da célula. Sem célula escolhida, aparece "Toque num número para ver quem está livre." no mesmo estilo tracejado do "Escolha um militar na lista.".
- **No celular** (`useEhCelular`), cada dia é um bloco com o rótulo do dia e as faixas em linha. Cada faixa mostra o horário e o número, com as mesmas regras da célula.
  - Tocar abre a lista no lugar da visão, com o link "‹ Visão do mês" no topo.
  - Voltar mostra a visão de novo, com o dia tocado no meio da tela (`scrollIntoView({ block: 'center' })`), como o Voluntariado faz ao voltar de um militar.
- **A lista** (`LivresDaFaixa`) é lida na hora do toque.
  - O título é "Livres em DD/MM, 8h às 20h".
  - Cada linha mostra o posto, o nome de guerra, a seção e a marca "PJES" para quem tem o atributo.
  - Com a chave ligada, ficam só os PJES. A lista é a mesma leitura, filtrada no site.
  - Cada nome é um `Link` para `/voluntariado` com `search={{ mes, militar: militarId }}`.
  - A lista vazia mostra "Ninguém livre neste horário.".
- **Os estados da leitura** seguem as telas vizinhas:
  - `Espera` enquanto lê;
  - `mensagemDe(erro)` em `role="alert"`;
  - a visão sem faixas mostra `Vazio` com o título "Nenhum militar neste mês" e a frase "Ninguém está lotado nesta seção no mês escolhido.", os mesmos do Voluntariado.
- **No Voluntariado**, o campo Mês e o botão ficam numa linha. O botão é um `Link` com aparência de botão, igual ao "‹ Militares", para `/voluntariado/visao-do-mes` com `search={{ mes }}` e o texto "Visão do mês". Ele aparece também para a unidade só de consulta.

- [ ] **Step 1: Ativar a skill `frontend-design:frontend-design`** antes de desenhar a tela. Siga os componentes e as cores que o site já usa (`Moldura`, `CampoDeMes`, `Checkbox`, os tons `text-alerta`, `border-linha`, `text-apagado`). Não há mockup.
- [ ] **Step 2: Escrever os testes que falham** em `voluntariado-visao-do-mes.test.tsx`, com `simularApi` e `abrir`.
  - **A visão de teste:** as faixas 8h–20h e 20h–24h e três dias:
    - no dia 1, `livres` [3, 0] e `livresPjes` [1, 0];
    - no dia 2, [1, 2] e [0, 2];
    - no dia 3, [0, 0] e [0, 0].
  - **A lista de teste:** dois livres fictícios, um com PJES e outro sem.
  - **A rota:** `simularApi` casa só pelo caminho. Um `GET .../visao/livres` serve todas as células, e o teste confere a busca pedida em `chamadasA`.

  Os testes:
  - `o botão "Visão do mês" do Voluntariado abre a visão no mesmo mês`: abre `/voluntariado?mes=MES`, toca no link "Visão do mês" e confere o endereço `/voluntariado/visao-do-mes?mes=MES`.
  - `a grade: uma coluna por faixa, uma linha por dia, o número de livres`: confere os cabeçalhos "8h às 20h" e "20h às 24h" e o botão com o nome "01/MM, 8h às 20h: 3 livres".
  - `o zero fica destacado`: a célula do dia 1, das 20h às 24h, tem `data-zero`, e a do dia 1, das 8h às 20h, não tem.
  - `a chave "Só voluntários PJES" refaz a contagem e o zero acompanha`: com a chave ligada, o dia 1 das 8h às 20h mostra 1, e o dia 2 das 8h às 20h mostra 0 com `data-zero`.
  - `tocar no número abre ao lado a lista dos livres`:
    - aparece o título "Livres em 01/MM, 8h às 20h", com posto, nome, seção e "PJES" no militar que tem o atributo;
    - a busca pedida tem `data=`, `inicio=08:00` e `fim=20:00`;
    - com a chave ligada, só o PJES fica na lista.
  - `a lista vazia diz que ninguém está livre`: a lista `[]` mostra "Ninguém livre neste horário.".
  - `tocar num nome volta ao Voluntariado com o militar aberto`: o endereço fica `/voluntariado?mes=MES&militar=<id>`.
  - `a unidade só de consulta abre a visão`: com `EU_EXEMPLO` com `soConsulta: true`, o botão aparece no Voluntariado e a visão abre.
  - `no celular, os dias ficam um embaixo do outro e a lista abre no lugar`: simule a largura de celular como fazem os testes do Voluntariado no celular. Tocar numa faixa mostra a lista com "‹ Visão do mês", e voltar mostra os dias de novo.
  - `sem ninguém no mês, o aviso da lista vazia`: a visão `{ mes, faixas: [], dias: [] }` mostra "Nenhum militar neste mês".
- [ ] **Step 3: Rodar e ver falhar:** `pnpm --filter web test -- voluntariado-visao-do-mes`. Esperado: FAIL.
- [ ] **Step 4: Implementar** as consultas, a rota, os dois componentes e o botão.
- [ ] **Step 5: Rodar e ver passar:**
  - `pnpm --filter web test -- voluntariado-visao-do-mes`;
  - os vizinhos: `pnpm --filter web test -- voluntariado`. O botão novo não pode quebrar os testes da tela.
  - Esperado: PASS.
- [ ] **Step 6: Commit:** `6.319: a tela Visão do mês, aberta pelo botão do Voluntariado`.

### Task 4: Verificação final

- [ ] **Step 1:** `pnpm test && pnpm typecheck`. Se a suíte inteira travar na máquina, rode os arquivos tocados e os vizinhos, e diga no resumo o que rodou.
- [ ] **Step 2:** `pnpm build:vercel` (mexeu na API e no site). Esperado: exit 0.
- [ ] **Step 3:** revisão do branch inteiro (Opus), com estes focos:
  - a CTE contra a Review Focus;
  - a rota da lista com faixa e mês inválidos;
  - o tráfego (nenhuma marcação chega à API);
  - a RN-146 intocada no calendário do militar.
