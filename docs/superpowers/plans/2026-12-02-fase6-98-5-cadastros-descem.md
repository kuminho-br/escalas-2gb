# 6.98.5: os cadastros descem (plano de implementação)

> **Para quem executa:** use superpowers:executing-plans (ou superpowers:subagent-driven-development) e siga as tarefas na ordem. Os passos usam caixas (`- [ ]`).

**Objetivo:** serviços e turnos, guarnições e escalas passam a descer pela árvore de unidades. A unidade de baixo vê o item de cima só para leitura. O item próprio ativo de mesmo nome encobre o de cima. A seção lança a escala herdada no seu mês.

**Arquitetura:** herança por referência, como nos feriados, nas equipes e nas funções (`un.caminho @> alvo.caminho`). Nada é copiado. Um módulo novo, `cadastros/heranca.ts`, faz três coisas: escolhe o que a unidade enxerga (com o encobrimento), confere se um id está "na árvore" da unidade e lê a unidade de quem consulta (`?unidade=`). As listas do cadastro e as leituras do mês que hoje filtram por `unidade_id = $1` passam a usar esse módulo. Quem grava continua sendo só a dona.

**Tecnologia:** Hono e Postgres (PGlite nos testes), React e TanStack Query, contratos zod e Vitest.

**Desenho:** `docs/superpowers/specs/2026-12-01-heranca-de-configuracoes-design.md` (parte 6.98.5; decisões 1 e 14 da ideia `docs/ideias/heranca-de-configuracoes.md`). Esta parte se apoia na 6.98.4: as rotas do mês já aceitam `?unidade=` (`escala/unidade-do-mes.ts`).

**Branch:** `fase6-98-5-cadastros-descem`, a partir da `main`. **Sem migração.**

## Restrições globais

- A unidade de baixo **não grava** o item de cima. As rotas que gravam (PATCH, POST, PUT e DELETE de `servicos`, `turnos`, `guarnicoes` e `escalas`) continuam conferindo o acesso na dona (`unidadeDoRegistro` + `exigirPapel`), sem mudança.
- **O que fica como está (de propósito):**
  - a importação (`importacao/*`): grava e procura itens da própria unidade. A planilha é o contrato;
  - a escala dos oficiais (`oficiais/*`): é só da dona;
  - os parâmetros, os feriados, as equipes e as funções, que já descem;
  - as cotas, que não descem: cada unidade lança as suas, mas pode lançá-las num serviço herdado.
- **Os serviços fixos** (Pronto, Saldo, Expediente e JES) são sempre ativos. A seção que tem os seus encobre os de cima, e isso é o esperado.
- **A composição de uma escala não muda com o encobrimento.** Os serviços e os vínculos da escala são ids. O encobrimento vale para as listas e para as leituras que escolhem um item pelo nome, e nunca troca um id já gravado.
- O escalante nunca é bloqueado de fechar a escala.
- Os testes usam nomes fictícios e matrículas `100xxx-x`.
- Textos exatos:
  - `MSG_ITEM_FORA = 'Este cadastro não é desta unidade nem de uma acima dela.'` (400);
  - serviços da escala: `'Use só serviços desta seção ou das unidades acima dela.'`;
  - guarnições dos vínculos: `'Use só guarnições desta seção ou das unidades acima dela.'`;
  - modelos da meta: `'Use modelos de guarnição desta seção ou das unidades acima dela.'`;
  - marca nas listas: `de <sigla>`;
  - aviso na ficha herdada: `Cadastrado em <sigla>. Só quem cuida de <sigla> muda.`

## A regra do encobrimento (vale para todas as tarefas)

Para a unidade U, os candidatos são os itens da U e os das unidades acima dela, agrupados pelo nome normalizado (`normalizar` do `dominio`: sem caixa nem acento).

Em cada grupo:

1. Ordene do mais próximo para o mais distante (nível da dona decrescente).
2. O **vencedor** é o primeiro item ativo dessa ordem.
3. O resultado tem:
   - todos os itens da própria U, ativos e inativos, como hoje;
   - mais o vencedor, se ele vier de cima.

Consequências:

- O item próprio ativo encobre o de cima.
- O próprio inativo não encobre: aparecem os dois.
- Entre duas unidades de cima, vence a mais próxima.
- O item de cima inativo nunca aparece embaixo.

"Ativo" quer dizer:

- no serviço, `servico.ativo`;
- na escala, `escala.ativa`;
- na guarnição, a versão em vigor no mês consultado está ativa. Sem versão em vigor, a guarnição de cima não aparece.

