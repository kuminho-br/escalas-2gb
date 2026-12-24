# 6.304: a fusão junta funções de nomes diferentes e confere as vagas

> **Para quem executa:** use superpowers:executing-plans, tarefa por tarefa. Os passos usam caixas (`- [ ]`).

**Objetivo:** todas as funções "Chefe" passam a ser "Chefe de Guarnição", e quem estava escalado como "Chefe" passa para "Chefe de Guarnição". Isso roda no banco real de hoje, depois da fusão da 6.301, sem voltar a cópia. Junto, a prévia passa a listar todo militar escalado que ficaria fora da composição da guarnição que sobra, e a gravação é recusada se houver algum.

**Origem:** a 6.301 foi gravada no banco real em 24/12, às ~09:00. As guarnições da 1ª SB usavam a função "Chefe". No CBMPE, a mesma posição se chama "Chefe de Guarnição". Por isso as duas não se juntaram. A guarnição que sobra ficou com a composição do CBMPE, e as 37 linhas da composição da 1ª SB foram apagadas. Na tela, a vaga "Chefe de Guarnição" ficou aberta, e o militar escalado como "Chefe" foi para uma linha fora da composição. A prévia não avisou.

Decisões do usuário de 24/12:
- "Chefe" e "Chefe de Guarnição" são a mesma função, e fica "Chefe de Guarnição";
- acertar daqui para frente: o banco não volta à cópia das 08:56;
- todos os "Chefe" se tornam "Chefe de Guarnição", e quem estava escalado como "Chefe" também.

**Arquitetura:** usa o caminho da 6.301 (`fundir-heranca.ts`): prévia em rollback e gravação só com `--aplicar`. Tudo em `apps/api/src/heranca/`:
- `lerDecisoes` passa a aceitar uma lista nova, `junta`;
- `planejarFusoes` agrupa pelo nome de destino, e o `fundir()` de hoje reaponta tudo o que aponta para a função: alocações, acúmulos, composição, funções padrão e funções do ESE;
- `fundirNoBanco` (`executar.ts`) compara as alocações fora da composição antes e depois.

Não há migração.

**Planos anteriores:** [6.301](2026-12-23-fase6-301-fusoes-e-nomes-unicos.md) e [6.303](2026-12-24-fase6-303-fusao-leva-o-ese.md).

## Restrições gerais

- **O formato da decisão:** `{"mantem": [...], "junta": [{"cadastro": "funcao", "nome": "Chefe", "em": "Chefe de Guarnição"}]}`.
  - `junta` é opcional; sem ela, nada muda.
  - `unidade` é opcional em cada item. Sem ela, entram os itens chamados `nome` de todas as unidades. Com ela, só o daquela unidade, achado pelo rótulo, como no `mantem`.
  - A comparação dos nomes ignora maiúsculas e espaços nas pontas, como hoje.
  - `cadastro` aceita os quatro cadastros de hoje.
- **A regra da junção:** um item chamado `nome` entra no grupo do nome `em`, como se tivesse esse nome.
  - O que sobra segue a regra de hoje: a unidade mais alta; no empate, o mais antigo.
  - Se o que sobra não se chama `em`, ele é renomeado para `em` e aparece em "Nomes trocados".
  - Se nenhum item se chama `em` em lugar nenhum, a junção vai para `naoAchados`, e a gravação é recusada, como no `mantem` não achado.
  - O motivo da fusão é novo: `'juncao'`, com o texto "você mandou juntar".
  - Um item que também está no `mantem` fica de fora da junção.
- **"Fora da composição":** uma alocação está fora quando cumpre as duas condições:
  - ela tem `guarnicao_id` e `funcao_id`;
  - não há linha em `composicao` para a função na versão da guarnição vigente na data da alocação, isto é, a de maior `vigencia_desde` até a data. Se não há versão vigente, a alocação também conta como fora.

  O mesmo vale para `alocacao_acumulo`: o par guarnição e função do acúmulo, na data da alocação.
