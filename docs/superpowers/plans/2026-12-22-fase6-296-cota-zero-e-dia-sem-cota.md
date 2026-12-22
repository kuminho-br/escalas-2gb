# 6.296 — Cotas: quantidade 0, dia sem cota e a cópia escolhida (a regra e a API) — plano

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** a parte de servidor dos itens 260, 263 e 264 do pool da VALIDAÇÃO, decididos pelo usuário em 22/12. A tela é a 6.297, feita em paralelo pela DESENVOLVIMENTO 2.
1. A cota aceita quantidade 0 (item 260).
2. "Sem cota neste dia" (item 263): o dia não recebe ninguém do serviço, sai das metas e some da Escala do mês e do Efetivo do dia.
3. A cópia das cotas do mês anterior mostra antes o que vai entrar e deixa mudar a quantidade ou tirar a cota (item 264).

**Architecture:**
- O dia sem cota é uma linha de `cota_dia` com `minimo = 0` e `maximo = 0`. A regra do máximo do dia (`conferirCota`) já recusa quem for escalado nele. Só a frase muda.
- A cópia ganha uma leitura prévia (`GET`) e o `POST` passa a aceitar a lista escolhida.
- A recusa do dia sem cota traz os nomes de quem está escalado. Há uma leitura nova, usada pela tela antes de marcar a caixa. O `PUT` dos dias confere de novo.

**Tech Stack:** Postgres, Hono, zod (`contratos`), o motor (`dominio`) e Vitest.

**Spec:** a prancha `docs/telas/refatoracao/cotas/index.html` (branch `docs-manual-visualizacao`, commit `c348677`), seções #regras e #revisao, e a linha de 22/12 em `docs/decisoes.md` desse branch.

## Emenda de 22/12: "reserva" no lugar de "meta"

O usuário aprovou a prancha em 22/12 (commit `ac184a4`) e mandou trocar "meta" por "reserva" nas frases que chegam ao usuário. Só o texto muda: a regra e o campo `minimo` continuam, e os nomes no código (`datasComMeta`, `somaDasMetas`) podem ficar. Onde este plano traz o texto antigo, vale este:
- `A cota não aceita reservas: a quantidade é 0 e não veio sobra do mês anterior.`
- `MSG_SOMA_DAS_METAS`: `A soma das reservas dos dias passa da cota do mês (com a sobra).`
- o refine do contrato: `'A reserva só pode ser 0 no dia sem cota.'`
- as outras frases das cotas com "meta do dia" ou "metas dos dias" (a recusa `reservada`, as `metasAbaixo`);
- a RN-178 e a RN da quantidade dizem "reserva do dia", e a linha do `docs/decisoes.md` registra a troca.

## Global Constraints

- **Migração 0127** (`0127_cota_zero_e_dia_sem_cota.sql`), idempotente e sem prefixo de esquema:
  - `cota.quantidade`: troca o `check (quantidade > 0)` por `check (quantidade >= 0)`. O nome do check vem do banco (procure em `pg_constraint` pela tabela `cota` e pela expressão).
  - `cota_dia`: troca `check (minimo >= 1)` por `check (minimo >= 0)` e acrescenta `check (minimo >= 1 or maximo = 0)`. A meta 0 só existe no dia sem cota.
  - O `check (maximo is null or maximo >= minimo)` fica como está.
- **Não tocar em `apps/web/`.** A tela é da 6.297, e as funções do cliente (`apps/web/src/api/cotas.ts`) também.
- O dia sem cota se reconhece por `maximo === 0`. A função `diaSemCota(d: { maximo: number | null }): boolean` fica em `pacotes/contratos/src/cotas-feriados.ts` e é usada em todo lugar, sem comparar `maximo === 0` solto.
- As frases, exatas:
  - Recusa ao marcar, com 1 escalado: `Está escalado neste dia em ${servico}: ${nome}. Tire-o antes de marcar sem cota.`
  - Com 2 ou 3: `Estão escalados neste dia em ${servico}: ${a}, ${b} e ${c}. Tire-os antes de marcar sem cota.`
  - Com mais de 3: os 3 primeiros e `e mais N` (`…: A, B, C e mais 2. Tire-os…`).
  - O nome é `${posto} ${nomeDeGuerra}`, como nas placas (ex.: `2º Sgt NOVAES`), em ordem de antiguidade e, no empate, de nome.
  - Ao escalar num dia sem cota: `${servico} está sem cota em ${dd/mm}.` Ao desfazer uma troca: `Não dá para desfazer: ${servico} está sem cota em ${dd/mm}.`
  - Meta com quantidade 0 e sem sobra: `A cota não aceita metas: a quantidade é 0 e não veio sobra do mês anterior.`
