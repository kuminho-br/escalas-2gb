# Vídeo 2.6: cotas

Vídeo do curso do sistema (trilha do escalante), para o Acervo das Instruções. Este documento descreve a versão de desktop, pedida pelo usuário por meio da UNIVERSIDADE em 28/12/2026: é a tela que o escalante mais usa. A versão 1 foi aprovada por ele em 28/12/2026 e está com a UNIVERSIDADE. Esta pasta guarda o que grava o vídeo. O arquivo do vídeo fica fora do repositório.

O formato é o do vídeo "Afastamentos do militar" (`../video-afastamento/roteiro.md`): deitado (1920 × 1080), o site de verdade em tela cheia com dados inventados, a fala como legenda numa faixa escura embaixo, sem voz, e a mesma trilha.

## A versão de celular foi aposentada

A primeira versão deste vídeo (21/12/2026) era em pé, com o site no tamanho do celular, e seguia o roteiro de dez cenas da UNIVERSIDADE. No dia seguinte a tela de Cotas foi refeita (6.297): a tabela deu lugar à lista com a cota aberta ao lado, as colunas Distribuídas e Dias viraram a régua, e a "meta" do dia passou a se chamar "reserva". O vídeo de celular e o roteiro de partida descrevem a tela antiga. A cena e o roteiro em passos daquela versão estão no histórico do git desta pasta.

## O que o usuário decidiu (28/12/2026)

- **Versão de desktop,** nos moldes do vídeo de Afastamentos.
- **A abertura é só o título,** e o vídeo começa já dentro da tela de Cotas.
- **Ficam fora** o Importar, as cotas das unidades de baixo, a trava pela unidade de cima e o Painel do mês: são casos raros ou de outra tela, e o manual os explica.
- **Só o vídeo de desktop vale;** o de celular ensina a tela antiga.
- **As legendas são novas,** escritas pela tela de hoje e pelo capítulo 4.9 do manual do usuário.

## Como é gravado

A máquina é a do vídeo de Afastamentos, copiada para esta pasta; os passos de 1 a 5 de lá valem aqui, com `SEMENTE=./semente-cotas.ts`. O que muda:

- **O cenário** (`api/semente-cotas.ts`) parte da carga de exemplo do projeto.
- **O `cena.js`** abre o site já na tela de Cotas, em dezembro de 2026, com a 1ª SB como unidade de trabalho. Antes, apaga o que o navegador da gravação lembrava de gravações antigas (o mês, a escala e o dia): sem isso, as outras telas abriam em janeiro.
- **O relógio do site** (`relogio.js`) fica parado às 9 h do dia da gravação. O cenário é de dezembro de 2026: gravado em outro mês, a semente para e pede a troca do mês.
- **A guarda da faixa:** o clique ou o destaque que ficaria atrás da faixa da legenda, ou fora do quadro, vira falha da gravação. Onde isso acontece, a câmera chega perto do lugar.
- **A planilha** baixada na cena de exportar vai para a pasta acima dos quadros.

A versão 1 foi gravada em 28/12/2026 com a `main` no commit `ae2e321`.

## O cenário (tudo inventado)

A 1ª SB da carga de exemplo em dezembro de 2026, vista pelo 2º Sgt FONSECA, gestor do 2º GB. Todas as cotas acumulam para o mês seguinte.

| Cota | Prioridade | Do mês | Escalados | Reservas |
|---|---|---|---|---|
| JES | 1 | 200 | 190 | só o total |
| CPRH | 2 | 21 | 21 | 21 em 7 dias |
| Defensoria | 3 | 28 | 26 | 26 em 13 dias |
| Bioma | 4 | 150 | 149 | só o total |
| PE Seguro | 5 | 166 | 165 | só o total |

A "Operação Verão" é um serviço de diária criado só para a cena de adicionar, editar e remover. Novembro tem a cota da Defensoria com os mesmos dias reservados, sem acumular.

O que o vídeo grava: cadastra a Operação Verão (40), muda para 45 e remove; na Defensoria, tira o dia 31 da cota e reserva 2 militares no dia 30 (as reservas chegam a 28 de 28); baixa a planilha; e copia as cinco cotas para janeiro de 2027, que abre com a sobra de dezembro (JES 10, Defensoria 2, Bioma 1 e PE Seguro 1).

## As cenas

