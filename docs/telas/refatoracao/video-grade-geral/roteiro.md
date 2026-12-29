# Vídeos: a série "Grade geral" (ler, consultar, mexer)

Três vídeos curtos do módulo Escalas, para o Acervo das Instruções, sobre a tela Grade geral:

1. **Ler a Grade:** cada cor e cada marca, uma a uma.
2. **Achar e consultar:** o mês, os filtros, a busca, a legenda que filtra, o resumo do dia, a ficha e o painel do dia.
3. **Mexer na Grade:** adicionar, remover e trocar um serviço, e o "Em lote".

Os três vídeos têm a versão 1 gravada, à espera da revisão do usuário. Esta pasta guarda o que grava os três. Os arquivos dos vídeos ficam fora do repositório.

O formato é o padrão de produção dos vídeos (decisão do usuário de 28/12/2026): deitado (1920 × 1080), o site de verdade em tela cheia com dados inventados, a fala como legenda numa faixa escura embaixo, sem voz, e a mesma trilha. A abertura traz a arte do tema da série: a malha da Grade se enchendo de serviços.

Os roteiros de partida são da UNIVERSIDADE (28/12/2026), um por vídeo.

## O que o usuário decidiu (28/12/2026, pelos roteiros da UNIVERSIDADE)

- **Três vídeos curtos,** de 3 a 4 minutos cada, no lugar de um longo.
- **Todas as marcas, uma a uma:** cada marca ganha um destaque de perto e uma frase que diz o que ela significa.
- **Só o escalante aparece** gravando.
- **As permutas são só citadas:** aparece a marca, e o registro fica para o vídeo "Permutas pela Grade geral".

## Como é gravado

A máquina é a do vídeo "Permutas pela Grade geral" (`../video-permutas/roteiro.md`), com um motor só para os três vídeos. O que muda:

- **Um vídeo por cena:** `cena-N.html` carrega o `roteiro-N.js`. A gravação escolhe o vídeo com `node render.mjs <pasta dos quadros> --video N`.
- **O relógio fica no dia do cenário, 12/01/2027,** no site e no servidor. O `render.mjs` põe `window.__HOJE_DO_VIDEO` antes do `relogio.js`; a API do vídeo sobe com `RELOGIO=2027-01-12`, e o `api/relogio-do-servidor.ts`, importado antes de tudo, adianta o `Date` do servidor (o `now()` do banco em memória acompanha). Com isso janeiro é o mês corrente: a faixa da equipe mostra "1 afastado hoje", e a Grade abre rolada no dia 12.
- **O navegador da gravação tem mouse** (`Emulation.setEmulatedMedia`, hover): sem isso a espiada das notas não abre. O passo da espiada manda o movimento do mouse de verdade para o nome.
- **A dica do mouse parado** fica à esquerda do cursor quando sairia do quadro pela direita.

A API sobe da pasta `apps/api` de uma cópia da `main`, com os três arquivos de `api/` copiados para `.dados/`: `RELOGIO=2027-01-12 SEMENTE=./semente-grade-geral.ts ./node_modules/.bin/tsx .dados/servidor-video.ts`. No vídeo 2, com `COM_UNIDADE_DE_BAIXO=1`.

Os três vídeos foram gravados em 29/12/2026 com a `main` no commit `ae2e321`.

## O cenário (tudo inventado, um só para os três vídeos)

A 1ª SB da carga de exemplo em janeiro de 2027, com a escala Ordinário em rascunho. Cada equipe do Pronto tira 24 h a cada quatro dias: a Alfa nos dias 1, 5, 9, 13, 17…; a Charlie 2, 6…; a Bravo 3, 7, 11, 15, 19…; a Delta 4, 8, 12, 16, 20… O JES fecha as vagas que a equipe não preenche. Quem grava é o CB MOURA, auxiliar administrativo com o nível de acesso de escalante.

