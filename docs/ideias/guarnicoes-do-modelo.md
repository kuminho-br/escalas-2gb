# O mesmo modelo de guarnição mais de uma vez no dia

30/12/2026 · modelada · CONCEPÇÃO · origem: PLANEJAMENTO (P-30, ao encerrar a fase 8), esclarecida com o usuário em 30/12/2026

## A ideia

Uma unidade pode pôr na rua, no mesmo dia, várias guarnições do mesmo modelo. A 1ª SBS, por exemplo, tem cinco ABS por dia. Cada uma é chamada pelo lugar em que fica (ABS - SEDE, ABS - QCG, ABS - ABMG, ABS - GBI, ABS - SUAPE), e não por um número. Hoje o sistema só sabe ter cada modelo uma vez por dia.

A ideia separa dois conceitos que hoje dividem o mesmo nome:

- **Modelo de guarnição**: o que hoje o sistema chama de "guarnição" (ABS, ABT, APH…). É o padrão de funcionamento: funções com mínimo, máximo e CNH, versões por mês, ligação com as escalas, ordem de escalação e equivalência no ESE.
- **Guarnição**: onde os militares são alocados. Tem nome ou número (ABS - SEDE, ABS 2) e é uma instância de um modelo. Segue o padrão do seu modelo.

## Como está hoje

- **A tabela `guarnicao` é, na verdade, o modelo** (`unidade_id`, `nome`, único por unidade). As funções, a viatura e a prioridade ficam em `guarnicao_versao`.
- **A meta de ativação lista modelos** (`meta_padrao_item` e `meta_dia_item`, com `unique (versao_id, guarnicao_id)` e `unique (meta_dia_id, guarnicao_id)`). Por isso o mesmo modelo não entra duas vezes no mesmo dia (RN-108).
- **A alocação aponta para o modelo** (`alocacao.guarnicao_id`). Dois militares do mesmo modelo no mesmo dia caem na mesma guarnição, e o mesmo modelo em duas escalas no mesmo dia é uma guarnição só (RN-109).
- **Outros cadastros também apontam para o modelo:** o acúmulo (`alocacao_acumulo`, `alocacao_acumulo_retirado`), a remoção (`remocao`), a permuta (`guarnicao_original_id`, `guarnicao_depois_id`), a função padrão (`funcao_padrao`, `funcao_padrao_acumulo`), a baixa e o empenho das ocorrências (`guarnicao_baixa`, `ocorrencia_empenho`).
- **A escala liga-se ao modelo** (`escala_guarnicao`), assim como a ordem de escalação (`ordem_escala_item`: modelo, função e nº da vaga) e o ESE (`guarnicao_ese`, `guarnicao_ese_funcao`, `guarnicao_funcao_ese`).

## Decisões do usuário (30/12/2026)

1. **A guarnição tem nome ou número.** O usuário nomeia cada guarnição como quiser (ABS - SEDE). Sem nome, ela recebe o número automático do modelo (ABS 1, ABS 2…), que pode ser trocado depois.
2. **A meta de ativação diz quantas guarnições de cada modelo ativar**, e pode nomear cada uma. Exemplo: ABS × 5, com os cinco nomes.
3. **O Efetivo por dia mostra cada guarnição** como guarnição própria, com o seu cartão.
4. **A escala liga-se ao modelo, e não às guarnições.** Os horários de uma escala servem a todas as guarnições daquele modelo no dia, e o escalante escolhe em qual guarnição põe cada militar.
5. **A guarnição criada num dia vira cadastro, guardado junto do modelo.** Se o escalante acrescenta ao dia uma guarnição com nome novo (ABS - Carnaval), ela fica cadastrada, aparece nos outros dias e pode ser desativada quando deixar de servir.
6. **O ponto-base do ESE continua no cadastro da unidade.** Ainda não se sabe como o ESE lança as guarnições do mesmo modelo que ficam em lugares diferentes: ver **Pendências**.
7. **A guarnição é um cadastro novo, preso ao modelo** (caminho A em **Caminhos considerados**). O cadastro de hoje passa a ser o modelo.
8. **Nomenclatura:** "modelo de guarnição" é o padrão; "guarnição" é a instância em que os militares são alocados. O glossário do sistema vai definir isso melhor.

**Propostas da CONCEPÇÃO que o usuário não corrigiu (provisórias, para confirmar na leitura):**

