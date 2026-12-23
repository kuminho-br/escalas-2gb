# Esquema do banco: a montagem do mês

Parte do [esquema do banco](../2026-11-16-esquema-banco.md). Cotas, voluntariado, alocações, permutas, metas e o estado da escala.

## O mês

### cota
| Coluna | Tipo | Regra |
|---|---|---|
| id | uuid PK | |
| mes | date | dia 1 |
| unidade_id | uuid FK | quem recebe |
| servico_id | uuid FK | serviço de tipo `pjes` ou `diaria` (não há cota de ordinário) |
| quantidade | int | `> 0` |
| prioridade | int | 1 é preenchida primeiro |
| acumula | boolean | `not null`, padrão `true`. "Acumula para o mês seguinte" (6.178, `0097_cota_acumula`): só a cota com a opção ligada passa a sobra adiante. As cotas de meses anteriores a dezembro de 2026 foram desligadas na migração |

A sobra da cota (RN-143) não tem tabela: é calculada da cota e das alocações do mês anterior (a recebida menos as alocações, com piso zero, só do mês imediatamente anterior e sem encadear).

A operação deixa de existir na cota (resolve Q14): ela é atributo do serviço do tipo diária. A origem (interna ou externa) saiu na `0053_cota_com_dias`: há uma cota por unidade, mês e serviço, com os dias em `cota_dia`.

### voluntariado (removida)

A tabela `voluntariado` (dia e turno padrão A/B) foi apagada pela migração 0018. A disponibilidade passou para faixas de horário em `disponibilidade`, e o registro de que o mês foi lançado está em `voluntariado_lancamento` (abaixo). As "pedidas" da grade geral contam, por tipo (PJES, Diária), os horários marcados; um voluntário JES conta nos dois tipos, os demais só em Diária.

### alocacao
Fonte da verdade da escala.

| Coluna | Tipo | Regra |
|---|---|---|
| id | uuid PK | |
| militar_id | uuid FK | |
| escala_id | uuid FK null | vazia no serviço marcado "não usa escala nem guarnição" (o Expediente desde a `0043_expediente_sem_escala`; os outros desde a 0074) |
| unidade_id | uuid FK | a unidade que escalou (`0066_unidade_nas_tabelas_do_mes`) |
| servico_id | uuid FK | serviço da escala (gatilho: está em `escala_servico`) |
| turno_id | uuid FK | turno do serviço (gatilho) |
| data | date | dia em que o turno começa |
| guarnicao_id | uuid FK null | vaga ocupada; null = sem posto |
| funcao_id | uuid FK null | |
| origem | text | `pre_escala`, `distribuicao`, `manual`, `permuta` |
| presente | boolean null | marcação de presença no efetivo do dia |
| presenca_por / presenca_em | uuid FK / timestamptz null | |

Único por (militar_id, data, servico_id, turno_id), a chave atual da P13. A elegibilidade (lotação ou vínculo externo, afastamento, voluntário JES, CNH, choque) é verificada pelo motor antes de gravar.

### remocao
Militar tirado pelo escalante de um dia, serviço e turno (adendo de 17/11/2026). A pré-escala e as distribuições não o colocam de volta nessa combinação.

| Coluna | Tipo | Regra |
|---|---|---|
| id | uuid PK | |
| militar_id | uuid FK | |
| escala_id | uuid FK null | escala de onde foi tirado; vazia no serviço sem escala |
| unidade_id | uuid FK | a unidade que escalou (0066) |
| servico_id | uuid FK | |
| turno_id | uuid FK | |
| data | date | dia em que o turno começa |
| removida_por | uuid FK → usuario null | |
| removida_em | timestamptz | |

Único por (militar_id, data, servico_id, turno_id), a mesma chave da alocação. Remover = apagar a alocação e gravar a remoção na mesma transação. Uma alocação nova com a mesma chave apaga a remoção (gatilho), o que também serve de "Desfazer remoção".

### permuta e permuta_item
Só a troca já aprovada (E8): o escalante registra depois da aprovação do Chefe, feita fora do sistema.

| permuta | Tipo | Regra |
|---|---|---|
| id | uuid PK | |
| mes | date | as duas alocações são do mesmo mês (RN-87) |
| registrada_por | uuid FK → usuario | |
| registrada_em | timestamptz | |
| observacao | text null | |

| permuta_item | Tipo | Regra |
|---|---|---|
| id | uuid PK | |
| permuta_id | uuid FK | exatamente 2 itens por permuta (RN-86) |
| alocacao_id | uuid FK, único | a alocação passa a ter o substituto em `militar_id` |
| militar_original_id | uuid FK | quem estava escalado; o efetivo do dia mostra "no lugar de" |

## Acréscimos das entregas 4.x (migrações 0015 a 0022)

