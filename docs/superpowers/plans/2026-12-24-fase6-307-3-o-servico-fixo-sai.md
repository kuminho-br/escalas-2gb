# 6.307.3: o serviço fixo sai (migração 0132)

> **Para quem executa:** use superpowers:executing-plans, tarefa por tarefa. Os passos usam caixas (`- [ ]`).

**Objetivo:** a última das três partes da etapa 5 da herança. Sai o "serviço fixo" reconhecido pelo nome: a lista `SERVICOS_FIXOS`, a coluna `fixo` e as regras do banco que decidem pelo nome. No lugar, quem protege o serviço é o papel que ele cumpre. Um teste impede o nome de voltar.

**Origem:** a [spec da herança, etapa 5](../specs/2026-12-22-heranca-especializacao-generalizacao-design.md). O usuário mandou planejar em 24/12. Vem depois da [6.307.2](2026-12-24-fase6-307-2-cota-e-heranca-sem-o-nome.md): quando esta começar, nenhuma leitura usa mais o nome nem a coluna `fixo`, a não ser as listadas aqui.

**Arquitetura:**
- **Migração 0132**, aplicada **depois do deploy**:
  - saem a regra `servico_fixo` (0020, refeita em 0042 e 0074) e a `servico_registra_papel` (0128);
  - sai a coluna `servico.fixo`;
  - antes de sair, a 0074 punha `tira_do_expediente` no Saldo e `sem_escala` no Expediente pelo nome. Esses valores já estão gravados e ficam. Quem cria um serviço novo marca as duas coisas no cadastro.
- O código para de ler `fixo` neste PR. Assim, entre o deploy e a migração, a coluna existe mas ninguém a lê.

## Restrições gerais

- **O que protege o serviço agora (decisão da PLANEJAMENTO):** o serviço que cumpre um papel na unidade (rodízio, administrativo ou operacional, em `servico_do_papel`) não pode ser desativado nem apagado enquanto cumprir esse papel. Também não pode deixar de ser do tipo ordinário. Textos exatos, com 409:
  - `O serviço "<nome>" é o <NOME_DO_PAPEL> desta unidade. Escolha outro serviço para esse papel antes de desativá-lo.`
  - `O serviço "<nome>" é o <NOME_DO_PAPEL> desta unidade e precisa ser do tipo Ordinário.`
- **Trava provisória da escala dos oficiais (decisão do usuário, 27/12/2026):** o serviço que está numa escala dos oficiais (`escala.distribuicao = 'rodada_de_cotas'`, em `escala_servico`) não pode ser desativado nem apagado, nem mudar de tipo, enquanto estiver nela. Vale até a DOMÍNIO entregar a ligação explícita da escala ao serviço (o JES e o Saldo da rodada) e uma entrega nova trocá-la. 409, texto exato:
  - `O serviço "<nome>" está na escala dos oficiais "<escala>". Tire-o dessa escala antes de desativá-lo ou de mudar o tipo.`
- **O nome fica livre:** qualquer serviço pode ser renomeado, inclusive o do rodízio, desde que o nome seja único na linha (6.306). O JES vira um PJES como os outros: perde a proteção, pode ser renomeado e desativado. A trava por assunto (6.98.2) continua valendo para quem quiser travar.
- **Adaptar um serviço:** sai a recusa do fixo que a 6.306 pôs. Qualquer serviço pode ser adaptado, com nome próprio.
- **Importação de serviços** (`importacao/servicos-escalas.ts`):
  - o tipo vem só da coluna TIPO DE SERVIÇO. Sai o tipo pelo nome (`TIPO_POR_TERMO[normalizar(s.nome)]`, `:225`) e sai a conferência do fixo (`:227`). Coluna vazia num serviço novo: vale Ordinário, com o aviso que já existe (`:256`);
  - "quem tira" de um serviço novo passa a ser "As duas", com o aviso exato `Serviço <nome>: entra como "As duas" em quem tira; ajuste no cadastro se for só do Pronto ou só do Adm.` A planilha é o contrato e não ganha coluna nova (decisão da PLANEJAMENTO);
  - o modelo da planilha e a ajuda da importação não mudam.
- **A criação pela API** (`cadastros/servicos.ts:131`): sai `quemTiraPeloNome`. Sem valor no corpo, vale "As duas".
- **O motor** (`pacotes/dominio`): saem `ehSaldo`, `ehPronto`, `violacoesSaldo`, `violacoesProntoAdm` e `violacoesDeRegras`, que não têm chamador na API (a RN-174 cobre pelo "quem tira"). Saem também do `casos/catalogo.json`, com os arquivos de caso deles, para `casos.test.ts` continuar passando. Ficam `PRE_ESCALA.SERVICO`, `EMENDA_PROIBIDA` e `SUBSTITUEM_EXPEDIENTE`: são os padrões do protótipo que os casos gravados usam, e a API sempre passa as listas dela.
- **Ficam por enquanto**, porque são só o ponto de partida de um cadastro novo e não decidem nada depois: a cor padrão pelo nome (`corDoNome`) e as cargas de exemplo (`carga/exemplo.ts`, `equipes-padrao.ts`), que gravam os valores explicitamente.

## Foco da revisão

