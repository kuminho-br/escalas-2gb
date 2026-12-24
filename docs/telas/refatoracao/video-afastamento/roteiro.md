# Vídeo: afastamentos do militar

Vídeo do módulo Escalas, para o Acervo das Instruções. O roteiro de partida, com sete cenas e as falas, é da UNIVERSIDADE (24/12/2026); o usuário corrigiu a versão 1 no mesmo dia, e este documento descreve a versão 2. Esta pasta guarda o que grava o vídeo. O arquivo do vídeo fica fora do repositório.

## O que o usuário decidiu (24/12/2026)

Antes da gravação:

- **Formato deitado** (1920 × 1080), como uma tela de computador.
- **O site em tela cheia**, com a legenda numa faixa escura por cima, embaixo.
- **Trilha mais enérgica** que a dos vídeos anteriores.
- **Sem a retificação.** A escala publicada que volta para retificação fica para o vídeo dos estados das escalas. O vídeo é gravado num mês em rascunho.
- **Sem a frase do próximo vídeo** no fechamento.
- Como no vídeo das cotas: a fala vira legenda, sem voz, e as telas são as do site de verdade com dados inventados.

Na revisão da versão 1:

- **Abertura:** "Módulo Escalas" no lugar de "Curso do sistema, trilha do escalante", e o título passa a ser "Afastamentos do militar".
- **O caminho é pela Grade geral:** o clique no nome do militar abre a ficha por cima da Grade. É o caminho mais usado; a versão 1 ia pela tela Militares.
- **O primeiro exemplo é um Curso**, não Férias: o curso costuma ser lançado depois da publicação da escala, e as férias já são conhecidas antes da confecção.
- **Manter ou remover:** o afastamento sempre tira o militar do serviço. Com "remover", a própria escala é alterada. Com "manter", as alocações permanecem e o afastamento justifica a ausência. A versão 1 dizia que "manter" era para o militar que ia trabalhar.
- **O que já começou:** o texto diz, com clareza, que o afastamento não altera o serviço que já passou nem o turno em andamento.
- **A prova é na Grade geral:** o resultado de cada lançamento aparece primeiro na Grade; a Escala do mês vem depois.
- **Sai a frase** "No motivo, nunca escreva diagnóstico".

## Como é gravado

1. **A API do vídeo** (`api/servidor-video.ts` e `api/semente-afastamento.ts`). São cópias: para rodar, ficam em `apps/api/.dados/` de uma pasta com a `main`. A API sobe com `SEMENTE=./semente-afastamento.ts ./node_modules/.bin/tsx .dados/servidor-video.ts`, na porta 8787, com um banco PGlite em memória. A cada subida o banco nasce igual, porque a gravação lança os dois afastamentos.
2. **O site**: `pnpm --filter web build`, e `node servidor.mjs <pasta dist>` (porta 5199). O servidor entrega o site e a cena, e repassa `/api` para a API do vídeo.
3. **O Edge sem janela**, com a porta de depuração 9333.
4. **`node render.mjs <pasta dos quadros>`** grava os quadros, 30 por segundo. Com `--so 12,40.5` ou `--cada 9` grava só alguns instantes, para conferir.
5. **`node musica.mjs <toques.json> musica.wav`** gera a trilha, e o ffmpeg junta tudo (o comando está no fim do `render.mjs`).

O roteiro do vídeo está em `roteiro.js`: uma lista de passos em ordem (dizer, clicar, digitar, escolher numa lista, parar o mouse, esperar). O tempo de cada legenda sai do tamanho do texto, 14 letras por segundo. O `cena.js` desenha cada quadro: a legenda, o capítulo, o destaque, o cursor e a câmera, que aproxima nos detalhes pequenos (o aviso, o selo, o traço da Grade). Os cliques acontecem de verdade no site.

Os blocos da ficha começam recolhidos (`localStorage['ficha:recolhidas']`, que o `cena.js` preenche antes de abrir o site), como fica na tela de quem já usa. O vídeo abre só o bloco Afastamentos.

