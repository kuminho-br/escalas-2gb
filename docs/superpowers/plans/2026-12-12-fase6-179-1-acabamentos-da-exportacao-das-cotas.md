# 6.179.1: os acabamentos da exportação das cotas

> **Para quem executa:** use superpowers:executing-plans. Cada tarefa tem o seu ciclo de teste. Rode os testes por pacote, um de cada vez. Antes de enviar a branch, rode `pnpm test && pnpm typecheck && pnpm build:vercel`. Não há tela nova: a Tarefa 2 só acerta a janela que já existe.

**Objetivo:** na planilha das cotas (6.179), um serviço prestado sai uma vez só, mesmo que duas cotas marcadas deem nele. Junto, saem os menores da revisão da 6.179.

**Origem:** a revisão final da 6.179 achou o caso. Duas cotas do mesmo mês podem dar no mesmo serviço em vigor: uma no serviço de cima e outra no adaptado pela unidade. A regra do serviço em vigor está em `servico_em_vigor`, na migração `0067_adaptacao.sql`, linha 120. Com as duas cotas marcadas, as linhas e o TOTAL DE COTAS saem em dobro, e a planilha é usada para pagar. **Decisão do usuário (12/12/2026, opção B, pela VALIDAÇÃO):** o serviço sai uma vez só, na cota do serviço adaptado, que é a mais específica. O motivo dele: a linha repetida viraria pagamento em dobro sem ninguém perceber. Ele descartou duas opções: deixar sair em dobro e só avisar na janela.

**Depois da 6.178.** Esta entrega começa da `origin/main` com a 6.178 (a sobra da cota) já mesclada. A 6.178 mexe na mesma rota: a janela lista a linha só da sobra, e a rota aceita o serviço dela. A regra nova vale para a lista inteira das cotas marcadas, a linha só da sobra inclusive.

**Branch:** `fase6-179-1-acabamentos-da-exportacao-das-cotas`. Sem migração.

## Decisões da PLANEJAMENTO (leves, listadas para o usuário)

- **A. Qual cota fica com o serviço.** Quando duas ou mais cotas marcadas dão no mesmo serviço em vigor, fica a do serviço mais adaptado, o mais perto do serviço em vigor.
  - **A medida:** a profundidade do serviço da cota, isto é, quantas adaptações há acima dele. O serviço original tem 0, a adaptação dele tem 1, a adaptação da adaptação tem 2.
  - **O fundamento:** as cotas que dão no mesmo serviço em vigor estão na mesma cadeia de adaptações (`adapta_id`), porque cada serviço adapta um só. Por isso a profundidade não empata.
  - **Se mesmo assim empatar,** fica a primeira na ordem da planilha (prioridade, nome), e a regra continua determinística.
  - As outras cotas do grupo não dão linha nenhuma.
- **B. A linha por militar segue a mesma regra.** A conta é feita sobre as cotas que ficaram, e o TOTAL DE COTAS e os SERVIÇOS não contam o serviço duas vezes. A VALIDAÇÃO pediu isso.
- **C. A janela e a tela Cotas não mudam.** A janela não avisa que uma cota ficou sem linhas, porque o usuário descartou o aviso como solução. A coluna "Distribuídas" da tela continua a contar as alocações do serviço em vigor em cada cota: ela mostra o uso de cada cota, e não o pagamento.
- **D. A coluna SERVIÇO** continua com o nome do serviço da alocação, que é o que está na escala. O campo `nome` de `DaCota` é lido e nunca usado: sai da consulta e do tipo. A consulta continua ordenada por `c.prioridade, s.nome`.
- **E. Ficam como estão** dois menores da revisão:
  - a dica do botão desligado, que não recebe foco do teclado e falta quando a consulta das cotas falha (o Pecúlio faz igual, e o acerto fica para quando as duas janelas forem vistas juntas);
  - o teto de 5.000 linhas, que é conferido depois de carregar e ordenar as cotas (é aceitável neste tamanho).

## Global Constraints

