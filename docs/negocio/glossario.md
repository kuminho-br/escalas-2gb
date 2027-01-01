# Glossário — Nexus

Os termos do domínio na linguagem do sistema novo. Quem cuida: DOCUMENTAÇÃO. Reescrito em 25/11/2026 e atualizado pela DOMÍNIO em 05/12/2026 (varredura da `main`: decisões até 05/12, specs, ideias e migrações até a 0077). Situações conferidas pela DOCUMENTAÇÃO em 31/12/2026 com as entregas até a 9.4.1; os termos das guarnições de um mesmo modelo entram com a 9.1.

Perguntas em aberto: [glossario-pendencias.md](glossario-pendencias.md). Regras: [catálogo](regras/LEIAME.md); quando ele ainda não acompanha uma decisão, a linha cita a data dela ([decisoes.md](../decisoes.md)).

## Como ler

- **Situação:** `Em uso` (já está no sistema), `Entrega 6.N` (decidido, com entrega no roadmap), `Fase N` (definido, entra na fase N do roadmap), `Em aberto (Gx)` (falta confirmar; a pergunta está nas pendências), `Postergado` (fica para depois, sem fase) ou `Fora de uso` (saiu do sistema; fica para quem lê documentos antigos). `Em uso, no Laboratório` é o que só roda lá.
- Na tela, diz-se **escala** (nunca "matriz"), **nível de acesso** (nunca "papel"), **patente** em todos os lugares da tela (o posto ou a graduação, sem "BM"; nunca "posto-graduação") e **ADM** para a jornada administrativa.
- Nomes novos de telas (02 e 03/12/2026): **Árvore hierárquica** (antes "Estrutura"), **Pecúlio Geral** (antes "Pesquisar militares"), **Escala dos oficiais** (antes "Oficiais").
- Princípio (usuário, 14/11/2026): o sistema deixa o usuário cadastrar, em vez de copiar o modelo atual da escala real. A escala real serve para conferir se o cadastro comporta a realidade.

## Unidades

| Termo | Definição | Situação |
|---|---|---|
| Árvore de unidades | A estrutura da corporação, da raiz (CBMPE) às seções: a linha de comando. Editável na tela Árvore hierárquica. A posição, não o tipo, decide o acesso, a herança e as travas; tipos diferentes podem ter comportamentos próprios onde o negócio pedir (RN-134). Também se baixa e se carrega numa planilha só, com a posição de cada unidade escrita como o rótulo da lotação. | Em uso |
| Pai, filho e irmã | O pai é a unidade logo acima; os filhos, as logo abaixo; irmãs são as que têm o mesmo pai. | Em uso |
| Árvore de uma unidade | A unidade mais todas as de baixo (filhos, netos e assim por diante). É onde vale o nível de acesso dado nela. | Em uso |
| Unidade subordinada | Unidade abaixo daquela em que se está (as SBs em relação à DivOp): relação entre unidades, não a do militar com o gestor. A Grade de cima mostra o efetivo e os externos das subordinadas. | Em uso (os externos, 6.121) |
| Unidade | Um nó da árvore: sigla, nome, tipo, unidade de cima, início, fim e endereço. A sigla não se repete entre irmãs. Com histórico, é extinta, não apagada. | Em uso |
| Tipo de unidade | Um nome (Grupamento, Divisão, Seção de Bombeiros, Seção administrativa…) com duas marcas: **aparece na lotação** e **mostra a unidade de cima**. Nenhuma regra depende do nome do tipo. | Em uso |
| Rótulo da lotação | Como a lotação se escreve em todo lugar: a unidade e, se o tipo a mostra, a primeira de cima que aparece ("1ª SB / 2º GB", "SP"). A divisão não aparece. Se dois rótulos ficam iguais, o rótulo cresce para cima ("SPQ / 2º GB"). | Em uso (o crescimento, 6.121) |
| Caminho de siglas | Como a planilha identifica a unidade ("2º GB / 1ª SB"). A importação aceita o menor pedaço final que aponte uma unidade só. | Em uso |
| Endereço da unidade | CEP, logradouro, número, complemento, bairro, cidade e UF. Unidade sem endereço usa o da unidade de cima mais próxima. Vai no documento da permuta e no rodapé da tela inicial. | Em uso |
| QOD | Quadro de Organização e Distribuição do CBMPE. Base da árvore do 2º GB. As vagas e os encargos dele ainda não estão no sistema. | Postergado |
| GB | Grupamento de Bombeiros. O uso começa pelo 2º GB; os outros, na fase 11 (RN-27). | Em uso |
| Divisão | Nó de comando entre o grupamento e as seções, com chefe e efetivo próprios: DivOp (Divisão de Operações) e DA (Divisão Administrativa). Não aparece no rótulo da lotação. | Em uso |
| SB | Seção de Bombeiros (1ª a 7ª SB), abaixo da DivOp: subunidade operacional, com quartel e guarnições próprios. O piloto é a 1ª SB. | Em uso |
| Seção administrativa | Órgão de apoio do comando, no quartel do GB, com 3 a 14 militares (as seções da DA, como a SP e a Tesouraria, e a SICT). Tipo próprio, separado da Seção de Bombeiros. | Em uso |
| Unidade assessorada | O nó que uma seção administrativa assessora: a primeira unidade acima cujo tipo aparece na lotação (a SP assessora o 2º GB). É o alcance padrão das competências dela, e ela publica em nome da assessorada. | Em uso |
| SP | Seção de Pessoal, na DA. Tem a competência Pecúlio sobre o 2º GB inteiro. | Em uso |
| SICT | Seção de Instrução e Coordenação Técnica, na DivOp. Tem a competência Instrução e cadastra o cronograma. | Em uso |

## Acesso

