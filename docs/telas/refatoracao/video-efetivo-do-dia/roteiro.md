# Vídeo: a tela Efetivo do dia (Confecção de escalas)

Vídeo do módulo Escalas, para o Acervo das Instruções, sobre a tela Efetivo do dia da Confecção de escalas: ler o dia, escalar ali mesmo, mexer na meta do dia e gerar o PDF. Tem 4 min 25 s.

A versão 1 está gravada, à espera da revisão do usuário. Esta pasta guarda o que grava o vídeo. O arquivo do vídeo fica fora do repositório.

O formato é o padrão de produção dos vídeos (decisão do usuário de 28/12/2026): deitado (1920 × 1080), o site de verdade em tela cheia com dados inventados, a fala como legenda numa faixa escura embaixo, sem voz, e a mesma trilha. A abertura traz a arte do tema: três linhas do tempo, das 8h às 8h, que se enchem trecho a trecho; a vaga que faltava entra por último.

O roteiro de partida é da UNIVERSIDADE (29/12/2026), em `C:/projetos/escalas-2gb-universidade/.videos/efetivo-do-dia/roteiro.md`.

## O que o usuário decidiu (29/12/2026, pelo roteiro da UNIVERSIDADE)

- **A tela é a da Confecção** (menu Confecção de escalas, Efetivo do dia). A tela de mesmo nome da Visualização, só de leitura, fica fora.
- **Entram:** ler o dia, escalar no dia, a meta do dia e o Gerar PDF.
- **Só o escalante aparece** gravando.
- **Um vídeo só,** de cerca de 5 minutos.

## Como é gravado

A máquina é a da série "Grade geral" (`../video-grade-geral/roteiro.md`), copiada para esta pasta. O que muda:

- **O relógio fica em 20/01/2027,** no site e no servidor, e o dia do vídeo é 26/01/2027: nenhum turno do dia começou, e o escalante muda a escala em prévia sem a janela "Alterar o passado".
- **O passo de arrastar** (`R.arrasta`): o site arrasta por eventos de ponteiro e acha a vaga pelo ponto da tela, então a gravação manda o apertar, os movimentos e o soltar de verdade. A página rola enquanto o mouse leva o militar, porque a vaga fica longe da faixa de cima.
- **O calendário** (`R.calendario`): o botão da data abre o calendário do próprio navegador, que não faz parte da página. A gravação o desenha por cima, como já faz com as listas de opções, e põe o dia escolhido no campo da data.
- **A folha do PDF:** a primeira página do PDF que o sistema gerou neste cenário (`efetivo-do-dia.png`) aparece por cima do site, como num leitor de PDF. Para refazer a imagem: gravar com `--semfolha` (o clique em "Baixar o PDF" baixa o arquivo de verdade) e converter a página 1 em PNG.
- **O mouse do passo `passa`** pode parar na beira do alvo (`desloca`), para não cobrir o número do selo.

A API sobe da pasta `apps/api` de uma cópia da `main`, com os três arquivos de `api/` copiados para `.dados/`: `RELOGIO=2027-01-20 SEMENTE=./semente-efetivo-do-dia.ts ./node_modules/.bin/tsx .dados/servidor-video.ts`.

O vídeo foi gravado em 29/12/2026 com a `main` no commit `ae2e321`.

## O cenário (tudo inventado)

1ª SB, escala Ordinário, janeiro de 2027 em prévia. O dia do vídeo é a terça, 26/01/2027. As guarnições e as funções têm os nomes do vídeo "Funções padrão", e o posto é escrito como lá ("2º Sgt", "Cb", "Sd").

