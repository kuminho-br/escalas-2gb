# Vídeo: as formas de escalar (o mapa que aponta)

Vídeo do módulo Escalas, para o Acervo das Instruções. É o mapa das formas de pôr um militar na escala: em cada situação do escalante, qual tela usar. Os detalhes de cada tela ficam nos vídeos próprios, que aparecem num selo. Tem 3 min 42 s.

A versão 1 está gravada, à espera da revisão do usuário. Esta pasta guarda o que grava o vídeo. O arquivo do vídeo fica fora do repositório.

O formato é o padrão de produção dos vídeos (decisão do usuário de 28/12/2026): deitado (1920 × 1080), o site de verdade em tela cheia com dados inventados, a fala como legenda numa faixa escura embaixo, sem voz, e a mesma trilha. A abertura traz a arte do tema: quatro caminhos que chegam à mesma vaga.

O roteiro de partida é da UNIVERSIDADE (29/12/2026), em `C:/projetos/escalas-2gb-universidade/.videos/alocacao-de-militares/roteiro.md`. Ela ajustou as falas à tela de verdade no mesmo dia, depois do levantamento do código.

## O que o usuário decidiu (29/12/2026, pelo roteiro da UNIVERSIDADE)

- **Mapa que aponta:** cada forma aparece rápido, com o "quando usar" e o selo do vídeo que a detalha. O vídeo não repete os detalhes.
- **As formas que entram:** a pré-escala com as funções padrão; a Escala do mês e o Efetivo do dia; a Grade, pelo painel do dia e pelo "Em lote". A escala dos oficiais fica de fora.
- **Entra o "por que ele não aparece?",** com as saídas.
- **O fio são as situações do escalante:** cada capítulo tem no título o que ele diria.

## Como é gravado

A máquina é a do vídeo "Painel do mês" (`../video-painel-do-mes/roteiro.md`), copiada para esta pasta. O que muda:

- **Três telas num vídeo só.** A gravação troca de tela pelo menu do lado (Escala do mês, Efetivo do dia, Grade geral), como o escalante faz. O navegador começa com fevereiro de 2027 como mês de trabalho, e o Efetivo do dia e a Grade abrem nele.
- **O selo "Vídeo: …"** (`R.selo`): o nome dos vídeos que detalham a forma mostrada, no alto da faixa da legenda, à direita. É desenhado pela cena; não existe no site.
- **O quadro do fim** (`quadro: true` no passo): a tabela "Situação / Onde", também desenhada pela cena, por cima do site.
- **As janelas do meio da tela sobem um pouco** (uma regra de estilo posta pela gravação): a faixa da legenda cobre o pé da tela, e o rodapé da janela e o aviso da cota ficariam atrás dela.
- **A pré-escala é gerada de verdade** dentro do vídeo; a gravação espera o servidor gravar (o tempo do vídeo não anda enquanto espera).
- **O gravador espera a cena carregar** antes de começar, em vez de uma espera fixa.
- **O contador da faixa do lote** leva a mesma regra de estilo do vídeo "Grade geral 3", para não se espremer na largura do vídeo.

A API sobe da pasta `apps/api` de uma cópia da `main`, com os três arquivos de `api/` copiados para `.dados/`: `RELOGIO=2027-01-20 SEMENTE=./semente-formas-de-escalar.ts ./node_modules/.bin/tsx .dados/servidor-video.ts`.

O vídeo foi gravado em 29/12/2026 com a `main` no commit `ae2e321`.

## O cenário (tudo inventado)

1ª SB, escala Ordinário (Pronto, JES e Saldo), fevereiro de 2027 em rascunho e ainda sem a pré-escala. Parte do cenário do vídeo "A tela Escala do mês" (DESIGN 2). As guarnições e as funções têm os nomes do vídeo "Funções padrão", e o posto é escrito como lá. A Delta tira o dia 1º; a Alfa, os dias 2, 6, 10…