| Termo | Definição | Situação |
|---|---|---|
| Acesso efetivo | O que a pessoa pode fazer: o **nível de acesso da unidade** (onde ela atua) somado ao **nível de acesso pessoal** (o que ela faz ali). Dentro do espaço da unidade, vale o poder; fora dele, o perfil (03/12/2026). | Em uso |
| Espaço da unidade | O nível de acesso da unidade: a árvore dela, em todos os assuntos, mais o alcance de cada competência que ela tem, só no assunto dela. A hierarquia e a competência se somam, e uma nunca anula a outra (01/12/2026). | Em uso |
| Competência | Encargo de uma unidade, a **dona**, sobre um **assunto**, com **alcance** e vigência (desde, até). Competências se somam. A encerrada não vale. | Em uso |
| Assunto | O tema de uma competência: Pecúlio, Escalas ou Instrução. Hoje assunto e módulo são a mesma coisa. Não confundir com o assunto da configuração. | Em uso |
| Alcance | Sobre quem a competência age: uma unidade fixa, com a marca "inclui as unidades de baixo" (marcada por padrão). Padrão ao criar: a unidade assessorada. No alcance, a pessoa age com o seu nível, só no assunto da competência. | Em uso |
| Poder da competência | Quem tem a competência: quem tem nível de acesso na dona ou numa unidade acima, até o **teto**. Irmãs e unidades abaixo da dona não ganham nada: a competência não se herda para baixo (03/12/2026). | Em uso |
| Teto da competência | Onde o poder para de subir: na unidade do alcance, se ela está acima da dona; senão, no ancestral comum mais próximo das duas. A competência Escalas da 1ª SB sobre a DA vale na 1ª SB, na DivOp e no 2º GB (05/12/2026). | Em uso (6.121) |
| Nível de acesso pessoal | O perfil, que vale em toda a corporação, mais o poder, que vale só no espaço da unidade. Os graus são não vê, vê, edita, cria e exclui. Navegar por qualquer unidade e pela Árvore hierárquica é aberto a todos; navegar não é editar. | Em uso |
| Perfil | Militar comum ou oficial. Muda o que a pessoa vê em qualquer unidade, dentro ou fora da sua árvore. | Em uso |
| Militar comum | Toda conta. Vê o que é público: Minha ficha, Minha escala, Visualização, Pecúlio Geral e a consulta que "Quem vê o quê" permite. | Em uso |
| Oficial | Perfil de quem é de um quadro de oficiais (QOC ou QOA): vê mais que o militar comum em qualquer unidade, pela camada de visão do oficial. | Em uso |
| Nível de acesso | O poder dado a uma pessoa numa unidade, por período: auxiliar administrativo, gestor ou administrador. Vale no espaço da unidade; fora dele, vale o perfil (RN-115). | Em uso |
| Auxiliar administrativo | Opera os assuntos: escalar, remover, cadastrar, editar e excluir. Nos textos de ajuda, é **o escalante**; no banco, `escalante`. Não trava configurações. | Em uso |
| Gestor | O que o auxiliar faz, mais as configurações do módulo, a estrutura, os níveis de acesso, as competências e as travas. Só ele publica a escala, altera o passado e autoriza a permuta. | Em uso |
| Gestor delegado | Auxiliar administrativo que recebe do gestor titular os poderes de gestor numa unidade, com início e fim opcional, menos o de mexer no nível de gestor. Acaba junto com o poder que a originou (RN-138). | Funciona (6.100) |
| Administrador (Admin do Sistema) | A equipe de TI. Nível dado na raiz, com espaço na corporação inteira; cuida dos catálogos únicos e nunca é travado. Os poderes a mais são o atalho para o que só se faria direto no banco. | Em uso |
| Coordenador | O antigo quinto nível (`gestor_lateral`). Saiu em 30/11/2026: quem o tinha virou gestor na mesma unidade. | Fora de uso |
| Camada de visão | De onde vem o direito de **ver** o que a pessoa não edita: todos e oficial. As camadas se somam (RN-133). | Em uso |
| Borda | A tabela de Configurações › Quem vê o quê: que bloco da ficha (Identificação, Contato, Situação…) cada camada vê. | Em uso |
| Módulo | Carta da tela inicial (Confecção de escalas, Visualização de escalas, Meu voluntariado, Pecúlio Digital, Árvore hierárquica, Instruções, Ocorrências, Minha ficha, Configurações e, para os administradores e os liberados, o Laboratório). O tamanho segue o uso da pessoa nos últimos 30 dias. O Quiz e os Retornos do Laboratório não têm carta: são itens do menu das Instruções e do Laboratório (6.244.3). | Em uso |
| Nexus | O nome do sistema nas telas, nos documentos e nos e-mails desde 31/12/2026 (antes, "Sistema de Gestão - 2º GB"); por extenso, "Sistema Nexus". O subtítulo é "Sistema Integrado de Gestão do CBMPE". | Em uso (9.3) |
| Senha provisória | Senha gerada na ficha do militar para o primeiro acesso: aparece uma vez, vale 7 dias e só serve para criar a senha (RS-08). É a reserva do código por e-mail. | Em uso |
| Código de acesso | Código mandado ao e-mail institucional da ficha, no primeiro acesso e no "Esqueci minha senha" (o mesmo mecanismo). | Em uso |

## O militar

