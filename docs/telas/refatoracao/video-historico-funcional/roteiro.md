# Vídeo: histórico funcional do militar

Vídeo do módulo Pecúlio, para o Acervo das Instruções. O roteiro de partida, com sete cenas e as falas, é da UNIVERSIDADE (25/12/2026); o usuário terminou a modelagem com a DESIGN no mesmo dia. A versão 1 foi aprovada em 26/12/2026. Este documento descreve a versão 2, de 28/12/2026, que espera a revisão dele: nela o clique no sumário da ficha aparece, e as legendas e as cenas são as mesmas. Esta pasta guarda o que grava o vídeo. O arquivo do vídeo fica fora do repositório.

O formato é o do vídeo "Afastamentos do militar" (`../video-afastamento/roteiro.md`): deitado (1920 × 1080), o site de verdade em tela cheia com dados inventados, a fala como legenda numa faixa escura embaixo, sem voz, e a mesma trilha.

## O que o usuário decidiu (25/12/2026)

Com a UNIVERSIDADE:

- **Módulo Pecúlio:** o vídeo é para quem cuida do Pecúlio da unidade, que é quem registra as mudanças.
- **Só a ficha:** o efeito da mudança na escala (pré-escala, Grade geral) fica fora.
- **O exemplo é uma transferência:** o militar muda de lotação a partir de uma data.

Com a DESIGN:

- **A abertura é só o título.** A explicação começa na cena seguinte; a fala de abertura do roteiro de partida repetia o que vinha logo depois.
- **Os cinco campos, um por vez:** uma legenda e um destaque para cada um.
- **O vídeo começa dentro do módulo,** no Pecúlio da unidade, como o de Afastamentos.
- **Ficam fora** o "Apagar" (só do administrador, na fase de testes) e a ficha que abre por cima da Grade geral.

## Como é gravado

A máquina é a do vídeo de Afastamentos, copiada para esta pasta; os passos de 1 a 5 de lá valem aqui, com `SEMENTE=./semente-historico.ts`. O que muda:

- **O cenário** (`api/semente-historico.ts`) parte da carga de exemplo do projeto.
- **O `cena.js`** abre o site já no Pecúlio da unidade (`/peculio`), com a 1ª SB como unidade de trabalho.
- **O relógio do site** (`relogio.js`) fica parado às 9 h do dia da gravação, e não num dia fixo: a API carimba a mudança gravada com o relógio do computador ("por … em …"), e o dia tem de ser o mesmo nos dois. A gravação tem de ser feita antes de 04/01/2027, a data da transferência; depois disso a mudança já nasce valendo, e o cenário precisa de uma data mais à frente.
- **O clique no sumário da ficha** é só o desenho do clique: no site ele rola a tela com a animação do navegador, que não obedece ao relógio do vídeo; a tela desce no passo seguinte, no ritmo da gravação. O item "Histórico funcional" fica no pé da tela, atrás da faixa da legenda: na versão 2 a câmera chega perto do sumário nesse passo.
- **A guarda da faixa** (versão 2): o clique ou o destaque que ficaria atrás da faixa da legenda, ou fora do quadro, vira falha da gravação.
- **Quem registrou e quando:** a ficha lê da auditoria. O cenário acrescenta uma linha de auditoria a cada período antigo, com o autor e a data inventados.

A versão 1 foi gravada em 26/12/2026 com a `main` no commit `307e277`, que já tem a seção com o nome "Histórico funcional" e o botão "Linha do tempo" (6.308.1). A versão 2 foi gravada em 28/12/2026 com a `main` no commit `ae2e321`.

## O cenário (tudo inventado)

A 1ª SB da carga de exemplo, vista pelo 2º Sgt FONSECA, gestor do 2º GB. Ele cuida do Pecúlio das seções do grupamento, e por isso a árvore da lotação mostra a 1ª SB e a 2ª SB. Quem cuida do Pecúlio só da 1ª SB não vê a 2ª SB na árvore, e não conseguiria registrar esta transferência.

