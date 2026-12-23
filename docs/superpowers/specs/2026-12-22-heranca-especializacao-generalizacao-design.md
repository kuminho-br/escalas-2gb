# Herança, especialização e generalização: o modelo geral dos cadastros

**Situação:** modelagem da DOMÍNIO com o usuário, **aprovada pelo usuário em 22/12/2026**. O que está marcado **(proposta)** ou **(decisão da DOMÍNIO, a conferir)** foi decidido pela DOMÍNIO e entrou na aprovação do documento inteiro.

## 1. Do que se trata, e por quê

O sistema reconhece os serviços fixos (Pronto, Saldo, JES e Expediente) pelo nome. A herança também deixa que um item da unidade de baixo esconda o de cima quando os dois têm o mesmo nome. Em 17/12 isso quebrou o sistema de verdade: o JES e o Saldo próprios do DInter/1 esconderam os do CBMPE, que a escala Ordinário usa, e com isso quebraram as cotas do JES na 2ª SB e os blocos do voluntariado no 2º GB. O conserto urgente (a 6.211, que reconhece o fixo pelo nome em toda a cadeia de unidades) remendou o sintoma e aumentou o acoplamento pelo nome (débitos D01 a D03 do artefato de acoplamento).

O usuário quer resolver isso de vez com um **modelo geral**, que valha para qualquer cadastro que desce pela árvore:

- nenhuma regra do código depende do nome de um item;
- o que se repete na corporação existe uma vez só, no nível certo, e quem está acima controla o que as de baixo podem fazer;
- a unidade que precisa ser diferente cria um item próprio a partir do que já existe, sem esconder nem quebrar o de cima.

## 2. Objetivos, não objetivos e o que seria um fracasso

**Objetivos**
- Um modelo só, com as mesmas regras, para todas as partes da configuração (seção 6).
- O código não decide nada pelo nome de serviço, escala, guarnição, função ou equipe. Quem diz o que cada item é, e para que serve, é o cadastro.
- Pronto, Saldo, JES e Expediente existem uma vez só, no CBMPE, e descem pela herança.

**Não objetivos (por ora)**
- A alocação automática do Saldo: ainda não foi implementada e fica fora desta modelagem.
- A guarnição administrativa (seção 8): é outra modelagem.
- Os nomes dos quadros (`QBMG` em `escala/quadros-da-escala.ts`) e outras constantes fora dos cadastros que descem.

**Seria um fracasso, mesmo funcionando**
- Se a migração parar a operação que já roda: as escalas de dezembro e janeiro, as publicadas, as cotas lançadas ou o voluntariado marcado.
- Se o nome voltar a decidir alguma coisa por um caminho novo.
- Se o modelo ficar tão complicado que o gestor não entenda por que não consegue mexer num item.

## 3. Restrições

- **Estrutura, não dados:** este documento modela entidades, colunas e relações. O que ficar torto nas linhas é de quem migra, mas a migração (seção 9) precisa dizer as regras.
- **O escalante nunca é impedido de fechar a escala.**
- **Prefere-se o cadastro à constante no código.** A única exceção que continua valendo é a hierarquia da CNH.
- **A migração roda primeiro no espelho do Laboratório**, só toca o banco real com autorização do usuário e depois do deploy, e cada etapa deixa o sistema funcionando.

## 4. As abordagens consideradas (decisões do usuário em 22/12)