| O que a Grade mostra | Quem | Como está no cenário |
|---|---|---|
| O afastado | SD DANTAS (Alfa) | Férias de 10 a 19/01; a faixa da Alfa diz "1 afastado hoje" |
| O choque | SD LOPES (Alfa) | JES B no dia 8 e Pronto A no dia 9: menos de 12 h de descanso depois do PJES; o contorno liga os dois dias |
| A permuta | SD BRITO (Alfa) e CB FARIAS (Bravo) | Autorizada: o BRITO deixou o Pronto A do dia 13 e assumiu o do dia 15 |
| O motorista | CB VIEIRA e SD PAIVA (Alfa) | CNH D (carro de bombeiros) e CNH B (carro de passeio), em linhas vizinhas |
| O serviço em outra unidade | 3º SGT TELES (Alfa) | Pronto A na 2ª SB no dia 14; a escala de lá está em rascunho |
| O externo | SD GOMES (2ª SB) | Trazido para a escala da 1ª SB, com três JES no mês |
| O saldo acima da cota | CB LACERDA (Adm) | 8 saldos para a cota de 6; o 3º SGT KLEBER tem 3 |
| O PJES riscado | SD ITALO (Bravo) | Tirou 3 JES e deixou de ser voluntário PJES |
| As diárias | vários | Oito diárias do Bioma (8 h) em dias de folga |
| O feriado | dia 1º | Confraternização Universal |
| A nota | 2º SGT ROCHA (Alfa) | "Entregar o atestado do curso de mergulho até o fim do mês.", com prazo em 29/01 |

Para o vídeo 3: o SD NERY (Delta), voluntário PJES, está livre na sexta, 15; no sábado, 16, o CB FARIAS (de dia) e o SD LOPES (de noite) cobrem um combatente da Delta, e sobra uma vaga livre; de 18 a 22 o JES do dia não está lançado; e o JES tem cota de 80 no mês. Para o vídeo 2, o "PB Agreste" entra abaixo da 1ª SB, com três militares.

## Vídeo 1: ler a Grade (3 min 14 s)

| Cena | O que aparece | Legendas |
|---|---|---|
| Abertura | O cartão "Ler a Grade", com a malha da Grade | (sem legenda) |
| 1. O desenho da Grade | As linhas e as colunas, o nome preso à esquerda, as faixas das equipes e as colunas do fim | "A Grade geral mostra o mês inteiro numa tela só. Primeiro, vamos aprender a ler cada cor e cada marca." / "Cada linha é um militar, e cada coluna é um dia." / "O nome fica preso à esquerda enquanto você rola para os lados." / "As faixas separam as equipes." / "E no fim de cada linha vêm os PJES e as diárias do mês." |
| 2. Cor e letra | Um serviço de perto e a legenda | "Cada cor é um serviço, e a letra é o turno." / "A legenda, logo acima, diz qual cor é qual. Só entra nela o que aparece no mês." |
| 3. O afastado | O traço das férias, a dica "Férias: 10 a 19/1" e "1 afastado hoje" | "O traço marca quem está afastado: de férias, de licença ou num curso." / "Pare o mouse no traço: a dica diz o tipo e o período." / "A faixa da equipe conta quantos estão afastados hoje." |
| 4. O choque | As duas células ligadas pelo contorno e o item da legenda | "O contorno vermelho é choque: dois serviços que se cruzam, ou pouco descanso depois de um PJES." / "Quando o choque é entre dias vizinhos, o contorno liga as duas células." / "A legenda lembra o que o contorno quer dizer." |
| 5. A permuta | As duas setas no canto do serviço | "As duas setas no canto marcam um serviço que entrou numa permuta." / "Como registrar uma permuta está no vídeo "Permutas pela Grade geral"." |
| 6. O motorista | As duas marcas, com as dicas | "A marca de motorista mostra a CNH mais alta. O carro de bombeiros é a C, a D ou a E." / "O carro de passeio é a B. A dica diz o que cada CNH habilita." |
| 7. Externo e outra unidade | O serviço hachurado com a dica, o ponto do rascunho e o externo no fim da Grade | "O serviço hachurado é de outra unidade. Ele aparece na Grade, mas só quem escala lá pode mudá-lo." / "O ponto no canto avisa que a escala de lá ainda está em rascunho." / "Externo é quem veio de outra unidade para a sua escala." / "Os externos ficam no fim da Grade, com a marca Externo depois do nome." / "Embaixo do nome fica a unidade de onde ele veio." |
| 8. Saldo, PJES e diárias | A barra de saldo com a dica, as colunas do fim e a barra riscada | "No Adm, a barra mostra quantos saldos o militar já tirou da cota do mês." / "Passar da cota não trava nada: os saldos a mais ficam em âmbar." / "Nas colunas do fim, as barras comparam quem tirou mais PJES e mais diárias no mês." / "A barra riscada quer dizer que o militar deixou de ser voluntário PJES." |
| 9. Feriado e notas | O dia 1º com a dica, a faixa vinho no nome e a espiada da nota | "O ponto embaixo do dia marca o feriado. Pare o mouse nele para ver o nome." / "A faixa vinho no nome avisa que o militar tem nota." / "Pare o mouse no nome para espiar a nota. Um clique abre a ficha, com as notas no alto." |
| 10. Resumindo | A Grade inteira | "Resumindo: a cor é o serviço e a letra é o turno. O traço é afastamento, o contorno é choque, as setas são permuta e o carro é motorista." / "As barras contam os saldos, os PJES e as diárias, e a faixa no nome é nota. No próximo vídeo: achar e consultar." |