Tabelas criadas depois do esquema original. Todas têm o gatilho de [auditoria](../2026-11-16-esquema-banco.md#auditoria). As entregas citadas seguem a numeração do roadmap.

### alocacao_acumulo

Acúmulo de funções (migração 0015, entrega 1.1): um militar já escalado ocupa também outra vaga, inclusive de outra guarnição. Não é uma segunda alocação: o banco já impede duas alocações do mesmo militar no mesmo turno, e as horas contam uma vez só. Apagar a alocação apaga os acúmulos.

| Coluna | Tipo | Regra |
|---|---|---|
| alocacao_id | uuid FK | a alocação que acumula; `on delete cascade` |
| guarnicao_id | uuid FK | guarnição da vaga extra |
| funcao_id | uuid FK | função da vaga extra |

Única por (alocacao_id, guarnicao_id, funcao_id).

### voluntariado_lancamento

Marca que o escalante lançou o voluntariado de um militar num mês (migração 0016, entrega 2). Um lançamento sem marcação também conta ("já lançado, 0 dias"); por isso é um registro à parte.

| Coluna | Tipo | Regra |
|---|---|---|
| militar_id | uuid FK | |
| mes | date | dia 1 |
| lancado_por | uuid FK → usuario null | |
| lancado_em | timestamptz | `not null default now()` |

Único por (militar_id, mes).

### disponibilidade

Faixas de horário em que o militar pode, por dia (migração 0018, entrega 2.2). Substitui o turno padrão A/B. Guarda-se o horário, não a letra do bloco, para a tela poder mudar sem refazer dados.

| Coluna | Tipo | Regra |
|---|---|---|
| militar_id | uuid FK | |
| data | date | |
| inicio_min, fim_min | int | minutos do dia; 0 ≤ início < fim ≤ 1440 |
| origem | text | `manual`, `importacao` ou `militar` |

Única por (militar_id, data, inicio_min).

### ordem_escala_versao e ordem_escala_item

A ordem de escala (migração 0017, entrega 2.1): uma lista por escala, com vigência por mês, da vez de cada vaga. Substitui a prioridade da guarnição como regra de quem é preenchido primeiro.

| Coluna | Tipo | Regra |
|---|---|---|
| ordem_escala_versao.escala_id | uuid FK | |
| ordem_escala_versao.vigencia_desde | date | dia 1; única por escala |
| ordem_escala_item.id | uuid | único; serve só à auditoria (a chave é versão + posição) |
| ordem_escala_item.versao_id | uuid FK | `on delete cascade`; PK com `posicao` |
| ordem_escala_item.posicao | int | 1 em diante: a vez |
| ordem_escala_item.guarnicao_id, funcao_id | uuid FK | |
| ordem_escala_item.vaga | int | número da vaga; único por (versão, guarnição, função, vaga) |

### meta_padrao_versao, meta_padrao_item, meta_dia e meta_dia_item

A meta de ativação (migração 0022, entrega 3.2.2): a lista de guarnições que a seção quer ativar num dia, na ordem de ativação. A meta padrão vale de uma data em diante (uma versão por data); um dia diferente tem lista própria, que pode ser vazia (dia sem meta) e vale no lugar do padrão.

| Coluna | Tipo | Regra |
|---|---|---|
| meta_padrao_versao.unidade_id, desde | uuid FK, date | única por (unidade, desde) |
| meta_dia.unidade_id, data | uuid FK, date | única por (unidade, data) |
| meta_*_item.versao_id / meta_dia_id | uuid FK | `on delete cascade` |
| meta_*_item.guarnicao_id | uuid FK | única por lista |
| meta_*_item.ordem | int | 1 em diante; única por lista |

### Onde mora cada restrição

| Restrição | Onde fica |
|---|---|
| Composição | na vaga da guarnição (função, mínimo e máximo, CNH) |
| Vinculação | na ligação guarnição × serviço, com a vez de cada serviço |
| Horário | no turno do serviço (início e fim) |
| Prestação de contas | na cota da fonte (mês e quantidade) |

Fonte: "ER da meta de ativação" do claude.ai (20/11/2026), colhido em 20/11/2026.

## Cota por dia e mural de permutas

### cota_dia
Os dias de uma cota que têm regra própria: o dia obrigatório (meta mínima de 1) ou o dia com meta (mínimo N e, opcional, um máximo). O resto do total do mês vale nos outros dias. Uma linha por cota e dia; apagar a cota apaga os dias. `minimo` é 1 ou mais, e `maximo`, quando há, não é menor que ele. Migração `0053_cota_com_dias`.

### oferta_de_permuta
O serviço que um militar oferece no mural para quem quiser trocar. Aponta para a alocação oferecida (`alocacao_id`), com o motivo (3 a 500 caracteres), quem publicou e quando. `situacao`: `aberta`, `fechada` (virou a permuta de `permuta_id`) ou `retirada`. Só uma oferta aberta por alocação. Apagar a alocação apaga a oferta. Migração `0087_mural_de_permutas`.

### resposta_a_oferta
Quem respondeu a uma oferta do mural, com o serviço que daria em troca (`alocacao_id`). Uma resposta por militar em cada oferta; `escolhida` marca a que virou permuta. Migração `0087_mural_de_permutas`.

## Coleta, registro e estado da escala

### Fase 7.1: voluntariado_coleta e registro_de_alteracao (migração `0044_coleta_do_voluntariado_e_registro`)

- **`voluntariado_coleta`:** a coleta do voluntariado, uma linha por unidade e mês (PK `unidade_id, mes`; `mes` é o dia 1). Existir a linha é estar aberta; fechar é apagá-la. Guarda `aberta_por` (usuário) e `aberta_em`. O `id` só serve à auditoria. A API trata como fechada a coleta de um mês que já passou.
- **`voluntariado_lancamento`** ganha `pelo_militar` (`boolean not null default false`): o lançamento do mês foi feito pelo próprio militar. Só a correção do escalante sobre um mês com `pelo_militar` vai para o registro.
- **`registro_de_alteracao`:** o registro das exceções, só de acréscimo (a aplicação não atualiza nem apaga; por isso não tem gatilho de auditoria, ele próprio é o histórico). Colunas: `em`, `usuario_id`, `unidade_id`, `tipo` (`voluntariado_corrigido` ou `escala_no_passado`), `militar_id`, `escala_id`, `mes` (dia 1), `data`, `antes` e `depois` (`jsonb`) e `justificativa`. Checks: `escala_no_passado` exige a escala e a justificativa com pelo menos 10 letras; `voluntariado_corrigido` exige o militar. Índices por `(escala_id, mes)` e por `(militar_id, mes)`.

### Voluntariado sem coleta (6.186, migração `0102_voluntariado_sem_coleta`)

- **`registro_de_alteracao`:** o `tipo` aceita `voluntariado_apagado` (a marca que um serviço apagou: `antes` são as partes apagadas e `depois`, o serviço e o horário do turno), que exige o militar e é o único em que `usuario_id` pode ficar vazio (carga, importação). O `voluntariado_corrigido` passa a ser uma linha por dia (`data`), de quem muda o voluntariado de outra pessoa.
- **Gatilho `alocacao_apaga_voluntariado`** (depois de inserir, ou de mudar o militar, o dia, o serviço ou o turno): o serviço que não considera o voluntariado corta as faixas de `disponibilidade` do militar no horário do turno, de hoje em diante (o que passa da meia-noite, nos dois dias), e grava a linha do registro. Tirar a alocação não devolve a marca.
- **`voluntariado_coleta`** não vale mais (não há coleta); a tabela sai na 6.186.1.

### Fase 7.3 e 7.3.1: escala_previa, que virou escala_estado (migrações `0045_escala_previa` e `0046_escala_estado`)

- **`escala_previa`** (0045) guardava a prévia lançada de uma escala num mês (existir a linha era estar lançada). A 0046 copiou as linhas para `escala_estado`, como prévias, e apagou a tabela.
- **`escala_estado`** (0046): o estado de uma escala num mês (PK `escala_id, unidade_id, mes` desde a 0066; `mes` é o dia 1). Sem linha, a escala é **rascunho**; com linha, `estado` é `previa`, `publicada`, `retificada` ou `remessada`. `em_retificacao` (`boolean`, padrão falso) acende sozinho na primeira mudança de uma escala publicada ou retificada e apaga quando o gestor republica; o check só o aceita em `publicada` e `retificada`. Guarda `mudou_por` e `mudou_em`; o `id` só serve à auditoria.
- **Regras da API, sem coluna:** fora do rascunho, a alocação num turno que já começou pede gestor, coordenador ou administrador e uma justificativa, e grava uma linha `escala_no_passado` em `registro_de_alteracao`; numa escala remessada, só o administrador altera. O expediente sem escala e a rodada dos oficiais ficam fora da trava.

## Funções padrão do Pronto (6.182, migração `0098_funcao_padrao`; 6.182.1, migração `0101_funcao_padrao_mes`)

### funcao_padrao e funcao_padrao_mes

- **`funcao_padrao`:** a guarnição e a função em que a pré-escala põe cada militar do Pronto nos turnos A e B, por escala, unidade e mês (PK `escala_id, unidade_id, mes, militar_id`; `mes` é o dia 1, com o check). "Sem padrão" é a ausência de linha. Só existe nas escalas com pré-escala (`distribuicao = 'pre_escala'`). A unidade entra na chave porque a escala desce para as unidades (6.98.5), como em `escala_estado`. As chaves da escala, do militar, da guarnição e da função apagam em cascata; o `id` só serve à auditoria, que a tabela tem como as outras do mês.
- **`funcao_padrao_mes`** (6.182.1, migração `0101_funcao_padrao_mes`): a marca do mês salvo (PK `escala_id, unidade_id, mes`; `mes` é o dia 1, com o check), com `salvo_por` (o usuário que salvou; nulo nos meses que a migração marcou, porque ela não sabe quem os salvou) e `salvo_em`. O PUT sempre grava a marca, mesmo com a lista vazia: o mês com marca é `gravado` mesmo sem nenhuma linha em `funcao_padrao`, e a cópia vem do último mês com marca. A migração marcou os meses que já tinham linhas. As chaves apagam em cascata com a escala, como em `funcao_padrao`; o `id` só serve à auditoria, que a tabela também tem.
- **Regras da API, sem coluna:** o mês sem marca (nunca salvo) usa o do último mês salvo (a cópia só grava em "Salvar padrões"), com a sugestão do adjunto de dia refeita; a lista vazia no PUT grava o mês vazio, e o mês seguinte copia o vazio. Dois salvamentos ao mesmo tempo esperam um ao outro (trava de escala, unidade e mês), e o último grava por cima. O padrão que já não cabe na escala (a guarnição ou a função saiu) não é recusado na leitura: a pré-escala o põe sem função e avisa.

### funcao_padrao_acumulo e alocacao_acumulo_retirado

O acúmulo nas funções padrão (6.192, migração `0105_funcao_padrao_acumulo`).

- **`funcao_padrao_acumulo`:** as outras vagas que o militar acumula além da função padrão principal, na ordem gravada (`ordem`); a pré-escala as põe em `alocacao_acumulo`. A linha só existe com a principal (chave estrangeira para `funcao_padrao`, em cascata) e some com a guarnição e a função.
- **`alocacao_acumulo_retirado`:** o acúmulo que o escalante tirou à mão de uma alocação (PK `alocacao_id, guarnicao_id, funcao_id`). Assim ele não volta quando a pré-escala é gerada de novo, como o militar removido. Sai junto com a alocação.

## Blocos do voluntariado, remessa e ESE

### marca_de_blocos
A marca "Entra nos blocos" do voluntariado decidida por unidade (6.236, migração `0113_marca_de_blocos`): uma linha por escala e unidade (PK `escala_id, unidade_id`), com `monta`, quem definiu e quando.

Guarda só a marca das unidades que não são donas da escala; a da dona continua em `escala.monta_blocos_voluntariado`. A trava "Voluntariado" de uma unidade de cima deixa as marcas de baixo guardadas, sem valer.

### escala_remessa
A remessa da escala (6.273, migração `0120_remessa_da_escala`): uma linha por remessa da escala, da unidade e do mês, com o número do SEI (opcional), o estado de antes (`publicada` ou `retificada`, para o desfazer), quem remessou e quando. Desfeita, a linha fica guardada, com `desfeita_por` e `desfeita_em`.

Vale a remessa sem `desfeita_em`, e um índice único parcial garante no máximo uma. O estado "remessada" continua em `escala_estado`; corrigir o SEI mexe só aqui. O desfazer grava em `registro_de_alteracao` o tipo `remessa_desfeita`, com justificativa.

### ese_exportacao e ese_exportacao_linha
A exportação da escala para o ESE (6.264.2, migração `0118_exportacao_para_o_ese`).

- **`ese_exportacao`:** uma por geração do script, da escala, da unidade e do mês: o `tipo` (`completa` ou `diferenca`), o estado da escala naquele momento, quem fez e quando, a exportação de base (`base_id`, na diferença) e os totais `incluir` e `tirar`, para o histórico ler sem as linhas. O recorte de dias fica em `dia` (o primeiro) e `ate` (o último): os dois nulos quando a exportação cobriu o mês inteiro, `ate = dia` num dia só, e `ate` nunca antes de `dia` nem fora do mês (check `ese_exportacao_intervalo`). `dia` veio na `0125_exportacao_do_ese_por_dia` (6.292) e `ate` na `0129_exportacao_do_ese_por_intervalo` (6.302).
- **`ese_exportacao_linha`:** uma linha por militar e dia, como foi naquela exportação (`acao`: incluir ou tirar). Guarda os textos do ESE copiados no momento (OME, ponto-base, grupo, lançamento, turno, categoria, função e a matrícula de 7 dígitos), porque o catálogo pode mudar depois.

  `alocacao_id` não tem chave estrangeira: pode ficar órfã. Fica fora da auditoria, que teria mil registros por exportação.