- **RN-178 (dia sem cota)** entra nas regras das cotas, no mesmo arquivo da RN-143. A RN da quantidade da cota passa a dizer "de 0 a 10000". O LEIAME das regras passa a dizer que a próxima é a RN-179.
- Decisões da PLANEJAMENTO (uma linha em `docs/decisoes.md`):
  - o dia sem cota é gravado como meta 0 e máximo 0;
  - numa escala de mais de um serviço de cota, o dia só some se estiver sem cota em todas as cotas da escala que têm linha no mês;
  - a recusa lista até 3 nomes.

## Review Focus

1. **Dia sem cota numa escala de dois serviços de cota.** Se a Defensoria está sem cota no dia 10 e o outro serviço não, o dia 10 continua na Escala do mês. Ninguém da Defensoria entra nele.
2. **Dia sem cota com alguém escalado antes.** Isso acontece quando a alocação veio antes da regra, por importação ou pela grade. O dia não some (o escalante precisa ver e tirar), e a contagem dele não quebra.
3. **Quantidade 0 com sobra de 6.** As metas vão até 6 e a trava (RN-126) conta pelo disponível, 6. Com quantidade 0 e sem sobra, ninguém é escalado no serviço ("esgotada") e o `PUT` de metas é recusado com a frase.
4. **A cópia escolhida e a antiga.** O `POST /copiar` sem `itens` continua a copiar tudo, como hoje. Com `itens`, só entram os serviços da lista, com a quantidade dada (0 inclusive). Um `servicoId` que não está na leitura prévia como `entra` (desativado, já existe no destino, de fora da unidade) é recusado com 400 e nada é gravado.
5. **Metas e "dias com meta".** O dia sem cota (meta 0) não conta como dia com meta: nem na conta da 6.258 (`datasComMeta`), nem nas `metasAbaixo` da Escala do mês, nem nas exportações e documentos que listam os dias. Procure os consumidores de `cota_dia` e de `.dias` em `apps/api/src` (há uns vinte).

---

### Task 1: a migração 0127 e os contratos

**Files:**
- Create: `apps/api/banco/migracoes/0127_cota_zero_e_dia_sem_cota.sql`
- Modify: `pacotes/contratos/src/cotas-feriados.ts`
- Test: `apps/api/test/migracao-0127.test.ts` (no padrão dos `migracao-*` que já existem)

**Interfaces:**
- Produces, em `contratos`:
  - `NovaCota.quantidade`: `.min(0, 'Use um número a partir de 0.')`;
  - `DiaDaCota.minimo` e `DiaDaCota.maximo`: `.min(0, …)`, com `.refine` no objeto `minimo >= 1 || maximo === 0` e a mensagem `'A meta só pode ser 0 no dia sem cota.'`;
  - `diaSemCota(d: { maximo: number | null }): boolean`;
  - `CopiaDeCotas` ganha `itens: z.array(z.object({ servicoId: Id, quantidade: <a mesma da NovaCota> })).max(200).optional()`;
  - `type ItemDaCopiaDeCotas = { servicoId: string; servico: string; cor: string; quantidade: number; prioridade: number; acumula: boolean; situacao: 'entra' | 'desativado' | 'ja_existe' }`;
  - `type EscaladosNoDia = { servico: string; nomes: string[] }`.

- [ ] **Step 1:** escrever o teste da migração. Ele aplica até a 0126, cria uma cota e um dia, aplica a 0127 e confere três coisas:
  - `insert` de cota com quantidade 0 passa;
  - `cota_dia` com (0, 0) passa;
  - (0, null) e (0, 3) falham com violação de check.
  - A segunda execução da 0127 não falha.
- [ ] **Step 2:** rodar e ver falhar.
- [ ] **Step 3:** escrever a migração e os contratos.
- [ ] **Step 4:** `pnpm --filter api test migracao-0127` e `pnpm typecheck` verdes.
- [ ] **Step 5:** commit.

### Task 2: o motor e as frases da recusa ao escalar

**Files:**
- Modify: `pacotes/dominio/src/cota-do-mes.ts`, `apps/api/src/cadastros/cota-do-servico.ts` (as frases das linhas ~213 e ~249)
- Test: `pacotes/dominio/test/cota-do-mes.test.ts`

**Interfaces:**
- Produces: `RecusaDaCota` ganha `'sem_cota_no_dia'`. `conferirCota` devolve esse motivo antes de todos os outros quando o dia tem `maximo === 0`.

