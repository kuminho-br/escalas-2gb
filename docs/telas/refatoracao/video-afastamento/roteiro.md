# Vídeo: afastamentos do militar

Vídeo do módulo Escalas, para o Acervo das Instruções. O roteiro de partida, com sete cenas e as falas, é da UNIVERSIDADE (24/12/2026); o usuário corrigiu as versões 1, 2 e 3 no mesmo dia, e este documento descreve a versão 4, que ele aprovou em 25/12/2026. Esta pasta guarda o que grava o vídeo. O arquivo do vídeo fica fora do repositório.

## O que o usuário decidiu (24/12/2026)

Antes da gravação:

- **Formato deitado** (1920 × 1080), como uma tela de computador.
- **O site em tela cheia**, com a legenda numa faixa escura por cima, embaixo.
- **Trilha mais enérgica** que a dos vídeos anteriores.
- **Sem a retificação.** A escala publicada que volta para retificação fica para o vídeo dos estados das escalas.
- **Sem a frase do próximo vídeo** no fechamento.
- Como no vídeo das cotas: a fala vira legenda, sem voz, e as telas são as do site de verdade com dados inventados.

Na revisão da versão 1:

- **Abertura:** "Módulo Escalas" no lugar de "Curso do sistema, trilha do escalante", e o título passa a ser "Afastamentos do militar".
- **O caminho é pela Grade geral:** o clique no nome do militar abre a ficha por cima da Grade. É o caminho mais usado; a versão 1 ia pela tela Militares.
- **O primeiro exemplo é um Curso**, não Férias: o curso costuma ser lançado depois da publicação da escala, e as férias já são conhecidas antes da confecção.
- **Manter ou remover:** o afastamento sempre tira o militar do serviço. Com "remover", a própria escala é alterada. Com "manter", as alocações permanecem e o afastamento justifica a ausência. A versão 1 dizia que "manter" era para o militar que ia trabalhar.
- **O que já começou:** o texto diz, com clareza, que o afastamento não altera o serviço que já passou nem o turno em andamento.
- **A prova é na Grade geral:** o resultado de cada lançamento aparece na Grade.
- **Sai a frase** "No motivo, nunca escreva diagnóstico".

Na revisão da versão 2:

- **O Curso é o exemplo de manter**, e as **Férias, de 1º a 15, o de remover.**
- **Entra o PDF do Efetivo do dia:** o que o documento mostra quando alguém está afastado e continua na escala.
- **Saem** a frase "Os colegas de equipe continuam com os deles", o clique no item Afastado da legenda, o clique no número do dia (os dois são assunto do vídeo da Grade geral), tudo o que era da Escala do mês, a exceção do expediente e a missão criada para os auxiliares.

Na revisão da versão 3:

- **O vídeo começa dentro do módulo Escalas**, e não na tela inicial do sistema.
- **Sai a frase** "O caminho mais curto é pela Grade geral".
- **O resumo final encolhe:** estava longo e repetia o que o vídeo já tinha dito. Fica uma recapitulação rápida, numa legenda só.

## Como é gravado

1. **A API do vídeo** (`api/servidor-video.ts` e `api/semente-afastamento.ts`). São cópias: para rodar, ficam em `apps/api/.dados/` de uma pasta com a `main`. A API sobe com `SEMENTE=./semente-afastamento.ts ./node_modules/.bin/tsx .dados/servidor-video.ts`, na porta 8787, com um banco PGlite em memória. A cada subida o banco nasce igual, porque a gravação lança os dois afastamentos.
2. **O site**: `pnpm --filter web build`, e `node servidor.mjs <pasta dist>` (porta 5199). O servidor entrega o site e a cena, e repassa `/api` para a API do vídeo.
3. **O Edge sem janela**, com a porta de depuração 9333.
4. **`node render.mjs <pasta dos quadros>`** grava os quadros, 30 por segundo. Com `--so 12,40.5` ou `--cada 9` grava só alguns instantes, para conferir.
5. **`node musica.mjs <toques.json> musica.wav`** gera a trilha, e o ffmpeg junta tudo (o comando está no fim do `render.mjs`).

O roteiro do vídeo está em `roteiro.js`: uma lista de passos em ordem (dizer, clicar, digitar, escolher numa lista, parar o mouse, esperar). O tempo de cada legenda sai do tamanho do texto, 14 letras por segundo. O `cena.js` desenha cada quadro: a legenda, o capítulo, o destaque, o cursor e a câmera, que aproxima nos detalhes pequenos (o aviso, o traço da Grade, as linhas do PDF). Os cliques acontecem de verdade no site.

O `cena.js` abre o site já dentro do módulo Escalas, na tela em que ele abre (o Efetivo do dia), e prepara o navegador antes, como fica na tela de quem já usa:

