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

### instrucao_config
A configuração da unidade: qual função de guarnição é a do adjunto, que registra a instrução do dia. Migração `0057_instrucoes`.

## Quiz da instrução

Migração `0075_quiz` para as seis tabelas.

### quiz_tema
Um tema do acervo de perguntas, da unidade, com tema-pai opcional.

### quiz_baralho
Um conjunto de perguntas de um tema. Copiar o baralho de outra unidade guarda a origem (`origem_baralho_id`, `origem_unidade_id`, `copiado_em`).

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
