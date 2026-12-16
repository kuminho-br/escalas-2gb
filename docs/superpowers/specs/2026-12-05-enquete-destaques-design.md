# Enquete dos destaques do 2º GB: a experiência (design)

05/12/2026. Escrito pela DESIGN com as decisões do usuário de 05/12/2026, que aprovou este documento no mesmo dia. As regras e o modelo de dados são da CONCEPÇÃO, em `docs/ideias/enquete-destaques.md` (branch `docs-ideia-enquete-destaques`). Este documento cuida só da experiência: as telas, o movimento, as imagens e o som. Os mockups estão na área "Enquete dos destaques" do Manual, `docs/telas/refatoracao/enquete/index.html` (o código em `enquete.js` e `enquete.css`). O mockup é guia, não gabarito.

## Por quê

O usuário quer uma experiência única, com uma sensação extrema de pertencimento ao 2º GB: votar nos destaques tem que parecer um ritual da tropa, e não um formulário. O sentimento do ponto alto é **orgulho e pertencimento**.

A urgência vem da modelagem: é uma ferramenta de última hora.

## Objetivos

- O militar do QBMG vota em poucos toques, pelo celular, e sai orgulhoso de ter votado.
- Quem ainda não votou é chamado pela tela inicial, sem ser bloqueado.
- Os oficiais acompanham tudo e veem o que mudou desde a última visita.

## Não objetivos

- Mudar as regras da modelagem: quem vota, quem é votado, o voto único e o que cada um vê.
- Mudar o tema das outras telas.
- Ranking, apuração ou nomes de votantes para o QBMG.

## Anti-objetivos (o que seria um fracasso, mesmo funcionando)

- A votação parecer um formulário comum.
- A animação atrasar ou confundir o voto: a pessoa precisa sempre saber em quem está votando e que pode trocar até confirmar.
- O fogo do cartão bloquear o uso do sistema.
- O QBMG conseguir deduzir quem está ganhando.

## Decisões do usuário (05/12/2026)

1. **Caminho do voto:** uma missão de cada vez (caminho B). Primeiro o destaque operacional, depois o administrativo, depois a revisão e a confirmação.
2. **O painel:** dividido entre o lado operacional e o administrativo, cada um com a imagem do seu bombeiro. A lista de escolha fica na frente do painel.
3. **As imagens:** geradas no ChatGPT, de pessoas fictícias.
   - **Operacional:** um bombeiro combatendo um incêndio com a roupa de proteção. Fica na metade esquerda, voltado para a direita.
   - **Administrativo:** um bombeiro numa mesa, lendo um documento, com a farda laranja. Fica na metade direita, voltado para a esquerda.
   - **Versões femininas:** existem as duas. As imagens seguem o sexo de quem vota, pelo campo `sexo` da ficha; quem está sem sexo na ficha vê as masculinas.
   - **Onde ficam:** no Manual e no repositório, porque as pessoas não existem e o sistema real vai precisar delas. Os prompts usados estão no Apêndice.
4. **Cada candidato na lista:** a graduação e o nome de guerra, com o nome em destaque ("3º SGT **NUNES**"), e na linha de baixo a unidade de lotação ("2ª SB"), com o mesmo rótulo de lotação do resto do sistema (6.92). Sem a jornada, sem matrícula e sem foto. A lista tem busca no topo.
5. **O ponto alto:** a sequência de carimbos, revisão e grande final, com orgulho e pertencimento (ver "A tela de votar").
6. **A participação da tropa:** o QBMG vê quantos já votaram ("214 de 312"), com a barra coletiva, sem nomes e sem ranking.
7. **O cartão na tela inicial:** antes do voto, uma chama leve em toda a volta do cartão e algumas brasas no meio dele; depois do voto, o cartão deixa de pegar fogo, sem animação de apagar, e fica pequeno com a participação; some no encerramento (para o QBMG).
8. **O acompanhamento dos oficiais:** uma sala de operações com a participação, a apuração em ranking, quem falta, com a situação da conta, e os votos nominais.
9. **A volta do oficial:** a tela guarda o que ele viu ao sair e, ao voltar, anda do estado antigo até o de agora, com as trocas de posição.
10. **Tema:** o escuro da tela inicial v4.
11. **O celular primeiro:** a tela de votar é desenhada a partir do celular.
12. **O som:** sem exceção para a votação. Vale a chave geral do sistema, que vem desligada.

