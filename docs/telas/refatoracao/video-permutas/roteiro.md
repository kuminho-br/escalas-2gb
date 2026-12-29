# Vídeo: permutas pela Grade geral (escalante e gestor)

Vídeo do módulo Escalas, para o Acervo das Instruções. É o primeiro de dois sobre permutas: mostra o escalante registrando a troca na Grade geral e o gestor autorizando, recusando e desfazendo. O segundo, o pedido feito pelo próprio militar na Minha escala, vem depois. A versão 2 espera a revisão do usuário. Esta pasta guarda o que grava o vídeo. O arquivo do vídeo fica fora do repositório.

O formato é o padrão de produção dos vídeos (decisão do usuário de 28/12/2026), o mesmo do vídeo "Afastamentos do militar" (`../video-afastamento/roteiro.md`): deitado (1920 × 1080), o site de verdade em tela cheia com dados inventados, a fala como legenda numa faixa escura embaixo, sem voz, e a mesma trilha.

O roteiro de partida é da UNIVERSIDADE (28/12/2026), conferido por ela no código da `main`.

## O que o usuário decidiu (28/12/2026)

- **Os dois níveis de acesso, em sequência:** o escalante registra e envia ao gestor; o gestor autoriza.
- **Os dois caminhos de registrar:** o botão Permutas e o "Permutar" do painel do dia.
- **O atalho pela busca dupla:** o caminho do painel do dia é mostrado com "Buscar militar" e "Buscar outro militar" preenchidos, e a Grade só com as duas linhas. Nas palavras dele, é a forma mais rápida de fazer a permuta quando já se sabe quem são os dois militares.
- **Entram também:** a recusa da conferência (o serviço hachurado com "Duração diferente."), o gestor recusando uma permuta pendente e o gestor desfazendo uma autorizada.
- **Fica fora:** o "Exportar .docx".
- **A abertura é só o título,** e o vídeo começa já dentro da Grade geral.

Na revisão da versão 1, no mesmo dia:

- **A abertura não leva o tracejado âmbar:** ele é o traço do afastado na Grade e só cabe no vídeo de Afastamentos. No lugar entra uma arte do tema do vídeo, ou nada.
- **O clique é no serviço, não no dia do militar:** onde o vídeo clicava e destacava a célula do dia inteira, o cursor e o destaque vão no quadradinho do serviço, e a legenda diz "clique no serviço".

## Como é gravado

A máquina é a do vídeo de Afastamentos, copiada para esta pasta; os passos de 1 a 5 de lá valem aqui, com `SEMENTE=./semente-permutas.ts`. O que muda:

- **Duas contas.** A gravação entra com a conta do escalante (`render.mjs`). No meio do vídeo, o passo `conta` do `cena.js` sai dessa conta e entra com a do gestor, pela API, e abre a Grade de novo; um cartão ("Agora entra o gestor") cobre o site enquanto isso acontece.
- **O menu recolhido** (`localStorage['menu-lateral:<usuário>']`), como fica na tela de quem já usa: sobram mais dias da Grade à vista.
- **O aviso do pé da tela** ("Permuta nº 1/2027 registrada.") sobe para cima da faixa da legenda, que cobre o pé do site. É uma regra de estilo posta pelo `cena.js`; no site ele fica no pé.
- **O pé da página ganha a altura da faixa,** para a tela rolar até o fim sem que o último pedaço fique atrás da legenda.
- **A guarda da faixa:** o clique ou o destaque que ficaria atrás da faixa da legenda, ou fora do quadro, vira falha da gravação.
- **`servidor-video.ts`** lê `ORIGEM` e `PORTA` do ambiente: outra gravação ao mesmo tempo usa outras portas.

- **A espera de cada clique** vai até 60 s de verdade (o tempo do vídeo não anda enquanto se espera): com outras gravações na mesma máquina, a API demora.
- **A montagem em pedaços.** Com o disco quase cheio, a gravação inteira foi feita montando um pedaço .mp4 a cada 600 quadros (x264, crf 20, os parâmetros do fim do `render.mjs`) e apagando os quadros dele; no fim, os pedaços são colados sem recodificar (`ffmpeg -f concat -c copy`) e a trilha entra.

