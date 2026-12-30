# Vídeo: a tela Painel do mês (Confecção de escalas)

Vídeo do módulo Escalas, para o Acervo das Instruções, sobre a tela Painel do mês: onde está o peso do mês e onde está faltando, por serviço, por guarnição, por cota e por função. O painel só lê. Tem 3 min 15 s.

A versão 1 está gravada, à espera da revisão do usuário. Esta pasta guarda o que grava o vídeo. O arquivo do vídeo fica fora do repositório.

O formato é o padrão de produção dos vídeos (decisão do usuário de 28/12/2026): deitado (1920 × 1080), o site de verdade em tela cheia com dados inventados, a fala como legenda numa faixa escura embaixo, sem voz, e a mesma trilha. A abertura traz a arte do tema: as colunas do gráfico, uma por dia, com a mais alta em âmbar e a mais baixa vazada.

O roteiro de partida é da UNIVERSIDADE (29/12/2026), em `C:/projetos/escalas-2gb-universidade/.videos/painel-do-mes/roteiro.md`. Ela ajustou as falas à tela de verdade no mesmo dia, depois do levantamento do código.

## O que o usuário decidiu (29/12/2026, pelo roteiro da UNIVERSIDADE)

- **Os quatro modos:** Serviços, Guarnições, Cotas e Funções.
- **Entram também** o filtro do estado da escala, as unidades subordinadas e o detalhe do dia.
- **O fio do vídeo são as perguntas do escalante:** cada capítulo responde a uma pergunta que ele faria.
- **Só o escalante aparece** gravando.

## Como é gravado

A máquina é a do vídeo "Efetivo do dia" (`../video-efetivo-do-dia/roteiro.md`), copiada para esta pasta. O que muda:

- **O mouse de verdade sobre o alvo** (`sobre: true` no passo `passa`): a legenda acende um serviço no mês inteiro e a coluna abre a dica do dia quando o mouse entra. A gravação manda a entrada e a saída do mouse para o site.
- **A página rola um pouco** logo no começo: o título sai de cena, e o gráfico cabe inteiro acima da faixa da legenda do vídeo.
- **Nada muda no banco:** o painel só lê. A gravação começa com o navegador limpo, porque a tela guarda no aparelho o modo, os itens ligados e os estados.

A API sobe da pasta `apps/api` de uma cópia da `main`, com os três arquivos de `api/` copiados para `.dados/`: `RELOGIO=2027-01-20 SEMENTE=./semente-painel-do-mes.ts ./node_modules/.bin/tsx .dados/servidor-video.ts`.

O vídeo foi gravado em 29/12/2026 com a `main` no commit `ae2e321`.

## O cenário (tudo inventado)

1ª SB, janeiro de 2027 já montado. As guarnições e as funções têm os nomes do vídeo "Funções padrão", e o posto é escrito como lá.

| O que | Como | Para que |
|---|---|---|
| A escala publicada | "Ordinário": o Pronto, a equipe do dia nas sete vagas do Incêndio e do Resgate, 24 h. A Alfa tem seis militares | O grosso das horas; nos dias da Alfa o mês pesa menos |
| A escala em prévia | "Reforço do JES": de nenhum a cinco JES por dia. O primeiro reforça o Incêndio, o segundo o Resgate, e os outros ficam no turno, sem vaga | O filtro dos estados e o "Sem função" |
| A escala em rascunho | "Guardiões do Bioma": doze diárias de 8 h no mês | O filtro dos estados |
| O dia mais cheio | Sexta, 15: cinco JES e três diárias (252 h) | A frase e o detalhe do dia |
| O dia mais vazio | Domingo, 24: dia da Alfa, sem JES e sem diária (144 h) | A frase e o detalhe do dia |
| Sem escala | O Expediente dos cinco do Adm, nos dias úteis | O item que vem desligado na legenda |
| As cotas de janeiro | JES: 90, com meta do dia de 4 nos dias 9, 15, 16, 23 e 30. Bioma: 16, com meta de 2 nos dias 15 e 22 | O modo Cotas |
| A unidade de baixo | PB Agreste: uma equipe de três por dia, 24 h, na mesma escala | O botão "Unidades subordinadas" |
| Quem grava | Cb DINIZ, auxiliar administrativo, com o nível de acesso de escalante | |

## As cenas

