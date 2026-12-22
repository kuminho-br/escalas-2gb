# Exportação da escala para o ESE

18/12/2026 · modelada · CONCEPÇÃO · origem: usuário, via SAC, 18/12/2026

## A ideia

O ESE é o sistema antigo de escalas do CBMPE, e a escala ordinária ainda precisa ser lançada nele. Hoje esse lançamento é feito à mão, militar por militar, repetindo o que já está no nosso sistema. A ideia é o nosso sistema gerar o lançamento:

1. Cada cadastro que entra no lançamento do ESE ganha um campo de equivalência: unidade, seção, guarnição, função da guarnição, serviço e turno.
2. Na **Escala do mês**, o escalante exporta a escala. O sistema gera um script que já traz as linhas dentro.
3. Com o ESE aberto e logado, o escalante cola o script no Console do navegador. O script preenche a tela de **Inclusão** bloco a bloco e confere a tela "Confirmar Inclusão" antes de gravar. **Ele nunca exclui nada no ESE.**

Escopo inicial: a 1ª SB, com Pronto, Saldo e JES.

## Como o ESE organiza o lançamento

Um bloco do ESE é a combinação de OME, Ponto Base, Grupo, Lançamento, Turno e data da escala. Dentro do bloco, cada militar entra com a matrícula (7 dígitos, sem o hífen), a categoria e a função operacional. Na tela, as listas vêm em cascata: as funções oferecidas dependem do par Grupo e Lançamento.

| No ESE | No nosso sistema |
|---|---|
| OME | unidade de nível GB |
| Ponto Base ou Emprego | seção (a SB) |
| Grupo + Lançamento | guarnição |
| Turno | turno do serviço |
| Categoria | serviço |
| Função Operacional | função, em cada guarnição |
| Dt. Escala | dia de serviço |
| Militar | matrícula, sem o hífen |

## Decisões do usuário (18/12/2026)

1. **A função do ESE é marcada em cada guarnição.** Cada função de cada guarnição recebe a sua função do ESE, mesmo que a função se repita em outras guarnições.
2. **O serviço tem o campo "Categoria (ESE)"** no cadastro: Saldo → SALDO, Pronto → PRONTO, JES → PJES.
3. **Todos os turnos têm o campo "Turno (ESE)".** Campo vazio quer dizer que o turno não tem equivalente ou que não interessa mandá-lo ao ESE.
4. **Fica de fora tudo o que não tiver equivalência**, seja serviço, turno, guarnição ou função. Nem toda alocação do sistema vai para o ESE, e isso é normal.
5. **A exportação é feita por escala, na tela Escala do mês.**
6. **O campo da seção se chama "Ponto-base (ESE)".** Os outros seguem o mesmo padrão: "OME (ESE)", "Grupo e lançamento (ESE)", "Categoria (ESE)", "Turno (ESE)", "Função (ESE)".
7. **A exportação abre a partir da prévia**: prévia, publicada e os estados seguintes. O rascunho não exporta.
8. **Duas exportações:**
   - **Completa:** a escala inteira, com tudo o que tem equivalência.
   - **Só a diferença:** o que precisa mudar no ESE para ele ficar igual à escala. As linhas a **incluir** o script lança. As linhas a **tirar** o script só lista, e o escalante as remove à mão, porque o script nunca exclui.
9. **A lista do ESE fica guardada no sistema**, já carregada com as opções levantadas pela SAC. Os campos de equivalência são escolhas dessa lista, sem texto livre. O administrador pode alterar a lista depois.
10. **A função que só existe na tela Editar do ESE fica de fora.** Só lançamos pela Inclusão, sem edição. A função fica no catálogo, marcada, e a linha do militar nela não vai na exportação.
11. **O sistema entrega o script já com as linhas dentro**, como um texto para copiar e colar no Console do ESE. Não há arquivo para baixar e subir. Alternativa anotada, se um dia o texto não couber: uma planilha (CSV) e um script fixo no navegador que a lê.
12. **Quem pode o quê:**
    - quem já altera cada cadastro marca o campo do ESE nele, sem permissão nova;
    - só o administrador altera o catálogo do ESE;
    - exporta quem pode alterar aquela escala;
    - quem vê a escala vê o histórico das exportações.

