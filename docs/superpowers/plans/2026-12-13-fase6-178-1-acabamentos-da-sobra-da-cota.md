# 6.178.1: os acabamentos da sobra da cota

> **Para quem executa:** use superpowers:executing-plans. Cada tarefa tem o seu ciclo de teste. Rode os testes por pacote, um de cada vez. Antes de enviar a branch, rode `pnpm test && pnpm typecheck && pnpm build:vercel`. Não há tela nova: as mudanças estão na API, nas frases e na regra.

**Objetivo:** são duas decisões do usuário:
- cada serviço tem uma cota só por mês, contando o serviço em vigor;
- o mês cuja sobra o mês seguinte já usou não pode escalar mais.

Junto, entram os menores da revisão da 6.178.

**Origem:** as revisões da 6.178 e da 6.179.1. **Decisões do usuário de 13/12/2026:**
1. **Duas cotas no mesmo serviço em vigor:** o cadastro não deixa. Um mês pode ter duas cotas que dão no mesmo serviço em vigor: uma no serviço da unidade de cima e outra na adaptação da seção (6.98.6, `servico_em_vigor`). Hoje cada parte trata disso de um jeito. A tela Cotas conta as mesmas alocações e a mesma sobra nas duas, a trava usa só uma, e a planilha usa a da adaptação (6.179.1). Com a decisão, a segunda cota é recusada com uma frase, e quem quer mais aumenta a quantidade da que existe. A migração 0053 fez o mesmo ao juntar a cota interna e a externa.
2. **A sobra já usada:** bloquear. A sobra é calculada na hora. Se alguém escalar mais em novembro depois que dezembro já usou a sobra de novembro, dezembro passa do total sem aviso. Com a decisão, a trava de novembro conta o que dezembro já usou da sobra e recusa o serviço a mais.

**Branch:** `fase6-178-1-acabamentos-da-sobra-da-cota`. Sem migração.

## Decisões da PLANEJAMENTO (leves, listadas para o usuário)

- **A. Onde vale a decisão 1:** em todo caminho que grava cota, isto é, o cadastro (POST e PATCH), "Copiar do mês anterior" e a importação.
  - **Na cópia,** a cota do mês de origem que dá no mesmo serviço em vigor de uma cota que o destino já tem fica de fora, sem aviso. Hoje a cópia já pula, sem aviso, a cota do mesmo serviço.
  - **Se o mês de origem tiver duas cotas no mesmo serviço em vigor do destino** (dado antigo), vai só uma: a do serviço mais adaptado (como na 6.179.1) e, no empate, a de menor prioridade.
- **B. As cotas que já estão gravadas não mudam.** Não há migração. A DESENVOLVIMENTO não consulta o banco real. Se houver um par antigo, as telas continuam como hoje, e a planilha usa a regra da 6.179.1.
- **C. A regra da decisão 2:** um serviço a mais no mês M é recusado quando ele diminui a sobra que M passa a M+1 e, depois dele, essa sobra fica menor do que o que M+1 já usou dela.
  - **"O que M+1 já usou":** os escalados de M+1 no serviço, menos a cota recebida em M+1 (zero sem cota), nunca abaixo de 0.
  - **Só pesa quando a cota de M acumula.** A linha só da sobra não pesa: ela não passa nada adiante, porque a sobra não encadeia.
- **D. Só escalar é recusado.** Mexer no cadastro da cota de M não é bloqueado: baixar a quantidade, desligar "Acumula" ou remover. É o que a RN-126 já diz da cota reduzida, e a linha de M+1 fica em vermelho na tela Cotas. Remover um serviço nunca é bloqueado.
- **E. Os contadores não mudam.** O "restam" da Escala do mês e do Efetivo por dia continua mostrando o disponível do mês. A frase da recusa explica por que o serviço a mais não entra.
- **F. Duas cotas de M que passam para o mesmo serviço de M+1** somam as sobras. Isso é legítimo quando a adaptação começa em M+1. Hoje só a primeira conta (Minor 1 da 6.178). As outras informações da sobra (o serviço e a prioridade) continuam sendo as da primeira.
- **G. A linha só da sobra** mostra o nome e a cor do serviço em vigor no mês, e não os da cota do mês anterior (Minor 4 da 6.178).
- **H. Ficam como estão:**
  - a guarda de "alteração não salva", que ignora as caixas de marcar em todo o site;
  - o `servico_em_vigor` repetido na consulta da sobra;
  - a CTE da profundidade, que para em 10 níveis.

## Global Constraints

