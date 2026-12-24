# 6.305: a mesma gravação junta as funções e apaga as alocações de teste de antes de dezembro

> **Substituído em parte pela [6.305.1](2026-12-24-fase6-305-1-fusao-sem-a-limpeza.md):** a limpeza (`apagarAntesDe`) foi gravada uma vez só, em 24/12/2026, e saiu do script; um arquivo de decisões que a traga é recusado.

> **Para quem executa:** use superpowers:executing-plans, tarefa por tarefa. Os passos usam caixas (`- [ ]`).

**Objetivo:** numa rodada só do `fundir-heranca.ts`, no banco real:
1. "Chefe" (1ª SB) se junta a "Chefe de Guarnição" (já funciona, 6.304);
2. "Resgatista" e "Socorrista" (as duas do CBMPE) viram uma função só, "Socorrista" (já funciona, 6.304);
3. **novo:** as alocações de antes de 01/12/2026 são apagadas, com o que depende delas.

**Origem:** decisões do usuário de 24/12, depois da prévia da 6.304 no banco real:
- "as alocações de novembro pra trás não são dados reais": o piloto começou em dezembro, e as anteriores são testes avulsos;
- Resgatista do Resgate e Socorrista do PE-Seguro são a mesma função, e fica "Socorrista". A 6ª SB já lança o Resgate com Socorrista: 8 alocações de janeiro ficavam fora da vaga;
- as três coisas numa entrega só, com a cópia de segurança que se fizer antes de gravar. Não precisa de uma cópia só para a limpeza.

A prévia com as duas junções (24/12, sem gravar) deu 0 recusas e nada apagado. 396 alocações voltam para dentro da vaga, e 28 continuam fora. As 28 são todas de novembro e somem com a limpeza.

**Arquitetura:** o arquivo de decisões ganha um campo opcional, `apagarAntesDe`. A limpeza roda dentro da mesma transação de `fundirNaTransacao` (`apps/api/src/heranca/executar.ts`), **antes** da primeira leitura de `foraDaComposicao`. Assim as alocações apagadas não entram na conferência das vagas. A prévia continua terminando em rollback, e `--aplicar` continua gravando só com todas as conferências em ordem. Não há migração.

**Planos anteriores:** [6.301](2026-12-23-fase6-301-fusoes-e-nomes-unicos.md), [6.303](2026-12-24-fase6-303-fusao-leva-o-ese.md) e [6.304](2026-12-24-fase6-304-fusao-confere-as-vagas.md).

## Restrições gerais

- **O formato:** `{"mantem": [], "junta": [...], "apagarAntesDe": "2026-12-01"}`. Sem o campo, nada se apaga, e o relatório fica igual ao de hoje.
- **A data:** tem de ser `AAAA-MM-01` e não pode passar do primeiro dia do mês corrente (`hojeRecife()`). Uma data errada é erro de `lerDecisoes`, com a mensagem `"apagarAntesDe" tem de ser o primeiro dia de um mês que já começou (ex.: 2026-12-01).` Isso protege o mês do piloto de um erro de digitação.
- **O que se apaga** (tudo com data anterior a `apagarAntesDe`):
  - `alocacao`, pela `data`. O que pende dela sai em cascata: acúmulos, acúmulos retirados, cobertura dos oficiais e ofertas do mural de permutas;
  - `remocao`, pela `data`;
  - `permuta`, pelo `mes`, com os `permuta_item` dela. Os itens saem primeiro, porque a chave não tem cascata.
- **Não se apaga:** cotas, funções padrão do mês, estado da escala, ordem da escala, versões de guarnição. A decisão do usuário é só sobre as alocações. Remoções e permutas vão junto porque descrevem as mesmas escalas de teste (decisão da PLANEJAMENTO).
- **Nenhum militar nem cadastro é apagado.** A auditoria registra as exclusões como de costume.

## Pontos para a revisão

1. **A ordem:** a limpeza vem antes de `foraDaComposicao(tx)`, a leitura do "antes". As alocações de novembro não podem aparecer em "continuam fora".
2. **A permuta:** o gatilho `permuta_dois_itens` (adiado para o fim da transação) exige 2 itens por permuta. Apagar os itens e a permuta na mesma transação tem de passar. Teste com uma permuta de novembro.
3. **A prévia não apaga:** sem `--aplicar`, as contagens aparecem no relatório e o banco fica igual.

---

### Tarefa 1: ler e conferir `apagarAntesDe`

**Arquivos:**
- Modificar: `apps/api/src/heranca/fusoes.ts` (`Decisoes`, `lerDecisoes`)
- Teste: `apps/api/test/fusoes-heranca.test.ts`

**Interfaces:**
- Produz: `Decisoes.apagarAntesDe?: string` (`AAAA-MM-01`).

