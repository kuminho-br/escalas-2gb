# 6.98.6: a adaptação e a trava do item (plano de implementação)

> **Para quem executa:** use superpowers:executing-plans (ou superpowers:subagent-driven-development) e siga as tarefas na ordem. Os passos usam caixas (`- [ ]`).

**Objetivo:** a unidade de baixo adapta, item por item, o serviço, a guarnição ou a escala que recebe de cima. A adaptação vale de um mês em diante e não muda o item de cima nem o que já foi lançado. A unidade de cima trava um item só, além do tema inteiro (6.98.2). Enquanto a trava estiver, a adaptação fica guardada, sem valer.

**Arquitetura:**
- **A adaptação é uma cópia do item inteiro**, gravada na unidade de baixo, com o elo para o item de origem (`adapta_id`) e a vigência (`adaptacao_desde`, `adaptacao_ate`). É a única linha que a herança copia (escolha de base 1 da spec).
- **A troca acontece na leitura:**
  - nas listas, pelo encobrimento (`cadastros/heranca.ts`): a adaptação em vigor encobre a origem pelo elo, e não só pelo nome;
  - nas leituras do mês, por duas funções do banco (`servico_em_vigor` e `guarnicao_em_vigor`). Assim, a escala herdada do GB, que guarda os ids do GB, passa a dar à 1ª SB o serviço e a guarnição adaptados, só no mês em que a adaptação vale.
- **Nenhum id gravado muda.** As alocações, a composição da escala do GB e os vínculos continuam como estão.

**Tecnologia:** Hono e Postgres (PGlite nos testes), React e TanStack Query, contratos zod e Vitest.

**Desenho:** `docs/superpowers/specs/2026-12-01-heranca-de-configuracoes-design.md` (parte 6.98.6; decisões 2, 8, 9, 15 e 16 da ideia `docs/ideias/heranca-de-configuracoes.md`). Esta parte se apoia na 6.98.2 (`travas/travas.ts`), na 6.98.3 (a unidade nas tabelas do mês), na 6.98.4 (`escala/unidade-do-mes.ts`) e na 6.98.5 (`cadastros/heranca.ts`).

**Branch:** `fase6-98-6-adaptacao`, a partir da `main`. **Migração 0067** (`apps/api/banco/migracoes/0067_adaptacao.sql`).

## Escolhas desta parte (da PLANEJAMENTO; a revisão confere)

1. **A adaptação é do item inteiro** (escolha de base 2 da spec, sem resposta do usuário ainda). A cópia deixa de acompanhar o de cima. O aviso de mudança é da 6.98.7.
2. **O que se adapta:** serviço (com os turnos), guarnição (com a versão em vigor e a composição) e escala (com a composição, os vínculos e a ordem em vigor).
   - **Ficam de fora:**
     - feriados e funções, que embaixo não têm o que adaptar;
     - equipes, que têm o jeito próprio desde a 6.98.1;
     - regras, ajuda e endereço, em que a unidade mais próxima já vence;
     - a escala dos oficiais (rodada de cotas), que não desce.
3. **A vigência é por mês:** do mês de início até o último mês em vigor. O mês de início é o mês atual ou um seguinte.
   - **A adaptação não começa num mês com algo já lançado.** Se a origem já tem lançamento nesse mês ou depois, a API recusa e diz o primeiro mês possível.
   - Desfazer segue a mesma regra: a adaptação deixa de valer de um mês em diante e não apaga o passado. Se ela ainda não começou a valer, desfazer a apaga.
4. **A trava suspende a adaptação a partir do mês seguinte ao da marcação**, para o mês corrente (que pode já ter escala lançada) não mudar. Tirada a trava, a adaptação volta no mês seguinte ao da retirada. A recusa na gravação (6.98.2) continua imediata.
5. **O item próprio de mesmo nome (6.98.5) também fica guardado** quando o item de cima está travado. Sem isso, a trava se contornaria pelo nome.
6. **Desfazer a adaptação é aceito mesmo sob trava:** desfazer só aproxima a unidade do que vem de cima.
7. **A trava do item é marcada na unidade dona do item.** Vale para as de baixo, como a do tema.
   - **Tema travado na dona:** o item novo criado ali nasce com a trava própria, marcada por quem travou o tema (decisão 15).
   - **Com o tema travado não há exceção por item** (decisão 16): não se trava nem se tira a trava de um item só.