- Nenhum dado real: testes só com nomes, matrículas e CPFs fictícios, e a marca `de_teste` na API.
- **Os textos, exatos.** Neles, `<mês>` é `mesPorExtenso`, por exemplo `novembro de 2026`, e `<seguinte>` é o mês seguinte por extenso:
  - **o cadastro (POST e PATCH),** quando a outra cota é de outro serviço que vale para o mesmo serviço: `Já existe uma cota de <serviço da outra cota> em <mês>, que vale para o mesmo serviço. Aumente a quantidade dela.` (409). Quando a outra cota é do mesmo serviço, a frase de hoje continua: `Já existe uma cota de <serviço> em <mês>.`;
  - **a importação,** na linha recusada: a mensagem `Já existe uma cota de <serviço da outra cota> em <mês>, que vale para o mesmo serviço` e a solução `Some as quantidades numa linha só, na cota de <serviço da outra cota>.`;
  - **escalar:** `O que sobrou de <serviço> em <mês> já foi escalado em <seguinte>. Para escalar mais, aumente a cota de <mês> na tela Cotas.`;
  - **desfazer uma remoção:** `Não dá para desfazer: o que sobrou de <serviço> em <mês> já foi escalado em <seguinte>. Aumente a cota de <mês> na tela Cotas.`.
- As regras mudam direto no texto, sem "Adendo". A RN-35 e a RN-143 mudam na Tarefa 4. As duas decisões já têm linha em `docs/decisoes.md`, que a PLANEJAMENTO pôs no PR do plano.

## Review Focus

1. **A cota do mesmo serviço** (não a adaptada) continua com a frase de hoje, e o PATCH que mantém o serviço da própria cota não se recusa a si mesmo.
2. **A cota na adaptação que só começa no mês seguinte** é aceita no mês atual. As duas só dão no mesmo serviço a partir da adaptação.
3. **O mês M com a sobra ainda não usada por M+1** escala normalmente até o disponível de M, com a sobra de M-1 inclusive.
4. **O lote (6.84),** que lê a cota uma vez para o mês, também para no limite da decisão 2, e não só no disponível.
5. **Remover em M+1 libera M:** com menos escalados em M+1, M volta a poder escalar.

---

### Tarefa 1: uma cota por serviço em vigor (cadastro, cópia e importação)

**Arquivos:**
- `apps/api/src/cadastros/cotas.ts`:
  - `cotaIgual` (linhas 74 a 81) passa a comparar pelo serviço em vigor no mês: `servico_em_vigor(c.servico_id, c.unidade_id, c.mes) = servico_em_vigor($3, $1, $2::date)`. Ela devolve também o `servicoId` da cota achada, para a rota escolher a frase;
  - o POST (linha 139) e o PATCH (linha 177) escolhem a frase pelo `servicoId`;
  - a cópia (linhas 236 a 275): o `not exists` do destino compara o serviço em vigor no mês de destino. Quando a origem tem duas cotas que dão no mesmo serviço do destino, só uma vai (decisão A). A contagem `puladas` continua sendo só a do serviço desativado.
- `apps/api/src/importacao/cotas.ts`:
  - a chave das linhas lidas (`vistas`, linha 155) e a de `doSistema` (linha 174) passam a ser o mês mais o serviço em vigor nesse mês, com uma consulta só, por `servico_em_vigor`;
  - a linha cujo serviço é **o mesmo** da cota do sistema continua sendo uma alteração;
  - a linha cujo serviço é **outro**, mas vale para o mesmo serviço, é recusada com a frase do Global Constraints;
  - duas linhas da planilha no mesmo serviço em vigor: a segunda é recusada com a mesma frase, citando a primeira.
- Testes: `apps/api/test/cotas.test.ts` e o teste da importação das cotas (`apps/api/test/importacao-cotas*.test.ts`, ou o arquivo que já testa a aba de cotas).

**Interfaces:**
- `cotaIgual(c, unidadeId, mes, servicoId, exceto?): Promise<{ servico: string; servicoId: string } | null>`.
- Para os testes, monte a adaptação como em `apps/api/test/exportar-cotas.test.ts` (6.179.1): o serviço do GB e a adaptação pela 1ª SB com `adapta_id` e `adaptacao_desde`.

- [ ] **Passo 1: os testes que falham.**
  - `a cota na adaptação é recusada quando o mês já tem a do serviço de cima`. Depois do POST da cota do GB em dezembro, o POST da adaptação responde 409 com a frase nova, citando o serviço do GB. E o contrário: depois da cota da adaptação, a do GB também é recusada, citando a adaptação.
  - `a cota do mesmo serviço continua com a frase de hoje`. Responde 409 com `Já existe uma cota de <serviço> em dezembro de 2026.`.
  - `a adaptação que só começa no mês seguinte não conflita`. Com `adaptacao_desde` em janeiro, as duas cotas de dezembro são aceitas (201).
  - `o PATCH que troca o serviço para um que vale para o mesmo serviço de outra cota é recusado`. Já `o PATCH que mantém o serviço da própria cota passa`.
  - `a cópia não leva a cota que dá no mesmo serviço em vigor de uma que o destino já tem`. O destino tem a cota da adaptação, e a origem tem a do GB: `copiados: 0`, e o destino continua com uma cota só.
  - Na importação: `a linha de um serviço que vale para o mesmo serviço de uma cota do sistema é recusada`, com a mensagem e a solução exatas. Já `a linha do mesmo serviço continua sendo uma alteração`.