### Onde o vídeo 1 se afasta do roteiro da UNIVERSIDADE

- **O serviço de outra unidade diz "em rascunho".** Na Grade geral o "em prévia" não existe: rascunho e prévia saem os dois como "em rascunho". A frase "Só quem escala na outra unidade o muda." é dita na legenda do vídeo; na tela ela só aparece na escolha da permuta.
- **O choque não tem dica própria.** O que o contorno quer dizer está no item da legenda da Grade ("Choque de horário, afastamento ou ADM no Pronto"), e o vídeo o mostra.
- **O externo não tem a dica "Externo da …".** Ela só sai com várias unidades juntas. A linha mostra a marca "Externo" e, embaixo do nome, a unidade de origem.
- **A cena do desenho da Grade usa destaques,** e não o cursor passando; e mostra o nome preso rolando a Grade para o lado.
- **Os tipos de afastamento ditos** são "férias, licença ou curso" (o roteiro dizia "dispensa").
- **O resumo virou duas legendas** de frase inteira, no lugar de uma lista com sinais de igual.
- **Alguns nomes mudaram de graduação ou de equipe** para as marcas ficarem em linhas vizinhas (o SD PAIVA e o SD DANTAS estão na Alfa; o SD NERY, na Delta).

## Vídeo 2: achar e consultar (2 min 55 s)

