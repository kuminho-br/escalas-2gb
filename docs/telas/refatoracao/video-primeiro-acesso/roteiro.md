# Vídeo: Primeiro acesso (e "Esqueci minha senha")

Vídeo de entrada no sistema, para o Acervo das Instruções. Ensina o militar a entrar pela primeira vez, pelos dois caminhos, e a recuperar a senha. Mostra também a Seção de Pessoal gerando a senha provisória. Tem 3 min 20 s.

A versão 1 está gravada, à espera da revisão do usuário. Esta pasta guarda o que grava o vídeo. O arquivo do vídeo fica fora do repositório.

O formato é o do celular em pé (1080 × 1920), como o vídeo "Permuta pedida pelo próprio militar": o site de verdade dentro do desenho de um celular, com dados inventados, a fala como legenda acima dele, sem voz, e a mesma trilha. A abertura traz a arte do tema: a tela de entrar em miniatura, com a foto do quartel.

O roteiro de partida é da UNIVERSIDADE (29/12/2026), em `C:/projetos/escalas-2gb-universidade/.videos/primeiro-acesso/roteiro.md`, com os ajustes que ela registrou no mesmo dia, depois do levantamento do código.

## O que o usuário decidiu (29/12/2026, pelo roteiro da UNIVERSIDADE)

- **Três caminhos:** a senha provisória pela Seção de Pessoal, o código por e-mail e o "Esqueci minha senha".
- **O militar e a Seção de Pessoal:** o vídeo mostra também a Seção de Pessoal gerando a senha provisória na ficha.
- **Celular em pé,** o vídeo inteiro, inclusive a parte da Seção de Pessoal.
- **Termina com um passeio curto** pela tela inicial, pela Minha escala e pela Minha ficha, até o "Trocar senha".

Decisões da UNIVERSIDADE em 29/12/2026, dentro da pipeline dos vídeos:

- **O e-mail dos militares do vídeo usa o domínio institucional,** que é o único que o cadastro aceita, com a parte do nome claramente inventada (`sd.paiva.exemplo@…`). O endereço fica numa constante do cenário e do roteiro.
- **O endereço do site que aparece na tela e no balão do WhatsApp é o genérico "https://sistema.exemplo".** O domínio definitivo só entra com ordem do usuário.

## Como é gravado

A máquina é a do vídeo "Pedir a atualização (o militar)" (`../video-ficha-1-pedido/`, da DESIGN 2), copiada para esta pasta e gravada nas portas da DESIGN (5199, 8787 e 9333). O que muda:

- **Nenhum e-mail sai.** O servidor do vídeo (`api/servidor-video.ts`) passa à API um "envio" que só guarda a mensagem em memória, e a cena a lê em `/api/_video/email`. O código de 6 números é o de verdade daquela gravação.
- **Valores que só existem na hora.** O passo `digita` aceita uma função no lugar do texto (com `letras` dizendo o tamanho): a senha provisória é lida da janela da Seção de Pessoal, e o código, do e-mail guardado.
- **As duas ilustrações** (`ilustra: 'zap'` e `ilustra: 'correio'`): a conversa do WhatsApp com a mensagem da Seção de Pessoal e o e-mail com o código. São desenhadas pela cena por cima do site, com o texto de verdade da tela e do e-mail. O toque no link da mensagem cai na ilustração.
- **O celular sem ninguém.** O passo `conta` sem e-mail só encerra a sessão e abre a tela de entrar, atrás de um cartão; com `senha`, a conta entra com a senha criada no vídeo.
- **O endereço da gravação não vai para a tela:** onde o site escreve o endereço de onde está aberto, a gravação põe o genérico.
- **O "Copiar" dá certo:** o navegador sem janela recusaria a área de transferência, e a gravação a substitui por uma que aceita.
- **A animação de entrada do site toca de verdade** no "Entrar": o passo não espera nada, e uma pausa deixa a animação correr no tempo do vídeo.
- **O teclado do celular não é desenhado,** como nos outros vídeos em pé.

