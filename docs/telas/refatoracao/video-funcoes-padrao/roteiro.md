# Vídeo: funções padrão

Vídeo do módulo Escalas, para o Acervo das Instruções. O roteiro de partida, com onze cenas e as falas, é da UNIVERSIDADE (28/12/2026). O usuário corrigiu a versão 1 no mesmo dia, e este documento descreve a versão 2, que ele aprovou em 28/12/2026. Esta pasta guarda o que grava o vídeo. O arquivo do vídeo fica fora do repositório.

O formato é o padrão de produção que o usuário fixou em 28/12/2026, o do vídeo "Afastamentos do militar" (`../video-afastamento/roteiro.md`): deitado (1920 × 1080), o site de verdade em tela cheia com dados inventados, a fala como legenda numa faixa escura embaixo, sem voz, e a mesma trilha.

## O que o usuário decidiu (28/12/2026)

Com a UNIVERSIDADE, antes do roteiro de partida:

- **Fecha na pré-escala:** depois de "Salvar padrões", o vídeo gera a pré-escala, mostra "Na função padrão: N" e grava. Na Escala do mês, a reserva cobre o titular de férias.
- **Começa do zero:** o primeiro mês, com todos sem padrão; depois, o mês seguinte já copiado do anterior.
- **Entram** as vagas que faltam ("Faltam" e "Podem cobrir"), a reserva, o acúmulo e o aviso de CNH.

Com a DESIGN 2, sobre a proposta de cenas:

- **O acúmulo cobre uma vaga que falta.** A Equipe Alfa tem seis militares para sete vagas, e um combatente acumula a de socorrista. No roteiro de partida, o acúmulo era numa função já cheia, que a tela bloqueia.
- **A reserva é a do motorista do Incêndio.** Quem sai de férias é o motorista, e a reserva é um combatente com CNH D. Antes, o vídeo escolhe uma reserva sem a CNH, para mostrar o aviso da janela.
- **As outras três equipes são preenchidas em ritmo acelerado,** com a marca "Em ritmo acelerado" na tela, para a prévia fechar com "Sem função: 0".
- **A tela de verdade é a referência.** As capturas que o usuário mandou deram os nomes das guarnições e das funções e o jeito de escrever o posto ("2º Sgt", "Cb", "Sd"). Nenhum nome de pessoa veio delas.

Na revisão da versão 1:

- **A abertura ganha uma arte do tema.** O tracejado âmbar embaixo do título é a marca do vídeo de Afastamentos (o traço do afastamento na Grade) e não cabe aqui. No lugar entram as sete vagas do Pronto, de borda tracejada, que as placas dos militares vão ocupando.
- **“Faltam” vai entre aspas** nas legendas: é o nome do que está escrito na tela.
- **O Resgate pede CNH C,** como na 1ª SB de verdade. Com CNH B, o exemplo confundia. O Sd PAIVA passa a ter CNH C.
- **Sai a legenda "Com acúmulo, a permuta e a troca pedem que ele saia antes. O X tira o acúmulo."** O acúmulo de funções terá um vídeo só dele; aqui fica o essencial.

Sobre a reserva, o usuário observou que, para a vaga que ela deixa também não ficar aberta, o sistema precisaria da reserva da reserva, e assim por diante. O vídeo mostra o sistema como é hoje: a vaga que a reserva deixa fica aberta, e o escalante a preenche à mão.

## Como é gravado

A máquina é a do vídeo de Cotas (`../video-cotas/`), copiada para esta pasta; os cinco passos de "Como é gravado" do vídeo de Afastamentos valem aqui, com `SEMENTE=./semente-funcoes-padrao.ts`. O que muda:

- **As portas são outras,** para gravar ao mesmo tempo que os outros vídeos: o site em 5299, a API em 8887 e o Edge em 9433. A API lê `ORIGEM` e `PORTA`, o `render.mjs` lê `ORIGEM` e `EDGE`, e o servidor do site recebe as duas portas: `node servidor.mjs <pasta dist> 5299 8887`.
- **O cenário** (`api/semente-funcoes-padrao.ts`) usa da carga de exemplo só os serviços, os turnos e as equipes. Os militares são os do vídeo.
- **O `cena.js`** abre o site na Escala do mês de dezembro de 2026, com a 1ª SB como unidade de trabalho.
- **Dois passos novos no motor.** O `olha` abre uma lista de opções só para ler, e fecha sem escolher; as opções desligadas aparecem apagadas, como no navegador. O `acelera` faz uma série de escolhas em ritmo acelerado, sem o mouse, com a janela rolando junto e a marca "Em ritmo acelerado" no alto.
- **A câmera da janela.** A janela "Funções padrão" é mais alta do que o espaço acima da faixa da legenda. Enquanto ela é preenchida, a câmera mostra a parte de baixo dela: o alto da equipe, as seis linhas e o pé.
- **O aviso "Padrões de dezembro salvos."** fica 4 segundos no pé da tela, atrás da faixa. A câmera chega perto dele.