| O que | Quem ou onde | Para que |
|---|---|---|
| A meta padrão | Incêndio (ABT), Resgate (AR) e Salvamento (ABS), nesta ordem | A ordem dos cartões e o painel "Meta do dia" |
| A guarnição completa | Incêndio: 2º Sgt ROCHA, Cb VIEIRA, Sd DANTAS e Sd MOURA, as 24 h | A única ativada quando o vídeo começa |
| A vaga de dia | Resgate: falta o segundo socorrista das 8h às 20h | A vaga que o Sd NERY ocupa |
| Sem função | Sd NERY, CNH B, no JES das 8h às 20h | A faixa "Alocados sem função" e o arrastar |
| De ontem | A Delta, de serviço em 25/01 até as 8h; o Sd LOPES é combatente do Incêndio | A placa apagada |
| O acúmulo | 2º Sgt ROCHA chefia o Incêndio e, por acúmulo, o Salvamento | O "Tirar acúmulo" |
| A vaga simples | Salvamento: falta o motorista (CNH D) das 8h às 20h | O "Escolher militar"; só o Cb LINS pode |
| A vaga de dois horários | Salvamento: o combatente falta as 24 h | O "Qual horário?" |
| O voluntariado | Cb LINS, Sd FARIAS, Sd GOMES e Sd NEVES (Bravo) marcaram o dia 26 | Quem a janela "Escolher militar" mostra |
| Sem escala | St TAVARES, 3º Sgt CHAVES e Sd PRADO, no expediente das 8h às 16h | O bloco "Sem escala" |
| A unidade de baixo | PB Agreste, com a guarnição "Incêndio do posto" no dia | O bloco da unidade e a caixa "entra no PDF" |
| O modelo fora da meta | Florestal (ABTF) | O que a janela "Adicionar guarnição" oferece |
| Quem grava | Cb DINIZ, auxiliar administrativo, com o nível de acesso de escalante | |

## As cenas

| Cena | Na tela | Legendas |
|---|---|---|
| Abertura | O cartão "Efetivo do dia", com as linhas do tempo | |
| 1. Escolher o dia | O dia 25 aberto; o calendário escolhe o 26; as setas vão ao 27 e voltam | "O Efetivo do dia mostra, guarnição por guarnição, quem está de serviço em cada hora do dia. E dá para escalar ali mesmo." / "Escolha o dia no calendário, ou ande com as setas." / "No teclado: Espaço abre o calendário, e as setas trocam o dia." |
| 2. Os cartões das guarnições | O selo da posição (com a dica), a linha do tempo, a dica com o horário da placa, a vaga do Resgate e o selo "ativada" | "Cada cartão é uma guarnição, na ordem em que deve sair." / "Em cada função, a linha do tempo mostra quem cobre cada horário e onde ficou vaga." / "A guarnição só conta como ativada quando todas as funções têm o mínimo em todo o horário." |
| 3. Quem vem de ontem e quem é sem escala | A placa apagada do Sd LOPES (com a dica) e o bloco "Sem escala" | "A placa apagada é de quem vem do turno de ontem." / "O bloco Sem escala mostra quem está no dia fora das escalas, como o expediente." / "Aqui só se vê: quem lança é a Grade geral." |
| 4. Escalar quem está sem função | O Sd NERY é arrastado até a vaga de socorrista do Resgate | "Quem está no turno sem função aparece em cima." / "Arraste para a vaga, ou toque nele e depois na vaga." / "A vaga se encaixou, e o Resgate passou a contar como ativada." |
| 5. Escolher militar | A vaga do motorista do Salvamento (Cb LINS) e a do combatente, com o "Qual horário?" (Sd FARIAS) | "Na vaga vazia, Escolher militar mostra só quem pode." / "Quando a vaga cai em mais de um horário cadastrado, a tela pergunta qual." / "Escolhido o horário, é só escolher o militar." |
| 6. Trocar, remover e tirar acúmulo | O Sd DANTAS é solto sobre o Sd CUNHA; o "Ver alocações" do Sd MOURA; o trecho do acúmulo do 2º Sgt ROCHA | "Soltou numa vaga ocupada? Os dois trocam de lugar." / "O Sd DANTAS foi para o Resgate, e o Sd CUNHA, para o Incêndio." / "Para remover, clique no militar e em Ver alocações." / "Remover tira o militar do turno. Quem você remove não volta ao gerar a pré-escala de novo." / "No trecho de quem acumula, o botão é Tirar acúmulo." |
| 7. A meta do dia | O painel "3 guarnições, 2 ativadas" e a seta que leva o Salvamento para antes do Resgate | "A meta do dia diz quais guarnições devem sair neste dia, e em que ordem." / "Mude a ordem pelas setas do cartão." |
| 8. Desativar, reativar e adicionar | O Salvamento é desativado e reativado; a janela "Adicionar guarnição"; o "Voltar ao padrão" | "Desativar tira a guarnição deste dia." / "Quem está escalado só nela neste dia sai da escala." / "Se errar, Desfazer devolve." / "Ela fica em Desativadas hoje, e Reativar a põe de volta." / "Ela volta no fim da meta, sem os militares: quem saiu não volta sozinho." / "Adicionar guarnição põe outro modelo neste dia." / "Mexeu demais? Voltar ao padrão devolve a meta de sempre, sem desescalar ninguém." |
| 9. As unidades de baixo e o PDF | O bloco do PB Agreste, a caixa desmarcada e marcada, o "Gerar PDF (2)" e a folha do PDF | "As unidades de baixo aparecem no fim, com o efetivo delas." / "A caixa ao lado do nome diz se a unidade entra no PDF." / "Gerar PDF faz o documento do efetivo do dia, com as unidades que você marcou." |
| 10. Resumindo | A tela do dia | "Resumindo: cada cartão é uma guarnição, na ordem da meta, e a linha do tempo mostra quem cobre cada hora." / "Arraste ou toque para escalar, troque os dois, remova e tire o acúmulo. Na meta do dia: ordem, desativar, reativar, adicionar e voltar ao padrão." |