## Abordagens consideradas

| Caminho | Como seria | Escolha |
|---|---|---|
| A. Os dois lados juntos | O painel aberto, uma lista em cada lado e um "Confirmar o voto" embaixo | Recusado: no celular os lados viram uma pilha e o painel perde força |
| **B. Uma missão de cada vez** | O painel abre, um lado acende, a pessoa escolhe, o lado trava com um carimbo, o painel passa para o outro lado, e no fim aparecem os dois acesos e a confirmação | **Escolhido:** dá ritmo de fase, funciona igual no celular e cria três momentos de recompensa |

Imagens: foram considerados fotos reais do 2º GB, silhuetas desenhadas e fotos reais sem rosto. O usuário escolheu imagens geradas, de pessoas fictícias.

## A tela de votar

**Para quem:** o militar do QBMG lotado no 2º GB, com conta, enquanto a enquete está aberta.

**O desenho começa pelo celular** (decisão 11): a maior parte da tropa vota pelo celular, às vezes de serviço.

### A abertura

- **No computador:** o painel aparece inteiro, com os dois lados e a divisão no meio marcada pela faixa refletiva. O brasão do 2º GB fica no centro, ainda apagado. No alto: "Destaques do 2º GB" e a participação ("214 de 312 militares já votaram", com a barra da tropa).
- **No celular:** a mesma abertura, com os dois lados um em cima do outro, por um instante. Depois a tela vai para a primeira missão.

### Primeira missão: o destaque operacional

1. **O lado operacional acende** e o administrativo escurece. A imagem operacional ocupa o painel; no celular, a tela inteira.
2. **A lista fica na frente da imagem:**
   - no computador, num painel de vidro sobre a parte de baixo do lado operacional;
   - no celular, numa gaveta que sobe de baixo;
   - a busca fica no topo da lista ("Buscar pelo nome de guerra"), e são candidatos os militares do Pronto;
   - a própria pessoa não aparece.
3. **Ao escolher:**
   - o nome crava no painel com um carimbo, que bate com um leve tremor;
   - o lado operacional fica aceso e travado, com o nome escolhido em grande;
   - a pessoa pode tocar no lado travado para trocar, até confirmar.
4. **A passagem:** o painel desliza ou gira para o lado administrativo.

### Segunda missão: o destaque administrativo

É igual à primeira, do lado administrativo, com os militares do Adm.

### A revisão

- Os dois lados aparecem acesos, lado a lado no computador e um em cima do outro no celular, cada um com o nome cravado.
- O botão grande "Confirmar o voto" fica no centro, sobre a divisão.
- Um aviso claro diz que o voto não muda depois de confirmado.
- Até aqui, tocar num lado volta para a missão dele.

### O grande final (orgulho e pertencimento)

1. Ao confirmar, a faixa refletiva corre pelo meio do painel e une os dois lados.
2. O brasão do 2º GB se acende no centro, como uma medalha recebida.
3. Aparece "Você ajudou a escolher os destaques do 2º GB", com os dois nomes cravados embaixo.
4. Aparece a participação: "Você é um dos 215 militares do 2º GB que já votaram". A barra da tropa enche, e o voto da pessoa entra por último, com um brilho.
5. "Voto registrado", com a data e a hora.

### Depois do voto

Voltando à enquete, a pessoa vê o cartão do voto: "Você escolheu os destaques do 2º GB", com os dois nomes, "Voto registrado", a data e a hora, e a participação da tropa. Ela não vê a apuração.

### Os estados que a tela precisa ter

- **Sem candidatos numa categoria:** a categoria aparece com "Ninguém para escolher nesta categoria". A pessoa segue para a outra; o que fazer com o voto nessa categoria fica para o plano.
- **Enquete encerrada:** "A votação terminou em 12/12", sem lista.
- **Erro ao gravar:** o voto não é dado como registrado. A tela diz "O voto não foi gravado. Tente de novo.", e as escolhas continuam marcadas.
- **Voto já registrado em outro aparelho:** a tela mostra o cartão do voto.

## O cartão na tela inicial

O cartão entra no mosaico de módulos da tela inicial v4.