- **A máquina carregada.** O `render.mjs` espera a cena carregar, pede de novo a foto que o navegador recusar e, com `--desde N`, regrava só do quadro N em diante. O `cena.js` espera até 90 segundos por um clique que grava muito (a pré-escala do mês).

O relógio do site fica parado às 9 h do dia da gravação. O cenário não depende do dia: dezembro já está publicado e janeiro está em rascunho. Gravar depois de janeiro começar não foi testado.

As versões 1 (4 min 44 s) e 2 (4 min 37 s) foram gravadas em 28/12/2026 com a `main` no commit `3263ea9`. Com três gravações na mesma máquina e pouco disco, os quadros viram pedaços de 20 segundos durante a gravação, colados no fim sem recodificar.

## O cenário (tudo inventado)

1ª SB, escala Ordinário, vista pelo 2º Sgt FONSECA, gestor da 1ª SB. O Pronto tem duas guarnições, de dia e de noite:

| Guarnição | Funções (mínimo) |
|---|---|
| Incêndio (ABT) | Chefe de Guarnição (1), Motorista (1, pede CNH D), Combatente (2) |
| Resgate (AR) | Motorista (1, pede CNH C), Socorrista (2) |

São sete vagas. A Equipe Alfa tem seis militares; a Bravo, a Charlie e a Delta têm sete, um para cada vaga.

| Militar da Alfa | CNH | Função padrão no vídeo |
|---|---|---|
| 2º Sgt ROCHA | sem CNH | Chefe de Guarnição do Incêndio |
| Cb VIEIRA | D | Motorista do Incêndio; a reserva dele é o Sd MOURA |
| Sd DANTAS | sem CNH | Combatente do Incêndio; acumula Socorrista do Resgate |
| Sd MOURA | D | Combatente do Incêndio |
| Sd PAIVA | C | Motorista do Resgate |
| Sd CUNHA | sem CNH | Socorrista do Resgate |

- **Dezembro de 2026** foi escalado à mão e está publicado. É o primeiro mês com funções padrão: ninguém tem padrão. Nos dias da Alfa, o segundo socorrista é do JES.
- **Janeiro de 2027** está vazio, em rascunho. O Cb VIEIRA tem férias de 10 a 19/01, e a Alfa tira serviço nos dias 2, 6, 10, 14, 18, 22, 26 e 30.

O que o vídeo grava: salva os padrões de dezembro (27 mudanças) e grava a pré-escala de janeiro. A prévia diz: 412 serviços no turno do Pronto e 147 no expediente; na função padrão, 412; sem função, 0; 16 acúmulos; e "Dias 10, 14 e 18: Sd MOURA cobriu Motorista, Incêndio de Cb VIEIRA, afastado."

## As cenas

