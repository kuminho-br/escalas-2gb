# Esquema do banco: instrução, quiz e Laboratório

Parte do [esquema do banco](../2026-11-16-esquema-banco.md).

**O espelho do Laboratório.** O Laboratório usa um segundo esquema do banco, `laboratorio`, com as mesmas tabelas e dados falsos. Ele não tem seções próprias: vale a descrição de cada tabela nestes arquivos. As três tabelas do fim desta página existem no banco real.

## Instrução

### instrucao
Um tema do cronograma: título, objetivo, o período (em geral uma semana), quem ministra (texto livre) e a unidade que cadastrou. Migração `0057_instrucoes`.

### instrucao_material
O material de uma instrução, em ordem: um link ou um arquivo (`arquivo_apagado` guarda que havia um). Exatamente um dos três. Migração `0057_instrucoes`.

### instrucao_leitura
Quem leu o material, quando, e se marcou ele mesmo (`pelo_proprio`) ou alguém marcou por ele. Migração `0057_instrucoes`.

### instrucao_aplicacao
A instrução dada num dia numa unidade: data, horário, quem ministrou, o adjunto e a observação. Uma por instrução, unidade e dia. Migração `0057_instrucoes`.

### instrucao_participacao
A presença de cada militar numa aplicação, com o motivo da falta. Migração `0057_instrucoes`.

### instrucao_config (removida)
A configuração da unidade: qual função de guarnição é a do adjunto, que registra a instrução do dia. Migração `0057_instrucoes`. Saiu na `0122_funcao_do_adjunto_na_escala` (6.284): a escolha foi para `funcao_do_adjunto`, na escala, e saiu do sistema na `0133_funcao_do_adjunto_sai` (6.312).

### instrucao_foto
As fotos de comprovação do registro da instrução do dia (6.204, migração `0107_foto_da_aplicacao`). O conteúdo fica em `arquivo`; aqui ficam o registro (`aplicacao_id`), quem enviou e quando e, se a foto for apagada, quem apagou e quando.

Um check exige o conteúdo ou a marca de apagada, nunca as duas nem nenhuma. A foto enviada e ainda não anexada fica sem registro e é apagada depois de um dia.

## Acervo de conteúdo

Uma árvore de pastas que desce na hierarquia, com material só por link (6.245, migração `0115_acervo`). Os baralhos do Quiz ficam dentro das pastas (`quiz_baralho.pasta_id`, no lugar do tema), e a instrução pode apontar para um material do acervo; o material apagado deixa a instrução marcada, como o arquivo apagado.

### acervo_pasta
A pasta: a dona é a unidade de quem criou, e `pasta_pai_id` vazio é pasta de cima. Nome até 80 caracteres.

### acervo_material
O material, só por link (http ou https): a pasta, a unidade dona (pode ser de baixo da dona da pasta), título até 120, descrição até 300, as tags fixas no código (operacionalidade, administrativo, militarismo) e a ordem.

### acervo_nome_adaptado
Outro nome que uma unidade de cima dá à pasta, para ela e as de baixo (um por pasta e unidade). Sai com a pasta.

### acervo_trava
A trava de uma unidade sobre a pasta: a adaptação de nome feita embaixo deixa de valer, mas fica guardada. Uma por pasta e unidade.

### acervo_espalhado
A unidade de cima replica uma pasta ou um material que uma unidade de baixo criou, para as unidades dela o verem; não copia nem muda a dona. Aponta para exatamente um dos dois, a pasta ou o material.

## Quiz da instrução

Migração `0075_quiz` para as seis tabelas.

### quiz_tema (removida)
Um tema do acervo de perguntas, da unidade, com tema-pai opcional. Saiu na `0115_acervo`: o Quiz de teste foi apagado por inteiro (decisão do usuário de 17/12/2026), e o baralho passou a ficar numa pasta do acervo.

### quiz_baralho
Um conjunto de perguntas, numa pasta do acervo (`pasta_id`, desde a `0115_acervo`; antes, num tema). Copiar o baralho de outra unidade guarda a origem (`origem_baralho_id`, `origem_unidade_id`, `copiado_em`).

### quiz_cartao
Uma pergunta: de múltipla escolha (A a D) ou verdadeiro/falso (só A e B), a alternativa certa e o tempo (5 a 120 segundos). Retirar não apaga (`retirado_em`).

### quiz_sessao
Uma partida ao vivo de um baralho: quem conduz, o dia e o horário, a instrução (opcional), o `estado` (sala aberta, pergunta no ar, respostas, placar, pódio, encerrada) e o cartão do momento. Só uma partida aberta por unidade.

### quiz_jogador
Cada militar na partida: a equipe (a guarnição do dia), os pontos e a sequência de acertos.

### quiz_resposta
A resposta de um jogador a um cartão: a alternativa (nula se não respondeu), se acertou, o tempo e os pontos.

## Laboratório

### ferramenta_teste
O que o Laboratório oferece para testar: nome, o que testar, o caminho da tela, a situação (`em_teste`, `encerrada`, `virou_modulo`), início e fim. Migração `0050_laboratorio_ferramentas_e_retorno`.

### retorno_laboratorio
A opinião deixada sobre uma ferramenta: texto, nota de 1 a 5, a tela e o perfil de teste usado. Fica com o nome real e não se altera. Migração `0050_laboratorio_ferramentas_e_retorno`.

### laboratorio_sessao
Quem está dentro do Laboratório agora e com que perfil de teste. Uma por conta. Migração `0049_laboratorio_sessao`.
