# Tela inicial, versão 4: design

02/12/2026. Escrito pela DESIGN, com as decisões do usuário de 01 e 02/12/2026. Plano de implementação a cargo da PLANEJAMENTO.

O mockup é a proposta F da área "Tela inicial, versão 4" do Manual de Identidade Visual: `docs/telas/refatoracao/inicio-v4/index.html`. O código do mockup está em `inicio-v4.js`, na função `propostaE(perfil, est, F)` com `F = true`, e em `inicio-v4.css`, nas seções "Proposta E" e "Proposta F". As propostas A a E continuam na página só para comparação.

O mockup é guia, não gabarito: o desenho é o do mockup, mas cada peça se adapta aos componentes e às regras que o site já tem.

## Por quê

A tela inicial de hoje (6.42, 6.55, 6.56, 6.61) tem o quadro da cena, a saudação, os próximos serviços, os avisos e um atalho por módulo. O usuário pediu uma tela que:

- junte num lugar o que hoje está espalhado: busca, avisos, publicações, pendências, outros sistemas e números da unidade;
- seja gostosa de usar, com elementos de jogo ("game feel"), sem atrasar o trabalho;
- continue a animação do login, que termina na foto dos bombeiros combatendo.

O tema escuro vale só para a tela inicial, por enquanto.

## O que existe hoje e o que muda

| Peça | Hoje (main) | Na versão 4 |
|---|---|---|
| Cabeçalho | Fio vinho, brasão do 2º GB, nome do sistema e unidade em degraus (6.61) | Igual, no tema escuro. Sem a lupa: a busca grande já está na foto |
| Cena | `boas-vindas.jpg` num quadro de 3:1, até 400 px, que encolhe ao rolar até virar uma barra de 64 px (6.42) | A mesma foto num quadro com a saudação e a busca, perto de 2:1 no computador. **Mudança de comportamento: o quadro não encolhe ao rolar** (decisão 18) |
| Avisos | Painel de vidro sobre a cena, à direita, a partir de 1024 px; abaixo disso, desce (6.56) | Painel ao lado da foto, fora dela, da mesma altura, para os bombeiros não ficarem atrás dele. Abaixo de 900 px, logo abaixo da foto. As regras do aviso não mudam |
| Próximos serviços | Cartões dentro da cena e o detalhe do primeiro embaixo (6.55) | Uma faixa de placas logo abaixo da foto. A do serviço em andamento fica acesa. O detalhe do primeiro (`SeuProximoServico`) sai (decisão 19) |
| Módulos | Um atalho por módulo, em grade de 2 ou 3 colunas, todos do mesmo tamanho | Mosaico de cartas com foto ou símbolo, com tamanho pelo uso. Ao clicar, a carta cresce até a tela e mostra a carga |
| Outros sistemas | Não há | Carrossel de links úteis, cadastrados pela pessoa |
| Gestão à vista, missões, publicações | Não há | Novos |
| Rodapé | Não há | Endereço da unidade com o mapa das unidades, telefones de emergência, situação e versão do sistema, chave de som e vibração |
| Carga | A rodinha de cada tela | A faixa refletiva da farda, em todo lugar em que o sistema carrega |

## Decisões do usuário

Para a PLANEJAMENTO registrar em `docs/decisoes.md`.

**01/12/2026**

1. A tela inicial ganha o tema escuro, só ela, por enquanto.
2. A base é a junção das propostas: o portal com a busca (C), as placas dos próximos serviços (A), os links úteis que a pessoa monta (B), o cabeçalho novo e pitadas de game design.

**02/12/2026**

3. "Pesquisar militares" passa a se chamar **Pecúlio Digital**, e "Estrutura" passa a se chamar **Árvore hierárquica**.
4. A ordem da tela, de cima para baixo: a foto com a saudação e a busca; os próximos serviços; o carrossel de links úteis; depois os módulos e a coluna da direita (missões e publicações); por fim, o rodapé.
5. **Avisos e publicações são coisas diferentes.**
   - Aviso: texto rápido, um lembrete. Fica no alto.
   - Publicação: texto maior, com documento ou link, no estilo de um blog. Abre grande, com endereço próprio.