| Cena | O que aparece | Legendas |
|---|---|---|
| Abertura | O cartão com o título | (sem legenda) |
| 1. Ler a tela | O mês, a lista pela prioridade, a régua do JES e a Defensoria aberta ao lado | "A cota é quantas vezes a unidade pode escalar militares num serviço de PJES ou de diária no mês." / "No alto, escolha o mês com as setas." / "À esquerda ficam as cotas do mês, pela prioridade: a 1 é preenchida antes da 2." / "Cada cota tem uma régua. A parte cheia são os militares já escalados: no JES, 190 de 200." / "Clique numa cota para abri-la à direita." / "Lá estão os números da cota: o total do mês, os escalados, as reservas e se ela acumula para o mês seguinte." |
| 2. Adicionar, editar e remover | A janela Adicionar cota com a Operação Verão; depois Editar e Remover, com a confirmação | "Para cadastrar, clique em Adicionar cota." / "Escolha o serviço e informe a quantidade." / "A prioridade já vem com a próxima livre." / "A lista só tem serviços de PJES ou de diária. Se faltar algum, cadastre-o antes na tela de Turnos." / "Acumula para o mês seguinte já vem marcada: o que faltar escalar neste mês passa para o próximo." / "Clique em Salvar." / "Para mudar uma cota, abra-a e use Editar." / "Para apagar, use Remover: o sistema pede confirmação antes." |
| 3. Os dias da cota | O calendário da Defensoria: o dia 31 sem cota, o dia 30 com reserva de 2, a soma das reservas e a barra das mudanças | "Abra a Defensoria. Embaixo fica o calendário dos Dias da cota." / "A reserva do dia é o mínimo de militares que a cota guarda para aquele dia. Cada traço é um militar." / "Clique num dia. Para o serviço não ter ninguém nele, marque Sem cota neste dia." / "O dia fica listrado, e some da Escala do mês." / "Para reservar, clique no dia e ajuste a Reserva do dia com o menos e o mais." / "O Máximo do dia é opcional." / "A soma aparece em Reservas: 28 de 28." / "O mais para de funcionar quando a soma chega ao disponível do mês." / "Para repetir a distribuição do mês passado, use Copiar dias de novembro." / "A barra de baixo conta as mudanças. Clique em Salvar os dias; Descartar desfaz tudo." |
| 4. Onde as cotas aparecem | A Escala do mês do Ordinário e a da Defensoria, e o Efetivo do dia | "Na Escala do mês, uma etiqueta na cor do serviço mostra quanto resta da cota." / "Na escala da Defensoria, as reservas usam a cota toda: só os dias com reserva aparecem." / "O dia 30, reservado há pouco, já espera os dois militares. O dia 31 saiu da escala." / "No Efetivo do dia, as mesmas etiquetas ficam no alto da tela." / "Quando a cota acaba, como a do CPRH, o sistema não deixa escalar mais naquele serviço." |
| 5. Exportar | A janela de exportar: a forma da linha, as cotas, o grupo Militar aberto e Baixar planilha | "No fim do mês, volte a Cotas e clique em Exportar." / "A planilha traz os serviços prestados nas cotas do mês, para o pagamento do PJES e das diárias." / "Em Forma da linha, escolha como a planilha se organiza." / "Em Cotas do mês, marque as que entram na planilha." / "Em Campos, abra cada grupo e marque os campos que você quer." / "Clique em Baixar planilha." |
| 6. De um mês para o outro | Janeiro só com a sobra, a janela da cópia e as cinco cotas copiadas | "Na virada do mês, não é preciso cadastrar tudo de novo. Vá ao mês seguinte." / "Janeiro ainda não tem cotas. Só aparece o que sobrou de dezembro, com o selo “só a sobra”." / "Clique em Copiar cotas de dezembro." / "A janela mostra cada cota antes de copiar. Você pode mudar a quantidade ou desmarcar a que não deve entrar." / "Clique em Copiar 5 cotas." / "As cotas de janeiro estão prontas, com a mesma prioridade." / "Na cota que acumula, o que faltou escalar em dezembro entra como sobra. A régua mostra a conta." / "Na cota aberta, a sobra aparece ao lado do total do mês." |
| 7. Resumindo | Uma legenda só; o destaque passa por Adicionar cota, o calendário, a lista, Exportar e Copiar cotas | "Resumindo: cadastre as cotas do mês, reserve os dias quando precisar, acompanhe o que resta, exporte a planilha e copie as cotas para o mês seguinte." |

## Onde o vídeo se afasta do que foi combinado

- **A ordem das cenas.** A proposta aprovada punha "De um mês para o outro" antes de "Onde as cotas aparecem" e de "Exportar". A passagem do mês leva a tela a janeiro, e as outras duas cenas são de dezembro; ela foi para o fim, antes do resumo, e o vídeo segue o mês do começo ao fim.
- **Os avisos que o site mostra no pé da tela** ("Cota de Operação Verão removida.", "5 cotas copiadas de dezembro de 2026.") ficam atrás da faixa da legenda. O resultado aparece na lista.
- **Ficam só na legenda:** o Máximo do dia e o "Copiar dias de novembro" são destacados, sem clique.
- **Não entram:** a caixa "Sem cota neste dia" que não marca quando já há gente escalada, e a pergunta de sair sem salvar os dias. O manual explica as duas.
