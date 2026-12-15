# Quiz da instrução

03/12/2026 · modelada; em produção no Laboratório (6.118); saída do Laboratório modelada em 14/12/2026 · CONCEPÇÃO · origem: usuário, 29/11/2026 (parte do [Módulo de instruções](instrucoes.md))

## A ideia

Uma competição ao vivo no fim da instrução, no estilo do Kahoot, com a meta de ser mais divertida que ele. Cada militar entra pelo próprio sistema, no celular. O instrutor libera as perguntas, e a tela projetada mostra as respostas e o placar na hora. Depois, o sistema guarda o que cada um errou, para mostrar onde estão as deficiências.

**Para que serve:** rastrear as deficiências de cada militar de um jeito divertido.

**Onde está:** desde a 6.205, o quiz está no sistema real, e não no Laboratório (RN-149 e RN-150).

**Mockup:** versão 1 da DESIGN, no branch `docs-manual-quiz` (commit 822084d, ainda fora da `main`), em `docs/telas/refatoracao/quiz/`. Tem quatro partes:
1. a sessão ao vivo, com três telas ligadas: o celular do instrutor, o celular do militar e a tela projetada;
2. o acervo por tema;
3. a carga das perguntas por planilha;
4. as deficiências de cada militar.

O mockup é guia, não gabarito: as peças se adaptam aos componentes do site.

## Decisões do usuário

**29/11/2026**

1. A SICT carrega as perguntas e respostas por planilha, no modelo fixo do sistema, como nas outras importações.
2. A competição é ao vivo, no fim da instrução. Cada militar entra pelo próprio sistema, sem código nem QR code, e as perguntas aparecem no celular de cada um.
3. Só o instrutor libera o questionário. Antes disso, ninguém vê as perguntas.
4. O instrutor projeta numa tela, em tempo real, as estatísticas da sessão: quantos responderam, como se dividem as respostas e o placar.
5. Depois, o sistema gera estatísticas por militar, para rastrear as deficiências.
6. Há uma pasta de temas, como no Anki, numa tela própria. Os níveis de cima podem pegar os baralhos criados pelos de baixo.

**03/12/2026** (o usuário aprovou as propostas do mockup e as da CONCEPÇÃO)

7. **O que deixa o quiz mais divertido:**
   - **equipes pela guarnição do dia** (ABT, APH, Apoio);
   - **o manômetro:** os acertos sobem a pressão da linha da equipe, num manômetro na tela projetada;
   - **a linha pressurizada:** três acertos seguidos valem +200;
   - **o pódio** no fim;
   - **a revisão da semana:** o que cada um errou volta nela.
8. **Pegar um baralho de baixo** faz uma **cópia própria**, que guarda de onde veio. Quem pegou muda à vontade, sem mexer no original.
9. **Tipos de pergunta:** múltipla escolha, com até 4 alternativas, e verdadeiro ou falso. Por ora, não há pergunta com imagem.
10. **Quem vê as deficiências:** o próprio militar vê as dele, e a SICT e o gestor veem as de todos. No placar ao vivo aparecem só os cinco primeiros, para ninguém ser exposto por errar.
11. **Quem entra na sala:** quem está de serviço no horário da instrução, como na presença registrada pelo adjunto (6.88).
12. **O acervo, por agora, guarda só os baralhos, por tema.** Os documentos do acervo ficam para depois. A instrução continua com o material dela (6.88).
13. **O quiz nasce no Laboratório,** como ferramenta em teste, com o retorno de quem testa.

**14/12/2026** (saída do Laboratório; o usuário confirmou as propostas da PLANEJAMENTO na 6.118)