O relógio do site fica parado em 24/12/2026 (`relogio.js`). A API usa o relógio do computador: o afastamento só tira serviço que ainda não começou, então a gravação tem de ser feita antes de 05/01/2027, ou o cenário precisa de um mês mais à frente.

## O cenário (tudo inventado)

1ª SB, janeiro de 2027, escala Ordinário em rascunho, vista pelo 2º Sgt FONSECA, gestor da 1ª SB. As quatro equipes do Pronto se revezam, 24 horas a cada quatro dias; o JES fecha as funções que sobram. Todos os militares têm o cadastro completo, para a ficha abrir sem aviso de pendência.

| Militar | Serviços no período | Afastamento | Escolha |
|---|---|---|---|
| 3º Sgt SAMPAIO | Pronto A e B em 05/01, 09/01 e 13/01 | Curso, de 04/01 a 15/01 | Lançar e remover serviços |
| 3º Sgt TELES | Pronto A e B em 05/01, 09/01 e 13/01 | LTS, de 04/01 a 15/01 | Lançar e manter serviços |

Os dois são da mesma equipe, e ficam em linhas vizinhas na Grade geral. O tipo do segundo afastamento (LTS) é escolha da DESIGN: o usuário pediu o Curso no primeiro exemplo e não fixou o segundo.

## As cenas

| Nº | Cena | O que mostra |
|---|---|---|
| 1 | Abertura | O assunto do vídeo |
| 2 | Lançar o afastamento | Confecção de escalas, Grade geral, clique no nome, bloco Afastamentos da ficha, tipo e período |
| 3 | A escolha: manter ou remover | A lista dos serviços no período e o que cada botão faz |
| 4 | Remover: a escala muda | O aviso, o registro na ficha e, fechada a ficha, o traço na Grade sem os serviços |
| 5 | Manter: a escala fica como está | O segundo lançamento, pela Grade, e o traço com os serviços no lugar |
| 6 | A Grade geral, lado a lado | Os dois militares em linhas vizinhas, o item Afastado da legenda e o resumo do dia |
| 7 | Na Escala do mês | A vaga livre, o marcador de removidos, o selo do tipo na placa e a missão da vaga aberta |
| 8 | Resumindo | As duas escolhas, de volta na Grade geral |

## Onde o vídeo se afasta do roteiro da UNIVERSIDADE

- **O título e a abertura** são os que o usuário pediu na revisão.
- **O caminho** até a ficha é pela Grade geral, e não pela tela Militares.
- **Os exemplos** são um Curso (removido) e uma LTS (mantida), no lugar de Férias e Curso.
- **Manter ou remover** tem o sentido que o usuário corrigiu: o militar afastado não comparece nos dois casos; muda o que fica na escala.
- **A ordem:** a Grade geral vem logo depois de cada lançamento, e a Escala do mês e a missão vão para uma cena própria, a 7. O roteiro de partida mostrava a Escala do mês primeiro e a Grade só na cena 6.
- **O marcador da Escala do mês** conta por turno. Cada turno mostra "1 removido", e não "2 removidos". O vídeo abre o marcador, que diz quem saiu.
- **A missão** aparece para o gestor, porque a unidade do cenário não tem auxiliar administrativo. A legenda diz a regra inteira: "para os auxiliares administrativos da unidade (sem nenhum, para os gestores)".
- **Legendas a mais**, que não são fala: o caminho até a ficha, "O afastamento fica registrado na ficha, com o período", "Clicando de novo, a Grade volta ao normal" e o começo de "Clicando no número de um dia, abre o resumo dele".
- **A cor do traço** é dita "âmbar", como aparece na tela. O exemplo da dica é o do cenário: "Curso: 4 a 15/1".
- **Saíram** a frase da retificação, a do próximo vídeo e a do diagnóstico, por decisão do usuário.
- **A duração** ficou em 5 minutos e 10 segundos, não 6 minutos: a legenda se lê mais depressa do que a fala.
