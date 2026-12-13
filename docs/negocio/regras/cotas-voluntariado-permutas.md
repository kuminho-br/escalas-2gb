# Regras — cotas, voluntariado e permutas

Cotas de PJES e diárias, voluntariado por faixa de horário, distribuição dos extras, situações boas e ruins, permutas (RN-33 a RN-43, RN-45 a RN-48, RN-82, RN-86 a RN-90, RN-105 a RN-107, RN-114, RN-122 a RN-126, RN-141, RN-143).

Quem cuida: DOCUMENTAÇÃO. Conferido contra o sistema novo em 21/11/2026; voluntariado revisto na segunda conferência, em 25/11/2026 (fase 7). O dia vermelho (RN-117) foi para [escala-dos-oficiais.md](escala-dos-oficiais.md). Índice e colunas: [LEIAME](LEIAME.md).

## Cotas de PJES e diárias

A SB recebe cotas de PJES e diárias e é obrigada a executá-las. Cota é o limite mensal de quantas vezes se pode escalar militares num serviço.

| ID | Regra | Situação | No sistema novo | Barreira |
|---|---|---|---|---|
| RN-33 | A SB recebe cotas de PJES e diárias, serviços extras além da carga normal, e é obrigada a executá-las. A cota diz quanto serviço extra há num mês, numa SB; não caracteriza o serviço. | Confirmada | Funciona (tela Cotas) | Ambas |
| RN-34 | ~~Cotas externas são serviços que os militares precisam tirar, mas que não entram na cota original da SB.~~ Sem efeito desde 27/11/2026: a cota perdeu a origem (RN-35). | Sem efeito | — | — |
| RN-35 | Cada cota tem mês, SB, serviço (PJES ou diária), quantidade e prioridade; há uma só por serviço e mês. A cota aponta direto para o serviço; cota de serviço desativado é recusada. Desde 27/11/2026 a cota não tem origem (interna ou externa): na migração, a interna e a externa do mesmo serviço e mês viraram uma, com a soma e a menor prioridade. A cota pode ter dias (RN-125). A cota tem a opção "Acumula para o mês seguinte": só a cota com a opção ligada passa a sobra adiante (RN-143); ela nasce ligada, e as cotas de meses anteriores a dezembro de 2026 foram desligadas na migração. | Confirmada | Funciona (6.72 e 6.178) | Base |
| RN-82 | Cada vaga preenchida (1 militar em 1 turno do serviço) consome 1 cota. | Confirmada | Funciona (na conta das cotas restantes) | Base |
| RN-114 | Cota restante = cota disponível do mês − alocações do mês naquele serviço (uma cota só por serviço); a disponível é a recebida no mês mais a sobra do mês anterior (RN-143). Aparece como "JES: restam 32 de 46" na Escala do mês (cotas dos serviços da escala) e no Efetivo por dia (cotas da seção); na tela Cotas, a separação aparece embaixo ("40 do mês + 6 de novembro"). | Confirmada | Funciona (6.178) | Suporte |
| RN-36 | O militar só tira uma diária por dia, contando pela data de início do turno. | Confirmada | Funciona | Ambas |
| RN-37 | Duas diárias em dias diferentes podem ser emendadas (ex.: 16h–00h do dia D + 00h–08h do dia D+1): é a dobradinha, e vale para Pronto e Adm. | Confirmada | Funciona (não é barrada) | Ambas |
| RN-89 | ~~Cumprir as cotas internas vale mais que as externas.~~ Sem efeito desde 27/11/2026: não há mais origem. Entre as cotas de serviços diferentes vale a prioridade de cada uma. | Sem efeito | — | — |
| RN-125 | A cota pode ter dias, uma lista opcional: o dia obrigatório (meta mínima de 1) ou o dia com meta (mínimo N, e um máximo opcional que fica só no banco e na regra, sem tela). O resto do total do mês vale nos outros dias. A soma das metas não passa do total, o dia é do mês da cota e o máximo não é menor que a meta. Dia com menos escalados que a meta aparece como aviso na Escala do mês ("JES: 1 de 3 neste dia.") e não impede fechar a escala. | Confirmada | Funciona (6.72): tela Cotas › Dias da cota | Suporte |
| RN-126 | A cota esgotada bloqueia escalar mais um militar naquele serviço, à mão e em qualquer caminho que passe por escalar (não impede fechar a escala; remover nunca é bloqueado). Recusam: o total disponível do mês (a recebida mais a sobra, RN-143) acabou; o dia atingiu o máximo; o que resta está reservado para a meta de outros dias. O escalante não cria cota do nada: o caminho é aumentar a cota na tela Cotas. Serviço PJES ou diária sem cota e sem sobra no mês vale cota zero: recusa com "Não há cota de {serviço} em {mês}. Cadastre na tela Cotas." (também na escala dos oficiais, ao gravar JES novo; trocar o nome de um lugar já tomado não muda o total). Cota reduzida abaixo do que já foi escalado não desfaz nada. Só PJES e diária dependem da cota (Pronto, Saldo e Expediente não); "Adicionar serviço" na Grade só mostra o PJES ou a diária que tem cota ou sobra no mês (RN-143) e que aceita o dia. | Confirmada | Funciona (6.72, 6.72.1 e 6.178) | Suporte |
| RN-143 | A sobra da cota: a cota disponível num mês é a cota recebida no mês mais o que faltou escalar no mês anterior. **Não encadeia:** entra só a sobra do mês imediatamente anterior, sem o que esse mês trouxe de antes (sobra = recebida no mês anterior − alocações do mês anterior, com piso zero). **Sem limite de calendário:** dezembro passa para janeiro. **Só a cota com a opção "Acumula para o mês seguinte" passa a sobra** (RN-35): a opção nasce ligada, e as cotas de meses anteriores a dezembro de 2026 foram desligadas na migração, porque esses meses não foram escalados no sistema. **Nunca fica negativa:** a cota estourada não desconta do mês seguinte. **Vale sem cota no mês:** dezembro deixou 6 de JES e janeiro não tem cota de JES, então janeiro aceita escalar até 6, e a tela Cotas mostra a linha "0 do mês + 6 de dezembro", sem editar nem remover. "Recebida" é a quantidade cadastrada, e não a disponível. O serviço casa pelo serviço em vigor de cada mês; a linha só da sobra tem a prioridade da cota do mês anterior, e serviço desativado não ganha linha. As metas dos dias (RN-125) continuam medidas pela quantidade recebida: a sobra vale nos dias sem meta. A sobra é calculada na hora: muda se o mês anterior ganha ou perde alocações. A tela Cotas mostra a separação; a Escala do mês e o Efetivo por dia, só o total; a trava (RN-126) usa o total. "Copiar do mês anterior" copia a opção (menos o "desligado" que a migração deu às cotas de antes de dezembro de 2026: a cópia delas nasce ligada); a importação de cotas não tem coluna nova, e a cota importada nasce com a opção ligada. O "JES restam" da escala dos oficiais soma a sobra; o Painel do mês continua com a cota recebida. | Confirmada | Funciona (6.178) | Suporte |