6. **Quem publica:** o gestor e os auxiliares, conforme a hierarquia e a competência de cada um.
7. **Missões pendentes:** são as pendências gerais da pessoa, que o sistema junta sozinho. O gestor e o auxiliar também podem cadastrar missões.
8. **Ícone do link útil:** um da galeria do sistema, as iniciais com uma cor, ou um PNG enviado pela pessoa. Fica de fora o ícone buscado sozinho no site.
9. **Tamanho do módulo:** pelo uso da própria pessoa.
10. **Lista de links:** não há lista que venha pronta. Cada pessoa cadastra os seus; os do mockup são exemplos.
11. **Rodapé:** mostra o endereço da unidade, que vem do cadastro da unidade. "Ver no mapa" mostra a unidade e as demais.
12. **Animação de entrar no módulo:** a mesma para todos, por enquanto. O que muda de um módulo para outro é a imagem.
13. **Game feel aprovado:**
    - o carimbo vermelho na missão cumprida, sem a palavra "Cumprida";
    - o botão com peso;
    - a volta do módulo;
    - a placa do serviço atual acesa, sem contagem regressiva;
    - o encaixe ao arrastar, na Confecção de escalas;
    - som e vibração.
14. **Game feel negado:** os números que rolam e a tela de "Escala publicada". As sequências e insígnias ficam negadas por enquanto.
15. **Som e vibração:** vêm desligados.
16. **O alto da tela:** fica a foto do fim da animação do login, sem a mangueira como caixa de pesquisa (opção 2). O painel de avisos fica à direita da foto, com a saudação e a busca dentro da foto. Isso também melhora o enquadramento dos bombeiros.
17. **Carga das telas:** a faixa refletiva. Foram testadas e ficaram de fora a mangueira como carga e a busca em forma de mangueira.
18. **O quadro que encolhe ao rolar (6.42):** sai.
19. **O detalhe do primeiro serviço (`SeuProximoServico`, 6.55):** sai.
20. **Publicações e missões cadastradas:** passam pela CONCEPÇÃO antes do plano.
21. **A busca da primeira entrega:** acha militares (o Pecúlio Digital) e módulos; escalas, documentos e as últimas pesquisas vêm com a busca unificada.
22. **"Tudo funcionando":** um teste simples de que o sistema responde, com "Instabilidade" em âmbar quando falhar.
23. **A placa de escala em prévia:** mostra "Em prévia", porque sem o detalhe do primeiro serviço a tela deixaria de avisar que o serviço pode mudar.

## Abordagens consideradas

| Caminho | O que é | Resultado |
|---|---|---|
| A. Sala de operações | Cena em tela cheia, faixa refletiva e módulos como compartimentos de viatura | Peças aproveitadas: placas, faixa refletiva e painel de avisos |
| B. Quadro de prontidão | Gestão à vista primeiro, módulos numa doca | Peça aproveitada: a doca, que virou o carrossel de links |
| C. Portal do quartel | Foto em vinho, busca que junta tudo, mosaico | Base da versão 4 |
| D, E | Junções sucessivas | A E virou a F |
| **F. Versão de produção** | A E com o game feel, a foto do login no alto e os avisos ao lado | **Escolhida em 02/12** |
| Mangueira como busca (teste) | A caixa de pesquisa como um lance de mangueira, fim da animação do login | Recusada em 02/12 |

## A tela, peça por peça

Os textos entre aspas são os da tela. Os marcados com **(proposta da DESIGN)** são escolhas minhas que o usuário não decidiu uma a uma. A PLANEJAMENTO pode confirmar com ele ou seguir.

### 1. Tema escuro

