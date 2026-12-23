# Esquema do banco: ocorrências

Parte do [esquema do banco](../2026-11-16-esquema-banco.md). O registro de ocorrências do 2º GB (6.210.1, migração `0109_ocorrencias`; ideia em [docs/ideias/ocorrencias.md](../../../ideias/ocorrencias.md)): os catálogos, o que é do grupamento, o serviço do dia e a ocorrência com o andamento e o empenho das guarnições. Todas as tabelas têm auditoria.

## Catálogos

Do administrador, únicos para todo o sistema: não descem pela árvore nem travam.

### ocorrencia_natureza
A natureza da ocorrência (nome único), com a ordem em que aparece no Mapa.

### ocorrencia_grupo
O grupo dentro de uma natureza (único por natureza e nome).

### ocorrencia_subgrupo
O subgrupo dentro de um grupo (único por grupo e nome). `pede_area` diz se a finalização pede a área atingida.

### ocorrencia_motivo
O motivo do encerramento (nome único) e como ele conta no Mapa: pela natureza, numa linha própria (com o nome da linha) ou não conta. `exige_classificacao` diz se a ocorrência precisa de natureza, grupo e subgrupo para encerrar com esse motivo. A migração traz os seis motivos do AppSheet, só na primeira vez.

### municipio
O município, pelo código do IBGE (7 dígitos, a chave) e o nome. A coluna `id` existe só para a auditoria.

## O que é do grupamento

### ocorrencia_area_de_atendimento
Qual unidade atende cada município (um município, uma unidade).

### despachante_habilitado
Quem pode despachar ocorrências numa unidade: o militar, quem incluiu e quando e, quando sai, quem tirou e quando (a linha fica guardada).

As marcas novas ficam nos cadastros que já existem: `tipo_unidade.reune_ocorrencias` (de onde se despacha e o alcance de quem despacha) e `tipo_unidade.atende_ocorrencias` (a unidade que se escolhe na ocorrência), `unidade.atua_em_qualquer_lugar`, `funcao.despacha_ocorrencias`, `funcao.chefe_da_guarnicao` e `guarnicao_versao.telefone_funcional`.

A competência ganha o assunto `ocorrencias`. A regra lê as marcas, nunca o código do tipo de unidade.

## O serviço do dia

### despacho_assumido
O militar que assumiu o despacho num grupamento num dia de serviço (único por militar, unidade e dia): quem despacha vê as ocorrências dali.

### guarnicao_baixa
A guarnição fora de serviço: desde quando, o motivo, a previsão de volta e quem marcou; ao voltar, `voltou_em` e `voltou_por`.

## A ocorrência

### ocorrencia
A ocorrência: a unidade, o município, a classificação (natureza, grupo e subgrupo, ou o texto `outro`), o estado (`acionada`, `em_andamento` ou `finalizada`) e o acionamento. O dia de serviço e o turno do Mapa (1 ou 2) são gravados no acionamento, e o Mapa lê daqui.

Endereço, coordenadas (as duas ou nenhuma), relato, origem do chamado, protocolo externo e vítimas (o estado das vítimas é dado de saúde: só quem vê a ocorrência o vê).

A finalização guarda o motivo, o resumo, os danos, o apoio, a causa provável, a situação do local, o AVCB e a área atingida (em m² ou hectares). Finalizada exige motivo e hora de encerramento, que não pode ser antes do acionamento. Reaberta, guarda o encerramento anterior para a nova finalização.

### ocorrencia_andamento
A linha do tempo da ocorrência: cada entrada é nova e nenhuma se edita nem se apaga. Traz a hora, quem registrou, a situação, as ações, os riscos, se precisa de reforço, o apoio e a previsão.

### ocorrencia_empenho
Uma guarnição empenhada na ocorrência (uma vez por ocorrência), com as horas do deslocamento: saiu do quartel, chegou ao local, saiu do local, chegou ao hospital, saiu do hospital e chegou no zero. `desviada_para` liga a volta interrompida ao empenho novo, em outra ocorrência.

### ocorrencia_empenho_militar
Quem estava na guarnição quando ela foi empenhada, com a função. Mudar a escala depois não muda a ocorrência.