- Nenhum dado real: testes só com nomes, matrículas e CPFs fictícios, e a marca `de_teste` na API.
- Nenhum texto novo na tela nem na API.
- As frases da 6.179 não mudam.
- O teste não deixa o banco de teste mudado para o teste seguinte: o que um teste grava ou altera, ele desfaz no `finally`.

## Review Focus

1. **Só a cota de cima marcada:** as linhas saem, nela. A regra só tira linhas quando há mais de uma cota marcada no mesmo serviço em vigor.
2. **Só a cota adaptada marcada:** as linhas saem normalmente.
3. **A linha só da sobra (6.178) junto de uma cota do mês no mesmo serviço em vigor:** uma vez só, na mais adaptada.
4. **A linha por militar:** o TOTAL DE COTAS e os SERVIÇOS de quem serviu no serviço repetido contam cada serviço uma vez.
5. **O teto de 5.000 linhas** conta as linhas que saem de verdade, depois de tirar a repetição.

---

### Tarefa 1: o serviço sai uma vez só (API)

**Arquivos:**
- Modificar: `apps/api/src/cadastros/exportar-cotas.ts`
  - a consulta das cotas marcadas (hoje nas linhas 106 a 113) traz a profundidade do serviço da cota e deixa de trazer `nome`;
  - depois da conferência `cotas.length !== pedidos.length`, a lista fica só com uma cota por serviço em vigor (decisão A);
  - o laço das linhas percorre a lista que ficou.
- Teste: `apps/api/test/exportar-cotas.test.ts`, um `describe` novo.

**Interfaces:**
- `type DaCota = { id: string; valeId: string; profundidade: number }`. Se a 6.178 tiver acrescentado campos a `DaCota`, eles ficam.
- `function umaCotaPorServico(cotas: DaCota[]): DaCota[]`, no mesmo arquivo. Mantém a ordem de entrada. De cada grupo com o mesmo `valeId`, fica a de maior `profundidade`; no empate, a primeira.
- A profundidade é contada no banco, pela cadeia de `servico.adapta_id` a partir do serviço da cota (uma consulta recursiva).

- [ ] **Passo 1: os testes que falham.** Num `describe('o serviço sai uma vez só, na cota do serviço adaptado (6.179.1)')`, monte o cenário no próprio teste:
  - um serviço de diária do GB (`unidade_id: api.ids.gb`), com turno de 12 h;
  - a adaptação dele pela 1ª SB (`adapta_id` = o do GB, `adaptacao_desde: '2026-12-01'`), com turno de 12 h;
  - as cotas de dezembro na 1ª SB nos dois serviços, criadas com o `cotaDe` que já existe: a do serviço do GB com prioridade 1 e a da adaptação com prioridade 3. A cota da diária do cenário tem prioridade 2 e fica entre as duas;
  - duas alocações de militares fictícios na adaptação (o serviço em vigor), por exemplo ALFA no dia 15 e BRAVO no dia 16;
  - no `finally`, apague as alocações, as cotas, os turnos e os dois serviços.

  Os testes:
  - `as duas cotas marcadas: cada serviço sai uma vez, na cota da adaptação`. Na forma `servico`, com `servicoIds` = [GB, adaptação] e as colunas `NOME COMPLETO` e `SERVIÇO`, saem 2 linhas, e não 4. Marque também a diária do cenário (prioridade 2), e as 2 linhas saem depois das linhas da diária: estão na posição da cota da adaptação (prioridade 3), e não na da cota do GB (prioridade 1).
  - `na linha por militar, o total de cotas e os serviços contam o serviço uma vez`. Na forma `militar`, com as colunas `NOME COMPLETO`, `TOTAL DE COTAS` e `SERVIÇOS`: ALFA sai com `TOTAL DE COTAS: '1'` e `SERVIÇOS: '1'`, numa linha só.
  - `só a cota do serviço de cima marcada: as linhas saem nela`. Com `servicoIds` = [GB], saem as 2 linhas.
  - `só a cota da adaptação marcada: as linhas saem nela`. Com `servicoIds` = [adaptação], saem as 2 linhas.
  - `o teto conta as linhas depois de tirar a repetição`. Chame `exportarCotas(api.banco, api.usuarios.escalante, sb1, pedido, '2026-12-05', 2)` com as duas cotas marcadas: `ok: true`. Com `limite` 1, a resposta é `ok: false` com `Mais de 1 linhas. Marque menos cotas.`.
  - Se a 6.178 já estiver na main, mais um teste: `a linha só da sobra e a cota do mês no mesmo serviço em vigor saem uma vez`. Monte o cenário com os helpers da 6.178 que estiverem no arquivo. Sem esses helpers, deixe de fora e diga no resumo.