| Ponto | Opções consideradas | Escolha | Por quê |
|---|---|---|---|
| Até onde o nome não se repete | (a) na corporação inteira; (b) só na mesma linha da árvore | **(b)** | Unidades irmãs podem ter, cada uma, a sua diária "PE Seguro". Um item só esconde outro dentro da mesma linha. |
| O que acontece com o item que nasce de outro | (a) ligação viva: o novo segue o de origem; (b) molde: nasce como cópia e segue sozinho | **(b), com a ligação registrada** | Quem é o genérico e quem é o especializado fica guardado para sempre, mas mudar um não muda o outro. |
| A adaptação de hoje | manter; substituir | **Substituir** pela especialização | A especialização é uma adaptação em que o item genérico e o especializado convivem. |
| Generalização (subir um item) | (A) espalhar; (B) a posse sobe; (C) especialização ao contrário | **As três existem**, conforme o caso (seção 5.5) | O acervo espalha (a autoria fica). Serviços, guarnições e escalas sobem de dona. O "criar a partir de" para cima atende a unidade que quer continuar dona do que criou. |
| Como escolher a forma de generalizar | escolha a cada vez; fixa por assunto; uma forma só | **Por assunto, escolhida pelo administrador** | Em cada assunto, o administrador diz quais formas valem. |
| Quem toma a posse | a unidade de cima sozinha; com aceite da de baixo | **A unidade de cima sozinha, com aviso à de baixo** | Segue a hierarquia e combina com o bloqueio, que a unidade de cima também decide sozinha. |
| Trava do item × trava do assunto | as duas; só a do assunto | **Só o bloqueio de assunto** | Impedir de especializar um item não protege nada: quem não pode especializar pode criar do zero. Só o bloqueio de assunto fecha as duas saídas. |
| Bloqueio de assunto inteiro × por tipo | o assunto inteiro; o assunto dividido pelo tipo; por escala | **O assunto inteiro** | O Pronto, o Saldo e o JES já ficam protegidos por serem do CBMPE: o nome não se repete na linha. |
| Nome do instituto | trava; bloqueio | **Bloqueio**, com o ícone de cadeado | "Bloquear e desbloquear" combina com o cadeado e diz que alguém pôs aquilo de propósito. |

## 5. Os institutos

### 5.1 Dona e alcance

Todo item configurável tem:
- uma **dona**: a unidade que o edita e responde por ele;
- um **alcance**: as unidades em que ele aparece. O padrão é a dona e todas as unidades abaixo dela.

Os outros institutos são formas de mexer nessas duas coisas. **Nenhuma unidade edita um item que não seja dela.** A unidade de baixo usa o item que herdou, ou cria o seu a partir dele, se o assunto permitir.

### 5.2 Herança

Como hoje: o item desce pela árvore por referência, sem cópia, e a unidade de baixo o usa como ele é. O que muda é que **nada mais esconde o item herdado pelo nome**, porque o nome não se repete na linha (5.3).

### 5.3 Nomes únicos na mesma linha da árvore

- Dois itens do mesmo cadastro não podem ter o mesmo nome se uma das donas está acima da outra, ou se as duas são a mesma unidade. A comparação ignora maiúsculas e espaços nas pontas, como hoje.
- Itens de unidades irmãs, ou de ramos diferentes, podem ter o mesmo nome.
- Contam também os itens inativos e os guardados. Assim, reativar um item nunca cria colisão, e o nome de um item desativado continua reservado **(decisão da DOMÍNIO, a conferir)**.
- Vale ao criar, ao renomear e ao subir de dona. A unidade de cima não usa um nome que já existe em qualquer unidade abaixo dela.
- Consequência: quando o CBMPE tem o Pronto, o Saldo e o JES, nenhuma outra unidade da corporação consegue criar outro com esses nomes.
- No banco, a regra não cabe num índice único simples, porque depende da árvore. Ela pede uma conferência na gravação **(proposta)**.

### 5.4 Criar a partir de (o molde)

Substitui a especialização e a adaptação de hoje.

- **Criar a partir de** um item é fazer um item novo que começa como cópia dele: os campos, e as partes que o compõem, como os turnos do serviço.
- O item novo guarda para sempre **de qual item nasceu** e **qual unidade o criou**. Mudar um não muda o outro. Apagar a origem não apaga o novo; a ligação fica apontando para a origem enquanto ela existir, e o histórico fica na auditoria **(proposta)**.
- **Para baixo (especializar):** a unidade cria o seu item a partir de um que herdou. Exemplo: a 1ª SB cria o "Pronto 1ª SB" a partir do Pronto, com outro horário.
- **Para cima (generalizar mantendo a posse):** a unidade de cima cria a sua versão a partir de um item de baixo, com alcance maior. A de baixo continua dona do item dela. Exemplo: o 2º GB cria o "Carnaval 2º GB" a partir do "Carnaval" da 1ª SB.
- **O item novo tem nome próprio**, pela regra 5.3.
- **O que se copia** **(decisão da DOMÍNIO, a conferir)**: toda a configuração e nada do que já foi lançado.
  - **Serviço:** os campos, as marcas e os turnos.
  - **Guarnição:** os campos e a composição da versão vigente no mês da criação (as versões antigas não).
  - **Escala:** os campos, os serviços e as guarnições que ela usa, a ordem da escala, as funções padrão, a marca dos blocos, a função do adjunto e as configurações do PDF e da remessa.
  - **Não se copiam:** alocações, estados e prévias do mês, remessas, documentos e cotas.