Só na tela inicial. As cores vêm do bloco `.ti` do `inicio-v4.css`:

| Nome | Uso | Valor |
|---|---|---|
| noite | Fundo | `#0E1216` |
| casco, casco2, casco3 | Painéis | `#161C22`, `#1E252D`, `#262F39` |
| fio | Divisórias | `#2C3641` |
| claro, médio, fraco | Textos | `#EEF1F4`, `#A9B3BF`, `#77828F` |
| sinal | Contador e alertas | `#E2483A` |
| vinho | Botões principais | `#8E1B1B` |
| brasa | Destaque quente | `#FF8A3D` |
| limão e prata | Faixa refletiva da farda | `#C8EE3C` e `#C9CED4` |
| ok, falta | Estados | `#3FB37F`, `#E7A33E` |

- **Fontes:** as do site, Barlow e Barlow Semi Condensed. Os números grandes usam Big Shoulders Display, que está no mockup e precisa entrar nas fontes do site.
- **Cantos:** as peças de jogo (cartas dos módulos, painéis de missões e gestão à vista) têm os cantos chanfrados, com 14 px. Os painéis de texto (avisos e publicação aberta) têm os cantos arredondados.
- **Cores dos serviços:** as das placas vêm de Configurações (cadastro), como hoje.

### 2. Cabeçalho

O de hoje (6.61), no tema escuro:

- o fio vinho em cima;
- o brasão do 2º GB e "Sistema de Gestão - 2º GB";
- a unidade em degraus;
- à direita, a pessoa, com o nome de guerra e o nível de acesso.

Não tem lupa. O sino com o número de novidades aparece no mockup, mas não foi decidido e fica fora desta entrega (ver Perguntas em aberto, 1).

### 3. O alto: foto, saudação, busca e avisos

**Desenho**

- **Duas colunas no computador:** a foto, com largura livre, e o painel de avisos, com 340 px. As duas têm a mesma altura, de pelo menos 400 px.
- **A foto:** `boas-vindas.jpg`, a mesma em que a animação do login termina. Fica num quadro de cantos arredondados (12 px), cortada em `center 66%`, como o recorte de hoje.
- **Para o texto ler bem:** um degradê escuro da esquerda para a direita e de cima para baixo. Os bombeiros ficam à direita da foto, sem nada por cima.

**Dentro da foto**

- **Em cima, a saudação:** "Boa noite, CB ALMEIDA" e a data por extenso com a unidade. A saudação e a data seguem as regras de hoje (`saudacao`, `dataPorExtenso`).
- **Embaixo, a busca:** "Buscar militar, escala, documento ou sistema", com a dica "Ctrl K".
- **Debaixo da busca:** "Últimas pesquisas", com até 4 atalhos das últimas buscas da pessoa.

**O painel de avisos (6.56)**

- Mantém as regras: título até 80, texto até 400, fixado, "vale até", visto pela unidade e pelas de baixo, e "Novo aviso" para quem pode publicar.
- Mantém a janela de publicar, editar e retirar.
- Os avisos ficam alinhados no topo do painel; se não couberem, o painel rola por dentro **(proposta da DESIGN)**.
- O aviso fixado tem a marca em brasa antes do título.

**Celular e telas estreitas (abaixo de 900 px)**

- A foto ocupa a largura toda, com pelo menos 330 px de altura e o corte em `68% 66%`. Os avisos ficam logo abaixo.
- O degradê passa a ser só de cima para baixo.

**A busca**

Na primeira entrega ela acha militares e módulos (decisão 21). Para quem não tem nível de acesso, ela busca só o que a pessoa já pode ver.

**A animação do login**

Hoje o pouso é no quadro de 3:1, até 400 px (`cena-inicial.ts`, `recorte.ts`). Passa a ser no quadro da foto da versão 4, de cerca de 2:1. Depois do pouso entram:

- a saudação e a busca;
- o painel de avisos ao lado;
- os próximos serviços embaixo.

