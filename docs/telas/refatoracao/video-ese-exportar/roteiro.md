# Vídeo: exportar para o ESE

Vídeo do módulo Escalas, para o Acervo das Instruções. É o segundo dos dois vídeos do ESE: o primeiro, "Preparar a exportação para o ESE" (`../video-ese-configurar/roteiro.md`), mostra o que se marca uma vez nos cadastros; este mostra a exportação. O roteiro de partida, com treze cenas em duas partes, é da UNIVERSIDADE (28/12/2026); este vídeo é a parte 2 dele. O usuário corrigiu a versão 1 em 28/12/2026, e este documento descreve a versão 2, que espera a revisão dele. Esta pasta guarda o que grava o vídeo. O arquivo do vídeo fica fora do repositório.

O formato é o padrão de produção (`../video-afastamento/roteiro.md` e `../video-cotas/roteiro.md`): deitado (1920 × 1080), o site de verdade em tela cheia com dados inventados, a fala como legenda numa faixa escura embaixo, sem voz, e a mesma trilha.

## O que o usuário decidiu (28/12/2026)

- **Dois vídeos:** configurar e exportar. O roteiro de partida era um vídeo só.
- **O ESE não é filmado.** O ESE é um sistema do Estado, com dados reais. As cenas do ESE são refeitas com dados inventados e marcadas na tela como "ESE (ilustração, dados inventados)". Os vídeos e as fotos que o usuário mandou serviram só de referência e ficam fora do repositório.
- **Os passos no ESE entram:** abrir a grade de escalas, apertar F12 para abrir o Console e, só na primeira vez, digitar "allow pasting" (Firefox) ou "permitir colar" (Chrome) antes de colar o script. São os textos que a janela do sistema mostra.
- **O que entra:** a exportação completa, só a diferença com a tabela "Tirar à mão no ESE", alguns dias e o "Falta marcar", com o link Marcar.
- **Começa no rascunho:** o botão "Exportar para o ESE" aparece apagado, com o motivo; a prévia é lançada e a exportação é feita.

Na revisão da versão 1 (as mesmas duas correções do vídeo "Preparar a exportação para o ESE"):

- **Sai o tracejado âmbar da abertura,** que é a marca do vídeo de Afastamentos. No lugar dele, a arte do tema deste vídeo: os blocos da escala, que ganham o visto um a um, e a seta para o ESE.
- **A lista do segundo turno ficava atrás da faixa da legenda.** Na cena do "Marcar", as opções do Turno (ESE) do turno B abriam para baixo, por trás da faixa vermelha.

## Como é gravado

A máquina é a do vídeo de Cotas, copiada para esta pasta; os cinco passos de "Como é gravado" do vídeo de Afastamentos valem aqui. O que muda:

- **O cenário** é o mesmo arquivo do outro vídeo do ESE (`../video-ese-configurar/api/semente-ese.ts`), com `PARTE=exportar`: tudo marcado para o ESE, menos o Turno (ESE) do turno B do Pronto, e a escala de janeiro no rascunho. Quem grava é gestor da 1ª SB.
- **As portas** são as da sessão que gravou: o site em 5399, a API em 8987 (`PORTA=8987 ORIGEM=http://127.0.0.1:5399`) e o Edge em 9533. `EDGE`, `BASE` (no `render.mjs`) e `API` (no `servidor.mjs`) trocam as portas para uma segunda gravação ao mesmo tempo.
- **O `cena.js`** abre o site na Escala do mês de janeiro de 2027, com a 1ª SB como unidade de trabalho e o bloco Identificação das fichas recolhido.
- **A tela do ESE** é desenhada por `ese.js` e `ese.css`, com os dados de `ese-dados.js`: a grade de escalas, a inclusão, a confirmação e o Console do navegador, feitos de divs por cima do site, até o pé do quadro (a faixa da legenda é um pouco transparente). Não há ESE nenhum na gravação. Os dados são os seis primeiros blocos que o script do cenário lança, tirados da própria exportação. O passo do roteiro com `ese` diz o estágio (grade, f12, aviso, cola, preenche, confere, segue, pronto).
- **A lista de opções nunca fica atrás da faixa:** sem espaço embaixo do campo, ela abre para cima, e a opção escolhida que ficar escondida vira falha da gravação (o conserto é do motor da DESIGN, de 28/12/2026). Na cena do "Marcar", a câmera chega perto dos turnos e a lista abre para baixo, à vista.
- **"Copiar o script":** o Edge sem janela não deixa a página escrever na área de transferência. O `cena.js` troca a área de transferência do site por uma que sempre aceita, e o site mostra o aviso de sempre.
- **A gravação em pedaços:** cada bloco de 600 quadros vira um trecho do vídeo e os quadros dele são apagados, para o disco não encher.

