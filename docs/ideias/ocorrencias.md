# Registro de ocorrências do 2º GB

14/12/2026 · modelada · CONCEPÇÃO · origem: usuário, 14/12/2026

**Construção:** a 6.210.1 (o banco, a API do ciclo, o acesso, o painel das guarnições e os cadastros) segue este documento; as regras estão em [regras/ocorrencias.md](../negocio/regras/ocorrencias.md). As telas do serviço são a 6.210.2, e o endereço e o mapa, a 6.210.3.

## A ideia

O 2º GB tem hoje um sistema de registro de ocorrências feito no AppSheet, sobre uma planilha Google. Ele é usado pelos despachantes no serviço: registra o acionamento, empenha as viaturas, acompanha o andamento, finaliza e preenche sozinho o Espelho do Mapa de Ocorrências da DInter/1. O usuário quer trazê-lo para este sistema, como um módulo novo, mais robusto.

Duas mudanças de fundo, pedidas pelo usuário:

- **O despachante é reconhecido pela escala.** Acaba a "Passagem de serviço", em que o despachante escolhia o próprio nome numa lista.
- **Os militares das viaturas também editam a ocorrência.**

E uma consequência que o sistema de escalas traz de graça: **a tela "Guarnições" do AppSheet acaba.** Lá, o despachante ativa a viatura e digita o chefe e o motorista a cada serviço. Aqui, a escala já sabe quem está em cada guarnição a cada hora (o Efetivo do dia). O empenho aponta para a guarnição do dia, e quem a guarnecia sai da escala.

### O que o usuário trouxe

O usuário tem três materiais do sistema atual, fora do repositório (têm nomes de militares reais e por isso não entram aqui): o documento de migração de 09/12/2026, o Manual do Despachante (versão 1.2, novembro de 2026) e capturas das telas do AppSheet. As regras que importam estão resumidas abaixo. Para ver as telas atuais, a DESIGN pede os materiais ao usuário.

**As telas do AppSheet**, para referência:

- **Cartões de ocorrências:** um cartão por ocorrência, agrupados por SB e por estado, com a natureza, o tipo, a cidade, a hora e o relato; botões "Editar" e "WhatsApp". Ao lado, o detalhe da ocorrência, em seções: dados básicos, viaturas empregadas, acionamento, andamento e encerramento; botões "Editar", "Traçar rota", "WhatsApp" e "Reabrir ocorrência".
- **Mapa de ocorrências:** os pontos pelo estado (vermelho acionada, amarelo em andamento, verde finalizada), com vista de satélite. Criar uma ocorrência tocando no mapa.
- **Tabela de ocorrências:** uma linha por ocorrência, agrupada por estado.
- **Guarnições:** as viaturas por SB, verdes (ativadas) e vermelhas (desativadas), com o chefe. Some neste sistema (ver acima).
- **Histórico:** as ocorrências de serviços anteriores, por SB, com a miniatura do mapa.
- **Despachantes** e **Passagem de serviço:** somem neste sistema.
- **Espelho do Mapa:** a matriz da DInter/1 (natureza por SB por turno), com seletor de data.

### Regras do sistema atual que continuam

- **Dia de serviço:** das 08h às 08h do dia seguinte, no fuso de Recife. A ocorrência pertence ao dia de serviço do acionamento.
- **Turno do Mapa:** o 1º turno vai das 08h às 20h, e o 2º das 20h às 08h. A ocorrência conta no turno do acionamento, mesmo que termine no outro.
- **Estados:** acionada → em andamento → finalizada. Pode ir direto de acionada para finalizada (trote, chamada cancelada, atendimento rápido). O estado só muda pelos botões "Atualizar andamento", "Finalizar ocorrência" e "Reabrir ocorrência", e cada um abre o formulário do novo estado.
- **Finalização:** o motivo é obrigatório. A hora do encerramento vem com a hora atual e pode ser ajustada.
- **Anulada não é Cancelada:** cancelada é um chamado real (QTA antes da chegada) e conta no Mapa; anulada é um registro que nunca deveria ter existido, não conta em lugar nenhum e não gera mensagem. A anulada continua no Histórico.
- **Mensagem do WhatsApp:** montada pelo estado atual (acionamento, andamento ou finalização), com o horário de cada um. Campo em branco sai com o texto padrão ("NÃO", "NÃO SE APLICA", "A DEFINIR").
- **Traçar rota:** abre o aplicativo de mapas do celular com o trajeto até o endereço.
- **Cada viatura entra uma vez por ocorrência.** As da SB da ocorrência aparecem primeiro, mas todas ficam disponíveis.
- **A 7ª SB (Mergulho)** atua em qualquer lugar.

## Decisões do usuário (14/12/2026)