| Termo | Definição | Situação |
|---|---|---|
| Militar | Pessoa do cadastro, identificada pela matrícula. Todo usuário é um militar. | Em uso |
| Matrícula | O identificador do militar. Não diz se o militar é de teste (a faixa `990xxx-x` é de militares reais); no banco, quem diz é a marca `de_teste`. | Em uso |
| Pecúlio | A ficha do militar e o assunto de quem cuida dela; é a origem dos dados do militar (RN-135). A planilha do Pecúlio importa tudo, e só a matrícula é obrigatória. | Em uso |
| Pecúlio Digital | O módulo do Pecúlio, uma carta só na tela inicial, aberta a todo militar: Pecúlio da unidade, Pecúlio Geral e Aniversários. Quem cuida do Pecúlio entra pelo da unidade (com "Sua função"); os outros, direto no Pecúlio Geral. | Em uso (6.113) |
| Meu voluntariado | Carta própria de todo militar na tela inicial: nela ele marca o voluntariado de hoje até o fim do mês seguinte. Do dia 1º ao 10, quem não marcou nada no mês seguinte vê o selo "Lembrete". Antes ficava dentro da Visualização de escalas. | Em uso (6.113; sem coleta desde a 6.186) |
| Pecúlio da unidade | A lista de fichas da unidade, para quem cuida do Pecúlio (a carta leva a marca "Sua função"). | Em uso |
| Pecúlio Geral | A pesquisa de qualquer militar da corporação, com critérios, exportar, importar e a atualização em lote. Antes "Pesquisar militares". | Em uso |
| Atualização pedida | Mudança na própria ficha que o militar pede em Minha ficha; quem tem o Pecúlio na unidade dele ou acima aprova ou recusa, campo a campo. | Em uso (6.116) |
| Ficha da escala | A ficha do militar vista no módulo de escalas: a seção edita só as Habilitações e vê o resto. A ficha completa fica no Pecúlio. | Em uso |
| Patente | O nome que a tela usa para o posto do oficial ou a graduação da praça (a coluna da planilha de importação segue `POSTO/GRAD`). Dá a primeira ordem de antiguidade; sigla e nome editáveis pelo administrador. | Em uso |
| Antiguidade | A "Ordem" do Pecúlio, o lugar no ranking do GB. As listas vão do mais antigo ao mais moderno: posto, depois a antiguidade (RN-101, RN-116). | Em uso |
| Quadro | QOC, QOA ou QBMG; todo militar tem um. Os quadros "de oficiais" (QOC e QOA) dão o perfil de oficial e a escala dos oficiais (RN-137). | Em uso |
| Histórico funcional | O histórico do militar por período: lotação, equipe, jornada, quadro e situação. A escala de um dia usa o período daquele dia (RN-136). A mudança que ainda não vale pode ser editada ou cancelada. Antes chamado de "rastreio"; no banco, a tabela `rastreio`. | Em uso |
| Lotação | Só a unidade em que o militar está, em qualquer ponto da árvore. Escreve-se pelo rótulo da lotação. | Em uso |
| Situação do militar | Ativa, Reserva, Agregado, Adido…: catálogo com "pode ser escalado". Não é o tipo de afastamento. | Em uso |
| Afastamento | Período em que o militar não é escalado: tipo, início e fim, motivo curto (sem diagnóstico) e boletim. Lançar ou estender pergunta se os serviços do período ficam ("Lançar e manter serviços") ou saem ("Lançar e remover serviços"); o que fica leva a marca do tipo (RN-142). | Em uso; os tipos do normativo, Em aberto (G4) |
| Jornada | O regime do militar no período: Pronto ou ADM. | Em uso |
| Pronto | Efetivo operacional, em equipes de 24 h de serviço por 72 h de folga. Na situação padrão emenda os turnos A e B: 08h do dia D às 08h de D+1 (RN-44). | Em uso |
| ADM | Efetivo administrativo, de expediente em dia útil (hoje 08h às 16h). Não tira Pronto; cobre o turno do Pronto pelo Saldo (RN-03). Por ora, o oficial segue a mesma jornada (P-37). | Em uso; o Adm fora do Pronto, ainda não |
| Equipe | Cadastro do tipo Pronto (Alfa, Bravo, Charlie, Delta), ADM ou Externa, herdado da corporação. A unidade pode criar uma equipe ou desligar uma herdada só para si. Opcional para o ADM. O motor lê o tipo e a posição, nunca o nome. | Em uso |
| Ciclo do Pronto | Uma equipe do Pronto por dia, em rodízio. O tamanho é parâmetro (de 2 a 8, padrão 4). A **âncora** ("a equipe da posição P trabalha no dia D") é marcada pela unidade de cima e desce às de baixo. | Em uso |
| Habilitações | Bloco da ficha com o quadro de motoristas e a CNH; o único que a seção edita (RN-12). | Em uso |
| Quadro de motoristas | Marca de quem dirige para a escala. A CNH só vale para a escala com o militar no quadro. | Em uso |
| CNH | A carteira do militar (A a E). Hierarquia do CTB, fixa no código: A é isolada; C habilita B; D habilita C e B; E habilita D, C e B. | Em uso |
| Voluntário PJES | Campo do Pecúlio: sem ele, o militar não é escalado em nenhum serviço do tipo PJES (JES, CPRH, Defensoria…), nem à mão (RN-46). Vai para a seção Voluntariado da ficha, com o número do processo e o "Conferido". | Em uso (a seção, 6.115) |
| Militar externo | Militar de fora da unidade trazido por um tempo para prestar serviço nela, sem mudar a lotação (RN-32). O vínculo tem período, que quem escala pode mudar, inclusive para trás; os serviços lançados ficam. Não inclui o efetivo do alcance. Só é escalado em serviço que não é do tipo ordinário. | Em uso (o período para trás e a visão da unidade de cima, 6.121) |
| Efetivo do alcance | Todo o efetivo do alcance da competência Escalas, num grupo próprio da Grade ("Efetivo da DA"), mesmo sem serviço no mês. Pode ser escalado em toda parte, menos na pré-escala do Pronto, que segue a própria unidade. | Em uso |