- os blocos da ficha começam recolhidos (`localStorage['ficha:recolhidas']`), e o vídeo abre só o bloco Afastamentos;
- o Efetivo do dia abre no dia 5 de janeiro (`localStorage['efetivo-por-dia:ultimo-dia']`), um dia em que os dois militares têm serviço.

**A folha do PDF** (`efetivo-do-dia.png`) é a primeira página do PDF que o próprio sistema gerou neste cenário, com o curso já lançado: Efetivo do dia de 05/01/2027, "Gerar PDF", "Baixar o PDF", e a página transformada em imagem (pdf.js, escala 3). No vídeo, o clique em "Gerar PDF" é de verdade; o de "Baixar o PDF" abre essa imagem por cima do site, como num leitor de PDF, em vez de baixar o arquivo. Mudou o cenário, a imagem tem de ser tirada de novo.

O relógio do site fica parado em 24/12/2026 (`relogio.js`). A API usa o relógio do computador: o afastamento só tira serviço que ainda não começou, então a gravação tem de ser feita antes de 01/01/2027, ou o cenário precisa de um mês mais à frente.

## O cenário (tudo inventado)

1ª SB, janeiro de 2027, escala Ordinário publicada em 20/12/2026, vista pelo 2º Sgt FONSECA, gestor da 1ª SB. As quatro equipes do Pronto se revezam, 24 horas a cada quatro dias; o JES fecha as funções que sobram. Todos os militares têm o cadastro completo, para a ficha abrir sem aviso de pendência.

| Militar | Serviços no período | Afastamento | Escolha |
|---|---|---|---|
| 3º Sgt SAMPAIO | Pronto A e B em 05/01, 09/01 e 13/01 | Curso, de 04/01 a 15/01 | Lançar e manter serviços |
| 3º Sgt TELES | Pronto A e B em 01/01, 05/01, 09/01 e 13/01 | Férias, de 01/01 a 15/01 | Lançar e remover serviços |

Os dois são da mesma equipe, e ficam em linhas vizinhas na Grade geral. No dia 5, o SAMPAIO é o motorista da guarnição Incêndio: é a função que o PDF mostra como "(vago)".

**A escala está publicada** porque o Efetivo do dia, e o PDF dele, só existem fora do rascunho. Por isso as férias do segundo exemplo, que removem serviços de uma escala publicada, deixam a escala em retificação no sistema. A Grade geral não mostra esse estado, e o vídeo não fala dele, como o usuário decidiu.

## As cenas

| Nº | Cena | O que mostra |
|---|---|---|
| 1 | Abertura | O assunto do vídeo, já dentro do módulo Escalas |
| 2 | Lançar o afastamento | No menu do módulo, Grade geral; clique no nome, bloco Afastamentos da ficha, tipo e período |
| 3 | A escolha: manter ou remover | A lista dos serviços no período e o que cada botão faz |
| 4 | Manter: a escala fica como está | O curso: o aviso, o registro na ficha e, fechada a ficha, o traço na Grade com os serviços no lugar |
| 5 | No PDF do Efetivo do dia | Efetivo do dia 5, "Gerar PDF" e a folha: a função "(vago)" e a linha "saiu SAMPAIO (Curso)" |
| 6 | Remover: a escala muda | As férias: o segundo lançamento, pela Grade, e o traço sem os serviços |
| 7 | Resumindo | Uma legenda só, com as duas escolhas lado a lado na Grade geral |

## Onde o vídeo se afasta do roteiro da UNIVERSIDADE

- **O título e a abertura** são os que o usuário pediu na revisão.
- **O caminho** até a ficha é pela Grade geral, e não pela tela Militares.
- **Os exemplos** são um Curso mantido e Férias removidas. O roteiro de partida tinha Férias removidas e um Curso mantido "porque o militar ia trabalhar".
- **Manter ou remover** tem o sentido que o usuário corrigiu: o militar afastado não comparece nos dois casos; muda o que fica na escala.
- **A ordem:** primeiro o caso de manter, depois o de remover, cada um seguido da Grade geral.
- **Entrou** o PDF do Efetivo do dia, que o roteiro de partida não tinha.
- **Saíram**, por decisão do usuário: a Escala do mês inteira (a vaga livre, o marcador de removidos, o selo do tipo na placa), a missão da vaga aberta, a exceção do expediente, o item Afastado da legenda, o resumo do dia, a frase da retificação, a do próximo vídeo e a do diagnóstico.
- **Legendas a mais**, que não são fala: o caminho até a ficha, "O afastamento fica registrado na ficha, com o período" e as do PDF.
- **A cor do traço** é dita "âmbar", como aparece na tela. O exemplo da dica é o do cenário: "Curso: 4 a 15/1".
- **O resumo** é uma legenda só, e não a recapitulação em quatro falas.
- **A duração** ficou em 3 minutos e 48 segundos, não 6 minutos: a legenda se lê mais depressa do que a fala, e saíram três assuntos e o resumo longo.