- [ ] **Step 1:** os testes do motor.
  - `conferirCota({ quantidade: 10, dias: [{ data: '2027-01-10', minimo: 0, maximo: 0 }], escaladosNoMes: 0, escaladosPorDia: {}, data: '2027-01-10' })` é `'sem_cota_no_dia'`.
  - No dia 11, com o mesmo cadastro, é `null`.
  - O dia sem cota não reserva nada: com `quantidade: 1` e só o dia 10 sem cota, escalar no dia 11 é `null`.
- [ ] **Step 2:** ver falhar. **Step 3:** implementar e escrever as duas frases (Global Constraints). **Step 4:** `pnpm --filter dominio test` e os testes de alocação da API verdes.
- [ ] **Step 5:** commit.

### Task 3: os dias da cota (`PUT /cotas/:id/dias`) e a leitura de quem está escalado

**Files:**
- Modify: `apps/api/src/cadastros/cotas.ts`
- Test: `apps/api/test/cotas-dias.test.ts` (ou o arquivo de testes de cotas que já existe)

**Interfaces:**
- Produces:
  - `GET /api/cotas/:id/escalados?data=aaaa-mm-dd` → `EscaladosNoDia`, com os nomes de quem tem alocação do serviço da cota (pela chave, `contaComoSql`, como as distribuídas) nesse dia, na unidade. O acesso é o mesmo da leitura das cotas. Data fora do mês da cota dá 400 com `MSG_DIA_FORA_DO_MES`.
  - `PUT /api/cotas/:id/dias`:
    - com um dia sem cota em que há escalados, recusa com 400, `{ erro: <a frase da recusa>, data }`, usando o primeiro desses dias em ordem de data;
    - com meta > 0 numa cota de disponível 0, recusa com 400 e a frase da meta com quantidade 0;
    - um dia que já estava sem cota e continua assim não é conferido de novo (o escalante pode ter escalado antes da regra; ver Review Focus 2).

- [ ] **Step 1:** os testes, com militares de teste (`de_teste`) e nomes fictícios:
  - (a) marcar sem cota um dia com 2 escalados → 400, com os dois nomes na frase e na ordem de antiguidade;
  - (b) com 1 → a frase no singular;
  - (c) com 5 → 3 nomes e "e mais 2";
  - (d) dia sem ninguém → 200, e `GET /cotas` devolve o dia com `minimo 0, maximo 0`;
  - (e) cota de quantidade 0 sem sobra e meta 1 → 400 com a frase;
  - (f) quantidade 0 com sobra 6 e metas somando 6 → 200;
  - (g) o `GET …/escalados` devolve os nomes e `servico`.
- [ ] **Step 2:** ver falhar. **Step 3:** implementar. A leitura dos nomes é uma consulta só (alocação, militar e posto).
- [ ] **Step 4:** os testes de cotas e os `trafego-*` verdes. A leitura nova entra no teto de tráfego no padrão das outras leituras de cotas.
- [ ] **Step 5:** commit.

### Task 4: o dia sem cota some da Escala do mês e do Efetivo do dia, e não conta como meta

**Files:**
- Modify: `apps/api/src/cadastros/dias-fora-da-cota.ts`, e os consumidores de `.dias` e `cota_dia` que contam "dias com meta" (Review Focus 5: no mínimo `escala/leitura.ts` (`metasAbaixo`), `efetivo/efetivo-do-dia.ts`, `documentos/escala-do-mes.ts`, `cadastros/exportar-cotas.ts`)
- Test: `apps/api/test/dias-fora-da-cota.test.ts`

**Interfaces:**
- Consumes: `diaSemCota` (Task 1).
- Produces:
  - `CotaParaEsconder` ganha `datasSemCota: string[]`;
  - `LinhaDeCota.dias` passa a ter `maximo: number | null`;
  - `datasComMeta` só leva dias com `minimo >= 1`.
  - Regra nova em `datasForaDaCota`: **além** da regra da 6.258, um dia some quando (1) todos os serviços da escala são de cota, (2) o dia está em `datasSemCota` de **todas** as cotas da escala que têm linha no mês (a linha só da sobra não tem dias, e por isso segura o dia) e (3) ninguém foi escalado nele (`comAlguem`). Vale feche ou não a cota.