- **A meta do dia continua com as regras de hoje (RN-108).** Ela nasce da meta padrão, e o escalante acrescenta ou tira guarnições, desativa uma só, muda a ordem e volta ao padrão sem desescalar ninguém.
- **A ordem da meta decide quem é completada primeiro (responde à P-30).** Cada guarnição tem o seu lugar na ordem, e a primeira da ordem é completada antes de a segunda começar.
- **Cada guarnição conta sozinha na ativação (RN-109 por guarnição).** "ABS × 5" são cinco guarnições a ativar, e cada uma só fica ativada se fechar todas as funções ao longo do serviço. Os horários das escalas valem para as cinco, mas um militar fecha a função só da guarnição em que foi posto.

## Modelo

### A guarnição (cadastro novo)

`guarnicao_instancia`: a guarnição em que os militares são alocados.

| Coluna | O que é |
|---|---|
| `id` | |
| `guarnicao_id` | o modelo (a tabela `guarnicao` de hoje) |
| `unidade_id` | a unidade que tem a guarnição (a da meta). Com a herança, o modelo pode vir de cima, e a guarnição é da unidade que a põe na rua |
| `nome` | ABS - SEDE, ABS 2. Sempre preenchido: sem nome do usuário, o sistema grava o próximo número livre do modelo na unidade |
| `ativa` | desativada, sai das listas e continua no histórico |
| `criada_em` | |

Restrições:
- `unique (unidade_id, guarnicao_id, nome)`.
- `unique (id, guarnicao_id)`, para as chaves compostas abaixo.

O nome segue a regra do nome único na linha da árvore (RN-111) só dentro do modelo. Duas unidades podem ter cada uma a sua "ABS 1".

**Nome das tabelas (proposta da CONCEPÇÃO):** a tabela `guarnicao` não muda de nome no banco. Renomeá-la para `modelo_guarnicao` tocaria todo o código e todas as migrações, e o nome do banco não aparece ao usuário. Nas telas, no glossário e nos documentos vale a nomenclatura da decisão 8. Se a DOMÍNIO preferir alinhar os nomes do banco, é uma entrega à parte.

### O que passa a apontar para a guarnição

Cada tabela abaixo ganha `guarnicao_instancia_id` e **mantém** `guarnicao_id` (o modelo). Uma chave composta `(guarnicao_instancia_id, guarnicao_id) references guarnicao_instancia (id, guarnicao_id)` garante que a guarnição é daquele modelo. As consultas por modelo (escala, ESE, ordem de escalação, adaptação) continuam como estão.

| Tabela | Muda | Por quê |
|---|---|---|
| `meta_padrao_item` | `guarnicao_instancia_id not null`; `unique (versao_id, guarnicao_instancia_id)` substitui `unique (versao_id, guarnicao_id)` | a meta passa a listar guarnições; a quantidade de cada modelo é o número de linhas dele |
| `meta_dia_item` | o mesmo, com `meta_dia_id` | idem |
| `alocacao` | `guarnicao_instancia_id`, nulo quando `guarnicao_id` é nulo; índice `(guarnicao_instancia_id, data)` | o militar fica numa guarnição |
| `alocacao_acumulo`, `alocacao_acumulo_retirado` | `guarnicao_instancia_id` na chave única, no lugar do modelo | o militar acumula a função de uma guarnição certa |
| `remocao` | `guarnicao_instancia_id` | a remoção devolve o militar à mesma guarnição |
| `permuta_item` | `guarnicao_instancia_original_id`, `guarnicao_instancia_depois_id` | a troca diz de que guarnição para qual |
| `funcao_padrao`, `funcao_padrao_acumulo` | `guarnicao_instancia_id` **opcional** | proposta da CONCEPÇÃO: o militar que sai sempre na ABS - SEDE tem nela o seu padrão; vazio, a pré-escala usa a primeira guarnição do modelo, na ordem da meta do dia, que ainda tem a vaga aberta |
| `guarnicao_baixa`, `ocorrencia_empenho` | a guarnição no lugar do modelo; `unique (ocorrencia_id, guarnicao_instancia_id)` | proposta da CONCEPÇÃO: quem quebra a viatura ou sai para a ocorrência é a ABS - QCG, e não "a ABS" |

### O que fica no modelo

- `guarnicao_versao`: funções, mínimo, máximo, CNH, viatura e prioridade.
- `escala_guarnicao` (decisão 4).
- `ordem_escala_item`: a ordem de escalação continua por modelo, função e vaga.
- `guarnicao_ese`, `guarnicao_ese_funcao`, `guarnicao_funcao_ese`: a equivalência no ESE é do modelo e vale para todas as guarnições dele.
- A adaptação (`adapta_id`) e a trava por assunto ("Guarnições").

### A migração

1. Para cada modelo e unidade que aparecem na meta padrão, na meta do dia ou nas alocações, cria-se uma guarnição com o **mesmo nome do modelo**.
2. Todas as referências da tabela acima passam a apontar para essa guarnição.