## Pontos de revisão

1. **Mesmo nome com grafia diferente** ("Operação Verão" na 1ª SB e "operacao verao" no GB): encobre. *(teste na T1)*
2. **Próprio inativo e de cima ativo, com o mesmo nome:** a lista mostra os dois, e as leituras do mês usam o de cima. *(teste na T1 e na T3)*
3. **A escala da 1ª SB que já usa um serviço do GB, quando a 1ª SB cria depois um serviço próprio de mesmo nome:** a composição da escala não muda, e regravar os mesmos serviços continua aceito. *(teste na T2)*
4. **O gestor da 1ª SB tenta mudar o serviço do GB pela API:** 403, como hoje. Na tela, a ficha herdada não tem botão de gravar. *(teste na T2 e na T4)*
5. **Unidade de fora da árvore** (3º GB, irmão do GB) em `?unidade=` na ficha: 400 com `MSG_ITEM_FORA`. *(teste na T2)*

---

### Tarefa 1: o módulo da herança e as três listas do cadastro

**Arquivos:**
- Criar: `apps/api/src/cadastros/heranca.ts`
- Mudar: `apps/api/src/cadastros/servicos.ts` (`carregarServicos` e GET `/unidades/:u/servicos`), `apps/api/src/cadastros/guarnicoes.ts` (GET `/unidades/:u/guarnicoes`), `apps/api/src/cadastros/escalas.ts` (GET `/unidades/:u/escalas`)
- Mudar: `pacotes/contratos/src/servicos.ts` (`Servico`), `pacotes/contratos/src/guarnicoes.ts` (`LinhaGuarnicao`, `FichaGuarnicao`), `pacotes/contratos/src/escalas.ts` (`LinhaEscala`, `Escala`)
- Testar: `apps/api/test/cadastros-descem.test.ts` (novo). Árvore: CBMPE > GB > 1ª SB, e o 3º GB irmão do GB.

**Interfaces:**
- Produz, em `heranca.ts`:
  - `type Herdavel = 'servico' | 'guarnicao' | 'escala'`;
  - `type Candidato = { id: string; nome: string; ativo: boolean; nivel: number; herdadoDe: string | null }`. `herdadoDe` é a sigla da dona quando ela não é a unidade consultada; `null` no próprio;
  - `encobrir<T extends Candidato>(itens: T[]): T[]`, a regra acima, pura;
  - `candidatos(c: Consulta, tipo: Herdavel, unidadeId: string, mes?: string): Promise<Candidato[]>`, os itens da unidade e de cima. `mes` ('aaaa-mm') só na guarnição: o padrão é o mês de hoje (`hojeRecife`);
  - `idsVisiveis(c: Consulta, tipo: Herdavel, unidadeId: string, mes?: string): Promise<string[]>`, ou seja `encobrir(await candidatos(...)).map(id)`;
  - `MSG_ITEM_FORA`.
- Contratos: `Servico`, `LinhaGuarnicao`, `FichaGuarnicao`, `LinhaEscala` e `Escala` ganham `herdadoDe: string | null`.
- `carregarServicos(c, filtro, vista?: string)`. `vista` é a unidade de quem lê e calcula o `herdadoDe`; sem ela, `herdadoDe` é `null`. O filtro `{ unidadeId }` passa a usar `idsVisiveis('servico', unidadeId)`.

- [ ] **Passo 1: escreva os testes que falham**

```ts
describe('6.98.5: os cadastros descem', () => {
  it('a lista de serviços da 1ª SB traz o do GB marcado, e o próprio sem marca', async () => {
    // GB: "Operação Verão" ativo; 1ª SB: "Diária Praia"
    const lista = await get(`/unidades/${sb1}/servicos`, gestorSb1);
    expect(lista.find((s) => s.nome === 'Operação Verão')).toMatchObject({ herdadoDe: 'GB' });
    expect(lista.find((s) => s.nome === 'Diária Praia')).toMatchObject({ herdadoDe: null });
  });
  it('o próprio ativo de mesmo nome (outra grafia) encobre o de cima', async () => {
    // 1ª SB cria "operacao verao"
    const nomes = (await get(`/unidades/${sb1}/servicos`, gestorSb1)).map((s) => s.nome);
    expect(nomes.filter((n) => normalizar(n) === 'operacao verao')).toEqual(['operacao verao']);
  });
  it('o próprio inativo não encobre: aparecem os dois', async () => { /* desativa o da 1ª SB; espera 2 itens, um com herdadoDe 'GB' */ });
  it('o de cima inativo não aparece embaixo', async () => { /* desativa o do GB; a 1ª SB não o vê */ });
  it('entre o CBMPE e o GB, vence o mais próximo', async () => { /* "Apoio" ativo nos dois: a 1ª SB vê só o do GB */ });
  it('guarnições: a do GB aparece no mês em que a versão vigente está ativa, e some no mês da versão inativa', async () => {});
  it('escalas: a lista da 1ª SB traz a escala do GB com herdadoDe "GB", e o 3º GB não a vê', async () => {});
  it('a lista do GB não traz nada da 1ª SB (só desce, não sobe)', async () => {});
});
```