## Restrições globais

- **Nenhum id já gravado muda:** nas alocações, na composição da escala de cima, nos vínculos, nas cotas e na meta. A troca é só na leitura.
- **O que fica como está (de propósito):**
  - a importação (`importacao/*`);
  - a escala dos oficiais (`oficiais/*`);
  - a ficha da escala de cima mostra a composição como a dona gravou.
- **O administrador nunca é travado.** Ele adapta e grava sob qualquer trava, como na 6.98.2.
- O escalante nunca é bloqueado de fechar a escala: a trava só tira botões de configuração.
- O painel do dia mantém o teto de consultas do teste atual (42/44). As funções do banco rodam dentro das consultas que já existem.
- Os testes usam nomes fictícios e matrículas `100xxx-x`. Árvore dos testes: CBMPE > GB > 1ª SB e 2ª SB, e o 3º GB irmão do GB.
- **Textos exatos** (`<mês>` = `mesPorExtenso` de `contratos/comum.ts`, por exemplo "janeiro de 2027"):

  **Adaptar**
  - `'Só uma unidade abaixo da dona adapta o cadastro.'` (400)
  - `'A escala dos oficiais não desce e não se adapta.'` (400)
  - `'A adaptação vale a partir deste mês ou de um mês seguinte.'` (400)
  - `'Esta unidade já adaptou este cadastro.'` (409)
  - `'Já há escala lançada com este cadastro em <mês>. A adaptação pode valer a partir de <mês seguinte>.'` (409)
  - `'Esta guarnição não tem versão em vigor em <mês>.'` (400)

  **Desfazer a adaptação**
  - `'Este cadastro não é uma adaptação.'` (400)
  - `'Esta adaptação já foi desfeita.'` (409)
  - `'A adaptação deixa de valer a partir deste mês ou de um mês seguinte.'` (400)
  - `'Já há escala lançada com a adaptação em <mês>. Ela pode deixar de valer a partir de <mês seguinte>.'` (409)
  - `'A adaptação já é usada em outro cadastro. Escolha um mês depois de <mês de início>.'` (409)

  **Trava do item**
  - `'Só serviços, guarnições e escalas se travam item a item.'` (400)
  - `'Este cadastro não é desta unidade.'` (400)
  - `'Este item já está travado.'` (409)
  - `'Este item não está travado.'` (404)
  - `'O tema inteiro já está travado nesta unidade.'` (409, ao travar)
  - `'Com o tema travado, nenhum item fica de fora. Tire a trava do tema primeiro.'` (409, ao tirar)

  **Tela**
  - botão `Adaptar para <sigla>`
  - aviso `Adaptado de <nome> (<sigla>). Vale de <mês> em diante.`, ou `Vale de <mês> a <mês>.` quando desfeita
  - aviso `Guardada a partir de <mês>: <sigla> travou o cadastro de origem. Enquanto a trava estiver, vale o de <sigla>.`
  - botão `Desfazer a adaptação`
  - botões `Travar este item` e `Tirar a trava deste item`
  - nota `O tema inteiro está travado nesta unidade.`
  - marcas nas listas: `adaptado de <sigla>` e `guardado`

## A regra do encobrimento, com a adaptação (substitui a da 6.98.5)

Para a unidade U no mês M, os candidatos são os itens da U e os das unidades acima dela. Cada candidato sabe:

- **`apto`:** ativo (como na 6.98.5) e em vigor em M. O item que não é adaptação está sempre em vigor. A adaptação está em vigor quando `adaptacao_desde <= M` e (`adaptacao_ate` é nulo ou `>= M`).
- **`travadoPor`:** a sigla da unidade cuja trava alcança o item para U em M (pela função `trava_que_suspende`, Tarefa 1). Só vale para item de cima; o próprio tem sempre `null`.

Os grupos juntam os itens de mesmo nome normalizado **e** os ligados pelo elo `adaptaId` (a adaptação e a sua origem, mesmo com outro nome). Em cada grupo:

1. **Se algum item de cima está travado,** vence o travado mais alto (menor nível). Todo item próprio do grupo sai com `guardadoPor` = a `travadoPor` do vencedor.
2. **Senão,** vence o primeiro item `apto`, do mais próximo para o mais distante.
3. **O resultado tem:**
   - todos os itens da própria U, como hoje;
   - mais o vencedor, se ele vier de cima.

**`paraLeitura`** (as leituras do mês que escolhem um item pelo nome) lê, em cada grupo, os itens visíveis que são `apto` e não estão guardados. Quando o grupo não tem nenhum assim, lê todos os visíveis dele, como a 6.98.5 fazia com o grupo sem ativo.

## Pontos de revisão

1. **O mês anterior ao início:** a 1ª SB adapta o Pronto do GB a partir de janeiro. Em dezembro, a Grade e a pré-escala da 1ª SB usam o Pronto do GB; em janeiro, os turnos adaptados. O GB e a 2ª SB não mudam em nenhum mês. *(teste na T4)*
2. **A trava marcada com a adaptação em vigor:** o GB trava o Pronto em 10/01. Janeiro segue com a adaptação; em fevereiro vale o do GB. O GB tira a trava em 05/03: março segue com o do GB, e a adaptação volta em abril. *(teste na T1 e na T4)*
3. **Adaptar outra vez depois de desfazer, com o mesmo nome:** recusa com a frase de nome repetido que o banco já dá. A tela sugere outro nome. *(teste na T3)*
4. **Desfazer num mês com lançamento:** 409, com o primeiro mês possível. *(teste na T3)*
5. **A adaptação de uma adaptação** (CBMPE → GB → 1ª SB): a 1ª SB lê a dela; a 2ª SB lê a do GB. *(teste na T1)*

---

### Tarefa 1: a migração 0067 e as funções do banco

**Arquivos:**
- Criar: `apps/api/banco/migracoes/0067_adaptacao.sql`
- Testar: `apps/api/test/adaptacao-banco.test.ts` (novo)

**Interfaces:**
- Produz (no banco):
  - colunas `adapta_id uuid references <a própria tabela> (id)`, `adaptacao_desde date` e `adaptacao_ate date` em `servico`, `guarnicao` e `escala`;
  - as funções `trava_que_suspende`, `servico_em_vigor`, `guarnicao_em_vigor` e `servicos_da_escala`;
  - o índice `trava_ativa_do_item`.

- [ ] **Passo 1: escrever os testes que falham** em `adaptacao-banco.test.ts`, com o banco migrado e a árvore dos testes:
  - `servico_em_vigor(pronto_gb, sb1, '2026-12-01')` = `pronto_gb`, e com `'2027-01-01'` = `pronto_sb1` (adaptação da 1ª SB com `adaptacao_desde = 2027-01-01`);
  - com `adaptacao_ate = 2027-02-01`: março devolve `pronto_gb`;
  - para `sb2` em janeiro: `pronto_gb`;
  - cadeia (ponto 5): `servico_em_vigor(pronto_cbmpe, sb1, jan)` = a da 1ª SB, e para `sb2` = a do GB;
  - trava do item no `pronto_gb`, marcada em `2027-01-10` (pelo `marcada_em`): janeiro devolve a adaptação e fevereiro devolve `pronto_gb`. Com `retirada_em = 2027-03-05`: março devolve `pronto_gb` e abril a adaptação (ponto 2);
  - trava do tema `servicos` no GB, marcada em dezembro: a adaptação da 1ª SB não vale em janeiro;
  - a adaptação com `ativo = false` não vale;
  - `servicos_da_escala(escala_gb, sb1, '2027-01-01')` traz `pronto_sb1` na ordem do `pronto_gb`;
  - o índice: duas travas ativas no mesmo item recusam; uma retirada e uma ativa, aceitam;
  - o check: `item_id` com assunto `feriados` recusa.

- [ ] **Passo 2: rodar** `pnpm --filter api test adaptacao-banco`. Esperado: FAIL (colunas e funções não existem).