A API sobe da pasta `apps/api` de uma cópia da `main`, com os três arquivos de `api/` copiados para `.dados/`: `RELOGIO=2027-01-12 SEMENTE=./semente-primeiro-acesso.ts ./node_modules/.bin/tsx .dados/servidor-video.ts`.

O vídeo foi gravado em 29/12/2026 com a `main` no commit `ae2e321`.

## O cenário (tudo inventado)

1ª SB, escala Ordinário em prévia em janeiro de 2027, relógio em 12/01/2027.

| O que | Como | Para que |
|---|---|---|
| O Sd PAIVA (Alfa) | Sem acesso, com o e-mail institucional na ficha | O caminho da senha provisória |
| O Sd NERY (Alfa) | Sem acesso, com o e-mail institucional na ficha | O caminho do código e o "Esqueci minha senha" |
| A Seção de Pessoal | 1º Sgt LEMOS, lotado no 2º GB, com nível de acesso no grupamento | Vê o bloco "Acesso ao sistema" da ficha |
| A Alfa | Tira a quarta, 13/01 | Os dois têm serviço no dia seguinte: a tela inicial e a Minha escala |
| A senha criada | "Bombeiro#2027" (aparece em bolinhas) | Os dois militares criam a mesma no vídeo |

## As cenas

| Cena | Na tela | Legendas |
|---|---|---|
| Abertura | O cartão "Primeiro acesso", com a tela de entrar em miniatura | |
| 1. Na Seção de Pessoal | A tela inicial do 1º Sgt LEMOS; o Pecúlio Digital; a busca "PAIVA"; a ficha; o bloco "Acesso ao sistema"; "Gerar senha provisória"; a janela com a senha e a mensagem; "Copiar"; "Já entreguei" | "Primeira vez no sistema? Há dois jeitos de entrar: com a senha que a Seção de Pessoal manda, ou com um código no seu e-mail." / "A Seção de Pessoal gera a senha provisória na ficha do militar, no Pecúlio Digital." / "Ela vale 7 dias e aparece só uma vez." / "A mensagem para o WhatsApp já vem pronta: é só copiar e mandar." |
| 2. No celular do militar | O cartão do Sd PAIVA; a conversa do WhatsApp (ilustração); o toque no link; a tela de entrar; o e-mail e a senha provisória; "Entrar" e a animação; "Crie a sua senha"; a lista dos requisitos; "Salvar senha"; a tela inicial | "No celular do militar: a mensagem chegou." / "Toque no link, entre com o e-mail e a senha provisória." / "Antes de tudo, o sistema pede a sua senha: no mínimo 10 caracteres, digitada duas vezes." / "Pronto: o Sd PAIVA está dentro." |
| 3. Pelo código no e-mail | O cartão do Sd NERY; a tela de entrar; "Primeiro acesso"; o e-mail institucional; "Enviar código"; os dois avisos | "Outro jeito: sozinho, pelo e-mail." / "Não recebeu senha? Na tela de entrar, toque em Primeiro acesso e digite o seu e-mail institucional." / "O e-mail pode levar até duas horas. Olhe também o spam." |
| 4. Criar a senha com o código | O e-mail com o código (ilustração); o código, a senha nova e a repetição; "Pedir outro código" e "Usar outro e-mail"; "Criar senha e entrar"; a tela inicial | "O código chega no e-mail institucional: são 6 números." / "Digite o código, crie a senha e pronto: você já entra." / "Pediu mais de uma vez? Qualquer um dos três últimos códigos serve. O código vale 7 dias." |
| 5. Esqueci minha senha | O cartão "Tempos depois"; a tela de entrar; "Esqueci minha senha"; o e-mail; "Enviar código"; o passo do código | "Esqueceu a senha? É o mesmo caminho: Esqueci minha senha, o código no e-mail e a senha nova." |
| 6. Lá dentro | A tela inicial do Sd NERY; "Ver a minha escala"; o menu; a tela inicial; a Minha ficha, com a seção "Senha" | "Lá dentro, a tela inicial mostra os seus próximos serviços." / "Em Ver a minha escala ficam os serviços e as permutas." / "Na Minha ficha, os seus dados e, logo no começo, o Trocar senha." |
| 7. Resumindo | A Minha ficha | "Resumindo: com a senha provisória, toque no link da mensagem, entre e crie a sua senha." / "Sem senha: Primeiro acesso, o e-mail institucional e o código, que pode levar até 2 horas. Olhe o spam." / "Esqueceu? Esqueci minha senha, pelo mesmo caminho. A senha tem no mínimo 10 caracteres. Não chegou o e-mail? Procure a Seção de Pessoal." |