- **Cada item se especializa sozinho.** Se a escala A tem o serviço X, e alguém cria A' a partir de A e X' a partir de X, A' não precisa usar X'. X' pode entrar em B ou em B'.
- Só pode criar a partir de quem pode criar itens daquele assunto. O bloqueio de assunto (5.6) fecha isso.
- **A vigência da adaptação deixa de existir.** A adaptação de hoje vale "a partir do mês tal" e substitui o original na leitura. O item criado a partir de outro é um item a mais, e quem escolhe usá-lo é a configuração que o usa (a escala, o vínculo, o mês) **(proposta; a conferir na seção 9, etapa 2)**.

### 5.5 Generalização

Generalizar é levar um item de baixo para cima, de uma de três formas:

| Forma | O que muda | Exemplo |
|---|---|---|
| **Aumento de alcance** | O alcance sobe; a dona continua a mesma. | O acervo, como hoje (RN-170): a unidade de cima espalha a pasta de um filho para as unidades dela. |
| **Tomada de posse** | A dona passa a ser a unidade de cima, e o alcance acompanha; fica registrado quem criou o item. | O "PE Seguro" de uma SB passa a ser do GB, que pode bloquear o assunto. |
| **Criar a partir de, para cima** | Nasce um item novo em cima; o de baixo continua da sua dona (5.4). | Quando a unidade de baixo quer manter a posse. |

- **Quais formas valem em cada assunto** é uma configuração do assunto, que só o administrador do sistema muda.
- A **tomada de posse** é decidida pela unidade de cima, sozinha. A dona de baixo é avisada.
- Na tomada de posse, o nome precisa continuar único na linha da nova dona. Se outra unidade abaixo dela tiver um item com o mesmo nome, a tomada de posse é recusada, e o caminho é **fundir** (5.8) ou renomear **(proposta)**.
- Na tomada de posse, o que estava preso ao item (alocações, cotas, vínculos) continua preso a ele, porque o id não muda: muda só a dona.

### 5.6 Bloqueio de assunto

O instituto que hoje se chama trava passa a se chamar **bloqueio**.

- A unidade de cima bloqueia um **assunto inteiro** (Serviços, Escalas, Guarnições…), e o bloqueio vale para as unidades abaixo dela, nunca para ela mesma.
- **Com o assunto bloqueado, as unidades de baixo não criam itens nele**, nem do zero nem a partir de outro.
- **O que já foi criado continua valendo** (decisão do usuário, 22/12), para não parar a operação. Para mudar um item que ficou assim, a unidade de cima toma a posse dele (5.5) e o edita.
- **Quem bloqueia** é quem bloqueia hoje: o administrador, o gestor da unidade ou de uma unidade de cima, e o gestor de uma unidade que tem a competência do assunto sobre ela.
- O **bloqueio do item** sai do modelo.
- **Na tela**, um cadeado aberto ou fechado no lugar do texto. Ao passar o mouse, aparece quem bloqueou ("Bloqueado pelo CBMPE"), e há um texto escondido para os leitores de tela.
- **"Trava do último gestor" não é um bloqueio.** É uma regra que recusa encerrar o último gestor da unidade, e passa a ser chamada de regra ("o último gestor não sai").
- **O acervo perde o "adaptar o nome" e a trava da adaptação** (decisão do usuário, 22/12). A unidade usa o acervo herdado como ele é, ou cria o seu, do zero ou a partir de outro. O bloqueio do assunto Acervo impede criar pastas e pôr conteúdo.

### 5.7 Exemplos

- **O Ordinário.** O CBMPE é dono da escala Ordinário e dos serviços Pronto, Saldo, JES e Expediente, e bloqueia os assuntos Serviços e Escalas. Toda seção usa o Ordinário por herança e não consegue criar outro serviço nem outra escala.
- **As operações.** O CBMPE é dono da escala Operações e não bloqueia Escalas. O 2º GB cria a "Bioma 2º GB" a partir de Operações, com a diária dele.
- **A seção diferente.** Sem bloqueio, a 1ª SB cria o "Pronto 1ª SB" a partir do Pronto e a "Ordinário 1ª SB" a partir do Ordinário, e põe o "Pronto 1ª SB" no "Ordinário 1ª SB". O Ordinário do CBMPE continua lá, e a seção escolhe qual escala lança no mês.