E um teste puro de `encobrir` em `apps/api/test/heranca.test.ts`, com os quatro casos da regra: próprio ativo, próprio inativo, de cima inativo e dois de cima.

- [ ] **Passo 2:** `pnpm --filter api test cadastros-descem heranca` → falham.
- [ ] **Passo 3:** implemente `heranca.ts`.
  - `candidatos` faz uma consulta só. Ela junta `unidade un` (a dona) e `unidade alvo` (a consultada) com `un.caminho @> alvo.caminho`, e traz `nlevel(un.caminho) as nivel` e `case when un.id = alvo.id then null else un.sigla end as "herdadoDe"`.
  - Na guarnição, "ativo" é a `ativa` da `guarnicao_versao` com a maior `vigencia_desde <= <mês>`.
  - Ligue as três listas a `idsVisiveis` e leve o `herdadoDe` a cada linha. A lista de guarnições usa o `mes` da busca que já recebe.
  - Todo produtor dos cinco tipos do contrato passa a preencher `herdadoDe`: na ficha, em relação à unidade de quem lê (T2); fora isso, `null`.
- [ ] **Passo 4:** os testes passam. `pnpm typecheck` passa.
- [ ] **Passo 5: commit** `6.98.5: serviços, guarnições e escalas descem nas listas do cadastro, com o encobrimento pelo nome`

### Tarefa 2: a ficha herdada (só leitura) e as conferências "na árvore"

**Arquivos:**
- Mudar: `apps/api/src/cadastros/heranca.ts`, `servicos.ts` (GET `/servicos/:id`), `guarnicoes.ts` (GET `/guarnicoes/:id`), `escalas.ts` (GET `/escalas/:id`, PUT `/escalas/:id/servicos` e PUT `/escalas/:id/vinculos/:mes`), `cadastros/cotas.ts` (`servicoForaDaUnidade`), `efetivo/meta.ts` (`modelosForaDaSecao`, e em `desfazerDesativacao` as contagens de `escala` e `servico`)
- Testar: `apps/api/test/cadastros-descem.test.ts`

**Interfaces:**
- Produz, em `heranca.ts`:
  - `naArvore(c: Consulta, tipo: Herdavel, unidadeId: string, ids: string[]): Promise<Set<string>>`. Devolve os ids cuja dona é a unidade ou uma de cima, **sem** o encobrimento: um id já gravado continua valendo;
  - `unidadeQueLe(c: Context<AmbienteApi>, banco: Banco, donaId: string): Promise<{ unidadeId: string; herdadoDe: string | null } | Response>`. Lê `?unidade=`. Sem ela, vale a dona. Com ela, precisa ser a dona ou uma unidade abaixo. Uuid inválido dá 400 `'Unidade inválida.'`; unidade fora da árvore dá 400 `MSG_ITEM_FORA`.
- As fichas (GET de serviço, guarnição e escala): `unidadeDoRegistro`, depois `unidadeQueLe`, depois `exigirPapel(c, unidadeQueLe.unidadeId, CADASTRO)`. A resposta leva `herdadoDe`.