## Serviços e turnos

| Termo | Definição | Situação |
|---|---|---|
| Serviço | De onde vem a hora: Pronto, Expediente, Saldo, JES, as diárias e os PJES. Cadastro com nome, tipo, cor e turnos (RN-01, RN-83); desce pela árvore (herança). | Em uso |
| Papel do serviço | O que o serviço cumpre na unidade: o do rodízio das equipes (hoje o Pronto), o Administrativo (hoje o Expediente) ou o Operacional (hoje o Saldo). O papel protege o serviço: não se desativa e precisa ser Ordinário; o nome é livre (RN-111, 6.307.3). Antes se dizia "serviço fixo", reconhecido pelo nome. | Em uso |
| Serviço do rodízio das equipes | O serviço que as equipes do Pronto tiram em rodízio (hoje o Pronto). Campo da aba Equipes, no bloco do Pronto; vale o da unidade mais próxima, subindo a árvore (RN-167). O administrador o troca na própria aba (6.310): o serviço novo precisa ser ordinário, ativo e ter os turnos A e B; a troca não move as alocações já feitas, e a próxima pré-escala usa o novo. | Em uso |
| Serviço Administrativo | O serviço do expediente de quem é do ADM (hoje o Expediente). Campo da aba Equipes, no bloco do ADM (RN-19, RN-142). O administrador o troca na própria aba (sem escala e com o turno A). | Em uso |
| Serviço Operacional | O serviço operacional de quem é do ADM (hoje o Saldo); a cota de saldo conta por ele. Campo da aba Equipes, no bloco do ADM; o administrador o troca na própria aba (6.310), sem mudar o que já foi gravado. | Em uso |
| Tipo de serviço | Ordinário, PJES ou Diária. Decide regras (o voluntário PJES, o dia vermelho, o externo), mas não aparece na marca da escala (RN-02). Serviço e tipo de serviço são coisas diferentes. | Em uso |
| Turno | Letra (A, B, C) com início e fim, dentro de um serviço; a mesma letra muda de horário entre serviços. O que passa da meia-noite aparece no dia seguinte como o trecho que continua; meta e cotas contam no dia do início. | Em uso |
| Ordinário | Tipo do serviço regular: Pronto, Expediente e Saldo. | Em uso |
| Serviço do saldo | Na escala dos oficiais, o serviço que recebe os lugares que sobram, rateados entre os oficiais (RN-127): exatamente um por escala, sempre 1 oficial por turno. É o Saldo comum (o do Adm). O usuário o escolhe no cadastro da escala (RN-125). | Em uso |
| Serviço lançado antes | Na escala dos oficiais, todo serviço que não é o do saldo (hoje o JES Oficiais): vem por cota e é lançado à mão, primeiro; cada lançamento ocupa um lugar do turno e reduz o rateio do saldo (RN-127). O usuário o escolhe no cadastro da escala (RN-125). | Em uso |
| Serviço sem escala | Serviço com a marca "Não usa escala nem guarnição": lança-se sem escala nem vaga. O Expediente nasce com ela. | Em uso |
| Expediente | O serviço do ADM em dia útil, lançado pela pré-escala. Só o que foi lançado choca; sem pré-escala, nada choca com expediente (27/11/2026). | Em uso |
| Saldo | Serviço ordinário em que um militar do ADM cobre um turno do Pronto; só o ADM tira (RN-03). Na escala dos oficiais, é o serviço da cota de saldo. Não confundir com o saldo do oficial. | Em uso |
| Cota de saldo do ADM | Quantos saldos cada militar do ADM deve tirar no mês (parâmetro, padrão 6), numa barra ("2/6") que não trava (RN-18). Aparece em qualquer Grade, com o total da unidade de lotação. | Em uso |
| PJES | Tipo dos serviços extras de jornada especial: JES, Defensoria, CPRH… Exige o voluntário PJES. | Em uso; a sigla, Em aberto (G2) |
| JES | Serviço do tipo PJES, de 12 h (A 08–20, B 20–08). Não conta na carga horária (RN-16). | Em uso |
| Diária | Serviço extra pago por cota, em geral de 8 h (Bioma, PE Seguro, Eleições). Uma por dia, pela data de início do turno (RN-36); não exige o voluntário PJES (RN-04). É o próprio serviço: não há campo "operação". | Em uso |
| Dobradinha | Duas diárias de dias diferentes emendadas (16h–00h do dia D e 00h–08h de D+1). É permitida (RN-37). | Em uso |

## Escalas e montagem