### 5.8 Fundir no original

Fundir é desfazer um item que nasceu de outro. Tudo o que estava preso a ele passa para o original: alocações, cotas, vínculos com escalas, turnos e voluntariado. Depois, o item fundido some.

- É a mesma operação que a migração precisa para juntar as cópias dos fixos nas do CBMPE, e para "desespecializar" as adaptações feitas sem motivo, nos testes de usuários.
- **Permanente, só do administrador** (decisão do usuário, 22/12), com uma prévia do que vai mudar e registro na auditoria.
- **Fundir não muda o horário do passado.** O turno do item fundido passa para o turno de mesma letra do original. Se os horários forem diferentes, a prévia avisa e a fusão é recusada; o item continua como especializado **(proposta)**.
- **Cotas repetidas.** Se a seção tinha cota no mês tanto no item fundido quanto no original, o índice `cota_unica` (unidade, mês, serviço) recusa as duas. A prévia mostra o caso, e a fusão soma as duas cotas **(proposta)**.

## 6. As partes do sistema: tabela para o usuário validar

Validada com o usuário em 22/12, em três blocos. **O bloqueio começa desligado em todas as partes**; a unidade de cima o liga quando quiser.

| Parte | Hoje | Herança | Criar a partir de | Generalização (o padrão; o administrador muda) | Nome único na linha | O bloqueio, ligado |
|---|---|---|---|---|---|---|
| Serviços (com os turnos) | Desce; o gestor edita; adaptação; fixos pelo nome | Sim | Para baixo e para cima | Tomada de posse | Sim | Impede criar; o que existe continua valendo |
| Guarnições (com as funções da versão) | Desce; o gestor edita; adaptação | Sim | Para baixo e para cima (copia a versão vigente) | Tomada de posse | Sim | Idem |
| Escalas (com os serviços e as guarnições) | Desce; o auxiliar edita; adaptação | Sim | Para baixo e para cima | Tomada de posse | Sim | Idem |
| Funções | Desce; o gestor edita | Sim | Para baixo e para cima | Tomada de posse | Sim | Idem |
| Equipes | As seis equipes padrão no CBMPE; nenhuma seção tem equipe própria | Sim | Para baixo e para cima | Tomada de posse | Sim | Idem |
| Endereço | A unidade sem endereço próprio usa o da de cima | Sim | O valor próprio começa pelo herdado | Não se aplica | Não se aplica | Vale o de cima; o próprio fica guardado |
| Ajuda | Texto por tela; sem o próprio, vale o de cima | Sim | Idem | Não se aplica | Não se aplica | Idem |
| Regras (os 8 parâmetros) | Vale o da unidade mais próxima, por mês | Sim | Idem | Não se aplica | Não se aplica | Idem |
| Instruções: cronograma | Por dia, vale a unidade mais próxima que tem instrução naquele dia | Sim, por dia | Só para baixo (copiar uma instrução de cima) | Não se aplica | Não se aplica (instruções datadas) | Impede cadastrar instrução própria; todas seguem a de cima |
| Instruções: acervo | Desce; espalhar; adaptar o nome; trava da adaptação | Sim | Para baixo e para cima (a pasta com o que há dentro) | Aumento de alcance (o espalhar) | Sim, entre as pastas de mesma pasta-mãe **(proposta)** | Impede criar pastas e pôr conteúdo; o que existe continua valendo |
| Feriados | Somam: valem os da unidade e os de todas as de cima | Sim, somando | Não se aplica | Não se aplica | Não se aplica | Impede cadastrar feriado próprio; os que existem continuam valendo |

**Uso de um item herdado não é editar.** Com o assunto bloqueado, a unidade de baixo continua gravando o que é dela sobre um item herdado: na escala, a marca "Entra nos blocos", as funções padrão, a meta do dia, a ordem e o estado, a prévia e a remessa do mês. O bloqueio impede criar, não usar.

**Valores e itens.** Endereço, ajuda e regras não são listas de itens com nome. São valores, achados por uma chave fixa da tela ou da regra (do sistema, não digitada pelo usuário). Nos valores, o bloqueio faz valer o de cima, porque ali não há tomada de posse para corrigir um valor próprio.

## 7. O que substitui o nome no código

Este é o inventário dos pontos em que o nome decide alguma coisa na `main` de 22/12 (commit e586b57), com o que substitui cada um.

