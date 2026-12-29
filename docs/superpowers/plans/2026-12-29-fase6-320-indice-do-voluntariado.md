# 6.320: Escolher militar, o índice do voluntariado e as horas voluntárias

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** no "Escolher militar", cada militar mostra dois números antes da barra de PJES ou de diárias:
- **o índice do voluntariado** (horas marcadas no mês ÷ horas escaladas em PJES e Diárias);
- **as horas voluntárias e, ao lado, as que caem em dias vermelhos.**

**Architecture:**
- **A API conta os minutos** numa leitura nova, em SQL, uma consulta só para todos os candidatos:
  - os marcados, que somam as marcações que ficaram e as que um serviço apagou (o registro da RN-146);
  - os que caem em dia vermelho;
  - os escalados em PJES e Diárias.
- **Os números vão em cada candidato**, junto com a contagem da barra (`extrasDoMes`).
- **O motor faz a conta do índice**, numa função pura. O site só formata e desenha.

**Tech Stack:** Hono + Postgres (PGlite nos testes), TypeScript em `contratos` e `dominio`, React no site.

**Spec:** item 272 do pool da VALIDAÇÃO, decidido pelo usuário em 29/12. As decisões e as propostas aprovadas estão abaixo; não há documento de design à parte.

## O que o usuário decidiu (29/12, item 272)

1. **Horas escaladas** são só as dos serviços do voluntariado: os PJES e as Diárias. O Pronto, o Saldo e o Expediente não entram.
2. **O período** é o mês da vaga, como a barra de hoje.
3. **Sem horas escaladas no mês**, a conta divide por 1. O índice fica igual ao total de horas de voluntariado.
4. **Horas de voluntariado** são todas as marcadas no mês, pelo militar ou pelo escalante por ele (correção, importação, militar trazido), inclusive as que viraram serviço.
5. **A ordem da lista não muda.** Continua quem tirou menos primeiro, quando a vaga é toda de um tipo. Os números são só apoio.
6. **Na mesma linha, antes da barra:** o índice ("4,0") e as horas ("96h · 32h").

Propostas da VALIDAÇÃO, aprovadas com o envio:

- **Onde aparecem:** os números aparecem quando a barra aparece (vaga de PJES ou Diária), nos quatro grupos: Da unidade, Externos, Acumulando e Em choque. Na vaga de Pronto, Saldo ou Expediente, não.
- **O que conta como "virou serviço":** somam as horas marcadas que ficaram e as que um serviço apagou (RN-146, pelo registro). As faixas são unidas por dia, e nada conta duas vezes.
- **Horas escaladas:** as mesmas alocações que a barra conta (os PJES e as Diárias do militar no mês), em horas.
- **Dias vermelhos:** sábado, domingo e os feriados do cadastro, da unidade e das de cima. A marca que passa da meia-noite conta cada parte no seu dia. A marcação já é guardada por dia, então isso sai sozinho.
- **Formato:**
  - o índice tem uma casa decimal, com vírgula ("4,0");
  - as horas são inteiras ("96h · 32h");
  - sem voluntariado, o índice é 0,0 e as horas, "0h · 0h".
- **A dica e o nome acessível.** A dica ao passar o mouse diz a conta por extenso, e o nome lido pelo leitor de tela inclui o mesmo texto: "Índice 4,0: 96 h de voluntariado ÷ 24 h escaladas em PJES e Diária em janeiro. 32 h em dias vermelhos (fins de semana e feriados)."
- **Só no "Escolher militar".** O Trocar serviço da Grade fica como está.

Decisões pequenas da PLANEJAMENTO (o executor não muda; o usuário pode corrigir):

- **B1. Os feriados são os da unidade da vaga e os das de cima**, para todos os candidatos, inclusive o externo e o do alcance. O dia é difícil para quem escala nessa unidade.
- **B2. As horas da tela são arredondadas para a hora mais próxima.** O índice usa os minutos exatos.
- **B3. A dica sem hora escalada** diz: "Índice 96,0: 96 h de voluntariado, sem horas escaladas em PJES e Diária em janeiro (a conta divide por 1). 32 h em dias vermelhos (fins de semana e feriados)."
- **B4. A hora escalada conta pela data da alocação**, como a barra, com a duração inteira do turno. O PJES das 20h às 8h do último dia do mês conta 12 h nesse mês.
- **B5. A API manda os números também ao Trocar da Grade**, porque é a mesma leitura de candidatos. A tela do Trocar não os mostra.