| Termo | Definição | Situação |
|---|---|---|
| Escala | Agrupamento de serviços que guarnecem os mesmos modelos de guarnição (ex.: o Ordinário agrupa Pronto, JES e Saldo). A demanda é da escala (RN-100). Desce pela árvore, e a seção lança a escala herdada no seu mês. | Em uso |
| Distribuição da escala | Como a escala é preenchida: pela pré-escala (as escalas de praças) ou pela rodada de cotas (a escala dos oficiais). | Em uso |
| Alocação | Um militar num serviço e turno numa data, com guarnição e função quando ocupa uma vaga. Guarda a unidade em que foi escalada. É informação pública. | Em uso |
| Modelo de guarnição | O molde de um posto operacional: funções com mínimo, máximo e CNH, com versões por mês (RN-10, RN-11, RN-93). | Em uso |
| Guarnição | O modelo que ganhou militares num dia. Só conta como ativada se cada função tem o mínimo em todo o horário (RN-109). | Em uso |
| Vaga | Um lugar de uma função num modelo (modelo + função + nº da vaga). | Em uso |
| Função | O que o militar faz na vaga (chefe, motorista, socorrista…). Catálogo da unidade (RN-94). Não confundir com a função do militar no Pecúlio. | Em uso |
| Adjunto de dia | A vaga do Apoio Operacional Aquartelado (RN-96). É a função que o escalante escolhe nas Funções padrão (RN-144), como qualquer outra: o sistema não a ocupa sozinho. Na Instrução, é opcional no registro do dia (RN-148). | Em uso |
| Meta de ativação | A lista dos modelos que devem sair num dia, com a ordem de ativação. Nasce da meta padrão do nível e muda por dia (RN-108). | Em uso |
| Ordem de escalação | A sequência das vagas, por escala e mês. Dá a ordem das vagas na tela; a pré-escala não a usa, e a distribuição automática que a usaria não entra (RN-102). | Em uso |
| Acúmulo | Um militar já escalado na faixa ocupando também outra vaga vazia, com a marca "acumula com …" (RN-104). | Em uso |
| Alocados sem função | Quem está no turno sem vaga. Recebe função arrastando (ou tocando) para uma vaga onde cabe. | Em uso |
| Função padrão | A guarnição e a função em que a pré-escala põe o militar do Pronto nos turnos A e B, por escala, unidade e mês. Sem padrão, ele entra no turno sem função. Além da principal, o padrão pode ter até 3 funções acumuladas, que a pré-escala também aplica (RN-104), e uma reserva da mesma equipe, que assume a principal nos dias de afastamento do titular (RN-144). O mês novo copia o anterior. | Em uso |
| Pré-escala | A sugestão automática do mês: a equipe do dia nos turnos do Pronto e o ADM no expediente (também o ADM do alcance sem pré-escala própria); o escalante distribui nas vagas. Gerar de novo só completa lacunas e respeita as remoções (RN-22, RN-112, RN-113). | Em uso |
| Módulo em evidência | Um módulo da tela inicial que o gestor (ou o administrador) da unidade destaca até uma data: o bloco pega fogo e sobe para o alto, com o selo "Em evidência até dd/mm", para quem está na unidade e nas de baixo; Missões e Publicações, que não têm bloco, pegam fogo no alto da coluna. O que veio de cima só se tira lá (RN-145). | Em uso |
| Choque | Dois serviços do mesmo militar com horários sobrepostos, em qualquer unidade. Trava a alocação, não o fechamento da escala (RN-23). | Em uso |
| Descanso depois do PJES | Depois de um PJES, o Pronto, o Saldo e os outros ordinários só começam 12h depois do fim dele; outro PJES pode vir colado, num bloco de no máximo 24h, ou 12h depois; a Diária e o Expediente, a qualquer hora. O inverso é livre. Regra fixa, sem parâmetro (RN-24, 6.108). O dado já gravado que fere a regra fica marcado em vermelho. | Em uso |
| Carga horária mensal | 160 h do Pronto no mês, parâmetro (RN-15). Quem a usaria são as distribuições do motor, hoje sem uso. | Postergado |
| Escala do mês | Tela de montagem de uma escala, dia a dia, com um cartão por guarnição em cada turno. | Em uso |
| Efetivo por dia | Tela do dia: a meta de ativação e as guarnições ativadas. | Em uso |
| Grade geral | Tela de todos os militares no mês, com a marca de cada dia (a cor é o serviço, a letra é o turno). Grupos: lotados, efetivo do alcance, externos e, com o botão, as unidades de baixo. Tem o modo lote e o modo Permutas. | Em uso |
| Trocar (na Grade) | Pôr outro militar na mesma vaga, ou o mesmo militar em outra vaga do turno. É só uma alocação, não uma permuta. | Em uso |
| Permuta | Troca de serviço entre um par de militares: os dois serviços trocam de dono, com a vaga. Por padrão é no mesmo mês e na mesma seção; cada restrição tem uma chave em Regras das permutas (RN-87). Só vale depois de autorizada pelo gestor no sistema (RN-88); o militar pode pedir pela Minha escala. O documento para o SEI é copiado da janela da permuta e colado no SEI; as 24 h do Pronto saem num documento só (9.2). | Em uso |
| Minha escala | Os próprios serviços do militar no mês, com quem compõe a guarnição (RN-121). | Em uso |
| Comparativo de escalas | Até 8 militares no mesmo eixo de horas, um mês por vez, com a busca de quem troca; substituiria a antiga "Escala por militar". Ideia abandonada em 31/12/2026: quem pode trocar aparece no Permuta da Minha escala e no mural. | Fora de uso |
| Escala executada | O PDF gerado na remessa: a escala do mês como foi cumprida, com a folha final de permutas e alterações, enviada pelo chefe da SB, pelo SEI, até o dia 5 do mês seguinte (RN-177). | Em uso (6.273) |
| Remessar | O botão que leva a escala já terminada ao estado "remessada": trava a escala, guarda o número do SEI e gera a escala executada. Só o administrador desfaz. | Em uso (6.273) |

## Cotas e voluntariado

