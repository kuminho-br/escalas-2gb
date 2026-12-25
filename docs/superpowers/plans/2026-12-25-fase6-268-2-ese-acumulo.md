# 6.268.2: a exportação para o ESE com o acúmulo de funções e de guarnições — plano

> **Para quem executa:** use superpowers:executing-plans (ou subagent-driven-development). Os passos usam caixas (`- [ ]`). Sonnet high executa; Opus medium revisa (só leitura).

**Objetivo:** a exportação para o ESE passa a tratar o acúmulo do jeito que o ESE espera:
- **Acúmulo de funções:** o militar vai na vaga principal, com a função do ESE da **combinação** "função principal + acumuladas" que a unidade marcou. Por exemplo, CHEFE + MOTORISTA vai como "CHEFE / MOTORISTA". As vagas acumuladas nunca vão.
- **Acúmulo de guarnições:** no turno em que todas as vagas ocupadas de uma guarnição H são acúmulos de militares de uma mesma guarnição G, a G vai na exportação **acumulada** (o outro lançamento e o seu de-para), e a H não vai ao ESE.

**Por quê:** item 267 do Pool da VALIDAÇÃO, decisões do usuário de 25/12/2026. Pelos exemplos das escalas de dezembro das 7 SB: a 4ª, a 5ª e a 6ª SB lançam sempre em INC/APH/SALV; a 2ª SB lança em INC/APH/SALV só nos dias em que uma guarnição acumula a outra; a 1ª e a 3ª SB usam funções combinadas, como MOTORISTA / CHEFE.

**Base:** a `main` com a 6.268.1, que traz os blocos por unidade e `blocosDoEse`. **Sem migração.**

## Regras (fixas)

1. **A faixa:** o acúmulo herda a data e o turno da alocação principal (`alocacao_acumulo` não tem data). "O mesmo turno" é a mesma data e a mesma faixa (`turno.inicio` e `turno.fim`), como em `ocupantesDasFuncoes` (`escala/alocacoes.ts:64-77`).
2. **Quando H é absorvida:** H é absorvida por G (com G diferente de H), numa data e faixa, quando:
   - (a) H tem ao menos uma vaga ocupada nessa faixa;
   - (b) **nenhuma** vaga ocupada de H é de militar próprio (alocação principal em H);
   - (c) **todos** os acúmulos em H vêm de militares cuja alocação principal está numa mesma G.
   - A vaga vazia não conta.
   - Se os acúmulos em H vêm de guarnições diferentes, H não é absorvida e também não vai, porque só tem acúmulos e acúmulo nunca vai. Nenhuma das guarnições de origem vai na acumulada, e a conferência avisa.
3. **O lançamento da G:** numa faixa em que G absorve ao menos uma H, as linhas dos militares de G usam o bloco **acumulado** resolvido para a unidade. Se a G não tem bloco acumulado com lançamento, elas usam o **normal**, e a conferência lista em "Falta marcar". Nas outras faixas, vale o normal.
4. **A função do militar:** a chave é `(funcao principal, acumuladas)`, com `acumuladas` = as funções de todos os acúmulos do militar naquela alocação, de qualquer guarnição, sem repetição e em ordem.
   - Sem acúmulos: a marca simples, como hoje.
   - Com acúmulos e a combinação marcada no bloco usado: a função do ESE da combinação.
   - Com acúmulos sem a combinação marcada: a marca **simples** da função principal, e a combinação vai para "Falta marcar".
   - Sem nem a marca simples: fica de fora pelo motivo `funcao` de hoje, também em "Falta marcar".
5. **Nada trava a exportação.** As faltas aparecem na conferência, e a exportação segue com o que tem.
6. **A exportação completa não tira ninguém do ESE.** O script nunca exclui (RN-173), e isso não muda.