| Cena | O que aparece | Legendas |
|---|---|---|
| Abertura | O cartão com o título e a arte do tema: as vagas e as placas | (sem legenda) |
| 1. Onde fica | A Escala do mês de dezembro, o botão "Funções padrão" e a janela: o cabeçalho, o aviso do primeiro mês e o painel da Alfa | "A função padrão diz em que guarnição e em que função cada militar do Pronto trabalha." / "Com ela, a pré-escala já põe cada um na sua vaga, nos turnos A e B." / "Na Escala do mês, clique em Funções padrão." / "A janela vale para a escala e o mês que estão abertos: Ordinário, dezembro de 2026." / "No primeiro mês, todos começam sem padrão." / "Cada equipe fica num painel, do militar mais antigo ao mais moderno." |
| 2. As vagas que faltam | A linha "Faltam" da Alfa e o quadro "Podem cobrir Motorista, Incêndio" | "No alto da equipe, “Faltam” mostra as vagas do mínimo que ainda não têm ninguém." / "Clique numa vaga para ver quem da equipe pode cobri-la." / "O motorista do Incêndio pede CNH D. Na Alfa, só o Cb VIEIRA e o Sd MOURA podem cobrir." |
| 3. Preencher | A guarnição e a função dos seis militares; a lista de funções do Incêndio para o Sd PAIVA, com as três apagadas | "Em cada linha, escolha a guarnição e depois a função." / "A linha fica marcada, e a vaga sai da lista de “Faltam”." / "O Cb VIEIRA é o motorista do Incêndio." / "O Sd DANTAS e o Sd MOURA são os combatentes." / "O Sd PAIVA tem CNH C. Veja a lista de funções do Incêndio para ele." / "A função que o militar não pode ocupar fica apagada, com o motivo: está cheia, ou pede uma CNH que ele não tem." / "Ele fica como motorista do Resgate, que pede CNH C." / "O Sd CUNHA é socorrista do Resgate." |
| 4. O acúmulo | "Faltam: Socorrista", o "+" do Sd DANTAS, a linha "Acumula" e "Todas as vagas do mínimo têm alguém." | "A Alfa tem seis militares para sete vagas: ainda falta um socorrista." / "O mais, no fim da linha, acrescenta uma função que o militar acumula." / "O Sd DANTAS, combatente do Incêndio, acumula a vaga de socorrista do Resgate." / "Agora todas as vagas do mínimo têm alguém." |
| 5. A reserva | A lista "Reserva" do Cb VIEIRA: o Sd DANTAS, com o aviso "Sem a CNH D: não cobre esta vaga.", e depois o Sd MOURA | "A reserva é quem da equipe assume a vaga nos dias em que o titular está afastado." / "Na linha do motorista do Incêndio, escolha a reserva." / "A janela avisa: sem a CNH D, o Sd DANTAS não cobre esta vaga." / "Troque para o Sd MOURA, que tem CNH D." / "Quando assume, a reserva deixa a própria vaga: o Sd MOURA sai de combatente para dirigir." |
| 6. Salvar | As outras três equipes, em ritmo acelerado; o pé da janela com "27 mudanças sem salvar"; "Salvar padrões" e o aviso | "As outras equipes se preenchem do mesmo jeito." / "O pé da janela conta as mudanças. Nada foi gravado ainda." / "Clique em Salvar padrões. Descartar desfaz o que não foi salvo." / "O sistema confirma: Padrões de dezembro salvos." |
| 7. O mês seguinte | Janeiro de 2027, a janela com "Copiado de dezembro", a Alfa aberta e a linha do Cb VIEIRA com as férias | "No mês seguinte, não é preciso preencher de novo. Vá a janeiro." / "Abra Funções padrão." / "A janela já vem copiada de dezembro. O que você mudar aqui vale só para janeiro." / "Abra uma equipe para conferir." / "A linha do Cb VIEIRA mostra as férias dele: de 10 a 19 de janeiro. A reserva é o Sd MOURA." / "Sem mudança, não há o que salvar: feche a janela." |
| 8. A pré-escala | A janela "Gerar pré-escala" com a prévia; depois a Escala do mês: o dia 1 e o dia 10 | "Agora clique em Gerar pré-escala." / "A equipe do dia 1 já vem escolhida, pelo mês anterior." / "Todos os serviços entram na função padrão, e os acúmulos entram junto." / "A prévia avisa: nos dias 10, 14 e 18, o Sd MOURA cobre o motorista, que está de férias." / "Clique em Gravar pré-escala." / "A escala de janeiro está montada, com cada militar na sua vaga." / "No dia 10, o Cb VIEIRA está de férias: quem dirige o Incêndio é o Sd MOURA, a reserva." / "O Sd DANTAS aparece nas duas vagas: combatente do Incêndio e socorrista do Resgate." / "A vaga de combatente que o Sd MOURA deixou fica aberta: escolha alguém à mão." |
| 9. Resumindo | Uma legenda só; o destaque passa por "Funções padrão", "Gerar pré-escala" e o dia 1 | "Resumindo: diga a guarnição e a função de cada um, cubra o que falta com o acúmulo, escolha a reserva e salve. A pré-escala põe cada militar na sua vaga." |

## Onde o vídeo se afasta do roteiro da UNIVERSIDADE

- **A abertura** é só o cartão, com "Módulo Escalas" e o título, como nos outros vídeos, mas com a arte das vagas e das placas no lugar do tracejado âmbar.
- **As guarnições e as funções** têm os nomes da tela de verdade: "Incêndio (ABT)" e "Resgate (AR)", com "Chefe de Guarnição". O roteiro de partida dizia ABT e APH, com "Comandante".
- **O cenário da Alfa:** sete vagas para seis militares (o Resgate pede dois socorristas), o Sd MOURA também tem CNH D, e o motorista do Resgate pede CNH C, e não B. As outras equipes têm sete militares.
- **O acúmulo** cobre a vaga que falta e fica salvo. No roteiro de partida ele era posto numa função já cheia, o que a tela não deixa, e saía antes de salvar. A fala sobre a permuta, a troca e o X ficou para o vídeo do acúmulo.
- **A reserva** é a do motorista do Incêndio, com o aviso da reserva sem a CNH. O roteiro de partida tinha o Sd CUNHA como reserva do Sd DANTAS.
- **A ordem:** o acúmulo vem antes da reserva, logo depois de "Faltam" mostrar a vaga que sobrou.
- **Janeiro não é salvo.** Com a janela copiada e sem mudança, "Salvar padrões" fica desligado, e a pré-escala já usa a cópia. Saiu a fala "a cópia só vale depois de salva"; o vídeo abre janeiro, confere a linha do Cb VIEIRA e fecha a janela.
- **O aviso de CNH** aparece na lista de funções e na reserva. O aviso escrito na linha de quem perdeu a CNH (ponto 4 do roteiro de partida) ficou de fora: pediria mais um caso em janeiro.
- **A pré-escala** mostra também o aviso da prévia sobre a reserva e a vaga de combatente que fica aberta no dia 10.
- **Quem aparece logado** é o gestor da 1ª SB, e não um auxiliar: é o 2º Sgt FONSECA dos outros vídeos.
- **Ficam só na legenda:** o "Descartar". **Não entram:** a pergunta ao fechar a janela com mudanças e o adjunto de dia.
- **O resumo** é uma legenda só, em frase, e não a lista de cinco itens.
- **Os avisos da tela** não são todos lidos: "Escolha a função, ou ele fica sem padrão." aparece enquanto a função não é escolhida, sem legenda.