| Cena | O que aparece | Legendas |
|---|---|---|
| Abertura | O cartão "Achar e consultar", com a malha da Grade | (sem legenda) |
| 1. O mês e a tela inteira | As setas do mês (fevereiro e de volta), "Expandir grade", "Recolher grade" e a Grade rolando para o lado | "Agora, como achar quem você procura e tirar informação da Grade." / "As setas, ao lado do mês, passam para o mês seguinte e voltam." / "Expandir grade dá a tela inteira à Grade." / "Recolher grade volta ao tamanho de antes." / "Para rolar para os lados, segure Shift e gire a roda do mouse." |
| 2. Agrupar e filtrar | O filtro Equipe (Alfa; Alfa e Bravo; Todas), "Unidades subordinadas" e o Agrupar | "Em Equipe, escolha quais equipes aparecem." / "Dá para juntar mais de uma: a Alfa e a Bravo, por exemplo." / "Todas volta a mostrar a Grade inteira." / "Se a sua unidade tem unidades abaixo dela, Unidades subordinadas traz os militares de lá." / "Com ele ligado, a Grade pode ser agrupada por unidade ou por equipe." / "Desligado, a Grade volta a mostrar só a sua unidade." |
| 3. Buscar militar | A busca por "brito", a segunda busca por "farias" e as duas linhas juntas | "Buscar militar acha pelo nome de guerra ou pela matrícula." / "Buscar outro militar põe um segundo na tela, para ver os dois juntos." / "A Grade fica só com as duas linhas, uma perto da outra." / "Apague a busca, e a Grade volta inteira." |
| 4. A legenda filtra | JES, Afastado e Permuta acesos, um por vez | "A legenda também é filtro. Clique num serviço: só ele fica aceso." / "Clique em Afastado para ver só os afastamentos." / "E em Permuta, para ver só os serviços permutados." / "É um filtro por vez. Clique de novo no mesmo item, e tudo volta." |
| 5. O resumo do dia | O resumo do sábado, 16: os escalados, o motorista, o afastado e as setas | "Clique no número do dia para abrir o resumo do dia." / "O resumo conta quantos estão escalados no dia, por tipo e por serviço." / "Mostra quem dirige, com a CNH de cada um, e quantos estão afastados." / "As setas, no alto do resumo, passam de um dia a outro." |
| 6. A ficha do militar | A janela "Ficha do militar" do 2º SGT ROCHA, com as notas no alto, e o Esc | "Clique no nome para abrir a ficha do militar, sem sair da Grade." / "As notas ficam no alto, e os blocos da ficha vêm embaixo." / "Esc fecha a janela, e a Grade continua onde estava." |
| 7. O painel do dia | O painel do dia do SD BRITO na sexta, 15, com "Saiu" e "Assumiu" | "Clique num serviço para ver o dia do militar." / "O painel do dia mostra os serviços com o horário, o voluntariado e os choques do dia." / "Na permuta autorizada, ele diz quem saiu e quem assumiu." / "É por este painel que se mexe na escala: é o assunto do próximo vídeo." |
| 8. Resumindo | A Grade | "Resumindo: as setas trocam o mês. Equipe e Buscar militar acham quem você procura, e a legenda filtra a Grade." / "O número do dia abre o resumo do dia, o nome abre a ficha e o serviço abre o painel do dia. No próximo vídeo: mexer na Grade." |

### Onde o vídeo 2 se afasta do roteiro da UNIVERSIDADE

- **O filtro de equipes vem antes do agrupamento,** e o "Agrupar" só aparece depois de ligar "Unidades subordinadas": é assim na tela. O filtro é o grupo de botões "Equipe" (Todas, Alfa, Bravo…), e não uma lista "Todas as equipes".
- **"Buscar militar" e "Buscar outro militar" são dois campos sempre à vista,** e não botões. O vídeo mostra a busca dupla, com as duas linhas juntas; não mostra a busca sem resultado.
- **O resumo é o do sábado, 16,** e não o da quinta, 14: o do dia 14 tem quatro linhas de motorista e não cabe acima da faixa da legenda. As setas do resumo são só destacadas, sem clique.
- **Não entram:** o resumo acompanhando o filtro da legenda, a frase do dia 31 sobre a madrugada do dia 1º e a espiada da nota (que está no vídeo 1).
- **O painel do dia abre com o clique no serviço,** e não na célula (revisão do usuário no vídeo das permutas, 28/12).
- **O resumo virou duas legendas** de frase inteira.

## Vídeo 3: mexer na Grade (3 min 8 s)