| Cena | Na tela | Legendas |
|---|---|---|
| Abertura | O cartão "Painel do mês", com as colunas | |
| 1. "Como está o meu mês?" | A frase, o gráfico, a dica da coluna do dia 15, a linha da média e as marcas | "O Painel do mês responde às perguntas de quem escala: onde está o peso do mês, e onde está faltando." / "A frase responde em palavras: o total do mês, a média por dia, o dia mais cheio e o mais vazio." / "O gráfico mostra cada dia de serviço, das 8h às 8h." / "A linha tracejada é a média do mês. As marcas apontam o dia mais cheio e o mais vazio." |
| 2. "Qual dia está mais vazio?" | O clique em "dom 24" na frase, o detalhe do dia e as setas | "Os dias da frase são botões: clique para marcar o dia e abrir o detalhe." / "No detalhe, as setas passam de um dia para outro." |
| 3. "E só o JES?" | O mouse no JES; o Pronto desligado; a dica do Expediente; tudo desligado e ligado de novo | "Passe o mouse num serviço da legenda para acendê-lo no mês inteiro." / "A legenda liga e desliga cada serviço. A frase e a média acompanham." / "O Expediente vem desligado: ele não usa escala nem guarnição." / "Com tudo desligado, a frase pede para ligar um item." |
| 4. "Conto o que ainda é rascunho?" | Os botões do grupo "Escala"; o Rascunho e a Prévia desligados e ligados de novo | "Os botões do grupo Escala ligam e desligam cada estado: rascunho, prévia, publicada e retificada." / "Para ver só o que já é oficial, deixe só Publicada e Retificada." |
| 5. "Qual guarnição recebeu menos?" | O modo Guarnições, a frase e a dica do item "Sem função" | "No modo Guarnições, você vê quanto cada guarnição recebeu e quantas horas ficaram sem função." / "O que ficou sem função aparece à parte: são as horas no turno, sem vaga." |
| 6. "Quanto da cota já usei?" | O modo Cotas, medido em cotas; a linha do ritmo; o traço da meta; o detalhe do dia 15 | "No modo Cotas, o painel diz quanto da cota do mês já foi usado, em horas ou em cotas." / "A linha do ritmo é a cota dividida pelos dias: a coluna acima dela gasta a cota mais depressa." / "O traço na coluna é a meta do dia da cota." / "No detalhe do dia aparecem as cotas e a meta. Cada vaga preenchida consome uma cota." |
| 7. "Quem está cobrindo cada função?" | O modo Funções e a guarnição "Incêndio" | "No modo Funções, escolha a guarnição e veja as horas de cada função." / "Aqui não há comparação: é só o que foi escalado." |
| 8. "E as unidades de baixo?" | O botão "Unidades subordinadas", a frase com a soma e a nota do detalhe do dia | "Ligue Unidades subordinadas para somar o que as unidades de baixo lançaram." / "O detalhe do dia avisa que a conta inclui as unidades subordinadas." |
| 9. Resumindo | O gráfico | "Resumindo: Serviços mostra onde está o peso do mês; Guarnições, quem recebeu e o que ficou sem função; Cotas, quanto já foi usado; Funções, quem cobre cada função." / "A frase marca o dia mais cheio e o mais vazio, e a legenda liga e desliga. O painel só lê: para mexer, use a Escala do mês, o Efetivo do dia ou a Grade." |

## Onde o vídeo se afasta do roteiro da UNIVERSIDADE

Os seis primeiros pontos ela já aceitou em 29/12/2026, com as falas novas.

- **"Estado da escala" e "Medir em" não são textos da tela.** O grupo dos estados tem o rótulo "Escala", e os estados são botões de ligar e desligar, não um seletor.
- **"Unidades subordinadas" é um botão do cabeçalho,** ao lado do mês.
- **"No turno, sem vaga" e "Não usa escala nem guarnição" são dicas,** e não itens: o item visível é "Sem função". Cada dica aparece num modo: a primeira no "Sem função" do modo Guarnições, a segunda no Expediente do modo Serviços. O vídeo mostra as duas, cada uma no seu lugar, e a fala da cena 5 cita só a primeira.
- **O Expediente vem desligado** na legenda.
- **O painel mostra só o nome da guarnição** ("Incêndio"), sem a viatura.
- **O detalhe do dia mostra horas e quantidade de militares,** sem nomes.
- **O detalhe fecha no X,** e não com Esc.
- **O serviço de diária do cenário é o "Bioma"** (Guardiões do Bioma), como nos outros vídeos.
- **No modo Guarnições, as diárias do Bioma entram no "Sem função":** no cenário elas não têm guarnição. A frase diz 324 h sem função (228 h do JES sem vaga e 96 h do Bioma).
- **Entraram quatro legendas:** a da média e das marcas, a do Expediente desligado, a de tudo desligado e a do traço da meta na coluna.
- **O resumo virou duas legendas** de frase inteira, no lugar de uma lista com sinais de igual.
- **O vídeo tem 3 min 15 s,** menos que os 4 a 5 minutos previstos: a tela só lê, e cada pergunta se responde em poucos passos.
