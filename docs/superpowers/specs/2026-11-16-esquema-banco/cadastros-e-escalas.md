# Esquema do banco: serviços, guarnições e escalas

Parte do [esquema do banco](../2026-11-16-esquema-banco.md). O que se cadastra antes de montar o mês, e o que a unidade de cima trava ou muda nas de baixo.

## Serviços, turnos e funções

### servico
| Coluna | Tipo | Regra |
|---|---|---|
| id | uuid PK | |
| unidade_id | uuid FK | dona |
| nome | text | único por unidade |
| tipo | text | `ordinario`, `pjes`, `diaria` (o expediente do Adm é `ordinario`) |
| operacao | text null | só quando `tipo = 'diaria'` (check; RN-83) |
| rotulo_impressao | text null | antiga coluna ORIGEM (B49); vazio = nome |
| cor | text | hex `#RRGGBB`, usada nos blocos da grade e nas etiquetas |
| ativo | boolean | |
| fixo | boolean | `default false`; definido por gatilho pelo nome (migração 0020). Pronto, Saldo e Expediente são `ordinario` e JES é `pjes`; num serviço fixo o nome, o tipo e a situação não mudam |

### turno
| Coluna | Tipo | Regra |
|---|---|---|
| id | uuid PK | |
| servico_id | uuid FK | |
| letra | text | "A", "B" ou "C"; única por serviço (sem "U" desde a 0011: o turno único é o A) |
| inicio / fim | time | `fim < inicio` atravessa a meia-noite; `fim = inicio` é um turno de 24h; a duração é calculada |

Regra de exibição: o turno aparece no dia em que começa. O dia de serviço vai das 08h de D às 08h de D+1 (efetivo do dia).

Regra (domínio, adendo de 17/11/2026): o turno não tem ligação cadastrada com o turno padrão do voluntariado. Vale o **horário**: o militar precisa ter marcado **todo** turno padrão que o turno do serviço toca. A de D = 08h às 20h de D; B de D = 20h de D às 08h de D+1. Exemplos: 08h às 16h pede A de D; 16h às 00h pede A e B de D; 00h às 08h pede B de D−1; 07h às 19h pede B de D−1 e A de D; 24h a partir das 08h pede A e B de D. Desde a migração 0018 o militar marca faixas de horário (`disponibilidade`, em [a montagem do mês](mes.md)), não o turno padrão A/B.

### atividade
O que a guarnição faz (Incêndio, APH, Salvamento, Incêndio em vegetação, Apoio operacional…). Não confundir com **serviço**, que é de onde vem a hora (Pronto, PJES, Saldo, Diária). Catálogo do sistema todo, editado pelo administrador na tela de Configurações.

| Coluna | Tipo | Regra |
|---|---|---|
| id | uuid PK | |
| nome | text | único |
| ativo | boolean | |

### funcao
| Coluna | Tipo | Regra |
|---|---|---|
| id | uuid PK | |
| unidade_id | uuid FK | catálogo da unidade (RN-94); herdado pelas de baixo |
| nome | text | "Motorista", "Chefe", "Socorrista"; único por unidade |

Quais funções um serviço usa não é cadastrado: sai das guarnições ligadas às escalas do serviço (decidido em 17/11/2026).

### servico_do_papel
Qual serviço cumpre cada papel numa unidade: `rodizio` (o Pronto, no rodízio das equipes), `administrativo` (o Expediente, no Adm) e `operacional` (o Saldo, no operacional do Adm). PK (`unidade_id`, `papel`); a coluna `id` existe só para a auditoria. Vale a linha da própria unidade ou a da unidade de cima mais próxima; a unidade sem linha herda. A API compara o `id` do serviço, e não mais o nome. Criada na `0128_servico_do_papel` (6.300, etapa 1 da migração da herança), já preenchida a partir dos nomes de hoje.

| Coluna | Tipo | Regra |
|---|---|---|
| unidade_id | uuid FK | a unidade |
| papel | text | `rodizio`, `administrativo` ou `operacional` |
| servico_id | uuid FK | o serviço que cumpre o papel; apagar o serviço apaga a linha |

Enquanto o nome ainda decide em algum lugar (até a etapa 5 da herança), o serviço que nasce, ou é renomeado, com o nome de um papel assume o papel na unidade se ela ainda não tem quem o cumpra; quem já tem não é trocado.