## Global Constraints

- **Uma consulta a mais por pedido**, qualquer que seja o número de candidatos, e só quando a faixa tem PJES ou Diária (`tiposExtras` não vazio, a mesma condição da barra). As marcações não vêm linha a linha para a API: o banco já devolve os minutos por militar.
- **A ordem dos candidatos não muda** (`ordemComExtras` fica como está).
- **Os textos são exatamente estes** (decisão do usuário e propostas aprovadas):
  - "4,0";
  - "96h · 32h";
  - a dica: "Índice 4,0: 96 h de voluntariado ÷ 24 h escaladas em PJES e Diária em janeiro. 32 h em dias vermelhos (fins de semana e feriados).";
  - o texto de B3.
- **O mês da dica** é `nomeDoMes(mes)` de `contratos`, em minúsculas.
- **Sem migração.** Os testes usam dados fictícios com `de_teste: true`, como em `escolher-extras-do-mes.test.ts`.

## Review Focus

1. **A mesma hora marcada que ficou e que também está no registro de apagadas** (o militar marcou de novo depois que o serviço saiu) conta uma vez só. (Tarefa 2)
2. **A marca das 20h às 8h de sexta para sábado** conta 4 h na sexta, fora do vermelho, e 8 h no sábado, no vermelho. (Tarefa 2)
3. **O feriado cadastrado numa unidade de cima** (o 2º GB, para a vaga da 1ª SB) é dia vermelho. O feriado de uma unidade irmã não é. (Tarefa 2)
4. **Com 0 hora escalada**, o índice é igual às horas marcadas e a dica diz B3. Com 0 hora marcada e 0 escalada, o índice é 0,0 e não dá erro de divisão. (Tarefas 1 e 3)
5. **Na faixa mista** (o Pronto e o JES) o número segue a barra. Com a etiqueta no Pronto, nem barra nem índice; trocando para o JES, os dois aparecem. (Tarefa 3)

---

### Task 1: Contratos e motor

**Files:**
- Modify: `pacotes/contratos/src/escala-do-mes.ts` (o tipo novo e o campo em `Candidato` e nos itens de `acumular`)
- Modify: `pacotes/dominio/src/voluntariado.ts` (a função do índice)
- Test: `pacotes/dominio/test/voluntariado.test.ts`

**Interfaces:**
- Produces (contratos):
  ```ts
  /** 6.320: o voluntariado do mês da vaga, em minutos: o marcado (o que ficou e o que um serviço apagou, RN-146), o que dele cai em dia vermelho (sábado, domingo e feriado) e o escalado em PJES e Diárias. */
  export type VoluntariadoDoCandidato = { marcado: number; emDiasVermelhos: number; escalado: number };
  ```
  - Ganha o campo opcional `voluntariadoDoMes?: VoluntariadoDoCandidato` em `Candidato`. Por isso vale também em `CandidatoEmChoque`.
  - Ganha o mesmo campo nos itens de `Candidatos['acumular']`.
  - O comentário diz: "vem junto com `extrasDoMes`; a tela o mostra só onde mostra a barra".
- Produces (dominio): `indiceDoVoluntariado(marcadoMin: number, escaladoMin: number): number` devolve as horas marcadas divididas pelas horas escaladas, ou divididas por 1 quando as escaladas são 0.

- [ ] **Step 1: Teste que falha** (`describe('indiceDoVoluntariado (6.320)')`):
  ```ts
  expect(indiceDoVoluntariado(96 * 60, 24 * 60)).toBe(4);
  expect(indiceDoVoluntariado(96 * 60, 0)).toBe(96);   // sem hora escalada, divide por 1
  expect(indiceDoVoluntariado(0, 0)).toBe(0);
  expect(indiceDoVoluntariado(30 * 60, 12 * 60)).toBe(2.5);
  ```
- [ ] **Step 2:** `pnpm --filter dominio test -- voluntariado` → FAIL.
- [ ] **Step 3: Implementar** a função e os tipos.
- [ ] **Step 4:** `pnpm --filter dominio test -- voluntariado` e `pnpm --filter contratos typecheck` → PASS.
- [ ] **Step 5: Commit:** `6.320: o tipo do voluntariado do candidato e a conta do índice`.