## Propostas aceitas

- **OME** no cadastro da unidade de nível GB e **Ponto-base** no cadastro da seção. A escala da 1ª SB usa o Ponto-base da 1ª SB e a OME do GB acima dela.
- **Grupo e lançamento** no cadastro da guarnição, como um par só, porque o ESE pode ter o mesmo lançamento em dois grupos (a Unidade Tática de Salvamento).
- **A diferença é calculada contra a última exportação daquela escala**, completa ou não. Para isso, o sistema guarda cada exportação e as linhas que foram nela.
- **A conferência conta o que fica de fora:** antes de gerar o script, a tela mostra quantas alocações não vão ao ESE e por quê (sem equivalência no serviço, no turno, na guarnição ou na função; função só da tela Editar). Assim o escalante vê que foi de propósito.
- **O tamanho do script não é problema:** a 1ª SB tem cerca de mil linhas no mês, uns 100 KB, e o Console aceita alguns megabytes. No primeiro uso, o Chrome pede que se digite "permitir colar" (ou "allow pasting") no Console.

## O modelo

### Catálogo do ESE (do administrador)

**`ese_item`**: uma opção de lista do ESE.

| Coluna | O que é |
|---|---|
| `id` | |
| `tipo` | `ome`, `ponto_base`, `grupo`, `lancamento`, `categoria`, `turno`, `funcao` |
| `nome` | o texto exato, como aparece no ESE |
| `codigo_ese` | o código da opção no ESE, quando conhecido (texto, pode ser nulo) |
| `pai_id` | o item de cima: o lançamento aponta para o grupo; a função aponta para o lançamento |
| `so_no_editar` | a função só aparece na tela Editar do ESE (decisão 10). Só vale para `funcao` |
| `ativo` | |
| `ordem` | |

O item é único por `tipo`, `pai_id` e `nome`. Como a função aponta para o lançamento, que aponta para o grupo, a mesma função (MOTORISTA, por exemplo) aparece várias vezes, uma em cada lançamento. É assim que o ESE monta a cascata.

### Campos de equivalência nos nossos cadastros

Cada campo é uma referência a `ese_item` que pode ficar vazia. O tipo do item tem de bater com o campo.

| Cadastro | Campo | Aponta para |
|---|---|---|
| `unidade` (nível GB) | `ese_ome_id` | `ome` |
| `unidade` (seção) | `ese_ponto_base_id` | `ponto_base` |
| `guarnicao` | `ese_lancamento_id` | `lancamento` (o grupo vem pelo `pai_id`) |
| `servico` | `ese_categoria_id` | `categoria` |
| `turno` | `ese_turno_id` | `turno` |

O campo fica na guarnição, e não em `guarnicao_versao`, porque o lançamento do ESE não muda quando a composição muda.

**`guarnicao_funcao_ese`**: a função do ESE de cada função de cada guarnição (decisão 1).

| Coluna | O que é |
|---|---|
| `guarnicao_id` | |
| `funcao_id` | a nossa função, do cadastro da unidade |
| `ese_funcao_id` | o item `funcao` do ESE |

Única por `guarnicao_id` e `funcao_id`. A função do ESE tem de pertencer ao lançamento da guarnição. Se a guarnição trocar de lançamento, as marcações que deixarem de valer aparecem na conferência como faltando. A tabela fica fora de `composicao` pelo mesmo motivo do campo acima: `composicao` pertence à versão da guarnição.

### Exportações

**`ese_exportacao`**: cada vez que o escalante gera o script.

| Coluna | O que é |
|---|---|
| `id` | |
| `escala_id` | a escala exportada |
| `tipo` | `completa` ou `diferenca` |
| `estado_da_escala` | o estado no momento (prévia, publicada…) |
| `feita_em`, `feita_por` | quando e por quem |
| `base_id` | a exportação anterior usada para a diferença (nula na primeira) |

**`ese_exportacao_linha`**: uma linha por militar, como foi naquela exportação.