- A tela de Serviços (`apps/web/src/routes/_app/servicos.tsx:117`, `servicos/$id.tsx:136-144`) mostra e trava pelo `fixo`. Ela passa a mostrar o papel ("Serviço do rodízio das equipes"…) e a travar só o que a regra nova trava. **Isso muda a tela.** Antes de mexer, ler como ela está hoje; se a mudança passar de trocar o rótulo e as travas, parar e pedir o desenho à PLANEJAMENTO.
- Trocar o papel de serviço (a aba Equipes, 6.300) e depois desativar o serviço antigo tem de funcionar, nessa ordem.
- A importação de uma planilha antiga, com Pronto, Saldo, Expediente e JES já existentes, não muda nada neles. Só os serviços novos recebem os padrões.
- `heranca/fusoes.ts:99` e `heranca/levantamento.ts:77/89` leem `fixo`. Ali vale o papel (fixo = cumpre um papel). Se o script da herança já não tiver uso, o mínimo é compilar e passar nos testes dele.

---

### Tarefa 1: o papel protege o serviço, e o código para de ler `fixo`

**Arquivos:**
- Alterar:
  - `pacotes/contratos/src/servicos.ts`: saem `SERVICOS_FIXOS`, `tipoDoServicoFixo`, `ehExpediente` e `quemTiraPeloNome`;
  - `apps/api/src/cadastros/servicos.ts` e `apps/api/src/cadastros/adaptacao.ts`;
  - `apps/api/src/importacao/servicos-escalas.ts`;
  - `apps/api/src/heranca/{fusoes,levantamento}.ts`;
  - os leitores restantes de `fixo` (`grep -rn "\bfixo\b" apps/api/src apps/web/src pacotes/contratos/src`);
  - as duas telas de Serviços.
- Teste: `apps/api/test/servico-pelo-papel.test.ts`:
  - `papelNaoDesativa`: desativar o serviço do rodízio dá 409, com o texto exato;
  - `papelPrecisaSerOrdinario`: mudar o tipo dele para PJES dá 409, com o texto exato;
  - `trocaOPapelDepoisDesativa`: com o papel trocado para outro serviço, desativar o antigo dá 200;
  - `renomearORodizio`: renomear o Pronto para "Prontidão" dá 200, e a pré-escala continua a mesma;
  - `jesSemProtecao`: o JES fora de escala dos oficiais pode ser renomeado e desativado;
  - `travaDosOficiais`: o serviço que está numa escala `rodada_de_cotas` dá 409 ao desativar e ao mudar o tipo, com o texto exato; renomear dá 200; tirado da escala, desativar dá 200;
  - `adaptarQualquerServico`: adaptar o Pronto dá 201, com nome próprio;
  - `importacaoNovoAsDuas`: um serviço novo na planilha entra como "As duas", com o aviso exato, e os já existentes não mudam.

- [ ] **Passo 1:** os testes que falham.
- [ ] **Passo 2:** a mudança.
- [ ] **Passo 3:** passam os testes novos e os de `servicos`, `adaptacao`, `importacao`, `heranca`, `fusoes-heranca` e `levantamento-heranca`.
- [ ] **Passo 4: commit** `6.307.3: o papel protege o serviço, e o código para de ler o fixo`.

### Tarefa 2: a migração 0132, o motor e o teste que impede o nome de voltar

**Arquivos:**
- Criar: `apps/api/banco/migracoes/0132_servico_fixo_sai.sql`, que tira as duas regras e a coluna.
- Alterar: `pacotes/dominio/src/regras.ts`, os tipos gerados em `pacotes/dominio/tipos/` e `casos/catalogo.json`, mais os arquivos de caso de `ehSaldo_`, `violacoesSaldo_` e `violacoesDeRegras_` (e os de `ehPronto_` e `violacoesProntoAdm_`, se houver).
- Criar: `apps/api/test/nome-do-servico-nao-decide.test.ts`, no padrão de `apps/api/test/escala-nao-importa-instrucoes.test.ts`. Ele lê os arquivos de `apps/api/src` e `apps/web/src`, fora dos testes, e falha em qualquer um destes:
  - `SERVICOS_FIXOS`, `tipoDoServicoFixo` ou `quemTiraPeloNome`;
  - comparação com os literais `'pronto'`, `'Pronto'`, `'saldo'`, `'Saldo'`, `'expediente'`, `'Expediente'`, `'jes'` ou `'JES'` (regex sobre `===`, `!==`, `= '` em SQL e `case`).

  Exceções, listadas no próprio teste com o porquê:
  - `carga/exemplo.ts` e `equipes-padrao.ts` (cargas);
  - `corDoNome` (cor padrão);
  - os textos de tela e de ajuda.

  O teste também confere que a pasta lida tem mais de 20 arquivos.
- Teste: a migração no banco de teste (o padrão das outras migrações com teste) deixa a coluna e as regras fora, e `servico-pelo-papel` continua passando.

- [ ] **Passo 1:** o teste-guarda falha onde o nome ainda decide. Se achar algo fora do previsto, tirar; se não der para tirar, parar e avisar a PLANEJAMENTO.
- [ ] **Passo 2:** a migração, o motor e o catálogo.
- [ ] **Passo 3:** `pnpm --filter dominio test` passa (com `casos.test.ts`). `pnpm test && pnpm typecheck && pnpm build:vercel` passam.
- [ ] **Passo 4: commit** `6.307.3: sai o serviço fixo (migração 0132) e o nome não decide mais`.

**Ao fim:**
- no [LEIAME dos planos](LEIAME.md), a linha passa a "em produção (branch, sem PR ainda)";
- os textos vão no mesmo PR: as regras RN-19, RN-142 e RN-167 e o verbete "Serviço fixo" do glossário passam a dizer que quem decide é o papel (o verbete pode virar "Papel do serviço", com remissão);
- enviar a branch e o resumo à PLANEJAMENTO. A migração 0132 roda depois do deploy.
