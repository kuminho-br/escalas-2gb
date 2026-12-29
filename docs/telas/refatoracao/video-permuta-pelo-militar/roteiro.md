# Vídeo: permuta pedida pelo próprio militar

Vídeo do módulo Minha escala, para o Acervo das Instruções. É o segundo dos dois vídeos sobre permutas; o primeiro, "Permutas pela Grade geral" (`../video-permutas/roteiro.md`), mostra o escalante e o gestor.

O roteiro de partida, com doze cenas e as falas, é da UNIVERSIDADE (28/12/2026). Este documento descreve a versão 1 (4 min 45 s), que espera a revisão do usuário. Esta pasta guarda o que grava o vídeo. O arquivo do vídeo fica fora do repositório.

## O que o usuário decidiu (28/12/2026)

Com a UNIVERSIDADE, antes do roteiro de partida:

- **Celular, em pé** (1080 × 1920): o militar usa a Minha escala sobretudo no celular. É uma exceção ao padrão de produção, que é de desktop.
- **Os três caminhos:** "Já combinei com um militar", "Ver a lista" e "Publicar no mural".
- **Dois pontos de vista:** quem pede e o colega que aceita. O vídeo termina em "Aguardando o gestor"; a autorização está no vídeo da Grade geral.
- **Entram também** o colega que recusa, o "Cancelar pedido", o "Retirar oferta" e o caso em que ninguém pode trocar.

O resto vale como nos outros vídeos: o site de verdade com dados inventados, a fala como legenda, sem voz, a mesma trilha, a abertura só com o cartão do título e a arte do tema, e uma legenda "Resumindo" no fim. Pela pipeline dos vídeos (28/12/2026), a proposta de cenas foi à UNIVERSIDADE, e o usuário revê o vídeo pronto.

## Como é gravado

O palco em pé é o da primeira versão do vídeo de Cotas (21/12/2026, no histórico do git de `../video-cotas/`): o vinho da marca no fundo, a legenda em cima e o celular embaixo, com o site em 390 × 640 ampliado 2,2 vezes. O toque é um dedo, e a lista de opções abre como a do aparelho.

O resto da máquina é a do vídeo "Funções padrão" (`../video-funcoes-padrao/roteiro.md`): as portas 5299, 8887 e 9433, a foto pedida de novo quando o navegador recusa, o `--desde N` e a gravação em pedaços. O que este vídeo tem de seu:

- **O relógio do vídeo é a segunda-feira 04/01/2027,** no site (`relogio.js`) e na API (`api/servidor-video.ts`, que adianta o relógio do processo). A Minha escala abre no mês de hoje: com o relógio do computador, em dezembro, ela abriria vazia.
- **A troca de conta** (o passo `conta`, do vídeo das permutas pela Grade): um cartão cobre o celular, a conta do outro militar entra de verdade e o site abre de novo, num aparelho que não lembra nada da conta anterior. Quatro contas aparecem.
- **Os bastidores.** A resposta do Sd TAVARES à oferta do mural só pode existir depois de a oferta ser publicada, no meio do vídeo. Ela entra pela API, com a conta dele, durante a troca de conta da cena 9.
- **A espera que deixa o tempo andar.** A Minha escala segura o "Enviando…" por meio segundo do relógio dela. Enquanto espera um resultado, o `cena.js` deixa o relógio do site andar até 1,5 segundo, aos poucos.
- **O cenário** (`api/semente-permuta-pelo-militar.ts`) usa da carga de exemplo só os serviços, os turnos e as equipes; a API ganhou o `pedirComo`, para o cenário agir como outro militar.

A versão 1 foi gravada em 29/12/2026 com a `main` no commit `3263ea9`, de uma vez, sem falhas.

## O cenário (tudo inventado)

1ª SB, escala Ordinário de janeiro de 2027 em prévia (a Minha escala não mostra rascunho), vista na segunda-feira 04/01/2027. Sete militares do Pronto, todos combatentes da guarnição Incêndio (ABT), cada um com a própria conta: a troca entre eles é de mesmo serviço, mesma duração e mesma função.