| Coluna | O que é |
|---|---|
| `exportacao_id` | |
| `acao` | `incluir` ou `tirar` (só a diferença tem `tirar`) |
| `dia` | o dia de serviço |
| `ome`, `ponto_base`, `grupo`, `lancamento`, `turno`, `categoria`, `funcao` | os textos do ESE, copiados no momento |
| `matricula` | 7 dígitos, sem o hífen |
| `alocacao_id` | a alocação de origem (referência, pode ficar órfã se a alocação sair) |

As linhas guardam os **textos** do ESE, e não só as referências, porque o catálogo pode mudar depois. A diferença compara a escala de hoje com as linhas `incluir` da exportação anterior menos as suas linhas `tirar`, ou seja, com o que deveria estar no ESE depois dela.

## Carga inicial do catálogo

As opções do ESE levantadas pela SAC em 18/12/2026, no artefato "Mapa de equivalências ESE" do usuário. São opções de lista do ESE, sem dado pessoal. A migração grava estas linhas:

| Tipo | Nome no ESE | Código |
|---|---|---|
| OME | 2º GB - 2º GRUPAMENTO DE BOMBEIROS | |
| Ponto-base | 1ªSB / CARUARU | 65 |
| Categoria | PRONTO | 1 |
| Categoria | SALDO | 2 |
| Categoria | PJES | 3 |
| Turno | 1º TURNO - 08:00 às 20:00 | 17 |
| Turno | 2º TURNO - 20:00 às 08:00 | 18 |

**Grupos, lançamentos e funções:**

- **APOIO OPERACIONAL › SERVIÇO DE APOIO OPERACIONAL AQUARTELADO:** MOTORISTA ACO, DESPACHANTE DE CENTRO DE OPERAÇÕES, ADJUNTO DE DIA.
- **INCÊNDIO › UNIDADE TÁTICA DE INCÊNDIO:**
  - na Inclusão: MOTORISTA, CHEFE DE GRUPO, COMBATENTE - CHEFE DE LINHA, COMBATENTE - AUXILIAR DE LINHA, COMBATENTE, MOTORISTA / CHEFE;
  - só no Editar: CHEFE DE 1ª LINHA, AUXILIAR DE 1ª LINHA;
  - vistas no Editar, sem saber ainda se a Inclusão oferece (entram marcadas "só no Editar" até a conferência): 4º COMBATENTE, AUXILIAR DE 2ª LINHA, CHEFE DE 2ª LINHA, CHEFE / GRADUADO, MOTORISTA ACO, MOTORISTA / CHEFE / GRADUADO, MOTORISTA / GRADUADO, MOTORISTA / OPERADOR.
- **ATENDIMENTO PRÉ-HOSPITALAR › UNIDADE TÁTICA DE ATENDIMENTO PRÉ-HOSPITALAR:** MOTORISTA, CHEFE DE GRUPO, SOCORRISTA, MOTORISTA / CHEFE.
- **SALVAMENTO › UNIDADE TÁTICA DE SALVAMENTO:** MOTORISTA, CHEFE DE GRUPO; só no Editar: SOCORRISTA.
- **INCÊNDIO › UNIDADE TÁTICA DE SALVAMENTO:** CHEFE DE GRUPO; só no Editar: SOCORRISTA.

A lista da Unidade Tática de Incêndio é a mais completa, porque a SAC a viu na tela Editar. Nas outras, as funções vieram da escala impressa de dezembro. A marca "só no Editar" segue o que a SAC anotou sobre a tela de Inclusão.

**Pontos que a SAC ainda vai conferir na intranet.** Não mudam a estrutura, só as linhas do catálogo, que o administrador acerta depois:

- os códigos do ESE dos grupos, lançamentos e funções;
- qual dos dois grupos a Unidade Tática de Salvamento usa na 1ª SB (MOTORISTA só aparece no par com SALVAMENTO);
- quais das funções vistas no Editar da Unidade Tática de Incêndio a Inclusão também oferece.

## Para o plano

- **O script** é gerado pelo sistema a cada exportação, com as linhas dentro, e roda no Console da tela de Inclusão do ESE (Scriptcase). Para cada bloco (dia, turno, grupo e lançamento), ele:
  1. escolhe as listas em cascata pelo texto do item;
  2. inclui os militares;
  3. confere a tela "Confirmar Inclusão" contra as linhas do bloco e só confirma se bater;
  4. para e avisa na primeira divergência.

  Ele **nunca exclui nada** no ESE.