| Termo | Definição | Situação |
|---|---|---|
| Cota | Quantas vezes a unidade pode (e deve) escalar militares num serviço PJES ou diária no mês. Cada vaga preenchida consome uma (RN-33, RN-82); acabada, bloqueia escalar mais (RN-180). Uma por serviço, unidade e mês; sem cadastro e sem sobra do mês anterior, vale zero. O que faltou escalar num mês passa para o seguinte, se a cota acumula (sobra da cota, RN-143). Não confundir com a cota de saldo. | Em uso |
| Dias da cota | A lista opcional de dias de uma cota, cada um com a meta (o mínimo de militares) e um máximo. O resto do total vale nos outros dias (RN-179). | Em uso |
| Cota restante | Cota disponível do mês (a recebida mais a sobra do mês anterior) menos as alocações no serviço e o que o mês seguinte já usou da sobra dele ("JES: restam 32 de 46") (RN-114). | Em uso |
| Sobra da cota | O que restou da cota própria do mês anterior (que gasta primeiro a sobra que recebeu) e entra na cota do mês: só da cota que acumula, só do mês imediatamente anterior (não encadeia) e nunca negativa. A tela Cotas mostra "40 do mês + 6 de novembro" (RN-143). | Em uso |
| Voluntariado | Em que faixas de horário de cada dia o militar aceita tirar JES e diárias, por mês. É do militar e vale em todas as seções que o escalam (RN-105, RN-124). | Em uso |
| Bloco do dia | Faixa de horário pronta para marcar, vinda dos turnos dos serviços que pedem voluntariado (RN-107). | Em uso |
| Outro horário | Botão do dia para marcar faixas fora dos blocos. | Em uso |
| Coleta | O período que o gestor abria e fechava para o militar marcar o voluntariado de um mês. Não existe mais: o voluntariado se edita de hoje até o fim do mês seguinte (RN-122). | Saiu (6.186) |
| Janela de edição | Os dias em que o voluntariado se muda: de hoje até o último dia do mês seguinte. Dia que passou não muda. O serviço em que o militar está escalado ocupa o horário a partir da prévia da escala (RN-146). | Em uso (6.186) |
| Fase voluntária e compulsória | Os extras vão primeiro a quem marcou voluntariado, depois de forma compulsória, até cumprir as cotas (RN-40, RN-41). Está no motor, sem uso: os extras são lançados à mão. | Postergado |
| Situação boa ou ruim | A qualidade de um serviço pela combinação com os outros do militar, para equilibrar a compulsória (RN-42, RN-43). | Fase 10 |

## Estados da escala

| Termo | Definição | Situação |
|---|---|---|
| Rascunho | A escala em começo, que só quem monta vê. Não tem trava do passado. O serviço lançado em rascunho noutra unidade aparece na Grade com a marca "em rascunho". No calendário do voluntariado, o serviço em rascunho aparece com um fio tracejado de 2 px, na cor do serviço e com um contorno de apoio que o faz aparecer no bloco claro e no escuro, só para consulta (6.276, 6.294). | Em uso |
| Prévia | A escala mostrada à unidade e às de baixo; ainda pode mudar. | Em uso |
| Publicada | A versão final esperada, vista por toda a corporação. Só o gestor publica. | Em uso |
| Escala em retificação | Etiqueta da escala publicada que mudou e ainda não foi republicada; ela continua visível. | Em uso |
| Retificada | A escala republicada depois de uma correção. | Em uso |
| Remessada | A escala cumprida e enviada aos superiores; só o administrador a altera. | Em uso (6.273) |
| Passado | O turno que já começou. Fora do rascunho, só o gestor o altera, com justificativa (RN-85). | Em uso |
| Registro de alteração | O valor antigo, o novo, quem, quando e por quê, de cada exceção: o passado e a correção do voluntariado (RN-120). | Em uso |

## Escala dos oficiais

| Termo | Definição | Situação |
|---|---|---|
| Rodada de cotas | O jeito de distribuir da escala dos oficiais: os serviços extras da escala à mão, cada um com a sua cota, e o resto em Saldo pela cota de saldo (RN-125, RN-127). | Em uso |
| Elegível e participante | Elegível é o oficial (QOC ou QOA) da unidade ou de baixo, ou o oficial de outra unidade que o gestor trouxe (oficial externo); participante é quem o gestor escolhe para o mês (RN-126). | Em uso |
| Oficial externo | Oficial lotado em outra unidade que o gestor traz para a escala dos oficiais, com início e, se quiser, fim. Aparece só nessa escala, e a lotação dele não muda. Não é o militar externo das praças e das operações (RN-32): são dois vínculos (RN-126). | Em uso |
| Cota de saldo (oficiais) | Quantos turnos de Saldo cada oficial deve tirar no mês: o devido arredondado para baixo, com a sobra do mais moderno para o mais antigo. | Em uso |
| Presença e devido | Presença: a parte do mês em que o oficial participa sem afastamento. Devido: os lugares do mês na proporção da presença, com casas decimais. | Em uso |
| Abrir o mês, publicar, republicar, remessar | Os momentos do mês dos oficiais, que seguem o estado da escala: publicar calcula o saldo, republicar recalcula e a remessa o fecha (RN-128). | Em uso |
| Cobertura | Troca de nome num turno depois de publicada a escala dos oficiais: quem cobre ganha, quem sai não deve. | Em uso |
| Saldo do oficial | O que ele tirou menos o que devia, acumulado entre os meses; pode ser negativo (RN-129). Não é o serviço Saldo. | Em uso |
| Dia vermelho | Dia ruim, que ninguém quer tirar, marcado pelo escalante; conta só no serviço ordinário (RN-117). | Em uso |
| Memorial de cálculo | O registro de cada recálculo das cotas: motivo, quem e a conta (RN-131). | Em uso |

## Configurações e herança