## Voluntariado

O voluntariado diz em que horários o militar aceita tirar PJES e diárias. É marcado por faixa de horário. Desde a fase 7, o próprio militar marca na área pessoal (Meu voluntariado), enquanto a coleta do mês está aberta; o escalante lança por quem não marcou.

| ID | Regra | Situação | No sistema novo | Barreira |
|---|---|---|---|---|
| RN-39 | O voluntariado é mensal: a cada mês, o militar diz quando pretende tirar JES e diárias. Ele marca na área pessoal, não no módulo de escalas, e o dado é o mesmo que o escalante lança. Lançar substitui o mês inteiro daquele militar. Quem tem nível de acesso e marca o próprio voluntariado pela área pessoal conta como militar. | Confirmada | Funciona (7.1 e 7.2): Meu voluntariado, no módulo Visualização de escalas | Base |
| RN-122 | A coleta do voluntariado é por unidade e mês: o gestor (ou o coordenador, ou o administrador) da unidade a abre e fecha em Configurações da escala › Voluntariado; o escalante não. O militar marca o mês quando a coleta daquele mês está aberta na unidade em que ele está lotado no mês. Sem data limite: fecha quando o gestor desliga. Coleta fechada: o militar vê o que marcou e não altera ("A coleta de dezembro está fechada. Fale com o escalante da sua seção."). Mês passado nunca aceita. Com a coleta aberta, a tela inicial avisa no atalho do módulo. | Confirmada | Funciona (7.1 e 7.2) | Base |
| RN-123 | O escalante pode corrigir o que o militar marcou, mas é exceção: a correção fica no registro (RN-120), com as faixas de antes e as de depois, quem e quando, sem justificativa. Lançar por quem não marcou não gera registro. | Confirmada | Funciona (7.1 e 7.2) | Suporte |
| RN-124 | O voluntariado é do militar, não da seção: o que ele marca vale para todas as seções que o escalam (a dele e as que o trazem como externo, RN-32). Os blocos da tela pessoal vêm das configurações da seção de lotação dele. O externo também é conferido na escolha (6.174). | Confirmada | Funciona (7.1 e 7.2) | Base |
| RN-105 | O voluntariado é marcado por faixas de horário de cada dia (00h a 24h), não por turno. Um turno vale para o militar se toda a duração estiver coberta; o turno que passa da meia-noite usa o dia seguinte (o Pronto B do dia 5 pede 20h–24h do dia 5 e 00h–08h do dia 6). | Confirmada | Funciona | Base |
| RN-106 | Flexibilidade do voluntariado: parâmetro em horas cheias (0 a 3, padrão 0), em qualquer nível. Com N horas, também fica apto quem deixa até N horas sem cobrir no começo ou no fim do turno; buraco no meio continua barrando. Vale para a lista "Escolher militar" e para a pré-escala (hoje sem efeito nela: a única pré-escala é a do Pronto, que começa sem a opção de voluntariado, RN-141). Não afrouxa choque, descanso nem as outras regras. | Confirmada | Funciona | Ambas |
| RN-107 | Os blocos do dia, na tela do voluntariado, vêm dos horários dos turnos dos serviços ativos que consideram o voluntariado (RN-141), nas escalas marcadas para montar os blocos. Por padrão, todas entram. Fora dos blocos, o botão "Outro horário" de cada dia (ícone de relógio) marca faixas próprias ("das 08:00 às 12:00"), que aparecem também para o escalante, que pode usar o mesmo botão. | Confirmada | Funciona (o "Outro horário" desde a 7.2) | Base |
| RN-141 | Cada serviço diz, no cadastro, se considera o voluntariado (sim/não). A opção decide se a escolha do militar confere o voluntariado (RN-48) e se os horários do serviço entram nos blocos do dia das escalas marcadas (RN-107). Quem cadastra decide; o serviço novo nasce sem a opção. Na mudança (6.174), os serviços de PJES e de diária começaram com a opção, que era a regra fixa de antes. | Confirmada | Funciona (6.174) | Ambas |
| RN-47 | O militar escolhe o dia e o turno no formulário mensal. | Substituída por RN-105 | — | Base |
| RN-46 | O cadastro do militar tem o atributo "voluntário PJES" (sim/não), que só a SP edita (RN-135). Só é escalado em serviço do tipo PJES (JES, CPRH, Defensoria…) quem o tem, inclusive à mão: o sistema bloqueia. O militar sem o atributo marca o voluntariado mesmo assim; quem barra é a escala. Diária não exige o atributo (RN-04). | Confirmada | Funciona | Ambas |
| RN-48 | O escalante pode escalar à mão quem não marcou voluntariado naquele horário, porque combina direto com o militar: a lista mostra esses militares com a chave de voluntariado desmarcada, nos serviços que consideram o voluntariado (RN-141). Só o voluntariado é contornável; as outras regras e o atributo "voluntário PJES" continuam valendo. A pré-escala nunca escala quem está fora do voluntariado. | Confirmada | Funciona | Suporte |

