# Vídeo: preparar a exportação para o ESE

Vídeo do módulo Escalas, para o Acervo das Instruções. É o primeiro dos dois vídeos do ESE: este mostra o que se marca uma vez nos cadastros; o segundo, "Exportar para o ESE" (`../video-ese-exportar/roteiro.md`), mostra a exportação. O roteiro de partida, com treze cenas em duas partes, é da UNIVERSIDADE (28/12/2026); este vídeo é a parte 1 dele. O usuário corrigiu a versão 1 em 28/12/2026, e este documento descreve a versão 2, que espera a revisão dele. Esta pasta guarda o que grava o vídeo. O arquivo do vídeo fica fora do repositório.

O formato é o padrão de produção (`../video-afastamento/roteiro.md` e `../video-cotas/roteiro.md`): deitado (1920 × 1080), o site de verdade em tela cheia com dados inventados, a fala como legenda numa faixa escura embaixo, sem voz, e a mesma trilha.

## O que o usuário decidiu (28/12/2026)

- **Dois vídeos:** configurar e exportar. O roteiro de partida era um vídeo só, de 5 a 6 minutos.
- **O que entra neste:** as Listas do ESE (do administrador), a Equivalência no ESE da unidade na Estrutura, a Categoria (ESE) no serviço, o Turno (ESE) nos turnos e o bloco "No ESE" da guarnição.

Na revisão da versão 1:

- **Sai o tracejado âmbar da abertura.** Ele é a marca do vídeo de Afastamentos (o traço do afastado na Grade) e não diz nada aqui. No lugar dele, cada vídeo tem uma arte pequena do seu tema, ou nada. A deste vídeo são três cadastros do sistema e o equivalente de cada um no ESE: Pronto e PRONTO, Turno A e 1º TURNO, Incêndio e UNIDADE TÁTICA DE INCÊNDIO.
- **A lista do segundo turno ficava atrás da faixa da legenda.** Na cena dos turnos, as opções do Turno (ESE) do turno B abriam para baixo, por trás da faixa vermelha.

## Como é gravado

A máquina é a do vídeo de Cotas, copiada para esta pasta; os cinco passos de "Como é gravado" do vídeo de Afastamentos valem aqui. O que muda:

- **O cenário** (`api/semente-ese.ts`) serve aos dois vídeos do ESE. Este usa `PARTE=configurar`: nenhum cadastro tem equivalência no ESE, e quem grava é administrador.
- **As portas** são as da sessão que gravou: o site em 5399, a API em 8987 (`PORTA=8987 ORIGEM=http://127.0.0.1:5399`) e o Edge em 9533.
- **O `cena.js`** abre o site em Configurações, nas Listas do ESE, com a 1ª SB como unidade de trabalho e o bloco Identificação das fichas recolhido (`localStorage['ficha:recolhidas']`), como fica na tela de quem já usa: o bloco do ESE aparece no alto.
- **A lista de opções** que o vídeo desenha quando se clica num campo mostra só as oito primeiras opções: um lançamento do ESE tem até dezessete funções.
- **A lista de opções nunca fica atrás da faixa:** sem espaço embaixo do campo, ela abre para cima, como no navegador, e a opção escolhida que ficar escondida vira falha da gravação (o conserto é do motor da DESIGN, de 28/12/2026). Na cena dos turnos, que ficam no pé de uma página que não rola mais, a câmera chega perto dos dois turnos e as duas listas abrem para baixo, à vista.
- **O menu de três pontos** da Árvore hierárquica abre ao apertar o botão, e não ao soltar: o passo usa `faz` para apertar.
- **A gravação em pedaços:** cada bloco de 600 quadros vira um trecho do vídeo e os quadros dele são apagados, para o disco não encher.

As versões 1 e 2 foram gravadas em 28/12/2026 com a `main` no commit `ae2e321`.

## O cenário (tudo inventado)

A 1ª SB da carga de exemplo, vista pelo 2º Sgt FONSECA, administrador. As listas do ESE são as que o sistema já traz (migração 0117).

| Cadastro | O que tem | O que o vídeo marca |
|---|---|---|
| 2º GB | sem equivalência | OME: 2º GB - 2º GRUPAMENTO DE BOMBEIROS |
| 1ª SB | sem equivalência | Ponto-base: 1ªSB / CARUARU |
| Serviço Pronto | turnos A (08h às 20h) e B (20h às 08h) | Categoria: PRONTO; Turno: 1º TURNO e 2º TURNO |
| Modelo Incêndio | Chefe de Guarnição, Motorista, Chefe de Linha e Auxiliar de Linha | Lançamento: INCÊNDIO › UNIDADE TÁTICA DE INCÊNDIO, e a função do ESE de cada uma |

