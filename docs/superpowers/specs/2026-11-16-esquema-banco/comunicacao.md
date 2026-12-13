# Esquema do banco: avisos, missões, publicações e outros

Parte do [esquema do banco](../2026-11-16-esquema-banco.md). O que o sistema mostra às pessoas além das escalas: a tela inicial, as notas do militar, a ajuda e a enquete.

## Tela inicial

### aviso
Um lembrete rápido no alto da tela inicial: unidade, autor, título (até 80), texto (até 400), `fixado` e `vale_ate` opcional. Veem os lotados na unidade e nas de baixo. Retirar não apaga: preenche `retirado_em` e `retirado_por`. Migração `0047_aviso`.

### publicacao
Um texto maior, com endereço próprio (`endereco`, único), título, resumo, capa opcional e **um** anexo: um link ou um arquivo. `anexo_arquivo_apagado` guarda que havia um arquivo que foi apagado. Retirar não apaga. Migração `0072_publicacao`.

### publicacao_leitura
Quem já abriu cada publicação (uma linha por publicação e militar): é o que tira a marca "Nova". Migração `0072_publicacao`.

### arquivo
O arquivo guardado no banco (até 4 MB), com o nome, o tipo e quem enviou: capas e anexos das publicações e materiais das instruções. Migração `0057_instrucoes`.

### link_util
O atalho que cada pessoa cadastra na própria tela inicial: nome (até 40), endereço, ordem e o ícone, que é um da galeria, uma ou duas iniciais com cor, ou uma imagem pequena (até 100 KB); o check exige exatamente o que o tipo de ícone pede. Migração `0070_link_util`.

### link_da_unidade
O mesmo atalho, cadastrado para uma unidade: aparece a quem é dela e das de baixo. Migração `0084_link_da_unidade`.

### modulo_em_evidencia
Um módulo da tela inicial em evidência (6.183): unidade, `modulo` (a lista do contrato `MODULOS_DA_INICIAL`: os do mosaico, mais `missoes` e `publicacoes`), `ate` (a data, inclusive, pelo dia de Recife), quem pôs e quando. Uma linha por unidade e módulo (pôr de novo muda o "até"). Vale para a unidade e as de baixo; o mesmo módulo em duas unidades vale o da mais de cima. Vencida, a linha fica e a leitura a ignora. Migração `0100_evidencia_e_imagens_dos_modulos`.

### imagem_do_modulo
A foto que a unidade põe no lugar da arte do sistema de um módulo do mosaico (6.183): chave unidade e módulo, o arquivo no depósito (`arquivo`, apagado em cascata), quem pôs e quando. Vale para a unidade e as de baixo, até uma delas pôr a sua; vale a da unidade mais próxima, subindo a cadeia. Migração `0100_evidencia_e_imagens_dos_modulos`.

## Missões e notas do militar

### missao
Uma pendência que o gestor ou o auxiliar cadastra: texto (até 200), prazo opcional, o `destino` (pessoa, unidade, equipe, nível de acesso ou lista) e o `modo`: `cada_um` cumpre a sua, ou `uma_vez` basta. Cancelar não apaga. Migração `0071_missao`.

### missao_destinatario
Quem recebeu a missão: quando entrou, se foi tirado e quando cumpriu. Uma linha por missão e militar. Migração `0071_missao`.

### nota_do_militar
Uma anotação sobre um militar, no módulo Pecúlio ou Escalas: texto (até 200), prazo opcional, autor. Encerrar guarda quem, quando e como. Migração `0086_notas_do_militar`.

### nota_lembrete
Quem é lembrado de uma nota: uma pessoa, ou quem cuida de um assunto numa unidade. Cada lembrete é uma missão (`missao_id`). Migração `0086_notas_do_militar`.

## Ajuda

### ajuda_texto
O texto do "?" de cada tela que uma unidade escreveu no lugar do texto inicial do sistema (`chave` da tela, até 4000 caracteres). Um por unidade e tela; vale também para as de baixo. Migração `0059_ajuda_texto`.

## Enquete

### enquete
Uma votação numa unidade, com abertura e encerramento (`fecha_em` depois de `abre_em`). `de_teste` marca a de teste. Votam os do QBMG lotados na unidade e abaixo; a `0082_enquete_ajustes` acrescentou a opção de os oficiais votarem. Migração `0078_enquete`.

### enquete_categoria
Cada categoria da enquete: nome, ordem, a jornada de quem pode ser votado (`pronto` ou `adm`) e a arte do cartão. Migração `0078_enquete`.

### enquete_voto
Um voto: quem votou, em quem e em que categoria. Um por categoria e votante, nunca em si mesmo, e não muda. Migração `0078_enquete`.

### enquete_visto
Até que voto cada pessoa já viu o placar, para mostrar só o que é novo. Migração `0078_enquete`.