| Termo | Definição | Situação |
|---|---|---|
| Parâmetro | Valor que muda com o tempo (carga mensal, saldos do ADM, ciclo do Pronto, permutas…), com vigência, válido na unidade e nas de baixo; a mais próxima vence (RN-28). Fica em Regras do processo. | Em uso |
| Vigência | O mês a partir do qual um valor vale. Mês passado é recusado. | Em uso |
| Herança de configurações | A configuração desce pela árvore, do CBMPE até a seção, por referência (nada é copiado). Desce e o gestor edita: serviços e turnos, guarnições, funções, equipes, regras do processo, ajuda e endereço. Desce e o auxiliar edita: escalas e feriados. Não desce: cotas, voluntariado e cronograma de instruções. O nome é único na linha da árvore (RN-111): o item próprio não repete o nome de um herdado, e só os itens antigos, de antes da regra, ainda o encobrem. | Em uso |
| Assunto da configuração | Cada tema que a herança e a trava tratam (Serviços e turnos, Guarnições, Equipes, Regras do processo, Escalas, Feriados, Cotas…), com a competência que o rege. Catálogo separado do assunto da competência. | Em uso |
| Trava | Marca que a unidade de cima põe num assunto da configuração ou num item, valendo para as de baixo, nunca para ela mesma. Marcam o administrador, o gestor da unidade ou de cima e o gestor de uma unidade com a competência do assunto sobre ela. Nunca trava escalar. | Em uso |
| Adaptação | Cópia própria que a unidade de baixo faz de um serviço, guarnição ou escala herdada, com vigência. Deixa de acompanhar o de cima até a unidade desfazer. Como o nome é único na linha da árvore (RN-111), a cópia leva nome próprio: o da origem mais a lotação da unidade, se o usuário não escolher outro. | Em uso |
| Mudança de cima | Mudança no item de origem que tem adaptação embaixo: vira um aviso a cada adaptação. O gestor da dona pode **forçar**, e a adaptação fica guardada a partir do mês seguinte. | Em uso |
| Texto de ajuda | O "?" ao lado do título de cada tela de escalas, numa janela flutuante. Os textos ficam nas Configurações, vêm da corporação e o gestor adapta para a sua unidade e as de baixo. | Em uso |
| Feriado | Data da unidade (ou de uma de cima) que tira o dia do expediente. | Em uso; pontos facultativos, Em aberto (G5) |
| Dia útil | Dia que não é sábado, domingo nem feriado. | Em uso |
| Normativos | A Portaria do Comando Geral nº 314/2025 e o Decreto nº 46.331/2018. As regras tiradas deles (RN-52 a RN-80) aguardam validação (P-15). | Em uso |
| Regra (RN) e requisito (RS) | A regra de negócio vale mesmo sem sistema; o requisito é o que o sistema oferece para cumpri-la. IDs nunca reaproveitados. | Em uso |
| Barreiras | Suporte: o sistema ajuda o escalante a não errar. Automação: o sistema faz sozinho. Base: o cadastro que sustenta as duas. A automação nunca impede o escalante de fechar a escala. | Em uso |

## Tela inicial e comunicação

| Termo | Definição | Situação |
|---|---|---|
| Aviso | Lembrete rápido no alto da tela inicial: título, texto, unidade, autor, "fixado" e "vale até" opcional. Veem os lotados na unidade e nas de baixo; publica quem tem nível de acesso na unidade ou acima. | Em uso |
| Publicação | Texto maior, com um anexo (arquivo ou link), capa opcional e endereço próprio; marca "Nova" até a pessoa abrir. Publicam o gestor e o auxiliar, pela hierarquia e pela competência. | Em uso |
| Missão | Pendência da pessoa. A automática o sistema junta e some quando resolvida. A cadastrada é do gestor ou do auxiliar, com destino, prazo opcional e o modo "cada um cumpre a sua" ou "uma vez basta". | Em uso |
| Link útil | Atalho para outro sistema que cada pessoa cadastra na tela inicial. Não há lista pronta. | Em uso |
| Enquete | Votação que o administrador cadastra numa unidade, com abertura, encerramento e duas categorias. Votam os militares do QBMG lotados nela e nas de baixo, uma vez só, um nome por categoria, nunca em si mesmo, e o voto não muda; o cartão da tela inicial chama quem ainda não votou, sem bloquear nada. Os oficiais (QOC e QOA) da árvore acompanham a apuração, quem falta e os votos. Só no sistema real. | Em uso (6.122) |
| Destaque do 2º GB | Quem a enquete escolhe: o destaque operacional, entre os da jornada Pronto, e o destaque administrativo, entre os da jornada ADM. | Em uso (6.122) |

## Instrução

| Termo | Definição | Situação |
|---|---|---|
| Instrução | Um tema com vigência (em geral uma semana), material e quem ministra (texto livre). Cadastrada no cronograma pela SICT. | Em desenvolvimento (só os liberados, com dados de teste) |
| Material da instrução | O material do acervo (um link) que a instrução aponta, e os arquivos e links antigos, que o militar lê e marca como lido. Quem não tem conta, a SICT registra por ele. | Em desenvolvimento (só os liberados, com dados de teste) |
| Aplicação | O registro do adjunto de dia: o horário e quem ministrou. A participação é de quem estava de serviço no horário; quem manteve o serviço num afastamento entra, com o tipo entre parênteses (6.175.1). | Em desenvolvimento (só os liberados, com dados de teste) |
| Quiz da instrução | Competição ao vivo no fim da instrução: o instrutor libera as perguntas, cada militar responde pelo próprio sistema e a tela projetada mostra o placar. Equipes pela guarnição do dia. | Em desenvolvimento (só os liberados, com dados de teste) |
| Baralho e cartão | O baralho é um conjunto de perguntas (cartões) de uma pasta do acervo; a SICT carrega por planilha. Pegar o baralho de uma unidade de baixo faz uma cópia que guarda a origem. | Em desenvolvimento (só os liberados, com dados de teste) |
| Acervo | O conjunto de pastas, materiais e baralhos das Instruções, em árvore que desce na hierarquia: cada unidade vê o que é dela e das de cima (RN-169). | Em desenvolvimento (só os liberados, com dados de teste) |
| Pasta do acervo | Uma pasta do acervo, com subpastas, materiais (só link, com tags) e baralhos do quiz; a dona é a unidade que a criou, e só se apaga vazia. | Em desenvolvimento (só os liberados, com dados de teste) |
| Adaptar o nome | Dar outro nome, para a sua unidade e as de baixo, a uma pasta do acervo que é de cima ou que a unidade espalhou; a dona não muda e o nome original aparece (RN-170). | Em desenvolvimento (só os liberados, com dados de teste) |
| Travar a adaptação | A unidade de cima faz a adaptação de nome das unidades abaixo dela deixar de valer em uma pasta e nas de dentro; as adaptações ficam guardadas e voltam ao destravar (RN-170). | Em desenvolvimento (só os liberados, com dados de teste) |
| Espalhar | A unidade de cima faz o que é de uma unidade de baixo (pasta ou material) aparecer para as unidades dela; não copia e não muda a dona (RN-170). | Em desenvolvimento (só os liberados, com dados de teste) |