| Militar | Serviços em janeiro | No vídeo |
|---|---|---|
| Sd BRITO | qua 13 e ter 19, Pronto das 8h às 20h | Pede o dia 13 ao Cb FARIAS; pede o dia 19 ao Sd GOMES e cancela |
| Cb FARIAS | sex 15 e ter 26, Pronto das 8h às 20h | Aceita o pedido do Sd BRITO e recusa o do Sd DIAS |
| Sd DIAS | dom 24, Pronto das 8h às 20h | Já tinha pedido o dia 26 ao Cb FARIAS, antes da gravação |
| Sd GOMES | qui 21, Pronto das 8h às 20h | Aparece na lista do Sd BRITO |
| Sd LOPES | seg 18, Pronto das 20h às 8h; sáb 23, Prevenção em evento das 14h às 20h | Publica o dia 18 no mural e escolhe o Sd NERY; publica o dia 23 e retira |
| Sd NERY | qua 20, Pronto das 20h às 8h | Responde à oferta |
| Sd TAVARES | sex 22, Pronto das 20h às 8h | Responde à oferta, nos bastidores |

"Prevenção em evento" é um serviço de PJES de 6 horas criado para o caso em que ninguém pode trocar: só o Sd LOPES o tem no mês.

O que o vídeo grava: as permutas 2/2027 (Sd BRITO e Cb FARIAS, aceita, aguardando o gestor), 3/2027 (Sd BRITO e Sd GOMES, cancelada) e 4/2027 (Sd LOPES e Sd NERY, pelo mural, aguardando o gestor); a recusa da 1/2027 (Sd DIAS); e a oferta do dia 23, retirada.

## As cenas

| Cena | Quem | O que aparece | Legendas |
|---|---|---|---|
| Abertura | | O cartão com o título e a arte do tema: dois serviços que trocam de lugar | (sem legenda) |
| 1. Onde fica | Sd BRITO | A Minha escala, o botão "Permuta" do próximo serviço e a janela com os dois caminhos | "Precisa trocar um serviço? Você mesmo pede, pelo celular." / "O colega aceita, e o gestor autoriza." / "Na Minha escala, aba Serviços, cada serviço de hoje em diante tem o botão Permuta." / "Dois jeitos de trocar: com quem você já combinou, ou procurando quem pode." |
| 2. Já combinei com um militar | Sd BRITO | A lista "Militar", o serviço do Cb FARIAS, o motivo, "Enviar pedido" e a etiqueta "Em permuta" | "Toque em “Já combinei com um militar”." / "Escolha o militar. Só aparece quem tem um serviço que pode trocar com o seu." / "O sistema mostra o serviço dele que troca com o seu. Toque nele." / "Escreva o motivo: ele é sempre obrigatório." / "Toque em “Enviar pedido”." / "O pedido vai ao Cb FARIAS. Ele aceita ou recusa; aceito, o pedido vai ao gestor da unidade." / "No lugar do botão, a etiqueta mostra que o serviço está em permuta." |
| 3. O colega aceita | Cb FARIAS | O aviso da tela inicial, a aba Permutas, "Aceitar", "Confirmar o aceite" e o carimbo "Aceita" | "Agora, o outro lado: o Cb FARIAS, que recebe o pedido." / "Quem recebe um pedido vê o aviso logo na tela inicial." / "Em “Esperando você”, cada pedido mostra o serviço que você deixa, o que você assume e o motivo." / "Para aceitar, toque em Aceitar." / "O sistema pede a confirmação: aceito, o pedido vai ao gestor, e só ele desfaz." / "Aceito. O pedido foi ao gestor da unidade." |
| 4. O colega recusa | Cb FARIAS | "Recusar" no pedido do Sd DIAS e o carimbo "Recusada" | "Não quer trocar? Toque em Recusar." / "O pedido é recusado na hora, e quem pediu é avisado." |
| 5. Acompanhar o pedido | Sd BRITO | A aba Permutas: "Aguardando o gestor" | "De volta a quem pediu: o Sd BRITO." / "A aba Permutas mostra em que pé está cada pedido." / "O Cb FARIAS aceitou: agora o pedido aguarda o gestor." |
| 6. Ver a lista e cancelar | Sd BRITO | O dia 19, "Buscar quem pode trocar", "Ver a lista", o pedido ao Sd GOMES e o "Cancelar pedido" | "Sem ninguém combinado? Abra o serviço e toque em Permuta." / "Toque em “Buscar quem pode trocar” e, depois, em “Ver a lista”." / "A lista mostra todos os serviços que podem trocar com o seu, com o militar de cada um." / "Escolha um, escreva o motivo e envie o pedido." / "Mudou de ideia? Enquanto o gestor não autoriza, você cancela o pedido." / "O pedido fica como cancelado por você, e o serviço volta a ficar livre." |
| 7. Publicar no mural | Sd LOPES | "Publicar no mural", a nota dos 6 militares, o motivo e "Oferta publicada" | "Outro jeito de pedir: o mural. Quem publica é o Sd LOPES." / "No serviço, toque em Permuta, em “Buscar quem pode trocar” e em “Publicar no mural”." / "A oferta chega a todos que podem trocar com este serviço: aqui, a 6 militares." / "Escreva o motivo e toque em Publicar." / "Quem topar responde com um serviço dele, e você escolhe entre as respostas." |
| 8. Responder à oferta | Sd NERY | O aviso "1 oferta no mural", o Mural e a janela "Oferecer um serviço a Sd LOPES" | "Um dos militares que podem trocar: o Sd NERY." / "Quem pode trocar vê o aviso da oferta na Minha escala." / "No Mural aparecem o serviço oferecido e o motivo de quem publicou." / "Para responder, toque em “Oferecer um serviço meu”." / "Escolha o serviço que você deixa no lugar. Não precisa de motivo: vale o de quem publicou." / "Se o Sd LOPES escolher a sua resposta, o pedido vai direto ao gestor." |
| 9. Escolher a resposta | Sd LOPES | As duas respostas, "Escolher", "Confirmar" e o carimbo "Fechada" | "De volta a quem publicou: o Sd LOPES." / "Na aba Permutas, a oferta mostra quem respondeu." / "Dois militares responderam. Você escolhe um." / "O seu aceite e o dele já estão dados: confirmada a escolha, o pedido vai direto ao gestor." / "A oferta fecha com o Sd NERY, e os outros são avisados de que ela foi fechada." |
| 10. Ninguém pode trocar | Sd LOPES | O serviço de 6 horas, a janela "Ninguém pode trocar com este serviço agora.", a oferta publicada e o "Retirar oferta" | "E quando ninguém tem um serviço que troque com o seu?" / "A janela diz o que entra: serviços iguais, de mesma duração e na mesma função." / "Mesmo assim, dá para publicar no mural: se alguém passar a poder trocar, a oferta chega a ele." / "Não precisa mais? Na aba Permutas, toque em “Retirar oferta”." / "A oferta sai do mural." |
| 11. Resumindo | Sd LOPES | Uma legenda só; o destaque passa pelas duas abas e pára no pedido que aguarda o gestor | "Resumindo: na Minha escala, toque em Permuta no serviço. Peça a quem você combinou, pela lista ou pelo mural. O colega aceita, e o gestor autoriza." |