- [ ] **Passo 3: escrever `0067_adaptacao.sql`**, idempotente, numa transação, sem o prefixo do esquema e com o comentário de cabeçalho no padrão das outras:

  **As colunas, nas três tabelas**
  - `adapta_id`, `adaptacao_desde` e `adaptacao_ate`, as duas datas com dia 1;
  - check `(adapta_id is null) = (adaptacao_desde is null)`;
  - check `adaptacao_ate is null or adaptacao_ate >= adaptacao_desde`;
  - índice único `<tabela>_adaptacao_aberta on <tabela> (unidade_id, adapta_id) where adapta_id is not null and adaptacao_ate is null`.

  **A trava do item**
  - check `trava_item_do_assunto`: `item_id is null or assunto in ('servicos', 'guarnicoes', 'escalas')`;
  - índice único `trava_ativa_do_item on trava (item_id) where item_id is not null and retirada_em is null`.

  **As funções**
  - `trava_que_suspende(assunto text, item uuid, para uuid, mes date) returns text` (language sql, stable):
    - devolve a sigla da unidade da trava mais alta que suspende o item para a unidade `para` no mês. Sem trava, `null`;
    - a trava conta quando:
      - a unidade dela está estritamente acima de `para`;
      - é a do item (`t.item_id = item`) ou a do tema (`t.item_id is null and t.assunto = assunto`);
      - `mes >= date_trunc('month', t.marcada_em at time zone 'America/Recife') + interval '1 month'`;
      - e `t.retirada_em is null or mes <= date_trunc('month', t.retirada_em at time zone 'America/Recife')`.
  - `servico_em_vigor(item uuid, unidade uuid, mes date) returns uuid` (plpgsql, stable):
    - começa em `item` e repete até 10 vezes: procura a adaptação do item atual feita pela `unidade` ou por uma unidade acima dela;
    - a adaptação serve quando está em vigor em `mes`, está ativa (`x.ativo`) e `trava_que_suspende('servicos', atual, x.unidade_id, mes) is null`;
    - entre as que servem, fica a da unidade mais próxima (maior `nlevel`);
    - para quando não acha nenhuma e devolve o item atual.
  - `guarnicao_em_vigor(...)`: igual, com `'guarnicoes'` e sem a condição de ativo. A versão da guarnição já diz se ela está ativa no mês.
  - `servicos_da_escala(escala uuid, unidade uuid, mes date) returns table (servico_id uuid, ordem int)`: `select servico_em_vigor(es.servico_id, unidade, mes), es.ordem from escala_servico es where es.escala_id = escala`.

- [ ] **Passo 4: rodar o teste.** Esperado: PASS. Rodar também `pnpm --filter api test migracoes` (ou o teste que confere a sequência das migrações).

- [ ] **Passo 5: commit** `6.98.6: a migração da adaptação e da trava do item, com as funções que dizem o que vale no mês`.

---

### Tarefa 2: o encobrimento com a adaptação e a trava

**Arquivos:**
- Mudar: `apps/api/src/cadastros/heranca.ts` (`Candidato`, `encobrir`, `candidatos`, `paraLeitura`)
- Mudar: `apps/api/src/cadastros/servicos.ts` (`carregarServicos`), `cadastros/guarnicoes.ts` e `cadastros/escalas.ts` (as listas)
- Mudar: `pacotes/contratos/src/servicos.ts`, `guarnicoes.ts` e `escalas.ts`
- Testar: `apps/api/test/heranca.test.ts` (casos novos) e `apps/api/test/cadastros-descem.test.ts`

**Interfaces:**
- Consome: as colunas e `trava_que_suspende` (Tarefa 1).
- Produz:
  - `Candidato` ganha `adaptaId: string | null`, `apto: boolean` e `travadoPor: string | null`;
  - `encobrir<T extends Candidato>(itens: T[]): (T & { guardadoPor: string | null })[]`;
  - `candidatos(c, tipo, unidadeId, mes?, junto?)`: `mes` passa a valer para os três tipos (padrão: o mês de hoje), para saber o que está em vigor;
  - nos contratos, opcionais nas linhas das três listas (ausente = próprio sem adaptação), no mesmo jeito do `herdadoDe`:
    - `adaptacao?: { origemId: string; de: string; desde: string; ate: string | null } | null` (`de` = sigla da dona da origem; meses `aaaa-mm`);
    - `guardadoPor?: string | null`.