- **Segurança:** o script usa a sessão do ESE já aberta no navegador. Não se guarda, não se copia e não se registra em lugar nenhum o valor dos campos ocultos do ESE (o token de sessão `csrf_token`, por exemplo): nem no sistema, nem no repositório, nem nos registros. O script lê esses campos da própria página.
- **A conferência** antes de gerar mostra:
  - quantas linhas vão;
  - quantas alocações ficam de fora, e por quê;
  - os cadastros sem equivalência que a escala usa, com o caminho para marcar cada um.
- **A tela do catálogo** é do administrador, nas Configurações: a lista por tipo, com o item de cima, a marca "só no Editar" e a marca "ativo".
- **Os campos de equivalência** entram nos cadastros que já existem (unidade, guarnição, serviço, turno). A função do ESE de cada função entra na tela da guarnição.
- **A carga inicial** do catálogo vai numa migração, com as linhas da seção acima.
- **Fora do escopo agora:** lançar pela tela Editar do ESE; excluir no ESE; outros serviços (Diária, Expediente) e outras seções, que entram só marcando a equivalência.
- **Vale perguntar à TI do ESE**, antes da virada, se ela aceita o lançamento por script ou oferece uma importação. A modelagem não depende disso.

## O primeiro uso real (22/12/2026)

O usuário testou no ESE real o script gerado pela 6.264.2. Ele não rodou como saiu do sistema. Outra IA o ajustou, e a versão ajustada lançou o dia 01/01/2027 inteiro sem intervenção: 8 blocos, 26 militares, os dois turnos e todos os grupos do dia. As confirmações saíram automáticas. O navegador usado foi o **Firefox**.

O usuário pediu que o script gerado pelo sistema já saia com esses acertos. O que o uso real mostrou sobre a tela do ESE, e que substitui as suposições do objeto `TELA` do script:

### A página e os quadros

- O script é colado no Console da **página principal do ESE**, com a grade de escalas aberta. Ele não é colado na tela de Inclusão.
- Tudo fica dentro do quadro (iframe) `#iframe_sgo_escala_menu`. O documento dele é lido de novo **a cada passo**, porque o ESE recarrega o quadro depois de cada confirmação.
- A grade fica num segundo quadro, `#id-iframe-1`, dentro do primeiro. O botão **"Adicionar Escala"** é `#sc_adicionar_escala_xp_top` desse segundo quadro e abre o formulário de inclusão.
- Cada bloco começa abrindo o formulário. Se o campo da OME já estiver na tela, o formulário já está aberto.

### Os campos do bloco, pelo id (e não pelo rótulo)

| Campo | id |
|---|---|
| OME | `id_sc_field_id_ome_fk` |
| Ponto Base | `id_sc_field_id_posto_fk` |
| Grupo | `id_sc_field_id_natur_servi_fk` |
| Lançamento | `id_sc_field_id_tipo_servi_fk` |
| Turno | `id_sc_field_id_turn_servi_fk` |
| Dt. Escala | `id_sc_field_dt_escal_servi` (texto, `dd/mm/aaaa`) |
| Categoria | `id_sc_field_id_categoria_servico_fk` |
| Função Operacional | `id_sc_field_id_func_oper_fk` |

- **Escolher uma opção:** achar a opção pelo texto, comparado sem acento e em maiúsculas, desprezando a opção de valor vazio. Depois, pôr o valor, disparar `change`, esperar uns 700 ms (a cascata carrega a lista seguinte) e conferir se o valor ficou.
- **A data:** pôr o valor e disparar `input` e `change`.

### O militar: um campo de busca, e não um texto

- A matrícula entra por um autocompletar do jQuery UI. O campo visível é `id_ac_id_pess_fk`, e o campo interno que guarda o militar escolhido é `id_sc_field_id_pess_fk`.
- O que funcionou:
  1. pegar a instância do autocompletar com o jQuery do próprio quadro;
  2. chamar a busca dele (`options.source`) com a matrícula;
  3. escolher o resultado cujo rótulo contém a matrícula;
  4. chamar a escolha dele (`options.select`);
  5. esperar o campo interno receber o valor do resultado.
