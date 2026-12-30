# Vídeo: habilitações e CNH

Vídeo para o Acervo das Instruções, sobre a CNH e o quadro de motoristas: o que são, onde se atualizam e onde pesam no resto do sistema. Tem 4 min 24 s.

A versão 1 está gravada, à espera da revisão do usuário. Esta pasta guarda o que grava o vídeo. O arquivo do vídeo fica fora do repositório.

O formato é o padrão de produção dos vídeos (decisão do usuário de 28/12/2026): deitado (1920 × 1080), o site de verdade em tela cheia com dados inventados, a fala como legenda numa faixa escura embaixo, sem voz, e a mesma trilha. A abertura traz a arte do tema: a carteira com as cinco categorias, que acendem uma a uma.

O roteiro de partida é da UNIVERSIDADE (29/12/2026), em `C:/projetos/escalas-2gb-universidade/.videos/habilitacoes-e-cnh/roteiro.md`. Ela ajustou as falas à tela de verdade no mesmo dia, depois do levantamento do código.

## O que o usuário decidiu (29/12/2026, pelo roteiro da UNIVERSIDADE)

- **Editar em dois lugares:** a ficha do militar, pela seção (bloco Habilitações), e a Minha ficha, pelo próprio militar ("Pedir atualização").
- **Os reflexos:** escalar ("Escolher militar", acúmulo e troca); funções padrão e pré-escala; Grade e resumo do dia; Motoristas do dia e a pesquisa do Pecúlio.
- **O cenário é o do vídeo "Funções padrão".**
- **Um vídeo só,** de cerca de 5 minutos.

## Como é gravado

A máquina é a do vídeo "O acúmulo de funções" (`../video-acumulo-de-funcoes/roteiro.md`), copiada para esta pasta. O que muda:

- **O desenho do "o que é"** (`quadro: true` no passo): as categorias A a E com a hierarquia do Código de Trânsito (E habilita D, D habilita C, C habilita B; a A fica à parte) e a marca do quadro de motoristas. Cada peça do desenho aparece no instante do seu `data-em`.
- **Duas trocas de conta** (o passo `conta`): entra o Sd CUNHA, para a Minha ficha, e volta o gestor. Um cartão cobre o site enquanto a conta muda.
- **Três módulos num vídeo só:** a Confecção de escalas, a Visualização de escalas e o Pecúlio Digital, abertos pela tela inicial, como o usuário faz.
- **O relógio fica em 12/01/2027,** no site e no servidor: o dia 13 ainda não começou.
- **A ficha do Sd PAIVA é salva de verdade** (a CNH C), o pedido do Sd CUNHA é enviado de verdade e o Sd PAIVA é escalado de verdade como Motorista do Resgate. A pré-escala de fevereiro é só mostrada, duas vezes, e cancelada.

A API sobe da pasta `apps/api` de uma cópia da `main`, com os três arquivos de `api/` copiados para `.dados/`: `RELOGIO=2027-01-12 SEMENTE=./semente-habilitacoes-e-cnh.ts ./node_modules/.bin/tsx .dados/servidor-video.ts`.

O vídeo foi gravado em 29/12/2026 com a `main` no commit `ae2e321`.

## O cenário (tudo inventado)

1ª SB, escala Ordinário (só o Pronto). Janeiro de 2027 está em prévia; fevereiro, em rascunho e sem a pré-escala. As guarnições, as funções e o posto são os do vídeo "Funções padrão": o motorista do Incêndio (ABT) pede CNH D, e o do Resgate (AR), CNH C.

| O que | Como | Para que |
|---|---|---|
| O Sd PAIVA (Alfa) | CNH B, no quadro de motoristas; a função padrão dele é Motorista do Resgate, que pede C. Entra no turno sem função | A vaga vazia do dia 13, o aviso das funções padrão e o da pré-escala |
| O Sd CUNHA (Alfa) | Sem CNH; tem conta própria, sem nível de acesso | O pedido pela Minha ficha |
| O Cb VIEIRA (Alfa) | CNH D, motorista do Incêndio; de férias de 10 a 19/02; a reserva dele é o Sd DANTAS, sem a D | A linha da reserva na pré-escala de fevereiro |
| As outras equipes | Cada uma com um motorista D e um C | A pesquisa do Pecúlio e os "Motoristas do dia" |
| A Alfa | Tira a quarta, 13/01 | O dia do vídeo |
| Quem grava | 2º Sgt FONSECA, da 1ª SB, com o nível de acesso de gestor | Edita a ficha, escala e pesquisa pela CNH |