- [ ] **Passo 1: testes que falham** (`describe('a gravação apaga os testes antigos (6.305)')`):
  - `apagarAntesDeLido`: `lerDecisoes({ mantem: [], apagarAntesDe: '2026-12-01' }).apagarAntesDe === '2026-12-01'`;
  - `apagarAntesDeAusente`: sem o campo, `apagarAntesDe` é `undefined`;
  - `apagarAntesDeInvalido`: `'2026-12-15'`, `'2026-13-01'`, `'dezembro'` e o primeiro dia do mês seguinte ao de `hojeRecife()` lançam o erro com o texto da restrição.
- [ ] **Passo 2:** rodar `pnpm --filter api test -- fusoes-heranca`. Os testes novos falham.
- [ ] **Passo 3:** implementar em `lerDecisoes`.
- [ ] **Passo 4:** rodar de novo. Passa.
- [ ] **Passo 5:** commit "6.305: as decisões aceitam apagarAntesDe".

### Tarefa 2: apagar na transação e contar no relatório

**Arquivos:**
- Criar: `apps/api/src/heranca/apagar-testes-antigos.ts`
- Modificar: `apps/api/src/heranca/executar.ts` (`fundirNaTransacao`, `ResultadoDasFusoes`)
- Modificar: `apps/api/src/heranca/relatorio-das-fusoes.ts`
- Teste: `apps/api/test/fusoes-heranca.test.ts`

**Interfaces:**
- Consome: `Decisoes.apagarAntesDe` (Tarefa 1).
- Produz:
  - `apagarTestesAntigos(c: Consulta, antesDe: string): Promise<TestesApagados>`;
  - `TestesApagados = { antesDe: string; alocacoes: number; acumulos: number; remocoes: number; permutas: number; porUnidadeEMes: { unidade: string; mes: string; alocacoes: number }[] }`. `unidade` é o rótulo de `rotulosDoBanco`, e `mes` é `AAAA-MM`. Os acúmulos são contados antes do `delete`, porque saem em cascata;
  - `ResultadoDasFusoes.apagados?: TestesApagados`.

- [ ] **Passo 1: testes que falham.** Montar alocações em 2026-11 e 2026-12 na mesma escala: uma com acúmulo em novembro, uma remoção em cada mês e uma permuta de novembro com 2 itens.
  - `previaNaoApaga`: com `apagarAntesDe: '2026-12-01'` e sem aplicar, o relatório tem a seção `## Apagado antes das fusões` com "alocações: N", e o banco continua com as alocações de novembro;
  - `aplicarApaga`: com aplicar, não sobra alocação, remoção nem permuta de novembro (nem o acúmulo, nem os itens da permuta). As de dezembro ficam intactas;
  - `apagadasNaoContamNasVagas`: uma alocação de novembro fora da composição, que hoje contaria em "continuam fora", não aparece nem nesse número nem nos novos fora;
  - `semCampoIgualDeHoje`: sem `apagarAntesDe`, o relatório não tem a seção, e os testes da 6.301, 6.303 e 6.304 passam sem mudança.
- [ ] **Passo 2:** rodar os testes. Falham.
- [ ] **Passo 3: implementar.**
  - Chamar `apagarTestesAntigos` no começo de `fundirNaTransacao`, logo depois de abrir o esquema e antes de `foraDaComposicao`.
  - No relatório, a seção vem antes de "## Fusões". Ela tem o título `## Apagado antes das fusões`, a frase "Alocações de teste de antes de DD/MM/AAAA, com o que depende delas.", as quatro contagens e a lista por unidade e mês.
  - No "## Como ficaria o banco depois", uma linha: "0 alocações antes de DD/MM/AAAA". Ela é conferida com um `count` depois da limpeza.
  - No Resumo, uma linha: "N alocações de teste de antes de DD/MM/AAAA apagadas".
- [ ] **Passo 4:** `pnpm --filter api test -- fusoes-heranca levantamento-heranca`, `pnpm test`, `pnpm typecheck` e `pnpm build:vercel` passam.
- [ ] **Passo 5:** commit "6.305: a gravação apaga as alocações de teste de antes da data".

## Depois do merge (PLANEJAMENTO)

1. Arquivo de decisões, fora do repositório: `{"mantem": [], "junta": [{"cadastro": "funcao", "nome": "Chefe", "em": "Chefe de Guarnição"}, {"cadastro": "funcao", "nome": "Resgatista", "em": "Socorrista"}], "apagarAntesDe": "2026-12-01"}`.
2. Prévia no banco real, sem gravar. Esperado: 0 recusas, 0 alocações que continuam fora, e por volta de 395 alocações apagadas.
3. Cópia de segurança pela BACK-END (o usuário confirma lá) e, com a autorização do usuário, a mesma linha com `--aplicar`.