- [ ] **Passo 1: escrever os testes que falham.**

  Em `heranca.test.ts`, `encobrir` puro:
  - adaptação apta com outro nome encobre a origem pelo elo;
  - adaptação com `apto = false` (antes do início) não encobre: aparecem as duas;
  - origem travada vence, e o próprio de mesmo nome sai com `guardadoPor = 'GB'`;
  - dois travados (CBMPE e GB): vence o do CBMPE;
  - `paraLeitura`: um grupo com o próprio guardado lê só o de cima.

  Em `cadastros-descem.test.ts`, pela rota:
  - a lista de serviços da 1ª SB em dezembro mostra o Pronto do GB e a adaptação (com `adaptacao.desde = '2027-01'`);
  - em janeiro (`?mes=2027-01`, se a lista aceita mês; senão, `fixarHoje` em janeiro) mostra só a adaptação;
  - com a origem travada (marcação em dezembro), em janeiro aparecem as duas, e a adaptação sai com `guardadoPor`.

- [ ] **Passo 2: rodar** `pnpm --filter api test heranca cadastros-descem`. Esperado: FAIL.

- [ ] **Passo 3: implementar.**
  - **`candidatos`** calcula na mesma consulta:
    - `x.adapta_id as "adaptaId"`;
    - o `apto` (o ativo de hoje, junto com a vigência em `$2`);
    - `case when un.id = alvo.id then null else trava_que_suspende('<assunto>', x.id, alvo.id, $2) end as "travadoPor"` (assunto: `servicos`, `guarnicoes` ou `escalas`).
  - **`encobrir`** monta os grupos com um union-find simples (nome normalizado e elo) e aplica a regra do alto do plano.
  - **As listas** preenchem `adaptacao` com a sigla da dona da origem (uma junção a mais na mesma consulta, sem consulta nova).

- [ ] **Passo 4: rodar** os testes acima e os da 6.98.5 (`pnpm --filter api test heranca cadastros-descem painel`). Esperado: PASS, e o painel do dia no mesmo teto.

- [ ] **Passo 5: commit** `6.98.6: o encobrimento conhece a adaptação em vigor e a trava de cima`.

---

### Tarefa 3: adaptar, desfazer e travar o item, pela API

**Arquivos:**
- Criar: `apps/api/src/cadastros/adaptacao.ts` (as rotas e a cópia)
- Mudar:
  - `apps/api/src/travas/travas.ts`: o POST e o DELETE com item, a `travaDoItem`, e `travarSeOTemaEstiver(tx, assunto, unidadeId, itemId)`;
  - os POST de criação em `cadastros/servicos.ts`, `cadastros/guarnicoes.ts` e `cadastros/escalas.ts`, que chamam `travarSeOTemaEstiver`;
  - os GET das fichas (`/servicos/:id`, `/guarnicoes/:id` e `/escalas/:id`);
  - `apps/api/src/app.ts` (montar as rotas).
- Mudar: `pacotes/contratos/src/travas.ts` (`NovaTrava` ganha `itemId?: uuid`) e um `pacotes/contratos/src/adaptacao.ts` novo (`NovaAdaptacao` e `DesfazerAdaptacao`)
- Testar: `apps/api/test/adaptacao.test.ts` e `apps/api/test/travas-do-item.test.ts` (novos)

**Interfaces:**
- **Rotas:**
  - `POST /servicos/:id/adaptar`, `POST /guarnicoes/:id/adaptar` e `POST /escalas/:id/adaptar`:
    - corpo `NovaAdaptacao = { unidadeId: uuid; desde: 'aaaa-mm'; nome?: string }`;
    - devolve `201 { id }` (o id da cópia).
  - `POST /servicos/:id/desfazer-adaptacao`, e o mesmo nas guarnições e nas escalas:
    - corpo `DesfazerAdaptacao = { desde: 'aaaa-mm' }` (o primeiro mês sem a adaptação);
    - devolve `200 { id, apagada: boolean }`.
  - `POST /unidades/:u/travas` com `{ assunto, itemId }` e `DELETE /unidades/:u/travas/:assunto?item=<id>`.