Esse ajuste é da entrega da Entrada, a spec `2026-11-20-transicao-login-design.md`. Ver Dependências.

### 4. Seus próximos serviços

- **A faixa:** o título "Seus próximos serviços" e o link "Ver a minha escala". As placas rolam para o lado.
- **A placa:** dia da semana, dia do mês, serviço e horário, com o fio na cor do serviço. Os dados vêm da API de hoje (6.55). A placa de uma escala em prévia mostra "Em prévia" (decisão 23).
- **A placa acesa:** a do serviço que está acontecendo agora (entre o início e o fim do turno) acende, com fundo e brilho em brasa e "Em serviço agora". Sem contagem regressiva.
- **Movimento:** a lâmpada pulsa devagar e para quando a pessoa pede menos movimento.
- **Sem serviços** (conta sem militar, ou API sem resposta): a faixa some, como hoje.

### 5. Links úteis

- **Onde fica:** num painel de cantos chanfrados logo abaixo dos serviços. O título é "Links úteis" e o apoio, "Seus atalhos para outros sistemas".
- **O carrossel:** cada link mostra o ícone (48 px) e o nome, com até duas linhas. As setas só aparecem quando há links fora da vista.
- **O último encaixe** é sempre "Adicionar".
- **Editar:** cada link ganha um "×" para tirar, e os ícones tremem de leve. O botão vira "Concluir".
- **Ao abrir:** o link abre o endereço numa aba nova.
- **Links da unidade (06/12/2026, entrega 6.128):** além dos links da pessoa ("Meus links"), a faixa mostra os "Links da unidade": públicos, cadastrados por quem publica aviso na unidade (hierarquia e competência) e vistos por quem tem a unidade na posição ou acima dela (a lotação e as unidades dos níveis de acesso, 6.228, RN-166), sem opção de esconder. Os pessoais continuam como estão.

**O formulário "Novo link"**

- Campos: "Nome" (obrigatório) e "Endereço".
- O ícone, com prévia ao lado:
  - **Da galeria:** 14 ícones do sistema (documento, e-mail, portal, link, dinheiro, jornal, telefone, calendário, mapa, pasta, escudo, cruz, chama, conversa).
  - **Iniciais:** até 2 letras, tiradas do nome, sobre uma de 6 cores (`#8E1B1B`, `#2F6FB0`, `#2F8F5B`, `#6E56A8`, `#C08A1E`, `#4A5765`).
  - **Enviar imagem:** PNG quadrado, de 32 a 256 px, até 100 KB. O sistema ajusta ao tamanho do ícone. Fora disso, o formulário diz o que corrigir, por exemplo "A imagem tem 300×120 px; ela precisa ser quadrada…". Esses limites são **(proposta da DESIGN)**.

**Os links da pessoa**

- Ficam no servidor, para valer em qualquer aparelho **(proposta da DESIGN)**.
- Começam vazios, só com "Adicionar". Os do mockup são exemplos (decisão 10).

### 6. Módulos

O título é "Módulos", com o apoio "O tamanho acompanha o quanto você usa cada um".

**As cartas**

- Cantos chanfrados.
- Arte: a foto do módulo, com uma camada vinho, ou, sem foto, o símbolo do módulo em marca d'água.
- O ícone, o nome, a linha de situação (a `situacao` de hoje) e as marcas:
  - "Sua função" nos módulos da função;
  - o losango vermelho com o número de pendências.
- Ao apontar, passa um brilho e a carta sobe 2 px.

**Os nomes**

- Visualização de escalas
- Minha ficha
- Instruções
- **Pecúlio Digital**, para todos: contatos e dados dos militares. É a Consulta de militares de hoje.
- Confecção de escalas
- **Pecúlio Geral**, para quem cuida do assunto Pecúlio
- **Árvore hierárquica**
- Configurações
- Laboratório
- Retornos do Laboratório, como hoje, só para o administrador