1. **O militar da viatura edita** o andamento e o encerramento das ocorrências em que a guarnição dele está empenhada, só enquanto está de serviço nela. O acionamento é do despachante.
2. **A SB da ocorrência** vem marcada com a SB em que o despachante está escalado, e ele pode trocar para registrar ocorrência de outra SB.
3. **Quem despacha** (os três caminhos se somam):
   - quem está escalado numa função com a marca "despacha ocorrências" (hoje, "Despachante 1" e "Despachante 2" do Apoio Operacional Aquartelado);
   - quem está na **lista de habilitados**, mantida pelo gestor, a qualquer hora;
   - **qualquer militar de serviço** que aperte "Assumir o despacho". Despacha junto com o escalado, sem tirá-lo, até o fim do dia de serviço (08h).
   Cada registro guarda quem o fez.
4. **Quem vê as ocorrências:** quem tem nível de acesso na SB da ocorrência ou numa unidade acima, ou uma competência cujo alcance cubra a SB. Mais, para trabalhar: quem está despachando vê as do 2º GB, e o militar da viatura vê as em que a guarnição dele está empenhada.
5. **Competência nova "Ocorrências"**, com a herança pela árvore das outras (a Divisão de Operações, por exemplo, ganha alcance sobre as 7 SBs).
6. **Depois de finalizada:** até o fim do dia de serviço (08h), quem está despachando e a viatura empenhada corrigem, reabrem e anulam. Depois, só quem tem nível de acesso ou a competência Ocorrências. Toda alteração fica na auditoria.
7. **O andamento é uma linha do tempo:** cada "Atualizar andamento" cria uma entrada, com a hora e quem registrou; as anteriores ficam. Uma entrada não se edita: o erro se corrige com uma entrada nova. A mensagem do WhatsApp e o cartão usam a mais recente.
8. **A viatura continua texto** no modelo de guarnição (`guarnicao_versao.viatura`, `tipo_viatura`). O que se empenha é a guarnição.
9. **Quem estava na guarnição fica guardado no empenho:** ao empenhar, o sistema registra quem estava escalado nela naquela hora, com a função. Uma mudança posterior na escala não altera a ocorrência. Até as 08h, quem despacha ajusta a lista, se estiver errada.
10. **Os horários da guarnição na ocorrência**, cada um num botão do despachante ou do chefe da guarnição, que grava a hora do toque (ajustável):
    acionada (o empenho) → saiu do quartel → chegou ao local → saiu do local → (chegou ao hospital → saiu do hospital) → chegou no zero.
    O trecho do hospital é opcional.
11. **Guarnição desviada:** a guarnição que voltava pode ser empenhada direto em outra ocorrência. A volta da primeira fica encerrada sem "chegou no zero", com a marca "desviada para…".
12. **Guarnição baixada:** quem despacha ou o chefe marca "Baixada", com o motivo e, se quiser, a previsão de volta. Vale até alguém marcar "Voltou ao serviço". A escala não muda.
13. **A classificação** segue a taxonomia institucional, em três níveis: **natureza › grupo › subgrupo**. É uma lista, com "Outro" no subgrupo (escolhidos a natureza e o grupo, o despachante escreve o que não achou). Quem cuida do cadastro vê os "Outro" e pode transformá-los em item da lista.
14. **No acionamento basta a natureza;** grupo e subgrupo são opcionais. Ao finalizar como Atendida, os três ficam obrigatórios (é a confirmação de hoje: a classificação muda depois que a guarnição chega).
15. **As cidades:** o administrador carrega os municípios (catálogo único); quem tem nível de acesso no GB, ou a competência Ocorrências, marca a SB que atende cada município e as SBs que atuam em qualquer lugar (a 7ª). A cidade só sugere a SB; quem decide é o despachante (decisão 2).
16. **Os motivos de finalização** (Atendida, Sem atuação, Cancelada, Trote, Destaque, Anulada) são um catálogo do administrador, e cada um diz como conta no Mapa: pela natureza (Atendida), na linha própria (Sem atuação, Cancelada, Trote, Destaque) ou não conta (Anulada). O Espelho é uma consulta sobre as finalizadas.
17. **Sem sinal: fila automática,** como no AppSheet. O aplicativo guarda o que foi feito e envia sozinho quando o sinal volta, inclusive os toques dos horários, com a hora do toque.
18. **Endereço e mapa na primeira etapa:** sugestão de endereço enquanto se digita, coordenadas coladas, marcar no mapa, o Mapa de Ocorrências e o "Traçar rota".
19. **Fornecedor: Google Maps.** Com limite diário de uso em cada serviço, para nunca gerar conta, e a conta do Google Cloud da unidade. (Resolve também o fornecedor do mapa da tela inicial, parte 7 da 6.102.)
20. **As ocorrências do AppSheet não são carregadas.** O sistema novo começa vazio; a planilha fica arquivada para consulta.
21. **A virada tem um período em paralelo:** os despachantes registram nos dois sistemas, o Espelho novo é comparado dia a dia com o do AppSheet, e a virada acontece numa troca de serviço, às 08h, depois de **7 dias de serviço seguidos sem diferença** (número proposto pela CONCEPÇÃO; o usuário não fixou outro). O AppSheet fica para consulta.
22. **Incêndio florestal:** os subgrupos de incêndio em vegetação têm a marca "pede área atingida". Ao finalizar como Atendida, o formulário pede a área (m² ou hectare). O relatório de incêndios florestais da DInter/1 sai pronto, por dia de serviço, com o tempo de atuação tirado dos horários da guarnição.

