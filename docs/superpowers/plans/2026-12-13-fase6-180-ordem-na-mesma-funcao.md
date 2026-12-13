# 6.180: a ordem dos militares na mesma função

> **Para quem executa:** use superpowers:executing-plans. Cada tarefa tem o seu ciclo de teste. Rode os testes por pacote, um de cada vez. Antes de enviar a branch, rode `pnpm test && pnpm typecheck && pnpm build:vercel`. Não há tela nova nem mockup: a mudança é a ordem que a API devolve.

**Objetivo:** na mesma guarnição e função, os militares aparecem do mais antigo ao mais moderno em toda tela e documento que mostra a guarnição com as funções.

**Origem:** item 188 do pool da VALIDAÇÃO, criado pelo usuário em 12/12/2026. O pedido, nas palavras dele: "Militares na mesma guarnição+função devem ser ordenados em ordem crescente de antiguidade". **Confirmado pelo usuário em 13/12:** o mais antigo vem primeiro. A ordem é o posto e depois o número da antiguidade, a "Ordem" do Pecúlio, do menor para o maior. É a mesma ordem da RN-101 e do glossário.

**Como está hoje** (levantado no código em 13/12):

| Tela | Ordem dentro da função | Onde |
|---|---|---|
| Escala do mês (montagem), a Escala do mês da Visualização e o PDF da escala | Nenhuma. É a ordem em que o banco devolve as linhas, mais ou menos a do lançamento, e ela pode mudar depois de mover alguém. | `apps/api/src/escala/leitura.ts:110-118`: a consulta das alocações não tem `order by`. As três telas usam `montarEscalaDoMes`. |
| Efetivo por dia | A linha do tempo: a hora de início, o ocupado antes da vaga e o trecho mais longo antes. No empate, a ordem do banco. | `apps/api/src/efetivo/efetivo-do-dia.ts:71-107` (`entradasDoDia`, sem `order by`, com os acúmulos no fim) e `pacotes/dominio/src/linhas-do-tempo.ts:82-83` (`distribuir`). |
| Efetivo do dia (tela e PDF) | Já é por antiguidade: o posto, a antiguidade e o nome de guerra. | `apps/api/src/escala/efetivo-da-corporacao.ts:66` e `:146` |
| Instruções | Já é por antiguidade. Não agrupa por guarnição e função. | `apps/api/src/instrucoes/aplicacao.ts:45` e `painel.ts:32,62` |

O escalante não tem como escolher à mão a ordem dentro da função. `alocacao` não tem coluna de posição, e arrastar só muda a guarnição e a função. A ordem nova não desfaz nada que alguém tenha arrumado.

**Branch:** `fase6-180-ordem-na-mesma-funcao`. Sem migração.

## Decisões da PLANEJAMENTO (leves, listadas para o usuário)

- **A. A ordem e os desempates** são os da RN-101 para as telas de escala:
  - o posto mais antigo primeiro, pela `posto_grad.ordem` maior;
  - depois a antiguidade menor, e quem não tem número fica por último;
  - por fim, a matrícula.
- **B. Na Escala do mês,** a ordem vale nas três leituras que usam `montarEscalaDoMes`: a montagem, a Visualização e o PDF da escala. Vale também para quem acumula uma vaga, pela antiguidade dele. Quem está em "sem posto" segue a mesma ordem, porque vem da mesma lista. Depois de escalar, mover ou remover alguém, a API devolve a escala inteira, e a nova ordem aparece de imediato. Não há troca otimista no site.
- **C. No Efetivo por dia,** a tela é uma linha do tempo, e a hora de início continua mandando. A antiguidade decide o empate: entre os que começam na mesma hora, o mais antigo fica na linha de cima. Assim, os turnos do mesmo horário saem por antiguidade. Num dia de A e B de 12 h, a primeira linha leva o mais antigo do A e o mais antigo do B.
- **D. O Efetivo do dia e as Instruções não mudam.** Os dois já seguem o posto e a antiguidade. O último desempate é o nome de guerra, e não a matrícula, e só pesa entre dois militares do mesmo posto com o mesmo número de antiguidade, ou os dois sem número. Fica como está.
- **E. A janela "Escolher militar"** fica de fora. Ela tem regra própria (RN-101: quem já está no turno vem primeiro), e a VALIDAÇÃO ainda está modelando com o usuário a reclamação do item 176 sobre ela.