Os modelos Resgate e Salvamento e o serviço JES existem no cenário e ficam sem marcar: o vídeo diz para repetir neles.

## As cenas

| Cena | O que aparece | Legendas |
|---|---|---|
| Abertura | O cartão com o título e a arte do tema | (sem legenda) |
| 1. As listas do ESE | Configurações, Listas do ESE: os blocos OME e Ponto-base, os Grupos e lançamentos e as funções da Unidade Tática de Incêndio | "O sistema lança a escala no ESE por você. Antes, cada cadastro precisa dizer qual é o seu equivalente no ESE." / "Isso se faz uma vez. Comece em Configurações, nas Listas do ESE." / "Elas guardam as opções do ESE, escritas como aparecem lá: OME, Ponto-base, Categoria e Turno." / "Mais abaixo, os Grupos e lançamentos. Cada lançamento guarda as suas funções." / "Só o administrador inclui, edita ou desativa uma opção destas listas." |
| 2. A unidade | A tela inicial, a Árvore hierárquica, o menu do 2º GB e o da 1ª SB, e a janela "ESE de…" | "A unidade se marca na Árvore hierárquica, que abre pela tela inicial." / "No menu do grupamento, escolha Equivalência no ESE." / "Escolha a OME. As seções de baixo usam a OME do grupamento." / "A escolha grava na hora: não há botão de salvar." / "Na seção, o Ponto-base, que é de cada uma." / "A OME da seção fica sem escolha: a escala usa a do grupamento." |
| 3. O serviço e os turnos | A tela inicial, Confecção de escalas, Turnos, o serviço Pronto: a Categoria (ESE) e o Turno (ESE) dos dois turnos | "O serviço e os turnos ficam em Turnos, na Confecção de escalas." / "Abra o serviço e escolha a Categoria (ESE)." / "Sem escolha, o serviço não vai ao ESE." / "Em cada turno, escolha o Turno (ESE)." / "Faça o mesmo nos outros serviços da escala, como o JES." |
| 4. A guarnição | Modelos de guarnição, o modelo Incêndio, o bloco "No ESE · 1ª SB": o Lançamento, as quatro funções e o bloco Acumulada | "Por fim, os Modelos de guarnição. Abra o modelo e vá ao bloco No ESE." / "Escolha o Lançamento: o grupo e o lançamento do ESE." / "Depois, a função do ESE de cada função da guarnição." / "Sem o lançamento e as funções, a guarnição fica fora da exportação." / "O bloco Acumulada só se usa quando esta guarnição acumula outra guarnição inteira." / "Repita nos outros modelos. O que a seção não marcar vem da unidade de cima." |
| 5. Resumindo | Uma legenda só, sobre o modelo já marcado | "Resumindo: a OME e o Ponto-base na unidade, a Categoria no serviço, o Turno em cada turno, e o lançamento e as funções em cada guarnição. Feito uma vez, a escala já pode ir ao ESE." |

A versão 2 tem 2 minutos e 36 segundos, como a versão 1: as legendas e os passos são os mesmos.

## Onde o vídeo se afasta do roteiro da UNIVERSIDADE

- **São dois vídeos,** por decisão do usuário. Este fica com as cenas 1 a 5 do roteiro de partida e ganha um resumo próprio.
- **A abertura é só o título,** como no vídeo de Cotas. A fala da abertura virou a primeira legenda.
- **Quem grava é o administrador,** nos quatro cadastros. O roteiro de partida punha o administrador nas Listas do ESE e o escalante no resto; com um vídeo só para configurar, uma conta só evita a troca de usuário no meio.
- **A unidade em duas janelas:** a OME no 2º GB e o Ponto-base na 1ª SB. O roteiro de partida abria só a janela da 1ª SB, com os dois campos. Assim o vídeo mostra, na tela, que a OME vem da unidade de cima.
- **O caminho passa pela tela inicial:** é por ela que se chega à Árvore hierárquica e à Confecção de escalas a partir das Configurações.
- **O modelo de guarnição é o Incêndio,** com quatro funções. O roteiro de partida dizia "ABT".
- **Legendas a mais,** que não estavam nas falas: "A escolha grava na hora: não há botão de salvar.", "Sem escolha, o serviço não vai ao ESE.", "Faça o mesmo nos outros serviços da escala, como o JES.", "Sem o lançamento e as funções, a guarnição fica fora da exportação." e "Repita nos outros modelos."
- **Não entram:** o "+ Combinação" do bloco "Quando acumula", o botão "Seguir a de cima", o desativar de uma opção das listas e a marca "só no Editar" das funções. A tela mostra os quatro; o vídeo não fala deles.
