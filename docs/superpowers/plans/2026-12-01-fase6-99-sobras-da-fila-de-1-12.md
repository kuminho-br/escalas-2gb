# 6.99: sobras da fila de 1/12 — plano de implementação

> **Para quem executa:** SUB-SKILL OBRIGATÓRIA: use superpowers:executing-plans (ou superpowers:subagent-driven-development) para executar este plano tarefa a tarefa. Os passos usam caixas (`- [ ]`) para o acompanhamento.

**Objetivo:** fechar as pendências menores que a DESENVOLVIMENTO registrou ao entregar a 6.96, a 6.97 e a 6.93.2, e tirar dos testes as matrículas de exemplo na faixa real (990xxx-x).

**Arquitetura:** acertos pequenos no site e na API, sem migração e sem regra nova. Cada tarefa é independente das outras.

**Tecnologia:** React 19, TanStack Query, Hono, Vitest e Testing Library.

**Spec:** as linhas 6.96, 6.97 e 6.93.2 do roadmap (`docs/superpowers/plans/2026-11-16-roadmap-migracao.md`), com as pendências menores de cada uma. A regra das matrículas está no `CLAUDE.md`: 990xxx-x é de militar real, e o teste usa 100xxx-x.

## Restrições gerais

- Branch `fase6-99-sobras-da-fila-de-1-12`, a partir da `origin/main`. Uma entrega, um PR.
- Nada de dado pessoal real em teste: nomes fictícios e matrículas `100xxx-x`. Testes que dependem do dia usam `fixarHoje()`.
- Tarefa de tela: ative a skill frontend-design e confira no navegador em 1440, 768 e 390 px, sem rolagem lateral.
- Antes de entregar: `pnpm test && pnpm typecheck && pnpm build:vercel`.
- Execução no Sonnet (high) e revisão no Opus (medium), com o modelo explícito, sem trocar no meio.

## Fora desta entrega (de propósito)

- **A competência Escalas na Grade** (quem tem só a competência traz e tira, mas não lê nem escreve na Grade): é o assunto da 6.95, "escalas pelo alcance", que espera o usuário. Hoje `exigirLeituraDaEscala` (`apps/api/src/visao/leitura.ts:12`) e as rotas que gravam usam `exigirPapel`; mudar só a leitura deixaria a pessoa vendo sem poder escalar.
- **O vínculo que terminou antes do mês, com alocação no mês:** fica como está. O militar entra pela alocação e é tratado como quem foi escalado aqui sem vínculo, que não tem dia travado (`apps/api/src/grade/grade.ts:235`).
- **O 403 da senha provisória** escondendo o "Acesso ao sistema": nesse caso o site abre antes a tela de criar a senha, então não há o que fazer.
- **A marca "Pronto A (3ª SB)"**, com a letra do turno: fica como está.
- **Matrículas 990xxx-x em `prototipo/` e `casos/`:** dependem de regravar os casos pelo protótipo; ficam para outra entrega.

## Foco da revisão

1. **Célula fora do vínculo com serviço desta unidade:** continua clicável, para remover ou trocar o serviço. Só trava quando não há nenhum serviço desta unidade nela.
2. **Painel do dia de quem saiu da unidade no meio do mês:** num dia depois da saída, mostra a "Unidade de origem" (a lotação daquele dia). Num dia antes da saída, não mostra.
3. **Trecho com 5 alocações ou mais:** não se pega, e a dica diz por quê, em vez de a API recusar com 400.
4. **A troca das matrículas não muda o que os testes conferem:** nenhum teste passa a ter dois militares com a mesma matrícula, e o total de testes não muda.

---

### Tarefa 1: os trazidos na Grade (sobras da 6.96)

**Arquivos:**
- Modificar `apps/web/src/componentes/grade/CelulaDaGrade.tsx:68`. `travadaPeloVinculo` passa a ser verdadeiro quando o dia está fora do vínculo e nenhum bloco da célula é desta unidade (`!blocos.some((b) => !b.deOutraUnidade)`), em vez de `blocos.length === 0`. O serviço de outra unidade sozinho não destrava a célula.
- Modificar `apps/api/src/grade/dia.ts:119-128`. A "Unidade de origem" aparece quando a lotação nesta unidade não cobre o dia, e não só quando o militar não tem lotação aqui no mês (`!m.jornada`). A condição nova é `!m.jornada || !(m.desde <= data && (m.ate === null || m.ate >= data))`; a consulta da origem continua a mesma.
- Testes:
  - `apps/web/src/__testes__/` (o arquivo da 6.96 que testa a Grade com trazidos);
  - `apps/api/test/grade-dia.test.ts`;
  - o teste das colunas PJES, Diárias e horas da 6.96.