## Guarnições

### guarnicao
| Coluna | Tipo | Regra |
|---|---|---|
| id | uuid PK | |
| unidade_id | uuid FK | dona; pode ser seção ou GB |
| nome | text | único por unidade |
| atividade_id | uuid FK null | sem uso desde a entrega 3.1: a guarnição é um modelo, sem atividade (17/11/2026) |

A guarnição é definida pela atividade e pela composição (funções com mínimo, máximo e CNH). Cada guarnição é um card na escala; não há agrupamento de cards (decidido em 17/11/2026). Ela pode servir a mais de uma escala.

### guarnicao_versao
| Coluna | Tipo | Regra |
|---|---|---|
| id | uuid PK | |
| guarnicao_id | uuid FK | |
| vigencia_desde | date | dia 1; único por guarnição; sem retroagir |
| viatura | text null | sigla, opcional (RN-96); só informativa |
| tipo_viatura | text null | "Auto Resgate"; só informativo |
| prioridade | int null | ordem de ativação (RN-08); vazia vai por último (Q18) |
| ativa | boolean | RN-07 |

Vale, para um mês, a versão com o maior `vigencia_desde <= mês`.

A viatura é útil na tela e no documento, mas **não é fonte de regra**: a viatura usada muda no dia e durante o serviço, há guarnição sem viatura, e a mesma viatura serve a atividades diferentes (a ABSL sai numa guarnição de incêndio em vegetação ou numa de salvamento). Mínimo e máximo vêm só da composição.

### composicao
| Coluna | Tipo | Regra |
|---|---|---|
| id | uuid PK | |
| guarnicao_versao_id | uuid FK | |
| funcao_id | uuid FK | única por versão |
| minimo | int not null | `>= 0` (RN-10) |
| maximo | int not null | `>= minimo` (RN-11); vazio na planilha vira o mínimo (migração 0010, 17/11/2026) |
| cnh_exigida | text null | uma letra A a E; atendida pela hierarquia (RN-12) |
| ordem | int | ordem das linhas na tela e no documento |

Vagas obrigatórias = `minimo`; vagas acima do mínimo = `maximo - minimo` (sem rótulo na tela).

## Escalas

### escala
| Coluna | Tipo | Regra |
|---|---|---|
| id | uuid PK | |
| unidade_id | uuid FK | dona; seção ou nível acima |
| nome | text | único por unidade |
| titulo | text | título no documento |
| militares_doc | text | `todos` ou `escalados` |
| dias_doc | text | `todos` ou `com_escalados` |
| ativa | boolean | |
| monta_blocos_voluntariado | boolean | `default true`; se os blocos do dia do voluntariado são montados pelos horários desta escala (migração 0019) |
| distribuicao | text | `pre_escala` (`default`: as escalas do Pronto, com pré-escala) ou `rodada_de_cotas` (a escala dos oficiais: o JES é lançado à mão e o que sobra vai pela rodada, como Saldo; migração 0036) |
| assinante_id | uuid FK null | `on delete set null`; o militar que assina o PDF da escala do mês (6.161.1, migração 0099); o PDF lê o nome completo e o posto da ficha na hora de gerar. Estrutura provisória, até o QOD |
| assinante_funcao | text null | a função dele, digitada: até 80 caracteres, sem espaços nas pontas e nunca vazia (migração 0099); só vale com `assinante_id` |

### escala_servico
Troca a lista em texto `ESCALAS.SERVIÇOS` (RN-100).

| Coluna | Tipo | Regra |
|---|---|---|
| escala_id | uuid FK | PK composta |
| servico_id | uuid FK | PK composta |
| ordem | int | ordem de preenchimento (Pronto, então JES, então Saldo; RN-13); única por escala |

### escala_vinculo_versao e escala_guarnicao
Quais guarnições servem cada turno da escala, com vigência (RN-09, RN-93).

| escala_vinculo_versao | Tipo | Regra |
|---|---|---|
| id | uuid PK | |
| escala_id | uuid FK | |
| vigencia_desde | date | único por escala; sem retroagir |