## Global Constraints

- Nenhum dado real: testes só com nomes e matrículas fictícios, e a marca `de_teste` na API.
- Nenhum texto novo na tela.
- Os contratos não mudam: a ordem é a do array que já existe.
- A regra RN-101 ganha a frase nova direto no texto (sem "Adendo"). A decisão ganha uma linha em `docs/decisoes.md`, que a PLANEJAMENTO já pôs neste PR.

## Review Focus

1. **Postos diferentes:** o posto manda mesmo quando o mais moderno tem o número de antiguidade menor.
2. **Sem número de antiguidade:** quem não tem vai para o fim da função, e não para o começo (o `null` não pode contar como 0).
3. **Quem acumula:** o militar que acumula uma vaga entra nela na posição da antiguidade dele, e não no fim da função.
4. **O PDF da escala:** a tabela da guarnição segue a mesma ordem da tela, e as vagas vazias continuam depois dos ocupantes.
5. **O Efetivo por dia:** a ordem dos horários não muda; só o empate passa a ser por antiguidade.

---

### Tarefa 1: a Escala do mês (montagem, Visualização e PDF)

**Arquivos:**
- Modificar: `apps/api/src/escala/leitura.ts`, na consulta das alocações (linhas 110 a 118). Acrescente `order by p.ordem desc, m.antiguidade asc nulls last, m.matricula`.
  - A lista `ocupantes` é feita a partir de `alocacoes` com `flatMap`, e cada função a filtra com `filter`. As duas mantêm a ordem, inclusive a das vagas de acúmulo.
  - Se, ao implementar, alguma etapa entre a consulta e `funcoes` (linha 236) reordenar a lista, ordene `ocupantes` ali, com as mesmas chaves.
- Testes:
  - `apps/api/test/escala-leitura.test.ts`, um `describe` novo;
  - o teste do PDF da escala que já monta uma guarnição com ocupantes, em `apps/api/test/documentos-rotas.test.ts` ou no arquivo que tiver o PDF da escala do mês.

**Interfaces:** nenhuma nova. `FuncaoNoCard.ocupantes` mantém o tipo e só muda de ordem.

- [ ] **Passo 1: os testes que falham.** Num `describe('na mesma guarnição e função, do mais antigo ao mais moderno (6.180)')`, monte uma função com máximo de pelo menos 4 no mesmo dia e na mesma faixa. Escale nesta ordem, que é a inversa da esperada:
  - SEM, do posto mais baixo, sem antiguidade;
  - MODERNO, do posto mais baixo, com antiguidade 30;
  - ANTIGO, do posto mais baixo, com antiguidade 10;
  - CHEFE, do posto mais alto, com antiguidade 99.

  Os testes:
  - `o posto vem antes da antiguidade, e quem não tem antiguidade vai para o fim`: os `ocupantes` da função saem como CHEFE, ANTIGO, MODERNO, SEM.
  - `com o mesmo posto e a mesma antiguidade, decide a matrícula`: dois militares do mesmo posto e antiguidade 50, com matrículas fictícias `10.0002-x` e `10.0001-x`, escalados nessa ordem. A matrícula menor vem primeiro.
  - `quem acumula entra na posição da antiguidade dele`: CHEFE tem a alocação numa guarnição e acumula uma vaga desta função. Na função, ele vem antes de ANTIGO.
  - `a Visualização segue a mesma ordem`: a leitura da Escala do mês pela Visualização (`apps/api/test/visualizacao-leitura.test.ts`) traz os mesmos `ocupantes` na mesma ordem.
  - No PDF: `a tabela da guarnição traz os militares na ordem da antiguidade e as vagas vazias depois`. Leia a ordem dos nomes de guerra na linha da função, com o helper que o teste do PDF já usa para ler o texto.
- [ ] **Passo 2:** rode `pnpm --filter api test escala-leitura` (e o arquivo do PDF) e veja falhar.
- [ ] **Passo 3:** acrescente o `order by` e rode de novo. Tudo verde, inclusive os testes que já existiam. Se algum teste antigo esperava a ordem do lançamento, troque a expectativa pela ordem da antiguidade e diga no resumo qual foi.
- [ ] **Passo 4: mutações.** Prove que os testes pegam cada uma e desfaça:
  - `nulls first`;
  - sem o `p.ordem desc`;
  - `m.antiguidade desc`.