O relógio do site fica parado às 9 h do dia da gravação (`relogio.js`); a API usa o relógio do computador, e é dele a hora que aparece em "Última exportação" e no Histórico.

As versões 1 e 2 foram gravadas em 28/12/2026 com a `main` no commit `ae2e321`.

## O cenário (tudo inventado)

1ª SB, escala Ordinário, janeiro de 2027, vista pelo 2º Sgt FONSECA, gestor da 1ª SB. Três guarnições nos dois turnos (08h às 20h e 20h às 08h): Incêndio (4 funções), Resgate (3) e Salvamento (2). A equipe do dia tira 24 horas no Pronto em oito das nove funções; o JES fecha a nona. São 558 serviços no mês, em 186 blocos do ESE (31 dias, 2 turnos, 3 lançamentos).

| O que o vídeo faz | O que a tela mostra |
|---|---|
| Abre a janela com o turno B do Pronto sem o Turno (ESE) | "Vão ao ESE: 310 militares em 124 blocos", "Ficam de fora: 248" e "Falta marcar: Pronto, turno B: Turno (ESE)" |
| Marca o turno B e abre de novo | "Vão ao ESE: 558 militares em 186 blocos" |
| Gera a exportação completa | "Exportação completa gravada: 558 militares a incluir, o mês inteiro." |
| No dia 1º, de 8h às 20h, troca o 3º Sgt URBANO pelo Sd BEZERRA (Auxiliar de Linha do Incêndio) | "Incluir: 1 · Tirar à mão: 1" |
| Escolhe Alguns dias, de 01/01 a 07/01, e gera | A tabela "Tirar à mão no ESE", com a linha do URBANO |

Os militares que aparecem na tela do ESE refeita são os do dia 1º do cenário, com nome completo inventado.

## As cenas

| Cena | O que aparece | Legendas |
|---|---|---|
| Abertura | O cartão com o título e a arte do tema | (sem legenda) |
| 1. Sair do rascunho | A Escala do mês no rascunho, o botão apagado com o motivo, "Lançar prévia" e a confirmação | "A escala de janeiro está montada. Para ir ao ESE, ela precisa sair do rascunho." / "No rascunho, o botão Exportar para o ESE fica apagado, com o motivo embaixo." / "Clique em Lançar prévia e confirme. Você continua podendo alterar a escala." / "Com a prévia lançada, o botão acende." |
| 2. Conferir | A janela "Exportar para o ESE", a conferência, o link Marcar, o Turno (ESE) do turno B e a volta à janela | "Clique em Exportar para o ESE." / "Na primeira vez, vai a escala Completa, o mês inteiro." / "A conferência diz quanto vai ao ESE, o que fica de fora e por quê." / "Aqui, 248 ficam de fora: falta o Turno (ESE) do turno B do Pronto. Clique em Marcar." / "O Marcar leva direto ao cadastro. Escolha o Turno (ESE)." / "Volte à Escala do mês e abra a janela de novo." / "Agora nada fica de fora: vão os 558 militares, em 186 blocos." |
| 3. Gerar e copiar | "Gerar o script", a frase da exportação gravada, os quatro passos e "Copiar o script" | "Clique em Gerar o script." / "A exportação fica gravada, e a janela lembra os quatro passos no ESE." / "Clique em Copiar o script." |
| 4. No ESE | A tela do ESE refeita, com o selo "ESE (ilustração, dados inventados)": a grade de escalas, o Console, a frase de confirmação, o script colado, a inclusão preenchida, a confirmação e a grade com os blocos lançados | "No ESE, entre com a sua conta e abra a grade de escalas." / "Aperte F12 para abrir o Console do navegador." / "Na primeira vez, o navegador pede uma confirmação: digite allow pasting no Firefox, ou permitir colar no Chrome." / "Cole o script com Ctrl+V e aperte Enter." / "O script abre a inclusão, preenche o bloco e busca cada militar pela matrícula." / "Antes de confirmar, ele confere a tela do ESE com o bloco. Se não bater, para e avisa." / "Assim ele segue, bloco a bloco. O script só inclui: nunca exclui nada." / "No fim, o Console avisa: Pronto. Se parar no meio, ele diz em que bloco." |
| 5. Só a diferença | A troca de militar no dia 1º, a janela com "Só a diferença" marcada, "Alguns dias" de 01/01 a 07/01 e a tabela "Tirar à mão no ESE" | "Depois da primeira vez, vai só a diferença. Veja com uma troca: no dia 1º, sai o 3º Sgt URBANO." / "Trocar militar, e entra o Sd BEZERRA." / "Abra Exportar para o ESE de novo. Só a diferença já vem marcada." / "A conferência mostra o que mudou desde a última exportação: 1 a incluir e 1 a tirar à mão." / "Para lançar só um trecho do mês, escolha Alguns dias e o intervalo." / "Gere o script. Ele nunca exclui: o que saiu da escala aparece em Tirar à mão no ESE." / "Tire essas linhas no ESE. A próxima diferença já conta que elas saíram." |
| 6. O histórico | A aba Histórico, com as duas exportações, e "Copiar o script de novo" | "A aba Histórico guarda cada exportação: quando, quem, o tipo e quantos militares." / "Se um script parou no meio, use Copiar o script de novo. Gerar outro não lança o que faltou." |
| 7. Resumindo | Uma legenda só, sobre o Histórico | "Resumindo: lance a prévia, confira o que vai, gere e copie o script e cole no Console do ESE. Depois, mande só a diferença e tire à mão o que saiu." |