- [ ] **Passo 2:** rode `pnpm --filter api test exportar-cotas` e veja os testes novos falharem (4 linhas em vez de 2; total 2 em vez de 1).
- [ ] **Passo 3:** implemente `umaCotaPorServico` e a profundidade na consulta, e troque `cotas` por `umaCotaPorServico(cotas)` no laço das linhas.
- [ ] **Passo 4:** rode de novo. Todo o arquivo fica verde, os testes da 6.179 inclusive.
- [ ] **Passo 5: mutações.** Prove que os testes pegam cada uma e desfaça:
  - ficar com a menor profundidade;
  - não tirar a repetição;
  - conferir o teto antes de tirar a repetição.
- [ ] **Passo 6:** commit.
  `git commit -m "6.179.1: o serviço em duas cotas marcadas sai uma vez, na cota do serviço adaptado"`

### Tarefa 2: os menores da revisão (API e site)

**Arquivos:**
- `apps/api/test/exportar-cotas.test.ts`: o teste `a lotação sai pela data do serviço…`, hoje nas linhas 191 a 210, muda o rastreio do ECO e não o repõe. Ponha a mudança do rastreio dentro do `try` e reponha no `finally`: apague o período da 2ª SB que o teste inseriu e volte o `ate` do período antigo para `null`. Prova: rode o arquivo inteiro duas vezes em ordem aleatória (`--sequence.shuffle`), e tudo fica verde.
- `apps/web/src/__testes__/exportar-cotas.test.tsx`: o título `'só as cotas marcadas saem; sem nenhuma cota marcada, o botão fica desligado'` (linha 166) passa a ser `'só as cotas marcadas saem'`. O teste seguinte já confere o botão desligado.
- `apps/web/src/componentes/cotas/ExportarCotas.tsx`, linha 122: `aria-controls={aberto ? id : undefined}`. Teste novo no mesmo arquivo de testes do site: o botão do grupo fechado não tem `aria-controls`, e o aberto tem o id do painel, que existe na página.

- [ ] **Passo 1:** escreva o teste do `aria-controls` e veja falhar.
- [ ] **Passo 2:** faça as três mudanças.
- [ ] **Passo 3:** rode `pnpm --filter web test exportar-cotas` e `pnpm --filter api test exportar-cotas`. Tudo verde.
- [ ] **Passo 4:** commit.
  `git commit -m "6.179.1: o teste da lotação repõe o rastreio, o título de um teste e o aria-controls do grupo fechado"`

## Para a VALIDAÇÃO (roteiro, 3 minutos; só militares fictícios, no Laboratório ou numa seção de teste)

Prepare dois serviços de diária: um da unidade de cima e a adaptação dele pela seção. Cada um tem uma cota no mês, e há dois militares fictícios escalados na adaptação.

1. Em Cotas, toque em "Exportar" com as duas cotas marcadas. Cada serviço sai uma vez só, na cota da adaptação.
2. Escolha "Uma linha por militar em cada cota". Cada militar sai uma vez, com o total de cotas e os serviços sem dobrar.
3. Desmarque a cota da adaptação. As linhas saem na cota de cima.
4. A tela Cotas não muda: as duas cotas continuam mostrando as mesmas "Distribuídas".