## Ocorrências

| Termo | Definição | Situação |
|---|---|---|
| Ocorrência | Um chamado atendido (ou não) pelo grupamento: o acionamento, o andamento, o encerramento e as guarnições empenhadas (RN-152 a RN-157). | Em uso (6.210) |
| Despachante | Quem registra o acionamento e empenha as guarnições: pela escala, habilitado pelo gestor ou por ter assumido o despacho (RN-154). | Em uso (6.210) |
| Empenho | A guarnição posta numa ocorrência, com quem estava nela e os horários até o "chegou no zero" (RN-158). | Em uso (6.210) |
| Baixa | A guarnição fora de condição de sair (viatura quebrada, por exemplo), com o motivo, até a volta. Não muda a escala. | Em uso (6.210) |
| Dia de serviço | Das 08h às 08h do dia seguinte: o dia a que a ocorrência pertence (RN-152) e o prazo do registro da instrução (RN-148). | Em uso |

## Laboratório

| Termo | Definição | Situação |
|---|---|---|
| Laboratório | Módulo onde as pessoas testam ferramentas em ideia ou em construção, com dados falsos, e deixam um retorno. É um módulo sempre em desenvolvimento (6.244): aparece para os administradores e as matrículas liberadas, e não pode ser publicado. Os Retornos são o item do menu dele, só para os administradores (a carta solta saiu, 6.244.3). | Em uso |
| Módulo em desenvolvimento | Módulo que o administrador marca em Configurações › Módulos. Aparece na tela inicial só dos administradores e das matrículas liberadas ("Quem testa", módulo a módulo); os demais não o veem nem fazem pedido a ele. Lá dentro a pessoa usa só os dados de teste (o espelho): escolhe um perfil de teste, o sistema lembra a última escolha, uma faixa no alto diz "Em desenvolvimento: dados de teste" e deixa trocar de perfil ou voltar ao sistema. O que já foi gravado de verdade fica guardado, sem aparecer, e volta quando o módulo é publicado. Hoje: Instruções (com o Quiz), Ocorrências e o Laboratório. | Em uso |
| Espelho | Área à parte do banco, com as mesmas tabelas do real e só registros de teste. Toda migração vale para os dois. | Em uso |
| Perfil de teste | Usuário de teste do espelho, um por nível de acesso, que a pessoa escolhe ao entrar no Laboratório com a própria conta. | Em uso |
| Ferramenta em teste | O que o Laboratório oferece para testar: nome, o que testar, situação, início e fim. | Em uso |
| Retorno | A opinião deixada sobre uma ferramenta em teste. Fica no banco real, com o nome real, e não se altera. | Em uso |
| Militar de teste | Militar com a marca `de_teste`. Dados de teste que vão a um banco remoto usam a faixa de matrícula `100xxx-x`. | Em uso |
| ESE | O sistema antigo de escalas do CBMPE, onde a escala ordinária ainda é lançada à mão. O sistema novo guarda as listas dele (OME, Ponto-base, Grupo, Lançamento, Categoria, Turno e Função) num catálogo do administrador (RN-172). | Em uso (6.264.1) |
| Equivalência do ESE | A opção do catálogo do ESE que um cadastro marca como a sua: "OME (ESE)" e "Ponto-base (ESE)" na unidade, "Categoria (ESE)" no serviço, "Turno (ESE)" no turno e, na guarnição, o bloco "No ESE" de cada unidade (o lançamento e a função de cada função e de cada combinação). Vazio quer dizer "não vai ao ESE", e não é erro (RN-172). | Em uso (6.264.1) |
| Exportação para o ESE | O texto (um script) que a Escala do mês gera, a partir da prévia, para colar no Console do ESE e lançar a escala na tela de Inclusão. É completa ou só a diferença contra a última exportação; o script nunca exclui (RN-173). | Em uso (6.264.2) |
| Bloco "No ESE" | As marcas do ESE de uma guarnição numa unidade: o lançamento, a função do ESE de cada função e a de cada combinação (função principal mais acumuladas). Cada unidade tem o bloco normal e o acumulado; o que não marca vem da unidade de cima mais próxima que marcou (RN-172). | Em uso (6.268.1) |
| Exportação acumulada | O segundo bloco "No ESE" de uma unidade, usado nos turnos em que uma guarnição só tem militares que acumulam outra guarnição inteira: a outra guarnição vai ao ESE com o lançamento e as funções deste bloco. A exportação usa este bloco para a guarnição que absorve a outra, e a absorvida não vai (RN-173). | Entregas 6.268.1 e 6.268.2 |
| Tirar à mão no ESE | As linhas que a diferença manda tirar do ESE porque saíram da escala: o script só as lista, e o escalante as remove no ESE (RN-173). | Em uso (6.264.2) |
| Quem tira | A marca do cadastro do serviço que diz quem pode ser escalado nele, pela jornada do militar no dia: o Pronto, o Adm ou as duas. As recusas e as marcas da Grade leem a marca, e não o nome do serviço (RN-174). | Em uso (6.265) |