Quem vê cada módulo segue as regras de `lib/modulos.ts`. O cartão das Instruções mantém a marca âmbar e, para o adjunto no dia dele, o contorno vinho (6.88).

**As fotos**

A foto do alto não se repete nos módulos: a Confecção de escalas, as Instruções e o Pecúlio Geral usam a do quartel, e os outros, o símbolo. Os módulos vão precisar de fotos próprias. Essa pendência é do usuário e não bloqueia: sem foto, vale o símbolo.

**O tamanho pelo uso (decisão 9)**

- Conta os acessos da própria pessoa a cada módulo nos últimos 30 dias.
- O mais usado fica grande (2×2). Os dois seguintes ficam largos (2×1). Os outros ficam normais (1×1).
- O Laboratório fica sempre no fim. A grade se preenche sem buracos.
- A ordem é recalculada só ao abrir a tela inicial, para a tela não mudar enquanto a pessoa trabalha. Quem nunca usou vê a ordem padrão.
- A dica da carta diz "N acessos seus nos últimos 30 dias".
- Os acessos ficam no servidor, por pessoa **(proposta da DESIGN)**.

**Entrar no módulo (decisão 12)**

1. A carta cresce até ocupar a área visível da tela, em 0,45 s.
2. Aparecem "Entrando em" e o nome do módulo, em letra grande, e a faixa refletiva carregando (item 9).
3. A arte é a da carta: a foto ou o símbolo grande.

**Na implementação:** a animação roda enquanto a tela do módulo carrega. Se a tela ficar pronta antes, a animação termina no tempo mínimo (cerca de 0,7 s) e não espera a faixa encher. O mockup tem o botão "Voltar à tela inicial" só para demonstrar.

**A volta (game feel)**

1. Ao voltar de um módulo para a tela inicial, a tela encolhe de volta para a carta desse módulo, o inverso da entrada.
2. Depois, a carta ganha um "+1" em limão que sobe e some.
3. As cartas que mudaram de tamanho deslizam para o lugar novo.

### 7. Gestão à vista

Fica embaixo dos módulos, na coluna da esquerda: quatro números grandes (Big Shoulders), cada um com uma legenda. Em âmbar o que pede atenção.

| Para quem | Os quatro números |
|---|---|
| Quem tem nível de acesso | Vagas vazias no mês; de serviço hoje; permutas aguardando; quantos leram a instrução (ex.: "18/24") |
| Militar sem nível de acesso | Serviços seus no mês; horas escaladas para você; instruções para ler; permutas pendentes |

A fonte de cada número fica para o plano. Todos já existem no sistema: escala do mês, efetivo do dia, permutas e instruções.

### 8. Missões pendentes (decisão 7)

Fica na coluna da direita, em cima. O título é "Missões pendentes", com o losango vermelho e o número de missões abertas. Para quem pode cadastrar, aparece o link "Nova missão".

**As missões que o sistema junta sozinho.** Exemplos do mockup:

| Para quem | Missão |
|---|---|
| Escalante | "Preencher as vagas vazias de dezembro", com a barra "41/44" |
| Escalante | "Aprovar a permuta nº 13" |
| Todos | "Ler a instrução de salvamento aquático" |
| Militar | "Atualizar o telefone na ficha" |

Cada missão leva para a tela que a resolve. Ela some sozinha quando o sistema vê que foi resolvida.

**As missões cadastradas pelo gestor ou pelo auxiliar**

- Têm um texto, um prazo e para quem são.
- Mostram a origem: "Cadastrada pelo 1º SGT FALCÃO, até sexta, 4".
- Quem recebe marca como cumprida **(proposta da DESIGN)**.

**O carimbo (game feel)**