7. **Quem lê de uma unidade acima da dona** (por exemplo, o gestor do 2º GB numa guarnição da 1ª SB) hoje recebe 404 no bloco "No ESE" (sobra da 6.268.1). Passa a valer a unidade **dona** como U: o bloco mostrado e alterado é o da dona, com a mesma regra de quem altera. Teste `gestorDeCimaVeOBlocoDaDona`. Decisão da PLANEJAMENTO, 25/12.

## Arquivos

- `pacotes/dominio/src/ese.ts`: uma função pura `absorcoes(ocupacoes: OcupacaoDaFaixa[]): { absorvidas: Map<chaveDaFaixa, Map<guarnicaoH, guarnicaoG>>; misturadas: { faixa; guarnicao: string; origens: string[] }[] }`. O formato é `OcupacaoDaFaixa = { data; inicio; fim; guarnicaoId; propria: boolean; origemGuarnicaoId: string | null }`. Os testes ficam em `pacotes/dominio/test/ese.test.ts`.
  - Tirar `'acumulo'` de `MotivoDeFora` e de `motivoDeFora`.
- `apps/api/src/ese/exportacao.ts` (`lerAlocacoesParaOEse`):
  - ler os acúmulos com `x.guarnicao_id` e `x.funcao_id`, e as ocupações das faixas, numa consulta (o mesmo `union all` de `ocupantesDasFuncoes`, por unidade, escala e intervalo, nunca por dia);
  - aplicar `absorcoes`;
  - resolver os dois blocos de cada guarnição por `blocosDoEse` (6.268.1);
  - cada `AlocacaoParaOEse` sai com o lançamento e a função da regra 3 e da regra 4;
  - tirar a linha `foraPorMotivo.set('acumulo', …)` (l.159).
- `pacotes/contratos/src/ese.ts`:
  - tirar `'acumulo'` de `MotivoDeForaDoEse` e `TEXTO_DO_MOTIVO_DE_FORA`;
  - `ConferenciaDoEse` ganha:
    - `combinadas: number`: as linhas que foram com a função de uma combinação;
    - `acumuladas: { guarnicao: string; dias: number }[]`: as guarnições que foram na exportação acumulada e em quantos dias;
    - `avisos: string[]`;
  - os tipos novos de `FaltandoNoEse`: `combinacao` (guarnição, unidade do bloco, modo, "CHEFE + MOTORISTA") e `acumulada` (a guarnição sem bloco acumulado que absorveu outra).
- `apps/web/src/componentes/escala-do-mes/ExportarParaOEse.tsx` (`Conferencia`):
  - a linha "Com função combinada: N", se N > 0;
  - a linha "Na exportação acumulada: ABT (3 dias)…";
  - os avisos;
  - os itens novos de "Falta marcar", com o link para a ficha da guarnição, no bloco "No ESE".
- Textos exatos:
  - aviso de guarnição misturada: `<H> em <dd/mm>, <turno>: as vagas foram acumuladas por militares de <G1> e <G2>; nenhuma vai na exportação acumulada.`
  - "Falta marcar" da combinação: `<guarnição>: a combinação <PRINCIPAL> + <ACUMULADAS> no bloco <Normal|Acumulada> (vai como <PRINCIPAL> enquanto não marcar).`
  - "Falta marcar" da acumulada: `<guarnição>: a exportação acumulada (foi na normal em <N> dias).`

## Tarefas

### Tarefa 1: o domínio

- [ ] Testes de `absorcoes`:
  - `absorveQuandoSoHaAcumulos`: H só com dois acúmulos vindos de G. Resultado: H absorvida por G.
  - `naoAbsorveComProprio`: H com um militar próprio e um acúmulo de G. Não há absorção.
  - `vagaVaziaNaoConta`: o mesmo que o primeiro, com uma vaga vazia em H. Absorve.
  - `origensMisturadas`: acúmulos em H vindos de G1 e de G2. Não absorve, e `misturadas` traz H com [G1, G2].
  - `porFaixa`: H absorvida no dia 5 de dia, e não no dia 5 à noite.
  - `duasAbsorvidas`: G absorve H1 e H2 na mesma faixa.