| Ponto | Hoje | Passa a ser |
|---|---|---|
| "O Saldo só para o Adm" (`ehSaldo`, `violacoesSaldo` em `pacotes/dominio/src/regras.ts`) | Pelo nome | A marca "Quem tira" do serviço (RN-174), que já cobre a regra. A verificação pelo nome sai. |
| "O Pronto não é para o Adm" (`ehPronto`, `violacoesProntoAdm`) | Pelo nome | A marca "Quem tira", que já cobre. Sai. |
| Os serviços que tiram do expediente (`SUBSTITUEM_EXPEDIENTE` em `pacotes/dominio/src/choques.ts`) | Um valor padrão com o nome do Saldo | A marca do serviço "Tira do expediente" (`servico.tira_do_expediente`), que já existe. O padrão sai. |
| O rodízio das equipes (RN-167; `elegibilidade.ts`, que chama `ehPronto`) | O serviço Pronto, pelo nome | **Configurações da escala › Equipes:** o campo "Serviço do rodízio das equipes", que o motor da pré-escala e as listas de candidatos leem. Valor inicial: o Pronto. |
| O Expediente na pré-escala (`pre-escala.ts`, `planejarExpediente`), no "sem escala", no afastamento (`afastamento-e-escala.ts`), no descanso do PJES (`horarios.ts`), no painel do mês (`painel.ts`), no aviso do adjunto e nas recusas (`alocacoes.ts`, `servicos.ts`, `routes/_app/servicos/$id.tsx`) | `ehExpediente`, `lower(btrim(s.nome)) = 'expediente'` | **Configurações da escala › Equipes, no Adm:** o campo "Serviço Administrativo". Valor inicial: o Expediente. Tudo o que hoje é do Expediente passa a ser do serviço escolhido ali (a lista vem logo abaixo). |
| O serviço operacional do Adm | Implícito no nome do Saldo | **Configurações da escala › Equipes, no Adm:** o campo "Serviço Operacional". Valor inicial: o Saldo. Por ora, ninguém lê esse campo. Ele fica para a alocação automática. |
| O JES nas contas de cota (`chave-da-cota.ts`: `fixoDaCadeiaSql`, `equivalentesSql`, `contaComoSql`, `chaveDaCotaSql`) | Junta pelo nome os fixos da cadeia | Some com a fusão das cópias no JES do CBMPE. A chave da cota volta a ser o próprio serviço. |
| Os serviços fixos (`SERVICOS_FIXOS`, `tipoDoServicoFixo`, `quemTiraPeloNome` em `pacotes/contratos/src/servicos.ts`; a coluna `servico.fixo`; a regra do banco `servico_fixo` da 0020) | O nome trava o nome, o tipo e a situação, e dá o "Quem tira" padrão | Saem. A proteção é a dona ser o CBMPE com o assunto bloqueado. O serviço novo diz quem tira no cadastro, e o que nasce de outro copia o valor. |
| A herança que esconde pelo nome (`cadastros/heranca.ts`: `normalizar(nome)`, `paraLeitura`, `escalasParaLeitura`; "as leituras que escolhem um item pelo nome") | O item próprio de mesmo nome esconde o de cima | Sai. Com o nome único na linha, não sobra o que esconder. As leituras que hoje escolhem um item pelo nome passam a ler o campo que aponta para ele (rodízio, Adm) ou o id gravado. |

**O que hoje é do Expediente** e passa para o "Serviço Administrativo" (o usuário confere se falta alguma coisa):
1. A pré-escala o lança em todo dia útil, para cada militar lotado na unidade com jornada Adm no período.
2. Nunca em fim de semana, em feriado da unidade ou de uma de cima, nem em dia de afastamento (RN-19).
3. Pula o dia em que o militar já tem o serviço, ou tem no horário um serviço que tira do expediente, incluindo o turno da véspera que passa da meia-noite.
4. O que o escalante removeu não volta.
5. Usa o turno A do serviço.
6. É lançado sem escala.
7. No afastamento, sai sempre e não deixa vaga (RN-142).
8. Não conta como ordinário no descanso do PJES.
9. Não conta no aviso do adjunto de dia.

**Onde ficam os campos novos** (decisão do usuário, 22/12): em Configurações da escala › Equipes, por tipo de equipe e por unidade.
- As equipes do Pronto têm o "Serviço do rodízio".
- O Adm tem o "Serviço Administrativo" e o "Serviço Operacional".
- São definidos no CBMPE, que bloqueia o assunto. Na prática, ficam fixos como se estivessem no código, mas mudam sem programar.