### Propostas da CONCEPÇÃO aceitas pelo usuário

- **O painel diário das guarnições** (pedido do usuário): como o Efetivo do dia, mas mudando ao longo do serviço. Cada guarnição aparece **Disponível** (tem gente escalada e nenhuma ocorrência aberta), **Empenhada** (mostra a ocorrência e a fase: "no local desde 14h20", "no hospital") ou **Indisponível** (sem ninguém escalado naquela hora, ou baixada, com o motivo). Só volta a Disponível com "chegou no zero".
- **Quem se empenha:** as guarnições com alguém escalado naquela hora; primeiro as da SB da ocorrência, depois as outras. Isso substitui o ativar e desativar guarnição.
- **O chefe da guarnição** é reconhecido pela escala: a função ganha a marca "chefe da guarnição", como a de despachante.
- **O telefone funcional** é um campo novo do modelo de guarnição; alimenta os atalhos de ligar e mandar mensagem. O ícone sai do tipo de viatura que o modelo já guarda.
- **A hora do acionamento da guarnição** é a hora do empenho, que pode ser diferente da hora do acionamento da ocorrência.
- **Os horários e os andamentos nunca conflitam** na fila: cada toque e cada andamento é um registro novo, com a hora do aparelho. Na edição de um mesmo campo, vale a mais recente, e a auditoria guarda as duas.
- **A mensagem do WhatsApp e o "Copiar"** continuam como hoje, agora com as guarnições empenhadas e os horários delas.
- **Na troca de serviço (08h),** as finalizadas saem da tela principal e vão para o Histórico. As abertas ficam.
- **O painel diário e o Espelho** têm o "quem vê" das ocorrências (decisão 4).
- **O mapa só carrega quando alguém abre a tela do mapa** ou pede para ver o local, para caber na cota gratuita.

### Escolhas da CONCEPÇÃO (a confirmar)

- **Prevenção e Atividade comunitária são naturezas** da taxonomia (hoje só existem no Espelho). **Destaque é motivo de finalização**, com linha própria, como já está na lista do AppSheet. A conferência do paralelo (decisão 21) confirma.
- **O Espelho tem seletor de data e "Exportar"** em planilha no layout do Mapa da DInter/1. O despachante continua transferindo os números para a planilha oficial.

## O modelo

Só entidades, colunas e relações. Nomes provisórios.

### Catálogos do administrador (únicos, não descem nem travam)

- **Natureza da ocorrência:** nome, ordem no Mapa.
- **Grupo:** natureza, nome.
- **Subgrupo:** grupo, nome, **pede área atingida** (sim ou não).
- **Motivo de finalização:** nome, **como conta no Mapa** (pela natureza, linha própria ou não conta), o nome da linha no Mapa (quando é linha própria), **exige a classificação completa** (sim na Atendida).
- **Município:** código do IBGE, nome. Carregado uma vez (os de Pernambuco).
- A carga da taxonomia é por planilha, no modelo fixo do sistema (natureza, grupo, subgrupo), com prévia e erro linha a linha, como as outras importações.

### Do GB

- **Área de atendimento:** município, a SB (unidade) que atende. Uma SB por município.
- **SB que atua em qualquer lugar:** uma marca na unidade, para o módulo de ocorrências (a 7ª SB).
- **Despachante habilitado:** unidade, militar, quem incluiu e quando, quem tirou e quando.

### No que já existe

- **Função:** duas marcas novas, **despacha ocorrências** e **chefe da guarnição**. O nome da função deixa de importar (como a marca "Não usa escala nem guarnição" da 6.106).
- **Modelo de guarnição** (`guarnicao_versao`): **telefone funcional**, novo.
- **Competência:** o assunto novo **ocorrencias** (hoje o `check` de 0061 aceita `peculio`, `escalas` e `instrucao`).

### O serviço do dia

- **Despacho assumido:** militar, dia de serviço, quando assumiu. Vale até as 08h (decisão 3).
- **Baixa da guarnição:** guarnição, desde, motivo, previsão de volta (opcional), quem marcou; e voltou em, por quem.

### A ocorrência