- [ ] Ver falhar; implementar; ver passar. Commit.

### Tarefa 2: a exportação

- [ ] Testes em `apps/api/test/ese-acumulo.test.ts`, com nomes fictícios e a fixture da 1ª SB com as guarnições ABT e APH:
  - `combinacaoMarcada`: Fulano, CHEFE no ABT, acumula MOTORISTA do ABT, e a combinação "CHEFE / MOTORISTA" está marcada. Sai uma linha só, com a função "CHEFE / MOTORISTA".
  - `combinacaoSemMarca`: sem a combinação marcada, sai com CHEFE e aparece em "Falta marcar" com o texto exato.
  - `acumuloDeOutraGuarnicaoNaCombinacao`: o militar do ABT acumula SOCORRISTA do APH, e o APH tem um militar próprio. A combinação é CHEFE + [SOCORRISTA]. O APH vai na normal dele.
  - `guarnicaoAbsorvida`: o APH só tem acúmulos de militares do ABT no 1º turno do dia 8, e o ABT tem o bloco acumulado "INC/APH/SALV". As linhas do ABT nesse turno saem com INC/APH/SALV, o APH não sai, e `acumuladas` traz ABT com 1 dia. No dia 9, sem acúmulo, o ABT sai na normal.
  - `absorvidaSemBlocoAcumulado`: o mesmo, sem o bloco acumulado. O ABT sai na normal, e "Falta marcar" traz a acumulada com o texto exato.
  - `misturadaAvisa`: as vagas do APH acumuladas por militares do ABT e do ACO. O aviso sai com o texto exato, e ninguém vai na acumulada.
  - `semAcumuloComoAntes`: sem acúmulos, as linhas são as de hoje.
  - `diferencaDepoisDaAcumulada`: uma exportação feita antes de marcar a acumulada, e depois outra por diferença. A diferença lista para tirar as linhas antigas do ABT e do APH e para incluir as novas. O script nunca exclui, então a tela mostra as tiradas em "Tirar à mão", como hoje.
  - Ajustar o teste da l.151-188 de `ese-exportacao.test.ts`, que esperava `acumulo: 1`: agora `foraPorMotivo` não tem `acumulo`, e o militar vai com a combinação ou com a principal.
- [ ] Ver falhar; implementar; ver passar. Rodar também `ese-exportacao`, `ese-script`, `ese-por-unidade` e `pacotes/dominio` (`ese`). Commit.

### Tarefa 3: a tela, docs e verificação

- [ ] A conferência, como na lista de arquivos. Testes do site em `ese-exportacao.test.tsx`: as linhas novas aparecem; "Ficam de fora" não mostra mais o acúmulo.
- [ ] RN-173: o acúmulo deixa de ser "provisório", com as regras 1 a 6. Linhas em `docs/decisoes.md` (decisões do usuário de 25/12, mais as quatro propostas da VALIDAÇÃO que a PLANEJAMENTO adotou) e no LEIAME.
- [ ] `pnpm typecheck` e `pnpm build:vercel` com exit 0. Revisão Opus medium (só leitura). Push. Resumo à PLANEJAMENTO.

## Foco da revisão

1. O militar com dois acúmulos da **mesma** função, por exemplo MOTORISTA em duas guarnições: `acumuladas` não repete, então a chave fica CHEFE + [MOTORISTA].
2. A G que absorve H e cujo militar também acumula uma função da própria G: o bloco usado é o acumulado, e a combinação é procurada nele.
3. O acúmulo cuja alocação principal fica de fora por outro motivo (por exemplo, a unidade sem OME): o militar não conta duas vezes na conferência, como acontecia antes.
4. O recorte de alguns dias (6.302): a absorção é calculada só nos dias do recorte, e o esperado no ESE dos outros dias não muda.
5. O tráfego: uma consulta para as ocupações do período inteiro, nunca uma por dia ou por guarnição.