| escala_guarnicao | Tipo | Regra |
|---|---|---|
| id | uuid PK | |
| versao_id | uuid FK | |
| guarnicao_id | uuid FK | |
| inicio | time | faixa de horário do turno (desde a 0011; antes, `turno_letra`) |
| fim | time | |

Único por (versao_id, guarnicao_id, inicio, fim). A faixa vale para todo serviço da escala com um turno nesse horário. Não há "todos os turnos".

## Ciclo do Pronto, travas e mudanças de cima

### ancora_do_ciclo
A âncora do ciclo do Pronto: "a equipe da posição P trabalha no dia D". A unidade de cima a marca, e ela desce às de baixo. Cada marcação é uma linha nova; vale a mais recente da unidade (`ordem`). `posicao` vai de 1 a 8 (o tamanho do ciclo é parâmetro). Migração `0077_ancora_do_ciclo`.

### equipe_desligada
Uma equipe que uma unidade tirou do rodízio, de um mês em diante (`desde`, dia 1), até voltar (`ate`, opcional). No máximo um período em aberto por equipe e unidade. Migração `0064_ciclo_do_pronto`.

### trava
A marca que a unidade de cima põe num assunto da configuração ou num item, valendo para as de baixo, nunca para ela mesma. `assunto` é um dos temas (serviços, guarnições, funções, equipes, regras, ajuda, endereço, escalas, feriados, cotas, voluntariado, cronograma); `item_id` só em serviços, guarnições e escalas (`0067_adaptacao`).

Retirar não apaga: preenche `retirada_por` e `retirada_em`. No máximo uma trava ativa por tema e unidade, e uma por item. Migração `0065_trava`.

### mudanca_de_cima
Uma mudança num serviço, guarnição ou escala que tem adaptação (cópia própria) numa unidade de baixo. `o_que` lista o que mudou. `modo` é `avisar` ou `forcar`; forçar guarda quem forçou e quando. Migração `0068_mudanca_de_cima`.

### aviso_de_mudanca
O aviso que cada adaptação recebe de uma mudança de cima, até alguém lê-lo (`lido_por`, `lido_em`). Um por mudança e adaptação. Migração `0068_mudanca_de_cima`.

### adaptacao_guardada
Quando a unidade de cima força a mudança, a adaptação de baixo fica guardada a partir do mês seguinte (`desde`, dia 1), até a unidade retomá-la (`ate`). Aponta para a mudança que a guardou. No máximo um período em aberto por adaptação. Migração `0068_mudanca_de_cima`.

## O catálogo do ESE

### ese_item
Uma opção de lista do ESE, o sistema de escalas do CBMPE (6.264.1, migração `0117_catalogo_do_ese`), cadastrada pelo administrador: `tipo` (OME, ponto-base, grupo, lançamento, categoria, turno ou função), nome, código opcional, ativo e ordem.

O lançamento tem o grupo como pai, e a função tem o lançamento; os outros tipos não têm pai. `so_no_editar` marca a função que só a tela Editar do ESE oferece. Único por tipo, pai e nome. A migração traz a carga inicial do catálogo.

As equivalências ficam nos cadastros, vazias por padrão (vazio quer dizer "não vai ao ESE"): `unidade.ese_ome_id` e `unidade.ese_ponto_base_id` (em qualquer unidade), `guarnicao.ese_lancamento_id`, `servico.ese_categoria_id` e `turno.ese_turno_id`. Um gatilho confere se o item é do tipo que o campo pede.

### guarnicao_funcao_ese
A função do ESE de cada função de cada guarnição (PK `guarnicao_id, funcao_id`; a coluna `id` existe só para a auditoria). Um gatilho confere se a função do ESE pertence ao lançamento que a guarnição tem agora. Trocar o lançamento da guarnição depois não apaga as linhas: elas ficam guardadas e deixam de valer.

## O adjunto de dia

### funcao_do_adjunto
Qual função de guarnição é a do adjunto de dia, uma linha por unidade (PK `unidade_id`; a coluna `id` existe só para a auditoria). Vale a da própria unidade ou a da unidade de cima mais próxima que escolheu; a herança é feita na leitura. Veio das Instruções (`instrucao_config`) na `0122_funcao_do_adjunto_na_escala` (6.284), para a escala deixar de ler as Instruções (acoplamento A01).