### Task 2: API: os minutos de cada candidato

**Files:**
- Create: `apps/api/src/escala/voluntariado-do-candidato.ts`
- Modify: `apps/api/src/escala/elegibilidade.ts`, no bloco `if (tirados)` (perto da linha 491), onde a contagem da barra entra em `aptos`, `emChoque` e `acumular`
- Test: `apps/api/test/escolher-indice-do-voluntariado.test.ts`

**Interfaces:**
- Produces: `voluntariadoDoMesDe(c: Consulta, militarIds: string[], mes: string, unidadeId: string): Promise<Map<string, VoluntariadoDoCandidato>>`.
  - Cada id vem no mapa, com zeros quando não há nada.
  - Lista vazia não consulta.
  - É uma consulta só.
- **Uso:** em `avaliarCandidatos`, só quando `tirados` existe. A leitura usa os mesmos ids de `extrasDoMesDe`, `v.data.slice(0, 7)` e `v.unidadeId`. O mapa vai em `x.voluntariadoDoMes` nos mesmos `[...aptos, ...emChoque, ...acumular]`.

**A consulta** é o centro da regra. Ela vai inteira aqui:

```sql
with marcas as (
  select militar_id, data, inicio_min as ini, fim_min as fim from disponibilidade
   where militar_id = any($1::uuid[]) and data >= $2::date and data < ($2::date + interval '1 month')
  union all
  -- o que um serviço apagou (RN-146): o registro guarda os pedaços em `antes`, [{ data, inicio: 'HH:MM', fim: 'HH:MM' }], com "24:00" no fim do dia
  select r.militar_id, (x->>'data')::date,
         split_part(x->>'inicio', ':', 1)::int * 60 + split_part(x->>'inicio', ':', 2)::int,
         split_part(x->>'fim', ':', 1)::int * 60 + split_part(x->>'fim', ':', 2)::int
    from registro_de_alteracao r cross join lateral jsonb_array_elements(r.antes) x
   where r.tipo = 'voluntariado_apagado' and r.militar_id = any($1::uuid[]) and r.data >= $2::date and r.data < ($2::date + interval '1 month')
),
-- as faixas de cada dia unidas: a hora que ficou e que também foi apagada (ou marcada de novo) conta uma vez
por_dia as (select militar_id, data, range_agg(int4range(ini, fim)) as faixas from marcas where fim > ini group by militar_id, data),
minutos as (select p.militar_id, p.data, sum(upper(f) - lower(f))::int as min from por_dia p cross join lateral unnest(p.faixas) f group by p.militar_id, p.data),
feriados as (
  select f.data from feriado f join unidade un on un.id = f.unidade_id join unidade alvo on alvo.id = $3
   where un.caminho @> alvo.caminho and f.data >= $2::date and f.data < ($2::date + interval '1 month')
),
marcado as (
  select militar_id, sum(min)::int as marcado,
         coalesce(sum(min) filter (where extract(isodow from data) in (6, 7) or data in (select data from feriados)), 0)::int as vermelho
    from minutos group by militar_id
),
escalado as (
  select a.militar_id, sum(extract(epoch from (t.fim - t.inicio + case when t.fim <= t.inicio then interval '24 hours' else interval '0' end)) / 60)::int as escalado
    from alocacao a join servico s on s.id = a.servico_id join turno t on t.id = a.turno_id
   where a.militar_id = any($1::uuid[]) and a.data >= $2::date and a.data < ($2::date + interval '1 month') and s.tipo in ('pjes', 'diaria')
   group by a.militar_id
)
select g.id as militar_id, coalesce(m.marcado, 0) as marcado, coalesce(m.vermelho, 0) as vermelho, coalesce(e.escalado, 0) as escalado
  from unnest($1::uuid[]) as g(id) left join marcado m on m.militar_id = g.id left join escalado e on e.militar_id = g.id
```