As versões 1 e 2 foram gravadas em 28/12/2026 com a `main` no commit `ae2e321`.

O relógio do site fica parado às 9 h do dia da gravação (`relogio.js`); a API usa o relógio do computador. O painel da permuta mostra a data e a hora de verdade de cada registro.

## O cenário (tudo inventado)

A 1ª SB da carga de exemplo, com a escala Ordinário de janeiro de 2027 já publicada. Cada equipe do Pronto tira 24 h a cada quatro dias: a Alfa nos dias 1, 5, 9, 13, 17…; a Bravo nos dias 3, 7, 11, 15, 19…

| Quem | No vídeo |
|---|---|
| CB MOURA | Auxiliar administrativo da 1ª SB, com o nível de acesso de escalante. Registra as duas permutas |
| 1º TEN ARRUDA | Gestor da 1ª SB. Autoriza, recusa e desfaz |
| SD BRITO (Alfa) e CB FARIAS (Bravo) | Permuta nº 1: o BRITO deixa o Pronto A da quarta, dia 13, e assume o da sexta, dia 15. Motivo: "Consulta médica." É autorizada e depois desfeita |
| SD LOPES (Alfa) e SD NERY (Bravo) | Permuta nº 2: o LOPES deixa o Pronto B do domingo, dia 17, e assume o da terça, dia 19. Motivo: "Curso." É recusada: "Efetivo reduzido no dia 19." |
| CB HONORIO (Bravo) | Tem uma diária do Bioma de 8 h no dia 14: é o serviço hachurado com "Duração diferente." |

Os quatro da história são combatentes do Incêndio: a troca entre eles é de mesmo serviço, mesma duração e mesma função. Para as quatro linhas caberem juntas na tela, os dois da Alfa são os mais modernos dela, e a Bravo ficou com sete militares (três sargentos passaram para a Charlie e a Delta).

## As cenas