## Distribuição dos extras

A escala é montada em três etapas: serviços do Pronto, depois JES do Pronto, depois JES do Adm. Os extras são alocados primeiro entre os voluntários e depois de forma compulsória, até cumprir as cotas. O motor já tem essa distribuição (`distribuirCotas`); falta ligá-la às vagas (fase 8).

| ID | Regra | Situação | No sistema novo | Barreira |
|---|---|---|---|---|
| RN-38 | A montagem segue a ordem: serviços do Pronto, depois JES do Pronto, depois JES do Adm. | Confirmada | Em parte: a pré-escala põe o Pronto nos turnos (6.40); o JES do Pronto, fase 8; o JES do Adm é lançado à mão (a automação dele saiu do plano em 24/11/2026) | Automação |
| RN-40 | Os extras são alocados em duas fases: primeiro a voluntária, respeitando o voluntariado; depois a compulsória, para completar as cotas. | Confirmada | No motor; fase 8 | Automação |
| RN-41 | O voluntário que não marcou voluntariado no mês ainda pode ser escalado de forma compulsória; nesse caso a escala abate a carga padrão dele (RN-16). | Confirmada | No motor; fase 8 (se a compulsória entra já está a decidir) | Automação |
| RN-42 | Na fase compulsória, o sistema equilibra entre os militares as situações boas e ruins que cada um tira. | Confirmada | No motor, só como desempate; o equilíbrio completo, fase 10 | Ambas |
| RN-90 | Funções mais difíceis ou específicas dão preferência a quem as cumpre na distribuição dos extras. Falta definir quais e que preferência (P-18). | A esclarecer | — | Automação |