- [ ] **Passo 1: os testes que falham**
  - `it('o dia fora do vínculo só com o serviço de outra unidade fica travado')`: a célula tem `aria-disabled` e a dica "Fora do período em que este militar está nesta unidade.".
  - `it('o dia fora do vínculo com um serviço desta unidade continua clicável')`: sem `aria-disabled`.
  - `it('o painel do dia mostra a unidade de origem num dia depois da saída da unidade')`: militar lotado aqui de 1 a 10 e noutra seção a partir de 11. No dia 20, `unidadeDeOrigem` é o rótulo da outra seção; no dia 5, é `null`.
  - `it('o serviço PJES de outra unidade não conta na coluna PJES')`: reforça o teste fraco, que hoje só usa serviço ordinário.
- [ ] **Passo 2:** rodar os testes e conferir que os três primeiros FALHAM.
- [ ] **Passo 3:** implementar.
- [ ] **Passo 4:** rodar de novo. Esperado: PASSA.
- [ ] **Passo 5:** commit `6.99: os dias fora do vínculo e a unidade de origem de quem saiu no meio do mês`.

### Tarefa 2: dar função e mover (sobras da 6.97)

**Arquivos:**
- Modificar `apps/web/src/componentes/dar-funcao/DarFuncao.tsx`:
  - nas linhas 261 e 421, a frase diz "dos dois turnos" só com 2 alocações; com 3 ou 4, diz "dos {n} turnos";
  - o trecho com mais de 4 alocações (o limite de `Movimentos` em `pacotes/contratos/src/escala-do-mes.ts:203`) não se pega. A dica é "Este trecho tem turnos demais para mover de uma vez. Mova um turno por vez." Use a constante do contrato, e não o número 4 escrito à mão.
- Modificar `apps/api/src/escala/alocacoes.ts:299`. `moverNoTurno` devolve `{ escalaId, mes }` da alocação de data mais cedo, e não da de menor id.
- Modificar `apps/web/src/componentes/efetivo-por-dia/LinhaDoTempoDaGuarnicao.tsx:137`. `semPosicao` ficou sem efeito desde a régua em grade: remover a função e as duas chamadas (linhas 85 e 151), usando `base` direto.
- Modificar `apps/web/src/lib/busca-da-grade.ts:33`. O exemplo do comentário passa a `"1000011" e "100001-1"`. Os comentários de `apps/web/src/lib/texto.ts:3` e `apps/web/src/lib/matriculas-do-arquivo.ts:3` também trocam os exemplos para a faixa 100xxx-x.
- Testes: os da 6.97 para o trecho que emenda turnos e `moverNoTurno` (na API).

- [ ] **Passo 1: os testes que falham**
  - `it('o trecho de três turnos diz "dos 3 turnos"')`.
  - `it('o trecho com cinco alocações não se pega e mostra a dica')`.
  - `it('moverNoTurno devolve a escala e o mês da alocação mais cedo')`: duas alocações do mesmo militar, a de id menor com a data mais tarde.
- [ ] **Passo 2:** rodar os testes e conferir que FALHAM.
- [ ] **Passo 3:** implementar.
- [ ] **Passo 4:** rodar de novo. Esperado: PASSA, e os testes da régua do Efetivo continuam verdes sem `semPosicao`.
- [ ] **Passo 5:** commit `6.99: a frase e o limite do trecho emendado; moverNoTurno pela data`.

### Tarefa 3: a placa (sobras da 6.97)