1. Ao cumprir, a missão leva um carimbo vermelho, sem palavra: um círculo com o visto.
2. A linha treme de leve, o contador desce um número e a missão vai para "Cumpridas nesta semana", com um carimbo pequeno.
3. Quando a lista zera, aparece "Tudo em dia", com "Nenhuma missão pendente", e a faixa refletiva passa uma vez.
4. A leitura de tela ouve "Missão cumprida: …".

### 9. A carga das telas (decisão 17)

- **O desenho:** a faixa refletiva da farda, com as listras limão, prata e limão. Ela acende da esquerda para a direita, com um brilho na ponta que some no fim.
- **Onde aparece:** na entrada dos módulos e em todo lugar em que o sistema carrega, no lugar da rodinha.
- **Menos movimento:** a faixa aparece já cheia.
- **Fora do tema escuro:** as cores da faixa nas telas claras ficam para o plano.

### 10. Publicações (decisões 5 e 6)

Fica na coluna da direita, abaixo das missões. O título é "Publicações". Para quem pode publicar, aparece "Publicar".

**A lista**

- A primeira publicação aparece em destaque, com a imagem de capa.
- Cada item mostra a marca "Nova", o título, o resumo em duas linhas, o autor, a data e o tipo do anexo ("Documento" ou "Link").
- No fim, "Ver todas as publicações".

**A publicação aberta**

- Abre grande, por cima da tela inicial: a capa (opcional), "Publicação de 2º TEN MARQUES, em 1/12/2026, para todo o 2º GB", o título, o texto corrido e o anexo, com nome, tipo, tamanho e "Abrir".
- Tem endereço próprio, por exemplo `…/publicacoes/operacao-verao-2027`, com "Copiar o endereço" e "Voltar à tela inicial".
- Fecha com Esc ou num clique fora dela.

**As regras**

- **Quem vê:** quem tem a unidade da publicação na posição ou acima dela, mais, com a caixa "Das unidades abaixo", quem tem nível de acesso acima dela; o autor sempre a vê (6.228, RN-166). Vale também para o aviso.
- **Quem publica:** o gestor e os auxiliares, conforme a hierarquia e a competência.
- **O anexo:** usa o depósito de arquivos das Instruções (6.88), com arquivo ou link.

### 11. Rodapé (decisão 11)

**Em cima:** a faixa refletiva fina.

**Três colunas no computador; uma no celular:**

- **A identificação:**
  - o brasão do CBMPE, "Sistema de Gestão - 2º GB" e a unidade por extenso;
  - o endereço da unidade de trabalho, que vem do cadastro da unidade (colunas da 0056). Sem endereço, vale o da unidade de cima mais próxima, como na permuta;
  - "Ver no mapa".
- **"Telefones de emergência":** 193 Bombeiros (em vermelho), 192 SAMU, 190 Polícia Militar e 199 Defesa Civil. São números nacionais, fixos no código **(proposta da DESIGN)**.
- **"O sistema":**
  - a luz e "Tudo funcionando" (decisão 22);
  - "Versão 6.98, de 1/12/2026", que vem do deploy;
  - a chave "Som e vibração" (item 13);
  - os links "O que há de novo", "Ajuda" e "Laboratório".

**Embaixo:** "Você entrou como CB ALMEIDA, escalante da 1ª SB." e "Sair".

**O mapa das unidades**

- Abre por cima da tela inicial, com o título "As unidades no mapa".
- **Unidades no mapa:** a escolha "2º GB" ou "Todas"; abre em "2º GB", o grupamento da pessoa **(proposta da DESIGN)**.
- **Os pontos:** losangos. O da unidade da pessoa é vermelho, com um pulso de radar; o escolhido é em brasa e mostra o nome.
- **A lista ao lado** (embaixo, no celular): o nome e a unidade de cima. A escolhida mostra o endereço, "Abrir a rota" e "Ver na Árvore hierárquica" **(proposta da DESIGN)**.
- **"N unidades no mapa"** e "Voltar à tela inicial".
- O mapa do mockup é um desenho, com posições de exemplo. No sistema é um mapa de verdade, e cada ponto vem do cadastro da unidade (ver Dados novos, item 6).