A versão 2 tem 3 minutos e 26 segundos, como a versão 1: as legendas e os passos são os mesmos.

## Onde o vídeo se afasta do roteiro da UNIVERSIDADE

- **São dois vídeos,** por decisão do usuário. Este fica com as cenas 6 a 13 do roteiro de partida.
- **A abertura é só o título,** como no vídeo de Cotas.
- **"Alguns dias" entra dentro da diferença,** antes de gerar. No roteiro de partida era uma cena própria, depois da diferença gerada; nesse ponto a janela diria "Nada mudou desde a última exportação.", com o botão apagado. O intervalo é de 01/01 a 07/01 (só o "até" muda), e não de 05/01 a 12/01: a troca do exemplo é no dia 1º, que já está na tela.
- **A troca do exemplo** é feita na tela, pelo "Trocar militar" da placa: sai o 3º Sgt URBANO e entra o Sd BEZERRA.
- **A volta do "Marcar"** é pelo menu, em "Escala do mês". O site lembra o mês que a pessoa escolheu, e a tela volta em janeiro.
- **A tela do ESE** é um desenho, não uma filmagem. O que é fiel ao material do usuário: o cabeçalho, a grade de escalas, os campos da inclusão, a lista "Escalas Adicionadas" e o Console embaixo. O que é só do desenho: a barra do navegador com o selo, as letras maiores, a tela "CONFIRMAR INCLUSÃO" (o material não a mostra; o desenho segue a página de teste do projeto) e as teclas F12, Ctrl + V e Enter que aparecem na tela.
- **O aviso do navegador** antes de colar não é copiado de navegador nenhum: o material do usuário não mostra esse momento. O desenho diz, com palavras próprias, que o navegador pede a frase, e digita "allow pasting", a frase que a janela do sistema ensina para o Firefox.
- **As mensagens do Console** são as do script do sistema ("Escala Ordinário, gerado em…", "Bloco 1 de 186 (…): 3 militares.", "Pronto: 186 blocos lançados."). O script não escreve "Conferência aprovada": a legenda é que conta que ele confere.
- **Os avisos que o site mostra no pé da tela** ("Script copiado.") ficam atrás da faixa da legenda.
- **Não entram:** a exportação que para no meio e a constante `COMECAR_NO_BLOCO`, o formulário do ESE que ficou aberto, a função que só existe na tela Editar do ESE e o que vê quem só consulta. O passo a passo de `docs/telas/exportar-para-o-ese.md` explica os três primeiros.