| Cena | O que aparece | Legendas |
|---|---|---|
| Abertura | O cartão "Mexer na Grade", com a malha da Grade | (sem legenda) |
| 1. Adicionar um serviço | O dia vazio do SD NERY, o painel do dia, "Adicionar serviço neste dia", o JES com o turno, a palavra "voluntário" riscada e "Escalar" | "Pela Grade dá para escalar, remover e trocar, um a um ou vários de uma vez." / "Clique no dia vazio de um militar: o SD NERY, na sexta-feira, dia 15." / "O painel do dia abre ao lado. Clique em Adicionar serviço neste dia." / "A lista mostra só os serviços em que ele pode entrar naquele dia. Aqui, o JES." / "Escolha o turno e, se houver vaga, a função." / "Ele não marcou o voluntariado neste turno: por isso a palavra voluntário aparece riscada. Dá para escalar mesmo assim." / "Clique em Escalar: o serviço aparece na Grade." / "O serviço entrou no dia 15 do SD NERY." |
| 2. Remover | O "Remover" do serviço no painel | "No mesmo painel, Remover tira o militar do serviço." |
| 3. Trocar por outro militar | O Pronto A do CB FARIAS no sábado, 16, a janela "Trocar" com as abas, o SD LOPES em "Já escalados neste dia" e "Trocar os serviços" | "Para pôr outro militar no lugar, clique no serviço: o Pronto A do CB FARIAS, no sábado, dia 16." / "No painel, clique em Trocar." / "As abas separam quem está livre na unidade, os externos, quem pode acumular, quem está em choque e quem já está escalado no dia." / "O SD LOPES já está escalado no dia, no Pronto da noite. Clique nele." / "Com quem já está escalado no dia, os dois trocam de lugar." / "Isso não é permuta: é o escalante ajustando a escala." |
| 4. Trocar por outra função | A aba "Por outra função", a vaga de Guarda-vidas e "Mudar de função" | "Trocar também muda o militar de vaga. Clique em Trocar de novo." / "Na aba Por outra função aparecem as outras vagas livres do mesmo turno." / "Escolha a vaga e clique em Mudar de função." / "O militar continua no mesmo turno, agora na outra vaga." |
| 5. O atalho da permuta | O botão "Permutar" do painel, sem clique | "Permutar leva este serviço para o registro de permuta. Isso está no vídeo "Permutas pela Grade geral"." |
| 6. Em lote: escalar vários | "Em lote", a faixa do lote (JES, turno, vaga, "Ignorar voluntariado") e quatro cliques, de 18 a 22 | "Para escalar vários de uma vez, clique em Em lote." / "Na faixa do lote, você escolhe uma vez o que fazer." / "Escolha o serviço, o turno e a vaga." / "Ignorar voluntariado deixa escalar quem não marcou o dia." / "Agora é só clicar nas células: cada clique escala um militar." / "A faixa conta o que já foi feito e o que resta da cota do serviço." |
| 7. Em lote: desfazer | "Desfazer", o histórico "Feito neste lote" e um clique desfeito | "Errou? Clique em Desfazer." / "O histórico mostra cada clique, o mais novo em cima, cada um com o seu Desfazer." / "Dá para desfazer um por um, ou tudo de uma vez." |
| 8. Em lote: remover e concluir | O modo "Remover", um clique que tira o serviço e "Concluir" | "No Remover, cada clique tira um serviço." / "Concluir fecha o lote." |
| 9. Resumindo | A Grade | "Resumindo: o painel do dia adiciona, remove e troca um serviço, por outro militar ou por outra função." / "O Em lote escala e remove vários com um clique em cada célula, e tem Desfazer. Turno que já começou, só o gestor altera." |

### Onde o vídeo 3 se afasta do roteiro da UNIVERSIDADE

- **O serviço adicionado ao SD NERY é o JES,** e não um do Pronto: fora do dia da equipe, o militar do Pronto não é candidato ao Pronto, e o "Adicionar serviço neste dia" só oferece outro serviço. Para o JES aparecer, o SD NERY é voluntário PJES no cenário.
- **O aviso do voluntariado é a palavra "voluntário" riscada,** embaixo do turno, e não a frase "Não marcou o voluntariado neste turno" (essa frase só existe para o leitor de tela).
- **O botão entre dois escalados é "Trocar os serviços"** (os dois serviços são ordinários), como o roteiro previa.
- **"Ignorar voluntariado" é marcado no lote,** porque ninguém marcou o voluntariado no cenário.
- **A cota do JES não é mostrada sendo cadastrada:** ela já está no cenário (80 no mês), e a faixa mostra "Resta da cota".
- **O contador da faixa do lote fica sempre na linha de cima.** Na largura do vídeo ele às vezes se espreme numa coluna de uma palavra por linha (defeito do site nessa largura); o `roteiro-3.js` põe uma regra de estilo que o mantém inteiro, como o site faz quando a faixa quebra em duas linhas.
- **O painel do dia e a janela abrem com o clique no serviço,** e não na célula (revisão do usuário no vídeo das permutas, 28/12).