## Situações boas e ruins

Um serviço é bom ou ruim conforme se encaixa na escala individual do militar, não só pelo serviço em si.

| ID | Regra | Situação | No sistema novo | Barreira |
|---|---|---|---|---|
| RN-43 | A qualidade de um serviço é avaliada pela combinação com os demais serviços do militar. Ideia de peso (sem catálogo completo, P-11): −1 para uma vantagem recebida, +1 para uma desvantagem; ser motorista é desvantagem grande (ex.: −3). Quanto mais negativo o saldo, mais preferência na próxima alocação. | Confirmada | Fase 10 | Ambas |
| RN-45 | Existem situações boas e ruins também para o Adm; ainda não levantadas (P-12). | A esclarecer | — | Ambas |

Catálogo de situações (inicial):

| ID | Situação | Composição | Classificação | Jornada |
|---|---|---|---|---|
| S-01 | Dobradinha | Diária 16h–00h (D) + diária 00h–08h (D+1) | Boa | Pronto e Adm |
| S-02 | Saída do Pronto com diária | Pronto 08h (D) → 08h (D+1) + diária 08h–16h (D+1) | Boa | Pronto |

## Permutas

Depois de ver a escala, o militar pode pedir para trocar de serviço com outro. A aprovação é do gestor da unidade, no sistema.

| ID | Regra | Situação | No sistema novo | Barreira |
|---|---|---|---|---|
| RN-86 | A permuta é sempre entre um par: os dois militares e os dois serviços ficam registrados juntos, e as duas pontas mudam na mesma operação. O serviço vai para quem efetivamente o tira, com a vaga (guarnição e função); o dono original fica guardado. O "Trocar" da Grade não é permuta: é só uma alocação (decisão de 28/11). | Confirmada | Fase 9: a tabela `permuta` existe e não é usada; o "Trocar" da Grade recusa quem tem acúmulo ("Tire os acúmulos antes de trocar") | Base |
| RN-87 | Não há permuta entre serviços de meses diferentes. Por padrão, a permuta é do mesmo serviço e da mesma duração; dois parâmetros em Regras do processo (herdados e com vigência) permitem serviços diferentes de mesma carga horária e funções diferentes da guarnição (decisão de 28/11). | Confirmada | Fase 9 | Base |
| RN-88 | Quem autoriza a permuta é o gestor da unidade, no sistema (decisão de 28/11; antes, o Chefe aprovava fora dele). Antes de autorizada, a Grade não muda. A permuta só vale se a escala resultante respeitar as regras de alocação (choque, voluntário PJES, uma diária por dia, afastamento), e a recusa diz qual regra barrou; não depende de o dia já ter passado. Função diferente, com o parâmetro ligado, deixa pedir e avisa o gestor; se o militar não puder ocupar a vaga (CNH ou quadro de motoristas), entra no turno sem função. A permuta pedida pelo militar precisa sempre do aceite do outro militar antes de ir ao gestor, com uma confirmação antes (decisão de 08/12); registrada pelo escalante ou pelo gestor na Grade, não precisa. Pelo mural, o militar oferece um serviço, quem pode trocar responde com um serviço seu, e quem ofereceu escolhe uma resposta: a escolha vale como o aceite das duas partes, e o pedido vai direto ao gestor. Se o gestor recusar, a oferta continua fechada, e o militar pode publicar outra. As listas da permuta do militar mostram só o que passa na conferência completa. Os serviços da escala dos oficiais (rodada de cotas) não entram em permuta. Só o gestor desfaz. | Confirmada | 6.85, 6.86 e 6.140.1 | Ambas |