- **Na ficha das três** (contratos opcionais):
  - `adaptacao` (como nas listas);
  - `adaptacaoDaUnidade?: { id: string } | null`: a adaptação aberta que a unidade que lê já fez deste item;
  - `guardada?: { por: string; aPartirDe: string } | null`: a trava ativa que vai suspender a adaptação, e desde que mês;
  - `trava?: { travadoPor: { unidadeId: string; rotulo: string } | null; travaPropria: boolean; temaTravado: boolean; podeTravar: boolean }`;
  - `podeAdaptar?: boolean`.

- [ ] **Passo 1: escrever os testes que falham.**

  Em `adaptacao.test.ts`:
  - **A adaptação aceita:** o auxiliar da 1ª SB (CADASTRO) adapta o Pronto do GB a partir de janeiro. A cópia tem os turnos iguais, `adapta_id`, `adaptacao_desde = 2027-01-01` e a 1ª SB como dona. O Pronto do GB não muda.
  - **A guarnição:** a cópia tem uma versão com `vigencia_desde = desde`, igual à versão em vigor no mês, com a composição.
  - **A escala:** a cópia tem a composição com os mesmos ids, e a versão dos vínculos e a da ordem em vigor, com vigência `desde`.
  - **As recusas da adaptação, uma por frase:**
    - dona ou unidade de fora: 400;
    - escala de rodada de cotas: 400;
    - mês passado: 400;
    - segunda adaptação aberta: 409;
    - alocação da 1ª SB com o Pronto do GB em janeiro: 409, com "fevereiro de 2027";
    - guarnição sem versão em vigor: 400;
    - tema `servicos` travado no GB: 409 `Travado por …`;
    - trava do item no Pronto do GB: 409 `Travado por …`;
    - o administrador passa por cima das duas travas.
  - **Desfazer:**
    - antes do início, apaga (`apagada: true`);
    - depois, grava `adaptacao_ate = desde - 1 mês`;
    - com a adaptação usada numa cota da 1ª SB, desfazer antes do início dá 409;
    - com lançamento na adaptação em fevereiro, desfazer em fevereiro dá 409 com "março de 2027" (ponto 4);
    - sob trava, desfazer é aceito.
  - **Ponto 3:** adaptar de novo com o mesmo nome dá 409 de nome repetido, e com `nome` novo dá 201.
  - **A ficha:**
    - a do Pronto do GB lida pela 1ª SB traz `podeAdaptar: true` e, depois de adaptar, `adaptacaoDaUnidade`;
    - com a trava do item, traz `trava.travadoPor` e `podeAdaptar: false`.

  Em `travas-do-item.test.ts`:
  - o gestor do GB trava e tira a trava do Pronto do GB;
  - o auxiliar recebe 403 `Só o gestor trava a configuração.`;
  - a recusa de cada frase da trava do item;
  - com o tema travado no GB, o serviço novo do GB nasce com a trava própria, com `marcada_por` = quem travou o tema (decisão 15). Tirada a trava do tema, o item continua travado;
  - com o tema travado, travar ou tirar a trava de um item dá 409 (decisão 16);
  - a lista `GET /unidades/:u/travas` não muda (só o tema).

- [ ] **Passo 2: rodar** `pnpm --filter api test adaptacao travas-do-item`. Esperado: FAIL.

- [ ] **Passo 3: implementar** `adaptacao.ts`.
  - **As conferências do adaptar, nesta ordem:**
    1. o item existe;
    2. a `unidadeId` está estritamente abaixo da dona;
    3. a escala não é de rodada de cotas;
    4. `exigirPapel(c, unidadeId, CADASTRO)`;
    5. `exigirSemTrava(c, unidadeId, assunto)` e a `travaDoItem` (o administrador passa);
    6. o mês;
    7. a adaptação aberta;
    8. os lançamentos.
  - **Os lançamentos:** o último mês com alocação que usa a origem (`servico_id`, `guarnicao_id` ou `escala_id`), na `unidadeId` ou numa unidade abaixo dela. Na escala, também o `escala_estado`.
  - **A cópia** grava numa transação (`comUsuario`) e chama `travarSeOTemaEstiver`. O nome repetido sai pelo `respostaDoErroDoBanco`. Ela copia:
    - todas as colunas do item, menos `id`, `unidade_id` e as da adaptação, com o ativo ligado;
    - no serviço, os turnos;
    - na guarnição, a versão em vigor em `desde` (`versaoNoMes`) e a composição dela;
    - na escala, `escala_servico`, mais a versão dos vínculos e a da ordem em vigor em `desde`, com os itens.
  - **Desfazer:**
    - recusa o mês passado e o lançamento na adaptação, na unidade ou abaixo, no mês pedido ou depois;
    - com `desde <=` o início, apaga a cópia e o que ela copiou. Erro de chave estrangeira dá o 409 "já é usada";
    - senão, grava o `adaptacao_ate`.