- [ ] **Passo 1: os testes que falham**
  - O gestor da 1ª SB lê `GET /servicos/<do GB>?unidade=<1ª SB>`: 200, com `herdadoDe: 'GB'`. O mesmo vale para a guarnição e para a escala.
  - O gestor da 1ª SB, sem `?unidade=`: 403, como hoje.
  - `?unidade=<3º GB>`, pedido por um administrador: 400 `MSG_ITEM_FORA`.
  - O gestor da 1ª SB em `PATCH /servicos/<do GB>`, `POST /guarnicoes/<do GB>/situacao` e `PATCH /escalas/<do GB>`: 403 (ponto de revisão 4).
  - `PUT /escalas/<da 1ª SB>/servicos` com um serviço do GB: 200; com um do 3º GB: 400, campo `servicoIds`, `'Use só serviços desta seção ou das unidades acima dela.'`
  - O mesmo PUT, depois de a 1ª SB criar um serviço próprio com o nome do serviço do GB e regravar os mesmos ids: 200, com a composição igual (ponto de revisão 3).
  - `PUT /escalas/<da 1ª SB>/vinculos/<mês>` com uma guarnição do GB: 200; com uma do 3º GB: 400, com o texto das guarnições.
  - `POST /unidades/<1ª SB>/cotas` num serviço do GB: 201.
  - A meta do dia da 1ª SB com um modelo do GB: aceita; com um do 3º GB: 400, `'Use modelos de guarnição desta seção ou das unidades acima dela.'`
  - "Desfazer a desativação" numa escala do GB lançada no mês da 1ª SB: aceito. É o minor adiado da 6.98.4.
- [ ] **Passo 2:** os testes falham.
- [ ] **Passo 3:** implemente `naArvore` e `unidadeQueLe` e troque as conferências `unidade_id = $1` dos arquivos acima por `naArvore`. As mensagens de cotas e de meta mudam só onde o texto está acima; a da cota fica como está.
- [ ] **Passo 4:** os testes passam.
- [ ] **Passo 5: commit** `6.98.5: a ficha herdada abre só para leitura, e a escala, a cota e a meta aceitam o que vem de cima`

### Tarefa 3: as leituras do mês enxergam o que desce

**Arquivos:**
- Mudar:
  - `apps/api/src/escala/horarios.ts` (`horariosDaUnidade`);
  - `apps/api/src/escala/pre-escala.ts` (o serviço Expediente, por volta da linha 246);
  - `apps/api/src/voluntariado/leitura.ts` (`blocosDaSecao`);
  - `apps/api/src/grade/dia.ts` (as escalas de pré-escala, por volta da linha 167);
  - `apps/api/src/efetivo/efetivo-do-dia.ts` (as escalas, por volta da linha 35);
  - `apps/api/src/escala/visibilidade.ts` (`escaladas`);
  - `apps/api/src/cadastros/estrutura.ts` (`herancaDe` e `soEm`);
  - `pacotes/contratos/src/estrutura.ts` (`HerancaDaUnidade`).
- Testar: `apps/api/test/cadastros-descem.test.ts` e `apps/api/test/escala-do-mes-por-unidade.test.ts` (o da 6.98.4).

**Interfaces:**
- Consome `idsVisiveis` (T1).
- `HerancaDaUnidade` ganha `servicos: number; guarnicoes: number; escalas: number`. As contagens são por dona, como as outras. O `soEm` soma as seis.
- Em `visibilidade.ts`, `escaladas` passa a ser um `Set` de `` `${escala_id}|${unidade_id}` ``. A consulta lê `a.unidade_id` e a comparação usa `e.id` com `e.unidadeId`.

- [ ] **Passo 1: os testes que falham**
  - `horariosDaUnidade(1ª SB)` tem o serviço do GB. Quando a 1ª SB tem um próprio de mesmo nome, ativo, os horários são os do próprio.
  - `planejarPreEscala` na 1ª SB, sem Expediente próprio e com Expediente no GB: não vem o aviso de Expediente que falta, e o expediente sai no turno A do GB. Com um Expediente próprio, vale o próprio.
  - `blocosDaSecao(1ª SB)` corta o dia nos turnos da Diária do GB que está numa escala ativa marcada para montar os blocos.
  - O painel do dia da Grade e o Efetivo do dia da 1ª SB listam a escala de pré-escala do GB. A escala do GB encoberta por uma própria de mesmo nome não aparece.
  - Visibilidade, o minor adiado da 6.98.4. Cenário:
    - o militar é lotado no 3º GB e escalado na escala E no mês da 1ª SB;
    - E está em prévia no GB e na 1ª SB.
    - Resultado: `GET /visualizacao/escalas/:mes` traz E da 1ª SB e **não** traz E do GB.
  - Efeito de mover: mover a 1ª SB para debaixo do 3º GB diz em "Deixa de herdar" o GB com os serviços, as guarnições e as escalas dele.
  - No teste da 6.98.4, os casos que faltaram:
    - mudar de vaga no turno pela unidade da seção mantém `unidade_id` da seção;
    - desfazer a escalada e desfazer o acúmulo pela seção conferem o acesso na seção.