- [ ] **Passo 5:** commit.
  `git commit -m "6.180: a Escala do mês lista a função do mais antigo ao mais moderno"`

### Tarefa 2: o Efetivo por dia

**Arquivos:**
- Modificar: `apps/api/src/efetivo/efetivo-do-dia.ts`, em `entradasDoDia` (linhas 71 a 107).
  - A consulta passa a trazer `p.ordem as posto_ordem` e `m.antiguidade`.
  - A lista devolvida, com as alocações e os acúmulos juntos, sai ordenada pelas chaves da decisão A. Para isso, monte um `Map` por `militar_id` a partir das linhas da consulta e ordene o resultado final.
  - `Entrada` não muda de forma: as chaves ficam só no `Map`.
- Não muda: `pacotes/dominio/src/linhas-do-tempo.ts`. O `sort` de `distribuir` é estável, e o empate segue a ordem de entrada, que passa a ser a da antiguidade.
- Teste: `apps/api/test/efetivo-do-dia.test.ts`, um `describe` novo.

**Interfaces:** nenhuma nova.

- [ ] **Passo 1: os testes que falham.** Num `describe('no mesmo horário, o mais antigo na linha de cima (6.180)')`:
  - `três militares no mesmo turno e na mesma função saem por antiguidade`. Escale MODERNO, ANTIGO e CHEFE, nesta ordem, no mesmo turno e na mesma função. As linhas da função trazem CHEFE, ANTIGO, MODERNO, de cima para baixo.
  - `o horário continua mandando`. No mesmo dia, ponha MODERNO no turno A (07h às 19h) e CHEFE no turno B (19h às 07h), na mesma função. A ordem dos trechos continua a do horário: o trecho das 07h vem antes do das 19h na mesma linha, como hoje.
  - `quem acumula entra na posição da antiguidade dele`. CHEFE acumula a função, no mesmo turno de MODERNO, e fica na linha de cima.
- [ ] **Passo 2:** rode `pnpm --filter api test efetivo-do-dia` e veja falhar.
- [ ] **Passo 3:** implemente.
- [ ] **Passo 4:** rode de novo. Tudo verde, inclusive o teto de consultas do painel: a consulta é a mesma, com duas colunas a mais.
- [ ] **Passo 5: mutações.** Prove que os testes pegam cada uma e desfaça:
  - ordenar só as alocações e deixar os acúmulos no fim;
  - antiguidade nula como 0.
- [ ] **Passo 6:** commit.
  `git commit -m "6.180: o Efetivo por dia desempata o mesmo horário pela antiguidade"`

### Tarefa 3: a regra e o glossário

**Arquivos:**
- `docs/negocio/regras/sistema-e-interface.md`, RN-101 (linha 46). Na descrição, depois de "depois a antiguidade (RN-116).", acrescente: "Na mesma guarnição e função, os militares também aparecem nessa ordem na Escala do mês (montagem, Visualização e PDF), no Efetivo do dia e no Efetivo por dia; neste, a hora de início vem antes, e a antiguidade decide o mesmo horário (decisão do usuário de 13/12/2026, item 188)."
- `docs/negocio/glossario.md`, verbete "Antiguidade" (linha 77): nada a mudar, só confira que a frase continua certa.

- [ ] **Passo 1:** faça a mudança.
- [ ] **Passo 2:** commit.
  `git commit -m "6.180: a RN-101 vale na mesma guarnição e função"`

## Para a VALIDAÇÃO (roteiro, 4 minutos; só militares fictícios, no Laboratório ou numa seção de teste)

Escolha uma guarnição com uma função de pelo menos 3 vagas. No mesmo dia e turno, escale nesta ordem: um militar de posto mais baixo sem número de antiguidade, um de posto mais baixo com antiguidade alta, um de posto mais baixo com antiguidade baixa e um de posto mais alto.

1. Na Escala do mês, a função mostra o de posto mais alto primeiro. Depois vêm os de posto mais baixo, da antiguidade menor para a maior, e por último o sem número.
2. Arraste o mais moderno para outra função e volte com ele. A ordem continua a mesma.
3. A Escala do mês da Visualização e o PDF da escala mostram a mesma ordem.
4. No Efetivo por dia, os quatro aparecem na mesma ordem, de cima para baixo.
5. O Efetivo do dia, na tela e no PDF, já estava nessa ordem e continua igual.