- **A conferência:** calcula-se o conjunto das alocações fora da composição no começo da transação e de novo no fim. Só as que passam a estar fora por causa das fusões contam. As que já estavam fora antes não contam.
  - Se houver alguma, `fundirNoBanco` acrescenta o motivo `N militares escalados ficam fora da composição da guarnição que sobra`, e nada é gravado.
  - A prévia sempre mostra a lista.
- Nenhum dado pessoal real nos testes, só nomes fictícios. O relatório real fica fora do repositório.

## Pontos para a revisão

1. **A composição com as duas funções:** se uma guarnição tem "Chefe" e "Chefe de Guarnição" na mesma composição, a regra de hoje vale: com os mesmos valores, a linha repetida sai; com valores diferentes, é recusa. Teste os dois casos.
2. **A data da versão:** a guarnição que sobra pode ter a primeira versão num mês posterior ao das alocações antigas da fundida. Essas alocações ficam "sem versão na data" e contam como fora. O relatório tem de dizer isso, e não só "fora da composição".
3. **O acúmulo:** o acúmulo que aponta para a função fundida vai junto na reapontagem de hoje. Confira que a conferência o enxerga depois de reapontado.
4. **A prévia de hoje fica igual:** sem `junta` e sem nenhuma alocação nova fora, o relatório não ganha seção nenhuma, e os testes da 6.301 e da 6.303 continuam passando sem mudança.

---

### Tarefa 1: Juntar funções de nomes diferentes

**Arquivos:**
- Modificar: `apps/api/src/heranca/fusoes.ts` (`Decisoes`, `lerDecisoes`, `planejarFusoes`, `Fusao['motivo']`)
- Modificar: `apps/api/src/heranca/relatorio-das-fusoes.ts` (o texto do motivo `'juncao'`)
- Teste: `apps/api/test/fusoes-heranca.test.ts`

**Interfaces:**
- Produz:
  - `Decisoes = { mantem: ...; junta?: { cadastro: Cadastro; nome: string; em: string; unidade?: string }[] }`.
  - `Fusao['motivo']` ganha `'juncao'`.
  - `Plano.naoAchados` passa a aceitar também o item de `junta`. O relatório diz "junção não achada: nenhum item se chama "<em>"".

- [ ] **Passo 1: escrever os testes, com dados fictícios.**
  - `lerDecisoes`:
    - aceita `junta` com e sem `unidade`;
    - recusa `junta` sem `nome` ou sem `em`, ou com `cadastro` inválido, com a mensagem no padrão das outras;
    - sem `junta`, devolve como hoje.
  - `juntaChefe`: "Chefe" na 1ª SB e "Chefe de Guarnição" no CBMPE; com `junta`, a fusão é `Chefe → Chefe de Guarnição`, com o motivo `'juncao'`.
  - `juntaRenomeiaOQueSobra`: "Chefe" no CBMPE e "Chefe de Guarnição" na 1ª SB. Sobra o do CBMPE, renomeado para "Chefe de Guarnição", e ele aparece em `renomeios`.
  - `juntaComUnidade`: com `unidade`, só o item daquela unidade entra.
  - `juntaNaoAchada`: `em` inexistente vai para `naoAchados`.
  - `juntaEMantem`: o item que também está no `mantem` fica de fora.
  - A composição com as duas funções, com valores iguais e com valores diferentes (ponto 1 da revisão).
  - Depois da execução, as alocações de "Chefe" apontam para "Chefe de Guarnição".
- [ ] **Passo 2:** rodar os testes e conferir que falham.
- [ ] **Passo 3: implementar.**
  - Em `planejarFusoes`, antes de `processar`, a `chave` dos itens de cada `junta` passa a ser `chaveDe(em)`.
  - Na fusão desses itens, o motivo é `'juncao'`.
  - O que sobra com nome diferente de `em` entra em `renomeios`.
- [ ] **Passo 4:** `pnpm --filter api test -- fusoes-heranca` passa.
- [ ] **Passo 5:** commit "6.304: a fusão junta funções de nomes diferentes".