- [ ] **Passo 2:** os testes falham.
- [ ] **Passo 3:** implemente.
  - Troque cada `s.unidade_id = $1` ou `e.unidade_id = $1` destes arquivos por `id = any(<idsVisiveis>)`.
  - No Expediente, procure pelo nome entre os serviços visíveis.
  - Tire os comentários "6.98.3: cadastro … fica pelo dono do serviço" que deixam de valer.
- [ ] **Passo 4:** os testes passam.
- [ ] **Passo 5: commit** `6.98.5: a Grade, o Efetivo, a pré-escala, os choques e os blocos do voluntariado enxergam o que desce`

### Tarefa 4: as telas

**Arquivos:**
- Criar: `apps/web/src/componentes/MarcaDeHerdado.tsx`
- Mudar:
  - `apps/web/src/api/servicos.ts`, `guarnicoes.ts` e `escalas.ts` (`consultaServico`, `consultaGuarnicao` e `consultaEscala` recebem `unidadeId`);
  - quem chama essas três consultas;
  - `routes/_app/servicos.tsx`, `servicos/$id.tsx`, `escalas.tsx`, `escalas/$id.tsx`, `guarnicoes/$id.tsx`;
  - `componentes/guarnicoes/ListaDeModelos.tsx`;
  - `routes/_app/configuracoes-da-escala.tsx` (`BlocosDoVoluntariado`);
  - `routes/_app/escalas_.$id.ordem.tsx` e `api/ordem-de-escalacao.ts`;
  - `routes/_app/escala-do-mes.tsx`;
  - `componentes/configuracoes/AcoesDaEstrutura.tsx`.
- Testar: `apps/web/src/__testes__/cadastros-descem.test.tsx` (novo)

**Interfaces:**
- `MarcaDeHerdado({ sigla }: { sigla: string })` mostra `de {sigla}` com o estilo da marca de `EquipesDaUnidade` (`rounded bg-passa px-1.5 text-apoio text-apagado`), mais o texto escondido `cadastrado em {sigla}; só a unidade dona muda`.
- As consultas levam `?unidade=<unidadeId>`, e a chave do cache leva a unidade: `['servico', id, unidadeId]` e assim por diante. A invalidação por prefixo (`['servico']`) continua.

- [ ] **Passo 1: os testes que falham**
  - Serviços: a linha herdada mostra `de GB`.
  - Escalas: a linha herdada mostra `de GB`. A ficha herdada mostra `Cadastrado em GB. Só quem cuida de GB muda.`, com os campos e botões desabilitados (`<fieldset disabled>`, como em `AreaTravada`). A própria, não.
  - Ficha do serviço herdado, guarnições (lista e ficha): o mesmo.
  - Blocos do voluntariado: a escala herdada aparece com a marca e o interruptor desabilitado.
  - Ordem de escalação de uma escala herdada: só leitura, sem "Salvar".
  - Gravar a ordem invalida a mesma ordem guardada para outra unidade. A condição passa a ser `q.queryKey[2] !== unidadeId || q.queryKey[3] !== mes`. É o minor adiado da 6.98.4.
  - Escala do mês:
    - `?escala=` que não está na lista é ignorado, e abre a escala padrão (minor adiado da 6.98.4);
    - entre as escalas com Pronto, a própria vem antes da herdada.
  - Efeito de mover: a frase de "Passa a herdar" e "Deixa de herdar" inclui `N serviços`, `N guarnições` e `N escalas`, quando houver.
- [ ] **Passo 2:** os testes falham.
- [ ] **Passo 3:** implemente.
  - A unidade de quem lê é `eu.unidade.id`, a unidade de trabalho, como na 6.98.4.
  - Com `herdadoDe` não nulo, a tela não oferece criar turno, versão, situação nem excluir.
  - Ative a skill frontend-design:frontend-design para a marca e o aviso: um aviso curto, no alto da ficha, sem jargão.
- [ ] **Passo 4:** `pnpm --filter web test` passa.
- [ ] **Passo 5: commit** `6.98.5: as telas marcam o que vem de cima e abrem a ficha herdada só para leitura`

### Tarefa 5: verificação final

- [ ] `pnpm test && pnpm typecheck && pnpm build:vercel`, com saída 0.
- [ ] Revisão final no Opus (medium). Corrija os Critical e os Important com teste que falha antes e passa depois.
- [ ] Push da branch. Envie o resumo à PLANEJAMENTO com:
  - o que entrou;
  - o que ficou de propósito com a dona;
  - os minors adiados.