- **Ocorrência:**
  - acionamento: SB (unidade), município, natureza, grupo, subgrupo (os dois opcionais), "Outro" (texto, quando o subgrupo não está na lista), estado, acionada em, endereço, latitude, longitude, relato do solicitante, origem do chamado, protocolo externo (SINESP CAD), número de vítimas, estado das vítimas, oficial de operações acionado (sim ou não), quem registrou;
  - encerramento: encerrada em, motivo, resumo final, danos materiais, houve apoio de outras instituições (sim ou não) e quais, causa provável, situação do local depois, AVCB (sim, não ou não se aplica), área atingida e a unidade (m² ou hectare), quem finalizou;
  - derivados do acionamento: dia de serviço e turno do Mapa (1º ou 2º).
  - Regras: finalizada tem motivo e hora de encerramento; o encerramento não é antes do acionamento; com motivo que exige a classificação completa, natureza, grupo e subgrupo (ou "Outro") preenchidos; com subgrupo que pede área, a área preenchida.
- **Andamento** (a linha do tempo): ocorrência, quando (a hora do aparelho), quem registrou, situação constatada no local, ações realizadas, riscos persistentes, necessidade de reforço (sim ou não), apoio de outras instituições, previsão de evolução. Não se altera nem se apaga.
- **Empenho:** ocorrência, guarnição, empenhada em, por quem, e os horários: saiu do quartel, chegou ao local, saiu do local, chegou ao hospital, saiu do hospital, chegou no zero (todos opcionais, em ordem); desviada para (outro empenho, quando a volta foi interrompida). Uma guarnição uma vez por ocorrência.
- **Quem estava no empenho:** empenho, militar, função. Gravado no momento do empenho (decisão 9).
- **Auditoria:** o gatilho `registrar_auditoria` em todas as tabelas novas. A reabertura e a anulação ficam nela, com quem e quando.

### Consultas, sem tabela

- **Painel diário das guarnições:** a escala do dia (quem está em cada guarnição a cada hora), os empenhos abertos e as baixas.
- **Espelho do Mapa:** as finalizadas que contam, por dia de serviço, turno, SB e linha (a natureza ou a linha do motivo).
- **Relatório de incêndios florestais:** os finalizados com subgrupo que pede área, por dia de serviço, com o tempo de atuação (dos horários da guarnição) e a área.
- **Histórico** e **Tabela:** as ocorrências, com filtros.
- **"Outro" para revisar:** os subgrupos escritos à mão, para quem cuida do catálogo.

## Para o plano

- **Etapas sugeridas** (decisão da PLANEJAMENTO): (1) o ciclo da ocorrência, com o despachante e as guarnições pela escala, o painel diário, o endereço e o mapa; (2) o Espelho e o relatório de incêndios florestais; (3) a fila sem sinal. A fila é a parte mais pesada: o site precisa funcionar instalado no celular e guardar o que foi feito sem conexão.
- **Tempo real:** o despachante e as viaturas veem as mudanças sem recarregar. O meio técnico é do plano (o quiz e a enquete usam consulta periódica).
- **Google Maps:** a conta do Google Cloud é da unidade; o projeto exige uma forma de pagamento cadastrada mesmo dentro da cota gratuita (desde março de 2025, a cota é por serviço: 10 000 usos por mês nos básicos, 5 000 nos intermediários, 1 000 nos avançados). Limite diário em cada serviço, para nunca cobrar: quando o limite chega, o mapa para até o dia seguinte e o despachante segue com o endereço escrito e o "Traçar rota". Conferir os números na página de preços na hora de criar a conta.
- **Dado sensível:** o estado das vítimas é dado de saúde (LGPD). O "quem vê" da decisão 4 vale para todas as rotas, inclusive a exportação.
- **O paralelo** (decisão 21) é o teste do Espelho: o plano prevê uma comparação diária simples entre os dois.
- **Fora, por ora:** pontos de interesse (hidrantes), notificações ao oficial, painéis para o comando, outras unidades da DInter/1 (a árvore já comporta; o Espelho mostra só o 2º GB preenchido).

## Para a DESIGN

As telas: a lista de ocorrências por estado (cartões), o detalhe com as seções e a linha do tempo do andamento, os formulários (acionamento rápido, andamento, encerramento com campos pelo motivo, edição), a escolha da classificação em três níveis com "Outro", o empenho e os botões dos horários da guarnição (no celular do chefe, com uma mão), a baixa da guarnição, o painel diário das guarnições, o mapa, a tabela, o histórico, o Espelho com o seletor de data, o relatório de incêndios florestais, "Assumir o despacho" e a lista de habilitados, e os cadastros (taxonomia, motivos, área de atendimento). Os estados guardam as cores de hoje (vermelho, amarelo, verde), que os despachantes já conhecem.