### Tarefa 2: A conferência das vagas

**Arquivos:**
- Modificar: `apps/api/src/heranca/executar.ts` (`fundirNoBanco`)
- Criar: a função de leitura, num arquivo próprio, `apps/api/src/heranca/fora-da-composicao.ts`
- Modificar: `apps/api/src/heranca/relatorio-das-fusoes.ts`
- Teste: `apps/api/test/fusoes-heranca.test.ts`

**Interfaces:**
- Produz:
  - `foraDaComposicao(c: Consulta): Promise<ForaDaComposicao[]>`, com `ForaDaComposicao = { chave: string; guarnicao: string; unidade: string; funcao: string; data: string; semVersao: boolean; acumulo: boolean }`. A `chave` é o id da alocação, mais `:acumulo:<id>` quando a linha vem do acúmulo.
  - `ResultadoDasFusoes.foraDaComposicao: { guarnicao: string; unidade: string; funcao: string; militares: number; de: string; ate: string; semVersao: boolean }[]`, agrupado por guarnição, função e `semVersao`, com o primeiro e o último dia.
  - No relatório, uma seção nova:
    `## Militares escalados que ficam fora da composição`, logo depois de "Resumo", só quando a lista não está vazia. Cada linha diz: `"Incêndio" no CBMPE, função "Chefe": 42 alocações de 01/11/2026 a 31/12/2026 (a composição que sobra não tem essa função)`. Com `semVersao`, o fim da linha é `(a guarnição que sobra não tem versão nessa data)`.

- [ ] **Passo 1: escrever os testes, com dados fictícios.**
  - `foraDepoisDaFusao`: a guarnição de baixo tem "Chefe" na composição e 2 alocações em "Chefe"; a de cima tem "Chefe de Guarnição". Sem `junta`, as 2 alocações aparecem, e com `--aplicar` nada é gravado, com o motivo novo. Com a `junta` da Tarefa 1, a lista fica vazia e grava.
  - `foraAntesNaoConta`: uma alocação que já estava fora da composição antes da fusão não aparece e não bloqueia.
  - `semVersaoNaData`: a alocação de outubro na fundida, e a que sobra só tem versão desde novembro: aparece com `semVersao`.
  - `acumuloFora`: o acúmulo numa função que some da composição aparece com `acumulo: true` (ponto 3 da revisão).
  - Os testes da 6.301 e da 6.303 continuam passando (ponto 4 da revisão).
- [ ] **Passo 2:** rodar os testes e conferir que falham.
- [ ] **Passo 3: implementar.**
  - `foraDaComposicao` é uma leitura só, com `lateral` na versão vigente por alocação. Ela é chamada no começo de `fundirNoBanco`, antes de `planejarFusoes`, e de novo depois de `executarFusoes`.
  - A diferença entre os dois conjuntos, pela `chave`, é a lista nova.
- [ ] **Passo 4:** `pnpm --filter api test -- fusoes-heranca levantamento-heranca`, `pnpm test`, `pnpm typecheck` e `pnpm build:vercel` passam.
- [ ] **Passo 5:** commit "6.304: a fusão confere as vagas antes de gravar".

## Depois do merge (PLANEJAMENTO)

1. Montar um arquivo de decisões novo, fora do repositório: `{"mantem": [], "junta": [{"cadastro": "funcao", "nome": "Chefe", "em": "Chefe de Guarnição"}]}`.
   - O `mantem` vai vazio, porque os dois nomes trocados da 6.301 já estão gravados. O nome antigo não seria achado, e isso recusaria a gravação.
   - A fusão de hoje já foi feita, então a prévia só deve trazer as junções do "Chefe".
2. Rodar a prévia no banco real, sem gravar. Mostrar ao usuário as funções "Chefe" que se juntam e a lista de militares fora da composição.
   - As alocações em "Chefe" que hoje estão fora devem sair da lista.
3. Só gravar com uma nova autorização do usuário e uma nova cópia de segurança (BACK-END).