- Se nenhum resultado tiver a matrícula, o script para e diz qual matrícula não foi achada.
- **O campo interno do militar pode ser lido.** Ele só confirma que a escolha pegou. A regra "não ler nem copiar campo oculto" vale para as chaves de sessão (`csrf_token` e semelhantes), que continuam fora do script. O teste que hoje exige que o script não cite nenhum campo oculto deve passar a exigir que ele não cite as chaves de sessão.

### Os botões e a confirmação

- **"Adicionar"** inclui o militar no bloco. Depois do clique, esperar o texto da tela mudar e passar a conter a matrícula.
- **"Finalizar Escala"** fecha o bloco e leva à confirmação. O script de hoje espera um botão "Incluir", que não existe.
- **A tela de confirmação** é reconhecida pelo texto "CONFIRMAR INCLUSÃO", sem depender de um título. A conferência que funcionou procura cada militar do bloco no texto da tela: a matrícula, a categoria e a função. Se faltar algum, o script para sem confirmar. Fica para o plano verificar se a tela tem uma tabela que permita também conferir que nada sobra, como o script de hoje tenta fazer.
- **"Confirmar"** grava, com um clique só. Depois dele, o script espera a grade voltar (o botão "Adicionar Escala" aparecer de novo) e só então guarda o progresso do bloco. Assim, uma demora no recarregamento não é lida como falha na gravação.

### A espera tolerante

- O ESE recarrega o quadro depois de confirmar. Nesse meio-tempo, o documento pode ficar sem `body`, e ler `body.innerText` derruba o script (`DOC().body is null`).
- A rotina de espera precisa tolerar esse intervalo:
  - repete a condição a cada 200 ms;
  - engole os erros enquanto espera;
  - desiste só depois do tempo-limite, com a descrição do que esperava e o último erro.
- O limite que funcionou foi de **30 s**. Hoje são 10 s.

### Os eventos

- No Firefox, `new Event('change')` criado na página principal e disparado num campo do quadro falha com "'new' is required".
- O que funcionou foi criar o evento pelo documento do próprio campo: `el.ownerDocument.createEvent('HTMLEvents')`, depois `initEvent(tipo, true, false)` e `dispatchEvent`.

### O que continua como está

- A trava de nunca clicar em nada que exclua, apague, remova ou delete.
- O progresso no `localStorage`, com a retomada do bloco seguinte e a marca do bloco em confirmação.
- O modo ensaio e o resto da 6.264.2: a conferência, a diferença e o histórico.
- O aviso do alto do script também vale para o Firefox: na primeira vez, ele pede que se digite "allow pasting" no Console.

O script ajustado tem matrículas reais e **não vai ao repositório**. Os testes seguem com a página falsa (`apps/api/test/fixtures/ese-inclusao.html`), que passa a imitar esta tela:
- os dois quadros;
- os ids da tabela acima;
- o autocompletar do militar;
- os botões "Adicionar", "Finalizar Escala" e "Confirmar";
- o recarregamento do quadro depois de confirmar, com um intervalo sem `body`.

### Decisões do usuário sobre o script (22/12/2026)

13. **O modo ensaio sai.** Em seu lugar, a exportação ganha a escolha **"Lançar um dia específico"**: o escalante escolhe entre o mês inteiro e um dia só. Com um dia escolhido, o script leva só os blocos desse dia. Vale para as duas exportações, a completa e a só a diferença.
14. **O script lança e confirma direto**, como o que funcionou. A conferência de cada bloco na tela de confirmação continua antes de cada "Confirmar".

**Proposta da CONCEPÇÃO para o histórico**, a confirmar pelo plano: `ese_exportacao` ganha a coluna `dia`, nula quando a exportação cobre o mês inteiro. A diferença de cada dia é calculada contra a última exportação que cobriu aquele dia, seja do mês inteiro, seja só daquele dia. Assim, lançar o dia 1 sozinho e depois exportar "só a diferença" do mês não repete o dia 1.