| O que | Como | Para que |
|---|---|---|
| As funções padrão | Todos têm, menos o Sd SALES (Bravo) | A pré-escala põe cada um na sua vaga |
| A falta da Alfa | Seis militares para sete vagas: falta o segundo socorrista do Resgate | As vagas que a Escala do mês completa |
| Sem função | O Sd SALES entra no turno sem função, e o segundo socorrista da Bravo fica vago | O arraste na Escala do mês (dia 3, de dia) e no Efetivo do dia (dia 3, à noite) |
| O afastado | Sd DANTAS (Alfa, combatente do Incêndio), de férias de 10 a 19/02 | A vaga vazia do dia 10, o rodapé e o aviso da Grade |
| Quem marcou o voluntariado | Cb FARIAS e Sd VIANA no dia 2; Sd SOUTO no dia 10 | Quem a janela mostra de saída |
| Quem não marcou | Sd GOMES e outros voluntários | A lista com a chave desmarcada |
| O choque | Sd LOPES no Bioma do dia 10, das 8h às 16h | A aba "Em choque" e o "Tirar de Bioma e escalar aqui" |
| O expediente | O Adm (St TAVARES, 3º Sgt CHAVES, Sd BRITO e quem grava) nos dias úteis; o Saldo está na escala | A aba "Em choque" e o "Tirar do expediente e escalar aqui" |
| O externo | Sd AMARAL, da 2ª SB, trazido para a 1ª SB | A aba "Externos" |
| A cota do JES | 12 em fevereiro, com 8 já lançados à noite, do dia 21 ao 28 | Com o da Escala do mês e os três do lote, a cota acaba: a recusa |
| O dia do acúmulo | Quinta, 18: ninguém livre marcou o voluntariado | A janela abre na aba "Acumulando" |
| Quem grava | 2º Sgt FONSECA, auxiliar administrativo, com o nível de acesso de escalante | |

## As cenas

| Cena | Na tela | Legendas | Selos |
|---|---|---|---|
| Abertura | O cartão "As formas de escalar", com os quatro caminhos | | |
| 1. "Vou montar o mês" | Escala do mês vazia; "Gerar pré-escala"; a equipe do dia 1 (Delta); o resumo; "Gravar pré-escala"; o dia 1 cheio | "Há várias formas de pôr um militar na escala. Cada uma serve para uma situação. Veja qual usar em cada caso." / "Para começar o mês, a pré-escala põe cada equipe nos dias dela e o Administrativo no expediente." / "Com as funções padrão, cada um já entra na sua guarnição e na sua função." / "O mês já nasce com cada equipe nos dias dela." | Funções padrão; O ciclo de vida da escala |
| 2. "Faltam vagas no mês" | "Ocultar guarnições completas"; o encaixe vazio do dia 2; a janela "Escolher militar"; o Cb FARIAS; o arraste do Sd SALES no dia 3 | "Para completar as vagas, vá à Escala do mês: oculte as completas e clique no encaixe vazio." / "A janela mostra só quem pode ocupar a vaga." / "Para pôr numa vaga quem já está no turno, arraste a placa." | A tela Escala do mês |
| 3. "Quero ajustar um dia" | Efetivo do dia; o calendário escolhe o dia 3; o Sd SALES vai para a vaga da noite; o Sd NEVES solto sobre o Sd PRADO; "Trocar os dois?" e "Cancelar" | "Para acertar um dia, o Efetivo do dia mostra cada guarnição hora a hora." / "Quem está sem função vai para a vaga com um arraste." / "Soltou numa vaga ocupada? A tela pergunta se os dois trocam de lugar." | A tela Efetivo do dia |
| 4. "Faltou um, e alguém já está no turno" | Escala do mês, dia 18; a aba "Acumulando"; o Sd MOURA acumula; o selo cinza nas duas placas | "Se ninguém livre serve, quem já está no turno pode acumular a vaga." / "A placa ganha um selo cinza com a outra vaga dele." | O acúmulo de funções |
| 5. "Quero mexer num militar" | Grade geral; a linha e o painel do dia do 3º Sgt CHAVES; o Expediente; o Sd DANTAS de férias e o aviso do "Adicionar serviço neste dia" | "Para mexer em um militar, a Grade mostra o mês dele numa linha." / "O painel do dia escala, troca ou remove." / "É pela Grade que se lança e se tira o serviço sem escala, como o Expediente." / "Na Grade, até o afastado pode ser escalado: a tela avisa, e a decisão é sua." | Grade geral 3 · Mexer na Grade |
| 6. "Vou lançar vários de uma vez" | "Em lote"; o serviço JES; três cliques (Sd VIANA, 14; Sd COSTA, 19; Sd NOVAES, 23); "Feitos neste lote: 3. Resta da cota: 0."; "Concluir" | "Para lançar muitos PJES, diárias ou JES, use o Em lote: escolha uma vez o serviço e só clique nas células." / "A faixa conta o que resta da cota." | Grade geral 3 · Mexer na Grade; Cotas |
| 7. "Ninguém aparece para a vaga" | Escala do mês, dia 10, a vaga do Sd DANTAS: a aba "Em choque"; a chave do voluntariado desmarcada e marcada; o rodapé; as abas; o clique no Sd SOUTO e a recusa da cota | "Nem todo mundo que falta está fora. Quem tem outro serviço no horário, ou expediente, está na aba Em choque." / "Quem não marcou o voluntariado aparece quando você desmarca a chave." / "Os outros ficam de fora, e o rodapé conta quantos e por quê: afastado, sem ser voluntário PJES, já escalado neste horário…" / "O militar do Pronto só aparece nos dias da equipe dele." / "E a cota também conta: quando acaba, a janela diz onde aumentar." | Habilitações e CNH; Cotas; Afastamentos |
| 8. As saídas | A mesma janela: a frase de quem não marcou; "Tirar de Bioma e escalar aqui"; "Tirar do expediente e escalar aqui"; o Sd AMARAL na aba "Externos". O mouse só passa | "Algumas regras têm saída: escalar quem não marcou o voluntariado, combinando com ele; tirar de outro serviço que choca; tirar do expediente; ou chamar um externo trazido de outra unidade." | |
| 9. Resumindo | O quadro "Situação / Onde" | "O escalante nunca fica preso: o sistema avisa, mas a escala é sua." | |