1. **Antes de votar:**
   - **O fogo:** uma chama leve e baixa corre por toda a volta do cartão, e algumas brasas sobem no meio dele. Não há fogo grande na base. O losango vermelho do lado diz "Voto pendente".
   - **O tamanho:** o cartão fica no maior tamanho do mosaico (2×2) e passa à frente dos módulos que crescem com o uso.
   - **O texto:** "Destaques do 2º GB: escolha os seus. Faltam 98 votos."
   - **Menos movimento:** o cartão fica aceso, com o contorno em brasa, sem chamas.
2. **Depois de votar:** o cartão deixa de pegar fogo, sem animação de apagar. Ele encolhe para o tamanho normal e ganha o brasão aceso com "Voto registrado".
3. **Dali em diante:** o cartão fica pequeno, com a barra da tropa ("215 de 312 votaram"). Tocar nele mostra o voto.
4. **No encerramento:** o cartão some para o QBMG e fica para os oficiais, com o resultado.

## O acompanhamento dos oficiais

**Para quem:** os militares dos quadros QOC e QOA lotados no 2º GB ou abaixo dele. É uma sala de operações no tema escuro, com menos game feel que a tela de votar.

1. **Participação, no alto:**
   - o número grande "214 de 312 votaram (69%)", com a barra da tropa;
   - a mesma barra dividida por SB, para ver qual seção está atrasada.
2. **Apuração parcial, em duas colunas** (operacional e administrativo):
   - cada coluna é um ranking em barras, com a posição, o militar ("3º SGT NUNES", "2ª SB") e os votos;
   - mostra os 10 primeiros, com "Ver todos".
3. **"Ainda não votaram":**
   - a lista de quem falta, com filtro por SB;
   - a marca da conta em cada nome: "Sem conta" em vermelho, "Conta não ativada" em âmbar, ou nenhuma marca (conta ativa);
   - "Copiar a lista" copia os nomes de uma SB, para mandar no grupo de mensagens.
4. **"Votos":** a tabela nominal com o votante, o voto operacional, o voto administrativo e o horário, com busca por nome e filtro por SB.
5. **"Baixar o relatório em PDF" (6.233):** no alto da sala, só para quem a vê (o servidor recusa os outros com 403). O PDF traz, nesta ordem, o ranking total, quem não votou (por unidade, com a conta e a marca "afastado (tipo, até dd/mm)" de quem está afastado no dia), a votação por unidade ("votaram N de M" e o ranking dos votos dados pelos militares de cada unidade) e os votos nominais, um militar por linha, por unidade e antiguidade. Com a votação aberta leva "Relatório parcial: a votação ainda está aberta." com a data e a hora; depois do encerramento, "Resultado final". A categoria sem candidatos diz "Ninguém para escolher nesta categoria". Não é guardado como documento gerado.

### Ao vivo e na volta (decisão 9)

- **Com a tela aberta:** cada voto novo entra sozinho, sem recarregar. A barra cresce, o militar troca de posição deslizando, e a linha nova pisca na tabela.
- **Ao sair:** o sistema guarda, para aquele oficial, a fotografia da apuração que ele viu, com o ranking, as barras e os totais.
- **Ao voltar:**
  - a tela abre na fotografia antiga e anda até o estado de agora;
  - os militares trocam de posição deslizando, e quem subiu ganha uma seta verde;
  - as barras crescem;
  - os votos novos piscam na tabela;
  - "Desde a sua última visita: +23 votos" aparece no alto por alguns segundos.
- **Os totais** trocam de valor com um brilho rápido. Sem os números que rolam, que o usuário negou na tela inicial.
- **Onde a fotografia fica guardada:** no servidor, por oficial, para valer em qualquer aparelho (proposta da DESIGN).

## Celular e som

**Celular primeiro:**
- na tela de votar, a imagem do lado da vez ocupa a tela, e a lista sobe como gaveta;
- na abertura, na revisão e no final, os dois lados ficam um em cima do outro.

**Som:**
- não há exceção para a votação: o usuário recusou o aviso "Esta experiência tem som. Ligar?";
- vale a chave geral de som e vibração do sistema, que vem desligada (tela inicial v4);
- com a chave ligada, o carimbo tem uma batida seca com vibração no celular, e o final tem um toque curto junto com o brasão acendendo. O mockup não toca som.