- [ ] **Step 1:** testes de `datasForaDaCota`:
  - escala de um serviço com o dia 10 sem cota e as metas sem fechar → o dia 10 some e os outros ficam;
  - a mesma escala com alguém no dia 10 → o dia 10 fica;
  - escala de dois serviços, um sem cota no dia 10 e o outro não → o dia 10 fica;
  - escala com Pronto → nada some;
  - o dia sem cota não entra em `datasComMeta`: com metas fechando a cota em outros dias, o dia sem cota some pela regra da 6.258 do mesmo jeito.
- [ ] **Step 2:** ver falhar. **Step 3:** implementar. A leitura dos dias deixa de pular a conta quando há dia sem cota: `cotasParaEsconder` só lê a sobra quando precisa, e o dia sem cota não precisa dela.
- [ ] **Step 4:** testes de leitura da Escala do mês e do Efetivo do dia com um dia sem cota: ele não aparece e não entra em `metasAbaixo`. `trafego-*` verdes, sem consulta a mais.
- [ ] **Step 5:** commit.

### Task 5: quantidade 0 no cadastro e na importação

**Files:**
- Modify: `apps/api/src/cadastros/cotas.ts` (`POST` e `PATCH`, que já usam `NovaCota`), `apps/api/src/importacao/cotas.ts` (linhas ~19 e ~177)
- Test: os testes de cotas e de importação de cotas

- [ ] **Step 1:** os testes.
  - O `POST` com quantidade 0 dá 201.
  - O `PATCH` para 0 numa cota com metas somando 3 e sem sobra dá 400 com `MSG_SOMA_DAS_METAS`, como hoje.
  - Na importação, a linha com quantidade 0 cria a cota com 0, sem aviso.
  - O texto de ajuda da coluna é `Vagas da cota: número inteiro de 0 a ${MAX_QUANTIDADE}.`
- [ ] **Step 2:** ver falhar. **Step 3:** implementar, tirando o "Zero é ignorado".
- [ ] **Step 4:** testes verdes. **Step 5:** commit.

### Task 6: a cópia escolhida (`GET` e `POST /unidades/:u/cotas/copiar`)

**Files:**
- Modify: `apps/api/src/cadastros/cotas.ts`
- Test: os testes da cópia de cotas que já existem

**Interfaces:**
- Produces:
  - `GET /api/unidades/:u/cotas/copiar?de=aaaa-mm&para=aaaa-mm` → `ItemDaCopiaDeCotas[]`, uma linha por cota do mês `de`, na ordem de prioridade.
    - `situacao` é `'desativado'` para o serviço inativo e `'ja_existe'` quando o destino já tem cota no mesmo serviço em vigor (a mesma condição `not exists` do `insert`).
    - Quando a origem tem duas cotas que dão no mesmo serviço, a que não seria escolhida é `'ja_existe'`.
    - O acesso é o de `CADASTRO`, como o `POST`.
  - `POST` com `itens`: copia só os serviços da lista, com a `quantidade` de cada item. A prioridade e o "Acumula" vêm da origem, como hoje. Um `servicoId` fora das linhas `entra` dá 400 (`'Esta cota não pode ser copiada: confira a lista de novo.'`) e não grava nada. Sem `itens`, a cópia é a de hoje.
  - A resposta continua `ResultadoDaCopiaDeCotas`. Com `itens`, `puladas` é 0.
  - Os dias não vão, como hoje: a cópia dos dias é o "Copiar dias de <mês>" da tela, feito no cliente.

- [ ] **Step 1:** os testes:
  - a leitura prévia com uma cota de serviço ativo, uma de serviço desativado e uma que já existe no destino;
  - o `POST` com `itens` que muda uma quantidade para 0 e tira outra cota;
  - o `POST` com um item `'desativado'` → 400 e nada gravado;
  - o `POST` sem `itens` → igual a hoje.
- [ ] **Step 2:** ver falhar. **Step 3:** implementar. A condição de "entra" fica numa função SQL ou num trecho só, usado pela leitura e pela gravação, para as duas não divergirem.
- [ ] **Step 4:** testes e `trafego-*` verdes.
- [ ] **Step 5:** commit.

### Task 7: a documentação

**Files:** a regra das cotas em `docs/negocio/regras/` (RN-178 e a quantidade de 0 a 10000), o LEIAME das regras (próxima RN-179), `docs/decisoes.md` (a linha das decisões da PLANEJAMENTO, com as três colunas) e, na linha deste plano em `docs/superpowers/plans/LEIAME.md` (já existe), "em execução" vira "em produção (#)".

- [ ] **Step 1:** escrever. **Step 2:** rodar `pnpm test && pnpm typecheck && pnpm build:vercel`. **Step 3:** commit.