- [ ] **Step 1: Escrever os testes que falham.**
  - **Cenário:** o mesmo esqueleto de `escolher-extras-do-mes.test.ts`:
    - dezembro de 2026, com `fixarHoje('2026-12-17')`;
    - a seção com o Pronto (8h às 20h), o JES (PJES, 9h às 17h) e o Bioma (diária, 8h às 16h);
    - os helpers `criarServico`, `criarMilitar` e `tirou`;
    - um feriado cadastrado no 2º GB e outro numa unidade irmã da 1ª SB, para o caso de B1.

  Os testes, um `it` cada:
  - `soma as horas marcadas no mês, unindo as que se sobrepõem`: 8h–14h e 12h–20h no dia 2 (quarta) dão `marcado` 720. Uma marca em novembro não conta.
  - `as horas que um serviço apagou contam, e a hora que está nas duas não conta duas vezes`:
    - uma linha em `registro_de_alteracao` (`tipo` 'voluntariado_apagado', `militar_id`, `unidade_id`, `mes` '2026-12-01', `data` dia 3, `antes` `[{data:'2026-12-03', inicio:'20:00', fim:'24:00'}]`, `depois` `{servico:'Pronto', inicio:'20:00', fim:'08:00'}`) com a marcação 18h–22h do mesmo dia dá 360 min no dia 3;
    - um pedaço com `fim` '24:00' vira 1440.
  - `dias vermelhos: sábado, domingo e o feriado da unidade e das de cima`:
    - as marcações de 8 h no sábado 5, no domingo 6 e na terça 8 (feriado do 2º GB) dão `emDiasVermelhos` 1440;
    - a marcação de 8 h na quarta 9 (feriado só da unidade irmã) entra em `marcado` e não em `emDiasVermelhos`.
  - `a marca que passa da meia-noite conta cada parte no seu dia`: 20h–24h na sexta 4 e 0h–8h no sábado 5 dão 240 min fora do vermelho e 480 min dentro.
  - `escalado: só PJES e Diárias do mês, com a duração do turno`:
    - um JES de 8 h e um Bioma de 8 h dão `escalado` 960;
    - um Pronto no mês não muda o número;
    - um PJES das 20h às 8h no dia 31 conta 720;
    - uma alocação de PJES em novembro não conta.
  - `os números vêm nos quatro grupos quando a faixa tem PJES ou Diária, e não vêm na faixa só de Pronto`:
    - na vaga do JES, `voluntariadoDoMes` está em `aptos`, no externo, em `emChoque` e em `acumular`;
    - na vaga só do Pronto, o campo não existe em ninguém.
  - `a ordem dos candidatos não muda`: os nomes de `aptos` saem na mesma ordem de antes, para o mesmo cenário. Isto é, quem tirou menos vem primeiro, mesmo que o índice dele seja menor.
  - `o tráfego: uma consulta a mais, qualquer que seja o número de candidatos`. Mede `noPedido` de `avaliarCandidatos` na vaga do JES, cria 50 militares com marcações e alocações e mede de novo: as `consultas` são as mesmas.
- [ ] **Step 2:** `pnpm --filter api test -- escolher-indice-do-voluntariado` → FAIL.
- [ ] **Step 3: Implementar** `voluntariado-do-candidato.ts`, com a consulta acima, e o uso em `elegibilidade.ts`.
- [ ] **Step 4:**
  - `pnpm --filter api test -- escolher-indice-do-voluntariado`;
  - os vizinhos: `pnpm --filter api test -- escolher` e `pnpm --filter api test -- trocar`. O Trocar continua igual, só com o campo a mais.
  - Esperado: PASS.
- [ ] **Step 5: Commit:** `6.320: a API conta as horas de voluntariado, as de dia vermelho e as escaladas em PJES e Diárias de cada candidato`.

### Task 3: Site: o índice e as horas antes da barra

**Files:**
- Create: `apps/web/src/lib/indice-do-voluntariado.ts` (os textos)
- Create: `apps/web/src/componentes/escala-do-mes/IndiceDoVoluntariado.tsx`
- Modify: `apps/web/src/componentes/escala-do-mes/EscolherMilitar.tsx`
- Test: `apps/web/src/__testes__/escolher-militar-indice.test.tsx` e `apps/web/src/__testes__/indice-do-voluntariado.test.ts`

**Interfaces:**
- Produces (lib):
  - `textoDoIndice(v: VoluntariadoDoCandidato): string`: "4,0". Usa `indiceDoVoluntariado` do motor e `toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })`.
  - `textoDasHoras(v: VoluntariadoDoCandidato): string`: "96h · 32h", com as horas arredondadas (B2).
  - `dicaDoIndice(v: VoluntariadoDoCandidato, mes: string): string`: a frase exata da dica, ou a de B3 quando `escalado` é 0.