## 8. Fica fora: a guarnição administrativa

O usuário levantou perguntas que pedem uma modelagem própria:
- O Adm tem guarnição?
- Ela aparece no Efetivo do dia?
- Quem está no serviço administrativo existe para o operacional?
- Como se especifica isso no serviço do dia?

Este modelo não depende das respostas. Os campos da seção 7 só dizem qual serviço é o administrativo, e o resto fica como é hoje. Proposta: virar um item próprio da DOMÍNIO, modelado depois.

## 9. A migração, em etapas

Regra geral: cada etapa é uma ou mais entregas e deixa o sistema funcionando como antes. Cada uma roda primeiro no espelho do Laboratório, com a cópia dos dados reais. No banco real, só com autorização do usuário e depois do deploy. As etapas 3 e 4 mexem em dados de produção e precisam de uma cópia de segurança antes.

**Etapa 0: levantamento, só leitura.** Uma lista para o usuário, gerada do banco real:
- as cópias dos fixos por unidade, com o que está preso a cada uma (cotas, alocações, escalas, turnos e se os horários batem com os do CBMPE);
- todas as adaptações de hoje (`adapta_id` em serviço, guarnição e escala), com a vigência e o uso;
- os nomes repetidos na mesma linha, em cada cadastro;
- as travas de item ativas (`trava.item_id`), que somem com o bloqueio do item. Cada uma é revista na etapa 2, como as adaptações **(decisão da DOMÍNIO, a conferir)**;
- quantos registros cada fusão reapontaria. As tabelas que apontam para cada cadastro são estas:
  - serviço: `alocacao`, `cota`, `escala_servico`, `permuta_item`, `remocao` e `turno`;
  - escala: 15 tabelas, entre elas `alocacao`, `escala_estado`, `escala_previa`, `escala_remessa`, `documento_gerado`, `marca_de_blocos`, `funcao_padrao` e `oficiais_mes`;
  - guarnição: 16 tabelas;
  - função: 11 tabelas;
  - equipe: `lotacao`, `equipe_desligada` e `missao`.

  As contas vêm do catálogo do banco (`pg_constraint`), conferidas pela DESENVOLVIMENTO na 6.299. A lista exata de cada fusão sai do levantamento da etapa 0, e não desta seção.

**Etapa 1: os campos novos, com o comportamento igual.**
- Entram o "Serviço do rodízio" e os dois serviços do Adm (seção 7), preenchidos com o Pronto, o Expediente e o Saldo que cada unidade enxerga hoje.
- O código passa a ler esses campos em vez do nome. Nenhum resultado muda, e os testes provam isso comparando as saídas antes e depois.

**Etapa 2: a revisão das adaptações, pelo usuário.** Para cada adaptação da lista da etapa 0, o usuário decide entre duas saídas:
- **Mantém.** Vira um item criado a partir do original, com o nome padrão "Nome + rótulo da lotação" (ex.: "Saldo 6ªSB/2ºGB"), que pode ser trocado.
- **Funde no original.** É o desespecializar.

**O padrão é fundir no original** (decisão do usuário, 22/12): primeiro tenta-se levar tudo ao padrão do CBMPE.
- Os serviços e os turnos tendem a ser fundidos.
- Fica o que precisa ser diferente de verdade. Exemplo: a guarnição própria da 2ª SB, com outros nomes de função.
- O que fica ganha também a escala própria, criada a partir da escala em que a adaptação era usada. Daquele mês em diante, a seção lança essa escala; os meses já publicados continuam na escala de cima, sem mudar **(proposta)**.

A decisão fica gravada, e a etapa 3 a cumpre.

**Etapa 3: as fusões.**
- **Atenção à chave composta:** `funcao_padrao_acumulo` aponta para a escala só através da `funcao_padrao`, por uma chave composta que inclui `escala_id`. Na fusão de uma escala, atualizar `funcao_padrao.escala_id` esbarra nessa chave. A fusão precisa tratar as duas tabelas juntas: atualizar as duas na mesma transação com a chave adiada, ou recriar as linhas.
- As cópias dos fixos se fundem nas do CBMPE, e as adaptações marcadas para fundir, nos seus originais, pelas regras de 5.8: turnos pela letra, horários conferidos e cotas somadas.
- O que já foi publicado não muda de aparência: os PDFs guardados são cópias, e as alocações passam a apontar para o serviço do CBMPE, com o mesmo horário.