## As cenas

| Cena | Na tela | Legendas |
|---|---|---|
| Abertura | O cartão "Habilitações e CNH", com a carteira | |
| 1. O que é | A Escala do mês do dia 13 e o desenho da hierarquia | "A CNH decide quem pode dirigir cada viatura da escala. Veja o que ela é, onde se atualiza e onde ela pesa." / "A CNH é do militar, de A a E, e segue a hierarquia do Código de Trânsito: quem tem D também dirige C e B. A moto, A, é separada." / "Mas, para a escala, ela só vale com o militar no quadro de motoristas." |
| 2. A vaga que ele não cobre | O encaixe vazio de Motorista do Resgate; a janela "Escolher militar" (a descrição e o rodapé); as Funções padrão com o aviso; a janela da pré-escala de fevereiro com o quadro "Entram sem função" e a linha da reserva | "A vaga diz a CNH que pede. Quem não tem fica de fora, e o rodapé conta quantos e por quê." / "Nas funções padrão, o aviso de CNH mostra quem está numa função que não pode cobrir." / "Na tela, só dá para escolher a função cuja CNH o militar tem." / "E a pré-escala avisa antes de gravar: quem não tem a CNH da função padrão entra sem função, e a reserva sem a CNH não cobre a vaga." |
| 3. A seção atualiza a ficha | Militares; a busca "PAIVA"; a ficha; Habilitações, "Editar"; o clique na C; a dica da B ("Vale pela categoria C."); "Salvar habilitações" | "A seção do militar atualiza as habilitações na ficha. Marque a categoria nova, e as que ela habilita acendem sozinhas." / "A CNH só vale para a escala com o militar no quadro de motoristas." / "Salvou, já vale: “Habilitações: salvo. Já vale na ficha.”" |
| 4. O militar pede pela Minha ficha | O cartão da troca de conta; a Minha ficha do Sd CUNHA; "No quadro de motoristas" e a B; "Pedir atualização"; os selos "Aguardando"; o cartão da volta | "Outro jeito: o próprio militar pede." / "O próprio militar também pode pedir, na Minha ficha. Quem cuida do Pecúlio aprova, e vale na hora. Há um vídeo só sobre isso." / "De volta à seção: o que muda com a CNH C do Sd PAIVA." |
| 5. Reflexo: escalar | A mesma vaga: o Sd PAIVA aparece em "Da unidade" ("No turno, sem função"); o clique o põe na vaga | "Com a CNH nova, ele já aparece para a vaga." / "No acúmulo e na troca, a CNH da vaga é conferida de novo." |
| 6. Reflexo: funções padrão e pré-escala | As Funções padrão sem o aviso; a pré-escala de fevereiro sem a frase do Sd PAIVA e ainda com a da reserva | "Com a CNH C na ficha, o aviso some sozinho nas funções padrão." / "E a pré-escala já o põe como Motorista do Resgate." / "O aviso da reserva continua: o Sd DANTAS segue sem a D." |
| 7. Reflexo: a Grade | A marca ao lado do nome, com a dica "Motorista · CNH C (habilita C e B)"; o resumo do dia 13; o painel do dia com "CNH C" | "Na Grade, a marca mostra a CNH mais alta: o carro de passeio é a B; o carro de bombeiros, a C, D ou E." / "No resumo do dia, a lista dos motoristas. No painel do dia, a CNH do militar." |
| 8. Reflexo: Motoristas do dia | A tela inicial; a Visualização de escalas; o Efetivo do dia do dia 13; a lista "Motoristas do dia" | "Na Visualização de escalas, abra o Efetivo do dia." / "No Efetivo do dia, a lista Motoristas do dia mostra, de relance, quem pode dirigir e onde está. Ela também sai no PDF." |
| 9. Reflexo: procurar no Pecúlio | A tela inicial; o Pecúlio Digital; o Pecúlio Geral; "Critérios de pesquisa", "Outros filtros"; "CNH C" e "No quadro de motoristas: Sim"; "Buscar"; o resultado | "No Pecúlio Digital, abra o Pecúlio Geral." / "Para achar motoristas, pesquise pela categoria. Quem tem uma categoria que habilita a escolhida também entra: D e E habilitam C." |
| 10. Resumindo | O resultado da pesquisa | "Resumindo: a CNH vai de A a E, pela hierarquia do Código de Trânsito (a A é separada), e só vale para a escala no quadro de motoristas." / "A seção atualiza na ficha, em Habilitações, e o militar pede na Minha ficha. A vaga diz a CNH que pede, e o Escolher militar só mostra quem pode." / "O aviso de CNH aparece nas funções padrão e na pré-escala. A Grade traz a marca e a lista dos motoristas; a Visualização, os Motoristas do dia; o Pecúlio, a pesquisa por categoria." |