14. **O quiz sai do Laboratório** e vai para o sistema real, junto com o cronograma de instruções (`instrucoes.md`, decisão 12). No real, começa vazio.
15. **Pontos:** o acerto vale de 500 a 1000, conforme a rapidez (`round(1000 × (1 − 0,5 × segundos / tempo da pergunta))`); erro e sem resposta valem 0; a cada 3 acertos seguidos, +200.
16. **Um lugar explica os pontos:** "Como funcionam os pontos", na sala do militar (abre por cima, sem tirar da sessão) e no texto de ajuda do módulo. Proposta da CONCEPÇÃO quanto ao lugar.
17. **Quem conduz:** quem tem nível de acesso ou a competência Instrução na unidade, ou quem pode registrar a instrução do dia (o adjunto ou quem está de serviço).
18. **Sala esquecida:** quem conduz ou quem cuida da Instrução a encerra; sem isso, fecha sozinha depois de 12 horas.
19. **Pergunta já usada:** mudar vira uma versão nova; as respostas antigas ficam com a pergunta de antes.
20. **As respostas aparecem** quando todos responderam ou quando o tempo acaba.
21. **Quem montou o baralho não compete nele:** não responde na sessão desse baralho. Vale nas cópias: quem montou o original não compete numa cópia dele, e quem copiou não compete na própria cópia (proposta da CONCEPÇÃO quanto às cópias). Pode conduzir a sessão.

## O Laboratório (histórico)

Pelo [Laboratório](laboratorio.md) (6.58 a 6.60), quem testa entra com a própria conta e escolhe o nível de acesso. O que se grava fica no **espelho**, com dados de teste, e nunca no banco real.

Consequências para o quiz, enquanto esteve no Laboratório (até a saída, decisão 14):
- As escalas, as guarnições do dia e os militares de serviço que formam a sala e as equipes são os do espelho.
- Os baralhos, as sessões e as respostas gravados no Laboratório ficam no espelho.
- As tabelas novas nascem nas duas estruturas, a real e a do espelho, como manda o Laboratório. Só o espelho recebe registros enquanto o quiz estiver em teste.

## O modelo

Só entidades, colunas e relações. Nomes provisórios.

- **Tema** (pasta do acervo): unidade, nome, tema de cima (opcional, para subtemas).
- **Baralho:** tema, unidade, nome, quem criou, quando. Origem: o baralho de que foi copiado, e quando (decisão 8).
- **Cartão:** baralho, pergunta, tipo (múltipla escolha ou verdadeiro ou falso), alternativas A a D (C e D vazias no verdadeiro ou falso), a letra da certa, tempo para responder em segundos, ordem.
- **Sessão ao vivo:**
  - baralho, unidade e instrução do dia, quando houver;
  - quem conduz;
  - estado: sala aberta, pergunta no ar, respostas, placar, pódio ou encerrada;
  - a pergunta atual e a hora em que ela foi liberada.
- **Jogador da sessão:** sessão, militar, equipe (a guarnição do dia), pontos, sequência de acertos.
- **Resposta:** sessão, cartão, militar, alternativa, acertou, tempo que levou, pontos.
- **Deficiências:** não têm tabela; são consultas sobre as respostas (acerto por tema e as perguntas que o militar mais erra).
- **A planilha:** colunas pergunta, A, B, C, D, a letra da certa e o tempo em segundos. Antes de gravar, uma prévia mostra cada linha e o que está errado nela, como nas outras importações.

## Para o plano

- **Ao vivo:** o celular do instrutor, os dos militares e a tela projetada ficam ligados em tempo real. O meio técnico, como a Vercel aceitar WebSockets ou outra forma de atualização, é decisão do plano.
- **Pontos:** a pontuação por acerto e por rapidez não foi decidida. Só o bônus de +200 da linha pressurizada está fixado. Fica para o plano, com uma proposta ao usuário.
- **Quem cria baralho e carrega planilha:** a SICT (gestor e auxiliares, pela hierarquia e pela competência Instrução, 6.93). Quem conduz a sessão é o instrutor, que pode não ter nível de acesso: o plano define como ele ganha o direito de conduzir.
- **Revisão da semana (decisão 7):** o lugar e a forma ainda não estão desenhados. Pode entrar numa etapa seguinte.
- **O mockup** precisa ir para a `main` junto com o plano, ou antes dele.