A mensagem pronta da Seção de Pessoal, como a tela a mostra (com o endereço genérico): "Sistema de Gestão - 2º GB: https://sistema.exemplo / Entre com o e-mail: … / Senha provisória: … (vale até 19/01/2027, 09:00) / Ao entrar, o sistema pede que você crie a sua senha. / Se a senha vencer, use "Primeiro acesso" na tela de entrada: o código chega ao seu e-mail institucional (pode demorar e cair no spam)."

O e-mail do código: assunto "Seu código de acesso ao Sistema de Gestão - 2º GB"; texto "Seu código é ……. Ele vale por 7 dias e serve uma vez. Se você não pediu este código, ignore este e-mail: sua senha não muda."

## Onde o vídeo se afasta do roteiro da UNIVERSIDADE

Ela aceitou estes pontos em 29/12/2026.

- **São duas telas com o mesmo desenho:** "Primeiro acesso" e "Esqueci minha senha". No "Crie a sua senha" os campos são "Nova senha" e "Repita a nova senha"; na tela do código, "Senha nova" e "Repita a senha nova". A lista de requisitos tem dois itens.
- **O bloco "Acesso ao sistema" mostra primeiro a situação** ("Sem acesso") e depois o e-mail de entrada. A senha provisória aparece numa janela, com "Vale até 19/01/2027".
- **Quem vê o bloco precisa de nível de acesso** na unidade do militar ou acima; o assunto Pecúlio sozinho não basta. No vídeo, a conta da Seção de Pessoal tem nível de acesso no 2º GB.
- **O caminho no celular** é a tela inicial, o Pecúlio Digital, a busca pelo nome e a ficha. O bloco "Acesso ao sistema" ficou legível no celular: não foi preciso a moldura de monitor.
- **O "Esqueci minha senha" para no passo do código,** sem criar a senha de novo.
- **Na tela inicial não há cartão "Minha escala":** o caminho é "Ver a minha escala". Na Minha ficha, a seção "Senha" vem logo no começo, no celular.
- **A animação de entrada toca como o site faz** (curta, porque quem entra com a senha provisória vai direto ao "Crie a sua senha"), e o teclado não é desenhado.

O que mais difere, e ela ainda não viu:

- **A fala da cena 1 foi dividida em quatro legendas,** e entraram duas: "Ela vale 7 dias e aparece só uma vez." e "A mensagem para o WhatsApp já vem pronta: é só copiar e mandar."
- **Entraram as legendas "No celular do militar: a mensagem chegou.", "Pronto: o Sd PAIVA está dentro." e "O código chega no e-mail institucional: são 6 números."**
- **Os cartões de troca** dizem quem está com o celular: "Agora, no celular do militar · Sd PAIVA", "Outro militar, outro jeito · Sd NERY", "Tempos depois · Sd NERY" e "Com a senha criada · Sd NERY".
- **Da Minha escala para a Minha ficha o caminho é pelo menu do celular** (o botão do menu, a tela inicial e o cartão "Minha ficha").
- **O resumo virou três legendas** de frase inteira.
- **O vídeo tem 3 min 20 s,** menos que os 4 minutos previstos.