Textos da tela que o vídeo mostra: "Dia 13 de janeiro de 2027, 8h às 20h: Motorista (CNH C) na Resgate."; "Ficaram de fora 10: 10 sem a CNH exigida"; "Pede CNH C; no cadastro ele tem B. Entra sem função até você trocar."; "Sem a CNH. Sd PAIVA está como Motorista do Resgate, que pede CNH C, e no cadastro tem B. (14 serviços)"; "Dias 10, 14 e 18: Cb VIEIRA afastado e a reserva Sd DANTAS não tem a CNH D; Motorista, Incêndio ficou sem ninguém."

## Onde o vídeo se afasta do roteiro da UNIVERSIDADE

Ela aceitou estes pontos em 29/12/2026 e mandou as falas novas.

- **A janela da pré-escala de fevereiro aparece duas vezes:** na cena 2, ainda com a CNH B (com a frase do Sd PAIVA e a linha da reserva), e na cena 6, depois da C (só a da reserva). Assim a ordem dos fatos fica verdadeira. A pré-escala não é gravada.
- **O contador "1 aviso de CNH" fica no cabeçalho de cada equipe,** e pela tela não dá para escolher uma função cuja CNH o militar não tem: o aviso só existe para um padrão gravado antes, que é como o cenário nasce.
- **O bloco Habilitações abre só de leitura.** Clica-se em "Editar", marca-se a C e salva-se em "Salvar habilitações"; o aviso é "Habilitações: salvo. Já vale na ficha."
- **Na Minha ficha são caixas de marcar,** e o militar marca também "No quadro de motoristas". O aviso é "Pedido enviado. Aguarde a análise de quem cuida do Pecúlio."
- **A dica da marca da Grade mostra só a categoria mais alta:** "Motorista · CNH C (habilita C e B)".
- **"Motoristas do dia" só existe na Visualização de escalas.** As colunas são Horário, Militar, CNH, Guarnição, Função e SB.
- **No Pecúlio, o item do menu é "Pecúlio Geral",** o botão é "Buscar" e os cartões do resultado não mostram a CNH: a prova são as etiquetas do filtro e os nomes.
- **Quem grava é o gestor da 1ª SB.**

O que mais difere, e ela ainda não viu:

- **O rodapé da janela diz "Ficaram de fora 10: 10 sem a CNH exigida"** (só esse motivo, no cenário), e a janela abre na aba "Acumulando", com o Cb VIEIRA.
- **Na cena 5 o Sd PAIVA aparece com a marca "No turno, sem função"** (ele já estava no turno), e o clique o move para a vaga: "Sd PAIVA saiu do turno sem função e foi para a vaga de Motorista na Resgate."
- **Nos "Motoristas do dia" o Sd PAIVA aparece só no turno do dia** (a vaga da noite não foi preenchida no vídeo).
- **A pesquisa traz 8 militares** (os motoristas com C ou D das quatro equipes), e a tela avisa que outros ficam de fora por falta de nível de acesso.
- **Entraram três legendas:** "Salvou, já vale: “Habilitações: salvo. Já vale na ficha.”", "Na Visualização de escalas, abra o Efetivo do dia." e "No Pecúlio Digital, abra o Pecúlio Geral."
- **O resumo virou três legendas** de frase inteira.
- **A equipe Alfa tem sete militares** (entrou o Sd NERY, segundo socorrista), para só a vaga de motorista ficar vazia no Resgate.