## Acessibilidade e menos movimento

- **Menos movimento:** sem chamas, sem tremor e sem a faixa correndo. O carimbo aparece já batido, o final mostra o brasão aceso e os textos, e as trocas de posição dos oficiais são diretas.
- **Teclado e leitura de tela:**
  - a lista funciona pelo teclado, com as setas e Enter;
  - cada missão anuncia "Destaque operacional, escolha 1 de 2";
  - o carimbo anuncia "Escolhido: 3º SGT NUNES";
  - "Confirmar o voto" pede uma confirmação clara;
  - o final anuncia "Voto registrado".
- **Toque:** tudo que se toca tem pelo menos 44 px.

## O que fica para quem constrói

- A forma exata das chamas, do carimbo e da faixa, que o mockup mostra e a implementação adapta.
- Como guardar a fotografia do oficial, se a escolha da DESIGN (no servidor) não servir.
- A busca da lista: por nome de guerra, com ou sem acento.
- O texto final de "Ninguém para escolher nesta categoria" e o que fazer com o voto dessa categoria.

## Critérios de aceite

1. O militar vota nas duas categorias e confirma em menos de um minuto pelo celular.
2. Ele não se vê na lista, e o voto não muda depois de confirmado.
3. As imagens seguem o sexo de quem vota.
4. Antes do voto, o cartão da tela inicial tem a chama leve em volta e não bloqueia nada. Depois do voto, ele aparece sem fogo, sem animação de apagar.
5. O QBMG vê só o próprio voto e a participação da tropa.
6. O oficial vê a participação por SB, o ranking das duas categorias, quem falta com a situação da conta, e os votos nominais.
7. Ao voltar, o oficial vê a tela andar do estado antigo para o de agora, com as trocas de posição e "Desde a sua última visita".
8. Com menos movimento pedido no aparelho, tudo funciona sem animação.

## Apêndice: os prompts das imagens

Os quatro prompts foram usados no ChatGPT em 05/12/2026, na mesma conversa. Os arquivos gerados estão em `docs/telas/refatoracao/img/`, reduzidos para 768×1152 px, em JPG: `enquete-operacional-m.jpg`, `enquete-operacional-f.jpg`, `enquete-administrativo-m.jpg` e `enquete-administrativo-f.jpg`.

**Estilo comum (antes de cada um):** fotografia realista, cinematográfica, formato vertical 2:3 (1024×1536), lente de 35 mm, profundidade de campo rasa, grão fino de filme. Ambiente escuro e dramático, com contraste alto. A pessoa ocupa a metade externa do quadro e se volta para a borda interna, para as duas imagens ficarem de frente uma para a outra. O terço de baixo fica mais escuro e simples. Sem texto, letra, número, logotipo, marca ou brasão legível. Mãos corretas. Pessoa fictícia.

1. **Operacional, masculino:**
   - **Cena:** bombeiro militar brasileiro combatendo um incêndio dentro de um imóvel, à noite, na metade esquerda do quadro, voltado para a direita, com a mangueira e o esguicho lançando água no fogo.
   - **Roupa:** de proteção azul-marinho quase preta, com faixas refletivas limão e prata; capacete com viseira, máscara do equipamento de respiração com a válvula vermelha, cilindro nas costas e luvas pretas.
   - **Luz e ambiente:** luz quente do fogo, fumaça e brasas.
2. **Administrativo, masculino:**
   - **Cena:** bombeiro militar brasileiro numa seção administrativa do quartel, no fim da tarde, na metade direita, voltado para a esquerda, lendo um documento.
   - **Roupa:** farda laranja com faixas refletivas prata e a bandeira de Pernambuco na manga.
   - **Mesa e fundo:** na mesa, pastas, carimbo, caneta, café e computador; na estante ao fundo, o capacete de combate.
   - **Luz:** fria, da janela à esquerda.
3. **Operacional, feminino:** a mesma cena, o mesmo enquadramento, a mesma luz e a mesma pose do 1, com uma bombeira de cerca de 30 anos; pela viseira aparecem só os olhos e parte do rosto.
4. **Administrativo, feminino:** a mesma cena do 2, com uma bombeira de cerca de 35 anos, de cabelo preso num coque baixo, como manda o regulamento.