- [ ] **Passo 2:** rode e veja falhar.
- [ ] **Passo 3:** implemente.
- [ ] **Passo 4:** rode `pnpm --filter api test cotas` e o arquivo da importação. Tudo verde.
- [ ] **Passo 5: mutações.** Prove que os testes pegam cada uma e desfaça:
  - comparar só o `servico_id`;
  - comparar o serviço em vigor no mês errado (o de hoje);
  - a cópia sem o serviço em vigor.
- [ ] **Passo 6:** commit.
  `git commit -m "6.178.1: uma cota por serviço em vigor no mês (cadastro, cópia e importação)"`

### Tarefa 2: o mês cuja sobra já foi usada não escala mais (a trava)

**Arquivos:**
- `apps/api/src/cadastros/cota-do-servico.ts`:
  - `CotaDoServico` (linha 8) ganha `limiteDoSeguinte: number | null`;
  - `cotaDoServico` (linhas 57 a 68) calcula esse limite;
  - `MotivoDaCota` (linha 93) ganha `'sobra_usada'`;
  - `motivoPelaCota` confere o limite **depois** de `conferirCota`: se `conferirCota` já recusa, vale o motivo dele;
  - `fraseDaRecusa` e `fraseDoDesfazer` ganham as frases do Global Constraints.
- Não mudam: os chamadores de `alocacoes.ts`, `lote.ts`, `grade/dia.ts` e `oficiais/rotas.ts`. Eles já passam por `cotaDoServico` e `motivoPelaCota`.
- Teste: `apps/api/test/cota-sobra.test.ts`, ou o arquivo em que a 6.178 testou a trava da sobra, com um `describe` novo.

**Interfaces:**
- `limiteDoSeguinte`: o número máximo de escalados no mês M, nesse serviço, que ainda deixa para M+1 o que ele já usou da sobra.
  - É `null` em quatro casos: sem cota de M (inclusive a linha só da sobra), cota de M que não acumula, M+1 que não usou nada da sobra, ou cota de M que já não tem sobra própria (`quantidade recebida − escalados de M ≤ 0`).
  - Fora desses casos, o cálculo é `escaladosDeM + max(0, sobraParaOSeguinte − usadoNoSeguinte)`.
  - `sobraParaOSeguinte` é o valor de `sobrasDoMesAnterior(c, unidadeId, M+1, servicoId)`, com a soma da Tarefa 3.
  - `usadoNoSeguinte = max(0, escalados de M+1 no serviço em vigor em M+1 − cota recebida em M+1 nesse serviço)`.
- `motivoPelaCota` recusa com `'sobra_usada'` quando `limiteDoSeguinte !== null && escalados.total + 1 > limiteDoSeguinte`.

- [ ] **Passo 1: os testes que falham.** O cenário fica em novembro e dezembro de 2026. Novembro tem 10 recebidas, "Acumula" ligado e 7 escalados, e por isso passa 3 a dezembro. Dezembro tem 10 recebidas e 12 escalados, e por isso usou 2 da sobra.
  - `novembro escala até deixar a dezembro o que ele usou`. O 8º serviço de novembro passa e deixa a sobra em 2. O 9º é recusado com a frase de escalar.
  - `remover em dezembro libera novembro`. Com 2 serviços de dezembro removidos, o 9º de novembro passa.
  - `sem uso da sobra em dezembro, novembro escala até o disponível dele`. Com dezembro em 10 escalados, novembro vai até 10.
  - `com "Acumula" desligado em novembro, não há limite do seguinte`. Desligar a opção é aceito, mesmo com dezembro passando do total (decisão D).
  - `o lote para no limite`. Use o caminho do lote (6.84) com 3 serviços de novembro: entram 1 e a recusa vem nos outros 2, com a frase.
  - `desfazer a remoção recusa com a frase do desfazer`. Remova um serviço de novembro, escale em dezembro até usar a sobra liberada, e desfaça a remoção.