### 12. Game feel em toda a tela

- **Botão com peso:** ao apertar (mouse, toque, Enter ou espaço), botões, links úteis, módulos e publicações afundam 2 px e escurecem um pouco. Ao soltar, voltam com uma pequena mola, em 0,28 s.
- **O carimbo, a volta do módulo e a placa acesa:** itens 8, 6 e 4.
- **Encaixe ao arrastar, na Confecção de escalas** (Escala do mês e Efetivo por dia, sobre o arrastar da 6.76):
  - a placa solta na vaga encaixa com um pequeno quique, e a vaga dá um anel verde;
  - na vaga em que o militar não cabe, a vaga treme, a placa volta para onde estava e a tela diz por quê, com a mensagem de hoje ("CB LIMA não cabe nesta vaga: o motorista precisa da CNH D.");
  - a regra não muda; só a sensação é nova.
- **Duração:** toda animação responde a um gesto da pessoa e dura menos de meio segundo, menos a entrada e a carga. Nenhuma atrasa o trabalho.

### 13. Som e vibração (decisões 13 e 15)

- **Desligados de início.** A pessoa liga numa chave: no rodapé da tela inicial e nas preferências dela. A escolha fica no servidor, por pessoa **(proposta da DESIGN)**.
- **Os sons:** curtos e baixos, para o clique, o carimbo, o encaixe, a recusa, entrar e voltar. No mockup, são gerados no navegador, sem arquivos de áudio.
- **A vibração:** curta, para o clique, o carimbo, o encaixe e a recusa. Só funciona no Android; o iPhone não deixa o site vibrar.
- **O volume e o timbre** não foram ouvidos pelo usuário. Precisam passar pela VALIDAÇÃO.

### 14. Celular

- **Pontos de quebra:** os do mockup são da largura do quadro (900 e 600 px). No site, usam os pontos de quebra de hoje (`lg` e `md`).
- **A ordem:** a mesma do computador, numa coluna só. A coluna da direita (missões e publicações) desce para depois dos módulos.
- **As peças estreitas:**
  - a busca fica com 50 px de altura e sem "Ctrl K";
  - as placas e os links rolam para o lado;
  - no mosaico, o mais usado ocupa a largura toda.
- **Toque:** tudo que se toca tem pelo menos 44 px de altura.

### 15. Acessibilidade e menos movimento

- Quem pede menos movimento no aparelho não vê as animações: o carimbo aparece já batido, a carga aparece já cheia, a lâmpada não pulsa, o "+1" não aparece e a volta é direta.
- Foco visível em limão, com 2 px.
- Os painéis por cima da tela (publicação e mapa) são diálogos, fecham com Esc e devolvem o foco.
- As marcas só de imagem (carimbo, losangos e pulso) têm texto para a leitura de tela.

## Dados novos

Esta é a estrutura que as telas pedem. Publicações e missões são entidades novas. A modelagem final, com colunas, regras e relações, passa pela CONCEPÇÃO antes do plano (decisão 20), como foi com o aviso na 6.56.

1. **Publicação:**
   - unidade, autor, título, resumo, texto, capa (opcional), anexo (arquivo ou link, pelo depósito das Instruções) e endereço curto, único;
   - publicada em, retirada em, retirada por;
   - quem vê, como no aviso.
2. **Missão cadastrada:** autor, texto, prazo, para quem (uma pessoa, um grupo ou uma unidade), cumprida em e cumprida por. As automáticas não precisam de tabela: são consultas.
3. **Link útil da pessoa:** usuário, ordem, nome, endereço e ícone (da galeria, iniciais com cor, ou imagem PNG pelo depósito).
4. **Acesso a módulo:** usuário, módulo e dia, para contar os últimos 30 dias.
5. **Preferências da pessoa:** som e vibração.
6. **Posição da unidade no mapa:** latitude e longitude no cadastro da unidade, ao lado do endereço da 0056. Quem as preenche, e como, fica para o plano: digitar, clicar no mapa ou buscar pelo endereço.
7. **Últimas pesquisas:** as 4 últimas buscas da pessoa, no servidor ou no navegador **(proposta da DESIGN: no navegador)**.