- [ ] **Passo 4: rodar os testes.** Esperado: PASS. Rodar também `pnpm --filter api test travas servicos guarnicoes escalas` sem regressão.

- [ ] **Passo 5: commit** `6.98.6: a unidade de baixo adapta o serviço, a guarnição e a escala, e a de cima trava um item só`.

---

### Tarefa 4: o mês lê o que está em vigor

**Arquivos:**
- Mudar: `apps/api/src/cadastros/escalas.ts`. `vinculosDaEscala(c, escalaId, vista?: { unidadeId: string; mes: string })`: com `vista`, cada item sai com `guarnicao_em_vigor(eg.guarnicao_id, unidade, mes)` e o nome dessa guarnição, na mesma consulta.
- Mudar: as leituras do mês que juntam `escala_servico` (trocar por `servicos_da_escala($escala, $unidade, $mes)`, ou `join lateral` quando são várias escalas). Conferidas em 02/12:
  - `efetivo/efetivo-do-dia.ts`, `escala/alocacoes.ts`, `escala/elegibilidade.ts`, `escala/leitura.ts`, `escala/lote.ts`, `escala/pre-escala.ts`, `escala/rotas.ts` e `grade/dia.ts`;
  - `voluntariado/leitura.ts`;
  - a validação da alocação (`alocacoes.ts`), que precisa aceitar o serviço adaptado na escala de cima.
- Mudar: as chamadas de `vinculosDaEscala` no mês, que passam a `vista`: `efetivo-do-dia.ts`, `alocacoes.ts`, `elegibilidade.ts`, `leitura.ts`, `ordem-do-mes.ts`, `trocar.ts` e `grade/dia.ts`.
- Mudar: `escala/ordem-do-mes.ts` (as guarnições da ordem passam por `guarnicao_em_vigor`) e `efetivo/meta.ts` (as guarnições da meta, idem).
- Mudar: as leituras do mês que casam cota com serviço (`escala/leitura.ts` e `cadastros/cota-do-servico.ts`; confira com `git grep "from cota"`), que usam `servico_em_vigor(cota.servico_id, cota.unidade_id, cota.mes)`.
- Testar: `apps/api/test/adaptacao-no-mes.test.ts` (novo)

**Interfaces:**
- Consome: as funções da Tarefa 1 e a unidade do mês da 6.98.4 (`unidadeDoMes`).

- [ ] **Passo 1: escrever os testes que falham** (ponto 1). A 1ª SB adapta o Pronto do GB a partir de janeiro, com o turno A das 08:00 às 20:00 (no GB, das 07:00 às 19:00). Conferir:
  - **Leitura da escala do mês** (`GET /escalas/:id/mes/...?unidade=sb1`, a do GB): dezembro mostra o turno das 07:00, janeiro o das 08:00. Com `unidade=sb2`, janeiro mostra o das 07:00, e o GB também;
  - **Alocação:** a manual da 1ª SB em janeiro no turno adaptado é aceita. No turno do GB, é recusada com a frase de hoje para serviço fora da escala;
  - **Grade do dia, pré-escala e efetivo do dia** da 1ª SB em janeiro usam o turno adaptado;
  - **Cota:** a cota da 1ª SB no Pronto do GB em janeiro conta as alocações no Pronto adaptado;
  - **Guarnição:** a guarnição ABT adaptada pela 1ª SB aparece nos vínculos de janeiro da escala do GB lida pela 1ª SB, com o nome da cópia;
  - **Trava** (ponto 2, pela rota): com a trava do item marcada em janeiro, fevereiro volta ao turno do GB;
  - **Painel do dia:** o teste do teto de consultas continua passando.

- [ ] **Passo 2: rodar** `pnpm --filter api test adaptacao-no-mes`. Esperado: FAIL.