Nada é removido de verdade: o "Remover" e o "Tirar acúmulo" são só mostrados, como o roteiro pede.

## Onde o vídeo se afasta do roteiro da UNIVERSIDADE

- **O calendário é o do navegador,** e não uma janela do site. O vídeo o desenha por cima da tela, com o dia 25 marcado, e escolhe o 26. Por isso o vídeo começa no dia 25.
- **O horário não aparece escrito na placa.** Ele está na dica da placa ("Pronto · 8h às 8h"), que o vídeo mostra com o mouse parado; escrito, só na vaga ("vaga 8h às 20h").
- **O clique no trecho ocupado pega o militar,** e não abre o "Remover". O "Remover" fica atrás do botão "Ver alocações", na barra de baixo; o vídeo mostra esse caminho e a legenda o diz. No trecho de quem acumula o clique abre a janela direto, com o "Tirar acúmulo".
- **O "Reativar" devolve a guarnição sem os militares.** Quem foi desescalado ao desativar só volta pelo "Desfazer". O vídeo ganhou a legenda "Ela volta no fim da meta, sem os militares: quem saiu não volta sozinho."
- **A janela "Adicionar guarnição" não tem "Cancelar":** fecha no X. O vídeo mostra a lista e fecha.
- **O bloco da unidade de baixo já vem aberto,** e "entra no PDF" não é texto: é uma caixa de marcar ao lado do nome da unidade. O vídeo desmarca e marca a caixa.
- **O PDF não abre na tela.** O "Gerar PDF" abre o painel "PDF gerado", com o botão "Baixar o PDF"; o vídeo mostra, depois do clique, a primeira página do PDF gerado no cenário.
- **O painel da meta diz "3 guarnições, 2 ativadas",** e não 1: quando ele abre, o Resgate já foi completado na cena 4.
- **Não entram a vaga opcional e a linha fina:** o cenário não tem função com vaga opcional (a linha fina só existe em função sem limite de militares).
- **Entraram três legendas curtas** que dizem o resultado de um passo: "A vaga se encaixou, e o Resgate passou a contar como ativada.", "Escolhido o horário, é só escolher o militar." e "O Sd DANTAS foi para o Resgate, e o Sd CUNHA, para o Incêndio."
- **O resumo virou duas legendas** de frase inteira, no lugar de uma lista com sinais de igual.
- **A terceira guarnição é o Salvamento (ABS),** e o militar sem escala são três do expediente.