- Produces (componente): `IndiceDoVoluntariado({ v, mes }: { v: VoluntariadoDoCandidato; mes: string })`.
  - Segue o padrão da `BarraComparativa`: um `span` com `title` e `aria-label` iguais à dica e `role="img"`.
  - Dentro ficam o índice em `font-cond font-semibold` e as horas em `text-apagado text-xs`. Os dois são `aria-hidden`.
- **Em `EscolherMilitar.tsx`:**
  - `barraDaEscolha` ganha o segundo parâmetro `voluntariado?: VoluntariadoDoCandidato`. Com a escolha e o voluntariado, devolve `<span className="flex items-center gap-2"><IndiceDoVoluntariado …/><BarraComparativa …/></span>`. Sem a escolha, `null`, como hoje.
  - As três chamadas passam o voluntariado: `itemDe`, o Acumulando e o `barraDoServico` do Em choque, com `c.voluntariadoDoMes`.
  - O `TrocarServico` da Grade não muda (B5).
  - Como o índice tem nome acessível próprio dentro do botão, o nome do cartão passa a incluir a dica. Os `sr-only` de hoje ficam como estão.

- [ ] **Step 1: Testes que falham.**
  - **Em `indice-do-voluntariado.test.ts`:**
    - `textoDoIndice({ marcado: 5760, emDiasVermelhos: 1920, escalado: 1440 })` → '4,0';
    - `textoDoIndice({ marcado: 1800, emDiasVermelhos: 0, escalado: 720 })` → '2,5';
    - `textoDoIndice({ marcado: 0, emDiasVermelhos: 0, escalado: 0 })` → '0,0';
    - `textoDasHoras({ marcado: 5760, emDiasVermelhos: 1920, escalado: 1440 })` → '96h · 32h';
    - `textoDasHoras({ marcado: 90, emDiasVermelhos: 0, escalado: 0 })` → '2h · 0h' (arredonda);
    - `dicaDoIndice(..., '2027-01')` → a frase exata da proposta;
    - com `escalado` 0, a frase de B3.
  - **Em `escolher-militar-indice.test.tsx`**, montado como `escolher-militar-extras.test.tsx` (os mesmos `simularApi` e a abertura da janela), com `voluntariadoDoMes` nos candidatos:
    - `o índice e as horas aparecem antes da barra, na mesma linha, nos quatro grupos`: em Da unidade, Externos, Acumulando e Em choque, há `getByRole('img', { name: /^Índice 4,0: 96 h de voluntariado ÷ 24 h escaladas em PJES e Diária em/ })` e os textos "4,0" e "96h · 32h". No DOM, o índice vem antes da barra.
    - `o nome do cartão inclui a dica`: `getByRole('button', { name: /Índice 4,0/ })` em Da unidade.
    - `sem hora escalada, a dica diz que a conta divide por 1`.
    - `sem a barra, sem o índice`: com a etiqueta no Pronto, na faixa mista, não há "Índice". Trocando a etiqueta para o JES, aparece.
    - `a ordem da lista é a da API`: os nomes na ordem em que vieram, mesmo com índices em ordem diferente.
- [ ] **Step 2:** `pnpm --filter web test -- indice-do-voluntariado escolher-militar-indice` → FAIL.
- [ ] **Step 3: Implementar** a lib, o componente e as três chamadas.
- [ ] **Step 4:**
  - `pnpm --filter web test -- indice-do-voluntariado escolher-militar-indice`;
  - os vizinhos: `pnpm --filter web test -- escolher-militar` e `pnpm --filter web test -- grade-trocar`.
  - Esperado: PASS.
- [ ] **Step 5: Commit:** `6.320: o Escolher militar mostra o índice do voluntariado e as horas antes da barra`.

### Task 4: Verificação final

- [ ] `pnpm test && pnpm typecheck`. Se a suíte inteira travar, rode os arquivos tocados e os vizinhos e diga o que rodou.
- [ ] `pnpm build:vercel`, com exit 0.
- [ ] Revisão do branch (Opus), com estes focos:
  - a consulta contra a Review Focus;
  - a ordem da lista intocada;
  - o Trocar da Grade sem mudança visível.