O rodapé da janela do dia 10 diz: "Ficaram de fora 16: 14 sem ser voluntários PJES, 1 afastado, 1 já escalado neste horário". A recusa diz: "A cota de JES em fevereiro de 2027 acabou. Para escalar mais, aumente a cota na tela Cotas."

## Onde o vídeo se afasta do roteiro da UNIVERSIDADE

Os cinco primeiros pontos ela já aceitou em 29/12/2026, com as falas novas.

- **O rodapé "Ficaram de fora" traz só contagens por motivo,** sem nomes. Vários motivos da lista do roteiro nunca chegam a ele: quem está em choque ou de expediente vai para a aba "Em choque", quem não marcou o voluntariado aparece com a chave desmarcada, e "Não é o dia da equipe" não é mostrado. A cena 7 foi refeita com esse fio.
- **"Escalar mesmo assim: …" não é texto visível:** o cartão diz "Escolher". Desmarcar a chave troca a lista (mostra só quem não marcou).
- **O selo cinza do acúmulo mostra só a outra vaga** ("Combatente Incêndio"); "acumula com" não aparece escrito.
- **A recusa da cota aparece dentro da janela "Escolher militar",** depois do clique no militar.
- **O quadro do fim e os selos são desenhados pela cena.** A linha "Ninguém aparece" diz: "Em choque, a chave do voluntariado e o rodapé; veja as saídas".
- **O arraste da cena 2 parte do "Alocados sem função"** (o Sd SALES, no turno sem função), e não de outra vaga: com as completas ocultas, só o cartão que falta fica à vista. A legenda diz "Para pôr numa vaga quem já está no turno, arraste a placa."
- **Com "Ocultar guarnições completas" ligado, o cartão some** quando a vaga é preenchida (é o que o botão faz).
- **No Efetivo do dia, o arraste é o da noite do dia 3** (a vaga do dia já foi preenchida na cena 2), e o "Trocar os dois?" é cancelado.
- **O acúmulo é mostrado na quinta, 18,** e não no encaixe da cena 2: nesse dia ninguém livre marcou o voluntariado, e a janela já abre na aba "Acumulando".
- **O painel do dia do militar do Adm mostra só "Remover" e "Adicionar serviço neste dia"** (o "Trocar" é dos serviços com vaga). A fala fica como está.
- **A cota do JES não chega a zero só com o vídeo:** o cenário traz 8 JES já lançados no fim do mês.
- **Entrou a legenda "O mês já nasce com cada equipe nos dias dela."**
- **O vídeo tem 3 min 42 s,** menos que os 5 minutos previstos: cada forma aparece rápido, como o mapa pede.
- **Quem grava é o 2º Sgt FONSECA,** que também aparece como militar do Adm nas listas (está lotado na 1ª SB).
