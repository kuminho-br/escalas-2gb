# Vídeo: o afastamento e a escala

Vídeo do curso do sistema (trilha do escalante), para o Acervo das Instruções. O roteiro das sete cenas e das falas é da UNIVERSIDADE (24/12/2026). Esta pasta guarda o que grava o vídeo. O arquivo do vídeo fica fora do repositório.

## O que o usuário decidiu (24/12/2026)

- **Formato deitado** (1920 × 1080), como uma tela de computador.
- **O site em tela cheia**, com a legenda numa faixa escura por cima, embaixo.
- **Trilha mais enérgica** que a dos vídeos anteriores.
- **Sem a retificação.** A escala publicada que volta para retificação fica para o vídeo dos estados das escalas. O vídeo é gravado num mês em rascunho.
- **Sem a frase do próximo vídeo** no fechamento.
- Como no vídeo das cotas: a fala vira legenda, sem voz, e as telas são as do site de verdade com dados inventados.

## Como é gravado

1. **A API do vídeo** (`api/servidor-video.ts` e `api/semente-afastamento.ts`). São cópias: para rodar, ficam em `apps/api/.dados/` de uma pasta com a `main`. A API sobe com `SEMENTE=./semente-afastamento.ts ./node_modules/.bin/tsx .dados/servidor-video.ts`, na porta 8787, com um banco PGlite em memória. A cada subida o banco nasce igual, porque a gravação lança os dois afastamentos.
2. **O site**: `pnpm --filter web build`, e `node servidor.mjs <pasta dist>` (porta 5199). O servidor entrega o site e a cena, e repassa `/api` para a API do vídeo.
3. **O Edge sem janela**, com a porta de depuração 9333.
4. **`node render.mjs <pasta dos quadros>`** grava os quadros, 30 por segundo. Com `--so 12,40.5` ou `--cada 9` grava só alguns instantes, para conferir.
5. **`node musica.mjs <toques.json> musica.wav`** gera a trilha, e o ffmpeg junta tudo (o comando está no fim do `render.mjs`).

O roteiro do vídeo está em `roteiro.js`: uma lista de passos em ordem (dizer, clicar, digitar, escolher numa lista, parar o mouse, esperar). O tempo de cada legenda sai do tamanho do texto, 14 letras por segundo. O `cena.js` desenha cada quadro: a legenda, o capítulo, o destaque, o cursor e a câmera, que aproxima nos detalhes pequenos (o aviso, o selo, o traço da Grade). Os cliques acontecem de verdade no site.

O relógio do site fica parado em 24/12/2026 (`relogio.js`). A API usa o relógio do computador: o afastamento só tira serviço que ainda não começou, então a gravação tem de ser feita antes de 05/01/2027, ou o cenário precisa de um mês mais à frente.

## O cenário (tudo inventado)

1ª SB, janeiro de 2027, escala Ordinário em rascunho, vista pelo 2º Sgt FONSECA, gestor da 1ª SB. As quatro equipes do Pronto se revezam, 24 horas a cada quatro dias; o JES fecha as funções que sobram.

| Militar | Serviços no período | Afastamento | Escolha |
|---|---|---|---|
| 3º Sgt SAMPAIO | Pronto A e B em 05/01, 09/01 e 13/01 | Férias, de 04/01 a 15/01 | Lançar e remover serviços |
| 3º Sgt TELES | Pronto A e B em 05/01, 09/01 e 13/01 | Curso, de 04/01 a 15/01 | Lançar e manter serviços |

Os dois são da mesma equipe, e ficam em linhas vizinhas na Grade geral.

## Onde o vídeo se afasta do roteiro da UNIVERSIDADE

- **Cena 2:** entram legendas que não são fala, para o caminho até a ficha ("Entre em Confecção de escalas e abra Militares", "Procure o militar pelo nome ou pela matrícula e abra a ficha").
- **Cena 4:** o marcador da Escala do mês conta por turno. Cada turno mostra "1 removido", e não "2 removidos". O vídeo abre o marcador, que diz quem saiu.
- **Cena 4:** a missão aparece para o gestor, porque a unidade do cenário não tem auxiliar administrativo. A legenda diz a regra inteira: "para os auxiliares administrativos da unidade (sem nenhum, para os gestores)".
- **Cena 4:** entra uma legenda a mais, "O afastamento fica registrado na ficha, com o período".
- **Cenas 4 e 7:** saiu a frase da retificação, por decisão do usuário.
- **Cena 6:** a cor do traço é dita "âmbar", como aparece na tela. O exemplo da dica é o do cenário: "Férias: 4 a 15/1".
- **Cena 6:** entram duas legendas curtas que não são fala: "Clicando de novo, a Grade volta ao normal" e o começo de "Clicando no número de um dia, abre o resumo dele".
- **Cena 7:** saiu a frase do próximo vídeo, por decisão do usuário.
- **A duração** ficou em 4 minutos e 42 segundos, não 6 minutos: a legenda se lê mais depressa do que a fala.