| Cena | O que aparece | Legendas |
|---|---|---|
| Abertura | O cartão com o título e a arte do tema: duas linhas da Grade e dois serviços que trocam de linha e ganham a marca da permuta | (sem legenda) |
| 1. O que é a permuta | A Grade geral de janeiro, com a conta do CB MOURA em destaque | "Permuta é a troca de dois serviços entre dois militares, no mesmo mês." / "Quem escala registra a permuta, e o gestor da unidade autoriza. Aqui, quem escala é o CB MOURA, da 1ª SB." |
| 2. Registrar pela Grade geral | O botão Permutas, "Registrar permuta", a faixa da Grade, o serviço que sai, o hachurado com a dica, o serviço do colega, a janela "Registrar permuta" e os dois serviços tracejados | "Na Grade geral, clique em Permutas." / "No modo Permutas, só os serviços que estão numa permuta ficam acesos. Ainda não há nenhuma." / "Clique em Registrar permuta." / "A faixa pede o serviço que sai." / "É o Pronto A do SD BRITO, na quarta-feira, dia 13." / "Agora a faixa pede o serviço do colega. Os que podem trocar continuam acesos." / "O que não pode trocar fica hachurado. Pare o mouse nele e a dica diz por quê: aqui, a duração é diferente." / "A troca é sempre entre serviços de mesma duração. Serviço ou função diferente, só se a unidade permitir." / "O colega é o CB FARIAS, com o Pronto A da sexta-feira, dia 15." / "A janela abre com os dois serviços: o BRITO deixa a quarta e assume a sexta, e o FARIAS faz o contrário." / "Trocar volta à Grade, para escolher outro serviço." / "O sistema confere as regras a cada escolha: mesmo mês, mesmo serviço e mesma duração." / "Escreva o motivo: ele é obrigatório." / "O número SEI do documento é opcional e pode ser informado depois." / "Clique em Registrar e enviar ao gestor." / "A permuta está registrada e espera o gestor." / "Os dois serviços ficam tracejados: a Grade só muda quando o gestor autorizar." |
| 3. O caminho mais rápido | A busca dupla, a Grade só com as duas linhas, o painel do dia, "Permutar", o serviço do colega e a mesma janela | "Quando você já sabe quem são os dois militares, há um caminho mais rápido. Primeiro, saia do modo Permutas." / "Em Buscar militar, digite o nome de quem deixa o serviço." / "Em Buscar outro militar, digite o nome do colega." / "A Grade fica só com os dois, um embaixo do outro." / "Clique no serviço que sai: o Pronto B do SD LOPES, no domingo, dia 17." / "O painel do dia abre ao lado. No Pronto B, clique em Permutar." / "A Grade já pede o serviço do colega: o Pronto B do SD NERY, na terça-feira, dia 19." / "A janela é a mesma. Escreva o motivo e clique em Registrar e enviar ao gestor." / "Pronto: a segunda permuta também espera o gestor." |
| 4. O gestor autoriza | O cartão da troca de conta, o número no botão Permutas, os quatro serviços tracejados, o painel da permuta, "Autorizar" e os serviços trocados, com a marca | "Agora, o gestor da unidade: o 1º TEN ARRUDA." / "No botão Permutas, o número mostra quantas esperam a decisão do gestor: são duas." / "Os serviços tracejados são os das permutas que esperam." / "Clique num serviço tracejado para abrir a permuta." / "O painel mostra quem deixa e quem assume cada serviço, o motivo e quem registrou." / "Clique em Autorizar." / "A situação passa a Autorizada, com o nome de quem autorizou." / "Autorizada, a Grade troca os dois serviços: o BRITO passa para a sexta, dia 15, e o FARIAS, para a quarta, dia 13." / "A marca no canto mostra que o serviço veio de uma permuta." |
| 5. O gestor recusa | A permuta nº 2, "Recusar", o motivo e a situação Recusada | "Abra a outra permuta: clique no serviço tracejado do SD LOPES." / "Para recusar, clique em Recusar." / "O motivo da recusa também é obrigatório." / "Recusada, nada muda na Grade: cada um continua com o seu serviço." |
| 6. O gestor desfaz | A permuta nº 1 autorizada, "Desfazer", a conferência e "Desfazer a permuta" | "Se a troca não for mais acontecer, o gestor desfaz. Clique num serviço da permuta autorizada." / "Clique em Desfazer." / "O sistema confere se dá para voltar atrás. Cada militar volta ao serviço e à função de antes." / "Desfeita, a Grade volta a ser como era antes da permuta." |
| 7. Resumindo | Uma legenda só, com o botão Permutas em destaque | "Resumindo: quem escala registra a permuta, pelo botão Permutas ou pelo Permutar do painel do dia. O gestor autoriza, recusa ou desfaz, e também pode registrar e autorizar de uma vez." |

## Onde o vídeo se afasta do roteiro da UNIVERSIDADE

- **A permuta 2 mudou de dias e de equipes.** No roteiro, o SD LOPES deixava a segunda, dia 18, e assumia a quarta, dia 20. No vídeo ele deixa o domingo, dia 17, e assume a terça, dia 19: com os quatro militares em duas equipes vizinhas, as quatro linhas aparecem juntas na tela, e os dias cabem sem rolar a Grade para o lado. O motivo da recusa virou "Efetivo reduzido no dia 19."
- **O serviço hachurado é de um colega, não do SD BRITO.** A dica do próprio militar é "O mesmo militar."; "Duração diferente." aparece no serviço de outra duração de outra pessoa (a diária de 8 h do CB HONORIO).
- **A regra dita na legenda inclui a função.** O sistema só deixa trocar serviço ou função diferente com o parâmetro da unidade ligado; a duração tem de ser a mesma sempre.
- **O relógio é o do dia da gravação,** e não 04/01/2027: a API carimba os registros com o relógio do computador, e os dois precisam ser o mesmo dia. A escala de janeiro aparece como publicada em 20/12.
- **O atalho do painel do dia usa a busca dupla,** pedida pelo usuário depois do roteiro.
- **A patente aparece como o site mostra** na carga de exemplo ("SD BRITO", "CB FARIAS").
- **Entrou um passo:** a situação "Autorizada" no painel, com o nome de quem autorizou.
- **Não entram:** o "ou procure pelo nome" da janela, o "Só registrar" e o "Registrar e autorizar" do gestor (este só é citado no resumo) e a mensagem do desfazer que não pode ser feito.