## Onde o vídeo se afasta do roteiro da UNIVERSIDADE

- **A abertura** é só o cartão, com "Minha escala", o título e a arte do tema. A fala de abertura virou as duas primeiras legendas, já sobre a tela.
- **O Cb FARIAS chega à aba Permutas pelo "Ver" da tela inicial.** O toque leva direto para lá; a faixa com o sino dentro da Minha escala não chega a aparecer para ele. Ela aparece na cena 8, para o Sd NERY ("1 oferta no mural").
- **A resposta do Sd TAVARES entra no meio da gravação,** e não antes dela: a oferta a que ele responde só passa a existir na cena 7.
- **O Cb FARIAS tem dois serviços** (os dias 15 e 26): o pedido do Sd DIAS, que já esperava por ele, precisa de um serviço que não seja o do pedido do Sd BRITO.
- **O serviço de 6 horas** chama-se "Prevenção em evento". O roteiro de partida dizia só "um PJES de 6 h".
- **Os motivos** são "Consulta médica.", "Curso.", "Aniversário do meu filho." e "Compromisso de família."
- **Não são lidos na legenda:** os passos "Militar › Serviço dele › Motivo" do alto da janela, a frase "O motivo é sempre obrigatório, e o outro militar sempre aceita." (o motivo é dito ao escrever), o "Voltar" da confirmação e a lista das situações da aba Permutas (aparecem "Aguardando o gestor", "Cancelada por você", "Oferta aberta", "Fechada" e "Retirada").
- **O resumo** é uma legenda só, em frase, e não a lista de seis itens.
- **Os nomes entre aspas** nas legendas são os de botões e seções com mais de uma palavra, que se confundiriam com a frase ("Já combinei com um militar", "Esperando você").