- [ ] **Passo 2:** rode e veja falhar.
- [ ] **Passo 3:** implemente.
- [ ] **Passo 4:** rode `pnpm --filter api test`, só os arquivos de cota, alocação e lote. Tudo verde. O teto de consultas do Efetivo por dia não muda, porque ele não chama `cotaDoServico`. Se mudar, diga quanto no resumo.
- [ ] **Passo 5: mutações.** Prove que os testes pegam cada uma e desfaça:
  - sem o `max(0, …)` no usado;
  - conferir antes de `conferirCota`;
  - o limite também na cota que não acumula.
- [ ] **Passo 6:** commit.
  `git commit -m "6.178.1: o mês cuja sobra o seguinte já usou não escala mais"`

### Tarefa 3: a sobra soma as cotas que passam para o mesmo serviço, e a linha só da sobra mostra o serviço em vigor

**Arquivos:**
- `apps/api/src/cadastros/cota-do-servico.ts`, `sobrasDoMesAnterior` (linhas 18 a 39):
  - duas cotas do mês anterior que dão no mesmo serviço de agora **somam** as quantidades (decisão F). O resto da sobra continua sendo o da primeira;
  - `servico` e `cor` passam a ser os do serviço em vigor, `sa.nome` e `sa.cor`, que já estão na consulta (decisão G).
- Testes: o arquivo da sobra da 6.178.

- [ ] **Passo 1: os testes que falham.**
  - `duas cotas de novembro que dão no mesmo serviço em dezembro somam as sobras`: o serviço do GB e a adaptação que começa em dezembro, com 5 e 3 de sobra, dão `quantidade: 8`.
  - `a linha só da sobra de um serviço adaptado mostra o nome e a cor do serviço em vigor`.
- [ ] **Passo 2:** rode e veja falhar. Implemente. Rode e veja passar.
- [ ] **Passo 3: mutação.** Ficar com a primeira, e não somar: o teste pega. Desfaça.
- [ ] **Passo 4:** commit.
  `git commit -m "6.178.1: a sobra soma as cotas que passam para o mesmo serviço, e a linha só da sobra mostra o serviço em vigor"`

### Tarefa 4: os testes que não repõem o banco, e as regras

**Arquivos:**
- `apps/api/test/exportar-cotas.test.ts`:
  - os testes MUDOU e CHEGOU (6.179) passam a repor o rastreio no `finally`;
  - a reposição do rastreio do ECO guarda o id do período original, em vez de repetir a data à mão;
  - em `comAdaptacao` (6.179.1), os serviços e os turnos são criados dentro do `try`.
  - Prova: o arquivo fica verde duas vezes com `--sequence.shuffle`.
- `docs/negocio/regras/cotas-voluntariado-permutas.md`:
  - **RN-35**, onde hoje diz "há uma só por serviço e mês": passa a dizer "há uma só por serviço em vigor e mês: a cota no serviço de cima e a cota na adaptação dele não convivem no mesmo mês (decisão do usuário de 13/12/2026)".
  - **RN-143**, no fim, duas frases. A primeira: "O mês cuja sobra o mês seguinte já usou não escala mais do que deixa essa sobra; mexer no cadastro da cota não é bloqueado (decisão do usuário de 13/12/2026)." A segunda: "Duas cotas do mês anterior que dão no mesmo serviço de agora somam as sobras."

- [ ] **Passo 1:** faça as mudanças e rode o arquivo duas vezes com `--sequence.shuffle`.
- [ ] **Passo 2:** commit.
  `git commit -m "6.178.1: os testes da exportação repõem o banco, e a RN-35 e a RN-143"`

## Para a VALIDAÇÃO (roteiro, 5 minutos; só militares fictícios, num serviço PJES fictício, no Laboratório ou numa seção de teste)

1. **Uma cota por serviço.**
   - Com um serviço da unidade de cima e a adaptação dele pela seção, cadastre a cota do serviço de cima em dezembro.
   - Tente cadastrar a da adaptação no mesmo mês. A frase é `Já existe uma cota de <serviço de cima> em dezembro de 2026, que vale para o mesmo serviço. Aumente a quantidade dela.`
2. **A cópia.** "Copiar do mês anterior" não cria a segunda cota.
3. **A sobra já usada.**
   - Em novembro, cadastre 10 com "Acumula" ligado e escale 7. Em dezembro, cadastre 10 e escale 12.
   - Volte a novembro e escale mais um: passa. O seguinte é recusado com `O que sobrou de <serviço> em novembro de 2026 já foi escalado em dezembro de 2026. Para escalar mais, aumente a cota de novembro de 2026 na tela Cotas.`
4. **Remover libera.** Remova 2 serviços de dezembro. Em novembro, o serviço que foi recusado agora passa.
5. **O cadastro não trava.** Desligar "Acumula" em novembro é aceito, e a linha de dezembro fica em vermelho na tela Cotas.