O 3º Sgt AMARAL está na 1ª SB, Equipe Alfa, Pronto, QBMG, Ativa. O histórico dele:

| A partir de | O que mudou | Quem registrou |
|---|---|---|
| 02/03/2023 | Primeiro registro: DA, ADM, sem equipe, QBMG, Ativa | 2º Sgt, em 02/03/2023 |
| 01/03/2025 | Lotação DA → 1ª SB; equipe sem equipe → Delta; jornada ADM → Pronto | ST, em 26/02/2025 |
| 10/08/2026 | Equipe Delta → Alfa | ST, em 07/08/2026 |
| 04/01/2027 | **Gravada no vídeo:** lotação 1ª SB → 2ª SB; equipe Alfa → Bravo | 2º Sgt FONSECA, no dia da gravação |

As equipes (Alfa, Bravo, Charlie e Delta) são as da corporação, iguais em toda unidade; a 2ª SB não precisa de cadastro próprio.

## As cenas

| Nº | Cena | O que mostra |
|---|---|---|
| | Abertura | O cartão com "Módulo Pecúlio" e o título |
| 1 | Onde fica | Pecúlio da unidade, clique no militar, a ficha, a seção Histórico funcional e o quadro "Hoje, desde 10/08/2026" |
| 2 | Os cinco campos | Lotação, equipe, jornada, quadro e situação, um destaque para cada |
| 3 | A linha do tempo | O botão "Linha do tempo"; as mudanças da mais nova para a mais antiga; o que mudou, quem registrou e quando; a chegada à 1ª SB, com três dados de uma vez; o primeiro registro |
| 4 | Registrar a transferência | "Alterar situação"; a lotação escolhida na árvore; a equipe em branco e o aviso da pré-escala; a equipe Bravo; "A partir de" em 04/01/2027; a frase do alto da janela |
| 5 | Ainda não vale | "Salvar"; a mudança no alto da linha do tempo, com a marca "Ainda não vale"; o quadro "Hoje" igual; "Editar" e "Cancelar", sem clicar |
| 6 | Resumindo | Uma legenda só; o destaque passa pelo quadro "Hoje", pelo botão "Alterar situação" e pela linha do tempo |

## Onde o vídeo se afasta do roteiro da UNIVERSIDADE

- **A abertura** não tem fala, só o título. A ideia de que o dado anterior não se perde foi para a cena da linha do tempo.
- **A equipe em branco:** o roteiro dizia "porque as equipes são de cada unidade". Não é o que o sistema faz hoje: as equipes são as da corporação, e a janela só limpa o campo quando a lotação muda. A legenda ficou "Ao trocar a lotação, a equipe fica em branco" e "Escolha a equipe do militar na unidade nova".
- **O quadro:** o roteiro citava "QBMG, QOBM e os outros". O sistema tem QOC, QOA e QBMG; a legenda ficou "o do posto do militar, como o QBMG das praças".
- **A situação:** "Ativa, ou outra da lista, como Agregado e Reserva", no lugar de "Ativa ou outra do cadastro".
- **Quem grava** é gestor do 2º GB, e não quem cuida do Pecúlio só da 1ª SB (ver O cenário).
- **O relógio** é o do dia da gravação (26/12/2026, como no roteiro, mas por coincidência).
- **Legendas a mais:** a data do quadro "Hoje", a chegada à 1ª SB com três dados de uma vez, o aviso da pré-escala dito por inteiro, e o quadro "Hoje" que continua igual depois de salvar.
- **A frase da janela** que o vídeo destaca é a que a tela tem: "A situação atual termina no dia anterior ao escolhido. No mesmo dia do período aberto, ele é substituído." A legenda fala só da primeira parte.
- **O resumo** é uma frase só, na ordem quadro "Hoje", "Alterar situação" e linha do tempo, para o destaque descer a tela uma vez.
- **A duração** ficou em 2 minutos e 43 segundos, abaixo dos 3 a 4 minutos previstos: a legenda se lê mais depressa do que a fala.