Para quem tem cada modelo uma vez por dia, nada muda na tela.

## O que muda nas telas

| Tela | Hoje | Com a ideia |
|---|---|---|
| Configurações, meta padrão | um modelo por linha, com a ordem | cada modelo com a quantidade de guarnições e o nome de cada uma; cada guarnição tem o seu lugar na ordem. Aqui também se renomeia ou desativa uma guarnição |
| Efetivo por dia, meta | lista de modelos do dia | lista de guarnições do dia, agrupável por modelo (ABS × 5). Acrescentar uma guarnição do modelo: escolher uma cadastrada ou dar um nome novo, que vira cadastro (decisão 5) |
| Efetivo por dia, ativadas | uma contagem por modelo | uma contagem por guarnição: "3 de 5 ABS ativadas" |
| Escala do mês | um cartão por modelo em cada turno | um cartão por guarnição em cada turno |
| Alocar militar à mão | escolhe o modelo e a função | se o modelo tem mais de uma guarnição no dia, escolhe também a guarnição; com uma só, ela vem sozinha |
| Minha escala, escala impressa, permutas | o nome do modelo | o nome da guarnição |
| Exportação para o ESE | pelo modelo | sem mudança: o lançamento e a função vêm do modelo; o ponto-base vem da unidade (decisão 6) |

## Regras afetadas

| Regra | Hoje | Proposta de texto |
|---|---|---|
| RN-108 | "a lista de modelos de guarnição que devem sair num dia, com a ordem" | "a lista de guarnições que devem sair num dia, com a ordem; o mesmo modelo pode ter várias guarnições no mesmo dia, cada uma com o seu lugar na ordem" |
| RN-109 | "o mesmo modelo em duas escalas no mesmo dia é uma guarnição só" | "a mesma guarnição em duas escalas no mesmo dia é uma guarnição só; guarnições diferentes do mesmo modelo contam cada uma sozinha, e o militar fecha a função só da guarnição em que foi posto" |
| P-30 | em aberto | respondida: completa-se a primeira guarnição da ordem antes de começar a segunda |
| P-33 | ordem de ativação × ordem de escalação, adiada | continua em aberto. A proposta acima a toca: a ordem de escalação diz a sequência das vagas do modelo, e a ordem da meta diz em qual guarnição do modelo a vaga é preenchida |

**Glossário:** as definições de "Modelo de guarnição" e "Guarnição" (hoje: "o modelo que ganhou militares num dia") mudam para as da decisão 8.

## Caminhos considerados

- **A. Cadastro novo, preso ao modelo (escolhido).** A tabela de hoje continua sendo o modelo, e a guarnição é uma tabela nova que aponta para ele. As telas que listam modelos (Configurações, escalas, ESE) não mudam nem confundem modelo com guarnição. Custa uma tabela e um passo a mais nas consultas da Escala do mês e do Efetivo por dia.
- **B. A guarnição como linha da própria tabela de hoje**, com uma coluna "modelo" apontando para outra linha. Descartado: toda lista de guarnições do sistema teria de filtrar quem é modelo e quem é guarnição, e a lista que esquecer o filtro mostraria a ABS - SEDE como se fosse um modelo.
- **C. O nome só na meta do dia.** Descartado pela decisão 5.

## Pendências

1. **O ponto-base do ESE por guarnição.** Conferir como o ESE lança as guarnições do mesmo modelo que ficam em lugares diferentes (ABS - SEDE, ABS - QCG…). Se o ESE separar esses lugares, a guarnição ganha um campo "Ponto-base (ESE)" opcional, que vale no lugar do da unidade quando preenchido. Até lá, fica como está (decisão 6).
2. **A viatura.** Hoje ela fica na versão do modelo. Se cada guarnição do mesmo modelo tem a sua viatura, a viatura passa para a guarnição. Não foi perguntado ao usuário.
3. **As três propostas provisórias** de **Decisões do usuário** e as propostas da CONCEPÇÃO nas tabelas (função padrão, ocorrências, nomes do banco): confirmar com o usuário na leitura do plano.

## Para o plano

- O documento traz só a estrutura. Os detalhes da pré-escala e da distribuição (como a ordem de escalação percorre as guarnições do modelo) ficam com a PLANEJAMENTO, a partir das propostas acima.
- As decisões 1 a 8 entram em `docs/decisoes.md` no PR do plano.
- A migração não apaga nada: só acrescenta a tabela e as colunas e preenche a guarnição de cada modelo.
- Só os nomes de lugar da 1ª SBS aparecem aqui como exemplo. O PDF que o usuário mandou tem nomes e matrículas reais e não entra no repositório.