## Dependências

- **A Entrada (login):** o pouso passa do quadro de 3:1 para o quadro da foto da versão 4, de cerca de 2:1, e a ordem do que entra depois muda. Ver o item 3.
- **O mapa:** precisa de um fornecedor de mapa. Ver Perguntas em aberto, 2.
- **A busca unificada:** a primeira entrega acha militares e módulos (decisão 21).
- **As fotos dos módulos:** pendência do usuário. Sem foto, vale o símbolo.

## Sugestão de fatiamento

Para a PLANEJAMENTO decidir:

1. **Base:** o tema escuro da tela inicial, o novo alto (foto, saudação, busca visual e avisos ao lado), as placas com a acesa, o mosaico com os nomes novos, o rodapé com o endereço e o fim do quadro que encolhe.
2. **Módulos vivos:** tamanho pelo uso, entrada e volta, e a faixa refletiva como carga em todo o site.
3. **Links úteis**, com o cadastro de ícones.
4. **Missões**, as automáticas e as cadastradas, com o carimbo.
5. **Publicações**, com a modelagem pela CONCEPÇÃO antes.
6. **Gestão à vista.**
7. **O mapa das unidades**, com a posição no cadastro da unidade.
8. **A busca unificada** e as últimas pesquisas.
9. **Game feel restante:** o botão com peso, o som e a vibração, e o encaixe na Confecção de escalas.
10. **O pouso da Entrada** no quadro novo.

## Fora desta entrega

- A mangueira como caixa de pesquisa e como carga (testadas em 02/12 e recusadas).
- Os números que rolam, a tela de "Escala publicada", e as sequências e insígnias.
- A contagem regressiva do próximo serviço.
- Uma animação de entrada própria para cada módulo.
- O tema escuro nas outras telas.

## Perguntas em aberto

Para o usuário, antes ou durante o plano:

1. **O sino de novidades no cabeçalho:** está no mockup desde as primeiras propostas, mas nunca foi decidido. A DESIGN propõe deixar para depois.
2. **O fornecedor do mapa:** a DESIGN sugere o OpenStreetMap, sem chave. A escolha é do plano.

## Critérios de aceite

1. No computador, os bombeiros da foto do alto aparecem inteiros, sem nada por cima, e os avisos ficam ao lado da foto, da mesma altura.
2. A foto do alto é a mesma em que a animação do login termina, e não se repete nos módulos.
3. A placa do serviço em andamento acende, e só ela.
4. Entrar num módulo mostra a carta crescendo, "Entrando em …" e a faixa refletiva. Voltar encolhe a tela de volta para a carta, com "+1".
5. O tamanho das cartas segue os acessos da pessoa nos últimos 30 dias e só muda ao abrir a tela inicial.
6. Um link útil pode ser criado com um ícone da galeria, com iniciais ou com um PNG. O PNG fora das regras recebe a mensagem do que corrigir.
7. A missão cadastrada mostra quem cadastrou e o prazo. Ao cumprir, recebe o carimbo e desce para as cumpridas.
8. A publicação abre grande, com endereço próprio que funciona colado no navegador.
9. O rodapé mostra o endereço da unidade de trabalho, ou o da unidade de cima. "Ver no mapa" mostra a unidade da pessoa em destaque e as demais.
10. Som e vibração vêm desligados, e a escolha da pessoa vale em outro aparelho.
11. Com menos movimento pedido no aparelho, nenhuma animação roda e tudo continua funcionando.
12. No celular (390 px), a página não rola para o lado, e tudo que se toca tem pelo menos 44 px.