**Etapa 4: os nomes únicos.**
- O que ainda se repete na linha é renomeado com o padrão "Nome + rótulo da lotação".
- Depois disso, a conferência de nome único (5.3) passa a valer em toda gravação.

**Etapa 5: o nome sai do código.**
- Saem o encobrimento pelo nome, a coluna `fixo` e a regra do banco `servico_fixo`, `SERVICOS_FIXOS`, `ehSaldo`, `ehPronto`, `ehExpediente`, `SUBSTITUEM_EXPEDIENTE` e a chave da cota pelo nome.
- Um teste impede o nome de voltar, como o que hoje impede a escala de importar das Instruções.

**Etapa 6: os institutos novos nas telas.**
- O "criar a partir de", para baixo e para cima, entra no lugar do botão de adaptar.
- Entram a tomada de posse e o aviso à dona de baixo, a configuração das formas de generalização por assunto (só o administrador), o bloqueio com o cadeado e a troca de "trava" por "bloqueio" nos textos.
- Se a P1 decidir assim, entra também a fusão permanente.

A ordem importa: a etapa 5 só depois da 3 e da 4, porque sem as fusões e os nomes únicos o código ainda precisa do nome para não quebrar.

## 10. O que fica para quem vai planejar

- Como a conferência de nome único na linha é feita no banco (uma regra na gravação ou uma função), e com que desempenho.
- Como guardar a configuração "formas de generalização por assunto": uma tabela por assunto, com as formas permitidas.
- O desenho das telas: cadeado, "criar a partir de", tomada de posse, fusão com prévia. Pede a DESIGN.
- A divisão das etapas em entregas e a ordem entre a DESENVOLVIMENTO e a DESENVOLVIMENTO 2, sem sobrepor arquivos nem migrações.
- Os textos que mudam quando cada etapa entrar:
  - as regras RN-111, RN-167, RN-174, RN-19, RN-142, RN-170 e a RN da trava do último gestor;
  - os verbetes do glossário: Serviço fixo, Herança de configurações (o cronograma desce por dia), Adaptação, Trava, Adaptar o nome, Travar a adaptação e Espalhar;
- a RN-170 perde o "adaptar o nome" e a trava da adaptação do acervo;
  - a linha de cada decisão em `docs/decisoes.md`.

## 11. Perguntas que só o usuário responde

- **P1.** Respondida: a fusão é permanente, só do administrador.
- **P2.** Respondida: a tabela da seção 6 foi validada em três blocos.
- **P3.** Respondida: a lista do Expediente está completa.
- **P4.** Respondida: os campos ficam por tipo de equipe e por unidade, definidos no CBMPE e bloqueados.
- **P5.** Respondida: o padrão é fundir no original, e fica só o que precisa ser diferente (etapa 2).
- **P6.** Respondida: o bloqueio impede criar, e o que já existe continua valendo (5.6).
- **P7. Subir uma parte que contém outras partes.** A ascensão de uma escala que usa serviços e guarnições de baixo sobe essas partes junto, automaticamente, ou cada parte sobe numa operação separada?

## 12. Termos novos ou que mudam

| Termo | O que é |
|---|---|
| Dona | A unidade que edita o item e responde por ele. |
| Alcance | As unidades em que o item aparece. O padrão é a dona e as de baixo. |
| Criar a partir de | Fazer um item novo como cópia de outro, guardando de onde nasceu. Para baixo, especializa; para cima, generaliza mantendo a posse. Substitui a adaptação. |
| Tomada de posse | A unidade de cima vira a dona do item de baixo, e fica registrado quem o criou. |
| Aumento de alcance | A unidade de cima faz o item de baixo aparecer para as unidades dela, sem mudar a dona (o espalhar do acervo). |
| Bloqueio de assunto | A unidade de cima impede as de baixo de criarem itens num assunto. Substitui a "trava". Na tela, um cadeado. |
| Fundir no original | Desfazer um item que nasceu de outro, passando tudo o que estava preso a ele para o original. |
| Serviço do rodízio das equipes | O serviço que as equipes do Pronto tiram no rodízio (hoje, o Pronto). |
| Serviço Administrativo / Serviço Operacional | Os serviços que representam o expediente e o operacional de quem é do Adm (hoje, o Expediente e o Saldo). |