**Arquivos:**
- Modificar `apps/web/src/componentes/Placa.tsx`, a partir da linha 61. Na placa com permuta que não é empilhada (a da Escala do mês), os três pontinhos das ações ficam na primeira linha, ao lado do nome. A linha da permuta vai embaixo, na largura toda, sem empurrar os pontinhos para uma terceira linha. Resolva pela ordem dos elementos ou por `order`; a linha da permuta continua com `basis-full`.
- Modificar `Placa.tsx` ou `apps/web/src/componentes/escala-do-mes/CardDaGuarnicao.tsx`. No celular (390 px), a placa com nome longo e serviço que não é o Pronto fica dentro da largura do cartão. O nome do serviço ao lado (`aoLado`) encolhe e corta com reticências, sem rolagem lateral. Esse ponto já existia antes da 6.97.
- Teste: o arquivo de testes da Placa em `apps/web/src/__testes__/`.

- [ ] **Passo 1: o teste que falha.** `it('na placa com permuta, as ações vêm antes da linha da permuta')`: no DOM, o botão das ações vem antes de `[data-permuta-de]`, ou tem `order` menor.
- [ ] **Passo 2:** rodar e conferir que FALHA.
- [ ] **Passo 3:** implementar. Conferir no navegador, com dados fictícios, a Escala do mês em 1440, 768 e 390 px, com uma placa em permuta e uma com nome longo e serviço Diária.
- [ ] **Passo 4:** rodar de novo. Esperado: PASSA.
- [ ] **Passo 5:** commit `6.99: a placa com permuta mantém as ações na primeira linha e não passa do cartão no celular`.

### Tarefa 4: sobras da 6.93.2

**Arquivos:**
- Modificar `apps/web/src/api/eu.ts:92`. Remover `noAlcanceDoPeculio`, que ficou sem uso, junto com os testes que só a exercitam. O filtro do alcance mora na API.
- Modificar `apps/web/src/__testes__/acesso-ao-sistema.test.tsx`. O teste do 403 espera um sinal positivo antes de conferir que o bloco não está lá, e não um tempo fixo de 100 ms. Esse sinal pode ser a chamada da consulta resolvida (`await waitFor(() => expect(consulta).toHaveBeenCalled())`) seguida de um ciclo de render.

- [ ] **Passo 1:** remover e ajustar.
- [ ] **Passo 2:** rodar `pnpm --filter web test eu acesso-ao-sistema`. Esperado: PASSA.
- [ ] **Passo 3:** commit `6.99: sem noAlcanceDoPeculio; o teste do 403 espera a consulta`.

### Tarefa 5: as matrículas de exemplo saem da faixa real

**Arquivos:** os testes e os textos de apoio de teste em `apps/` e `pacotes/` que usam matrícula no formato 990xxx-x, ou a mesma sem o hífen (990xxxx). Hoje são cerca de 750 ocorrências em 125 arquivos. Para achar: `git grep -nE "99[0-9]{4}-[0-9]|\b99[0-9]{5}\b" -- apps pacotes`.

**Regra da troca:**
- `990abc-d` vira `100abc-d`, e `990abcd` vira `100abcd`. Os dígitos `abc` e `d` ficam iguais.
- Hoje, 7 arquivos já usam as duas faixas. Neles, confira antes se a troca criaria duas matrículas iguais para militares diferentes. Quando criaria, use outro número livre da faixa 100xxx-x, como `100900-1` em diante.
- **Não mude** os comentários que explicam a regra sem citar um número, como "990xxx-x é matrícula de militar real", em `apps/api/src/laboratorio/separar.ts:2` e `apps/api/src/carga/exemplo.ts:7`.
- **Não mude** `prototipo/` nem `casos/` (ver "Fora desta entrega").
- O número de testes e o resultado de cada um não mudam.

- [ ] **Passo 1:** rodar `pnpm test` antes da troca e anotar o total de testes de `api` e de `web`.
- [ ] **Passo 2:** fazer a troca. Pode ser por script, revisando os 7 arquivos com as duas faixas à mão.
- [ ] **Passo 3:** conferir que `git grep -nE "99[0-9]{4}-[0-9]|\b99[0-9]{5}\b" -- apps pacotes` não acha mais nada (os comentários da regra não citam número).
- [ ] **Passo 4:** rodar `pnpm test`. Esperado: o mesmo total do Passo 1, tudo verde.
- [ ] **Passo 5:** commit `6.99: as matrículas de exemplo dos testes passam para a faixa 100xxx-x`.

### Entrega

- [ ] `pnpm test && pnpm typecheck && pnpm build:vercel` com saída 0.
- [ ] Enviar a branch e o resumo à PLANEJAMENTO.