- [ ] **Passo 3: implementar a troca em cada leitura listada.** Onde a leitura não tem unidade nem mês (a ficha do cadastro, a importação, os oficiais), fica como está.

- [ ] **Passo 4: rodar** o teste novo e toda a API (`pnpm --filter api test`). Esperado: PASS.

- [ ] **Passo 5: commit** `6.98.6: o mês lê o serviço e a guarnição adaptados, só a partir do mês em que valem`.

---

### Tarefa 5: as telas

Ative a skill de design front-end (frontend-design). O desenho segue a ficha herdada da 6.98.5 (`AvisoDeHerdado`, `MarcaDeHerdado` e `AreaTravada`). Painel sucinto e textos sem jargão.

**Arquivos:**
- Criar: `apps/web/src/componentes/Adaptacao.tsx`, com:
  - `AdaptarCadastro`, o botão e o diálogo;
  - `AvisoDeAdaptacao`, com o desfazer;
  - `TravaDoItem`, o botão de travar.
- Mudar:
  - as fichas: `routes/_app/servicos/$id.tsx`, `routes/_app/escalas/$id.tsx` e `routes/_app/configuracoes_.modelos-de-guarnicao.$id.tsx`;
  - as listas: `servicos.tsx`, `escalas.tsx` e `componentes/guarnicoes/ListaDeModelos.tsx`;
  - `componentes/MarcaDeHerdado.tsx`, com as marcas `adaptado de <sigla>` e `guardado`.
- Testar: `apps/web/src/__testes__/adaptacao.test.tsx` (novo)

- [ ] **Passo 1: escrever os testes que falham.**
  - **Ficha herdada, com `podeAdaptar`:**
    - mostra `Adaptar para 1ª SB`;
    - o diálogo tem "A partir de" (o mês atual e os 11 seguintes, com o seguinte já escolhido) e "Nome" (o da origem);
    - "Adaptar" chama a rota e abre a ficha da cópia;
    - o 409 aparece no diálogo, sem fechar.
  - **Ficha herdada com `adaptacaoDaUnidade`:** mostra o link para a adaptação, e não o botão.
  - **Ficha herdada com `trava.travadoPor`:** mostra `Travado por <rótulo>` e não mostra o botão de adaptar.
  - **Ficha da adaptação:**
    - mostra `Adaptado de Pronto (GB). Vale de janeiro de 2027 em diante.` e `Desfazer a adaptação`;
    - o diálogo de desfazer tem "Deixa de valer a partir de";
    - com `guardada`, mostra o aviso de guardada.
  - **Ficha própria do GB com `podeTravar`:**
    - mostra `Travar este item`, e depois de travar, `Tirar a trava deste item`;
    - com `temaTravado`, mostra a nota e nenhum botão.
  - **Listas:** a marca `adaptado de GB` e a marca `guardado`.

- [ ] **Passo 2: rodar** `pnpm --filter web test adaptacao`. Esperado: FAIL.

- [ ] **Passo 3: implementar.**
  - As mutações invalidam a ficha, as listas e as leituras do mês da unidade (as mesmas chaves que a 6.98.5 usa).
  - O diálogo segue o que já existe no site, no mesmo padrão dos outros diálogos do cadastro.

- [ ] **Passo 4: rodar** `pnpm --filter web test` e conferir as telas em 1440, 768 e 390 px no PGlite local, com dados fictícios e sem rolagem horizontal.

- [ ] **Passo 5: commit** `6.98.6: as fichas adaptam, desfazem e travam o item, e as listas marcam a adaptação`.

---

### Tarefa 6: verificação final e envio

- [ ] Rodar `pnpm test && pnpm typecheck && pnpm build:vercel`. Esperado: saída 0.
- [ ] Conferir:
  - a migração aplica duas vezes sem erro (idempotente);
  - nenhuma matrícula `990`;
  - nenhum `.env` no diff.
- [ ] Revisão final com o Opus (medium). Corrigir os Critical e os Important com teste que falhava antes.
- [ ] `git push -u origin fase6-98-6-adaptacao` e enviar à PLANEJAMENTO:
  - a branch e o resumo;
  - as escolhas feitas;
  - os minors adiados;
  - o que ficou de fora de propósito.
