# Vídeo: o acúmulo de funções

Vídeo do módulo Escalas, para o Acervo das Instruções. Explica o que é o acúmulo, como se faz em cada tela e o que ele muda no resto do sistema. É o "vídeo próprio do acúmulo" que o vídeo "Funções padrão" anunciou. Tem 4 min 20 s.

A versão 1 está gravada, à espera da revisão do usuário. Esta pasta guarda o que grava o vídeo. O arquivo do vídeo fica fora do repositório.

O formato é o padrão de produção dos vídeos (decisão do usuário de 28/12/2026): deitado (1920 × 1080), o site de verdade em tela cheia com dados inventados, a fala como legenda numa faixa escura embaixo, sem voz, e a mesma trilha. A abertura traz a arte do tema: a placa do militar e, ao lado, a mesma placa com o selo cinza do acúmulo.

O roteiro de partida é da UNIVERSIDADE (29/12/2026), em `C:/projetos/escalas-2gb-universidade/.videos/acumulo-de-funcoes/roteiro.md`. Ela ajustou as falas à tela de verdade no mesmo dia, depois do levantamento do código.

## O que o usuário decidiu (29/12/2026, pelo roteiro da UNIVERSIDADE)

- **Como usar, em quatro lugares:** a Escala do mês ("Escolher militar"), as Funções padrão com a pré-escala, a Grade ("Trocar") e o Efetivo do dia.
- **Os reflexos:** as horas contam uma vez e a vaga conta como preenchida; remover leva os acúmulos; a permuta e a troca travam; a exportação para o ESE.
- **O cenário é o do vídeo "Funções padrão".**
- **Um vídeo só,** de cerca de 5 minutos.

## Como é gravado

A máquina é a do vídeo "As formas de escalar" (`../video-formas-de-escalar/roteiro.md`), copiada para esta pasta. O que muda:

- **O desenho do "o que é"** (`quadro: true` no passo): o turno do dia da Alfa, com sete vagas e seis militares; uma seta liga o Sd DANTAS à vaga vazia de socorrista, e a vaga ganha a placa dele com a marca "acumula". É desenhado pela cena, por cima do site.
- **O relógio fica em 12/01/2027,** no site e no servidor: o dia 13 ainda não começou, e a escala em prévia aceita as mudanças sem pedir o motivo.
- **Seis telas num vídeo só,** trocadas pelo menu do lado: Escala do mês, Grade geral, Painel do mês, Efetivo do dia e Modelos de guarnição. O mês de fevereiro é aberto pela seta do mês, só para as funções padrão e a pré-escala.
- **A pré-escala de fevereiro é gerada de verdade** dentro do vídeo, e a combinação do ESE é gravada de verdade. O "Tirar acúmulo", o "Remover" e o "Trocar" são só mostrados.

A API sobe da pasta `apps/api` de uma cópia da `main`, com os três arquivos de `api/` copiados para `.dados/`: `RELOGIO=2027-01-12 SEMENTE=./semente-acumulo-de-funcoes.ts ./node_modules/.bin/tsx .dados/servidor-video.ts`.

O vídeo foi gravado em 29/12/2026 com a `main` no commit `ae2e321`.

## O cenário (tudo inventado)

1ª SB, escala Ordinário (Pronto e JES). Janeiro de 2027 está em prévia; fevereiro, em rascunho e sem a pré-escala. As guarnições, as funções e o posto são os do vídeo "Funções padrão".

| O que | Como | Para que |
|---|---|---|
| A Alfa | Seis militares para sete vagas: 2º Sgt ROCHA, Cb VIEIRA, Sd DANTAS, Sd MOURA, Sd PAIVA e Sd CUNHA. Tira a quarta, 13/01 | A vaga que falta: o segundo socorrista do Resgate |
| O acúmulo da noite | No dia 13, das 20h às 8h, o Sd DANTAS (combatente do Incêndio) já acumula o segundo socorrista | O acúmulo é por turno; o vídeo faz o do dia |
| Os outros dias da Alfa | O JES cobre a vaga, de dia e de noite | Só o dia 13 espera o acúmulo |
| As funções padrão | As de janeiro, todas preenchidas; fevereiro ainda não foi salvo e copia as de janeiro | A cena do "Acumular outra função" |
| Fevereiro | Em rascunho, com os vínculos das guarnições e sem ninguém escalado | A pré-escala aplica 14 acúmulos (dois por dia da Alfa) |
| O ESE | O Incêndio e o Resgate já têm o lançamento e as funções do ESE marcados | A combinação "Quando acumula" |
| Quem grava | 2º Sgt FONSECA, auxiliar administrativo, com o nível de acesso de escalante | |

## As cenas

| Cena | Na tela | Legendas |
|---|---|---|
| Abertura | O cartão "O acúmulo de funções", com as duas placas | |
| 1. O que é | A vaga vazia do dia 13 e o desenho do turno da Alfa | "Faltou gente para uma vaga? Um militar que já está no turno pode acumular a outra função." / "Acumular é pôr numa vaga vazia um militar que já está escalado no mesmo turno da mesma escala, até em outra guarnição." / "Os requisitos da vaga continuam valendo: a CNH é conferida de novo." / "O acúmulo é por turno: quem tira 24 h acumula a vaga do dia e a da noite, cada uma no seu turno." |
| 2. Na Escala do mês | O encaixe vazio, a aba "Acumulando", o clique no Sd DANTAS, o selo cinza nas duas placas e a dica da placa | "Na Escala do mês, a aba Acumulando mostra quem já está no turno e pode ocupar esta vaga também." / "A placa ganha o selo cinza com a outra vaga dele, e a vaga conta como preenchida." / "Quem acumula não é arrastado: a dica diz “Tire o acúmulo antes de mudar de função.”" |
| 3. Nas Funções padrão | Fevereiro; a janela "Funções padrão"; o "+" do Sd DANTAS; "Resgate (AR)" e "Socorrista"; a frase da tela; "Salvar padrões"; "Gerar pré-escala" com "14 acúmulos das funções padrão."; "Gravar pré-escala" | "Para o acúmulo se repetir, ponha nas funções padrão: o “Acumular outra função”. São até 3 por militar, e as funções padrão são de cada mês." / "A tela lembra: com acúmulo, a permuta e a troca pedem que o acúmulo saia antes." / "A pré-escala aplica os acúmulos das funções padrão, um por turno em cada dia da equipe. O que não couber, ela diz por quê." |
| 4. Na Grade: Trocar | O painel do dia do Sd CUNHA; "Trocar"; a aba "Acumulando"; o Sd MOURA; a pergunta; "Voltar". Depois, o painel do dia do Sd DANTAS | "Na Grade, o Trocar também mostra quem pode acumular a vaga." / "O painel do dia mostra o que ele acumula. E, para quem acumula, o Permutar nem aparece." |
| 5. Horas e serviço contam uma vez | A célula do dia 13 do Sd DANTAS; o detalhe do dia 13 no Painel do mês (144 h, 6 militares) | "As horas e o serviço contam uma vez só: o militar continua num turno, ocupando duas funções." |
| 6. No Efetivo do dia | O dia 13; a placa com "acumula" no Resgate; a janela com "Tirar acúmulo"; o selo "ativada" | "No Efetivo do dia, o acúmulo aparece na linha do tempo." / "Tirar acúmulo libera só esta vaga: ele continua na dele." / "E a vaga acumulada conta para a guarnição ficar ativada." |
| 7. Remover leva os acúmulos | A janela do trecho do Sd DANTAS no Incêndio, com "Sai também de: Socorrista Resgate." | "Tirou o militar da vaga dele? Os acúmulos saem junto, e a tela diz quais: “Sai também de: …”." / "Desativar uma guarnição no Efetivo do dia: se ele acumulava em outra, o acúmulo vira a vaga dele." |
| 8. Permuta e troca | Grade, "Permutas", "Registrar permuta"; o serviço do Sd CUNHA; o mouse no serviço hachurado do Sd DANTAS ("Tem acúmulo."); "Cancelar" | "Quem está acumulando não entra em permuta nem em troca antes de o acúmulo sair." / "A tela avisa de três jeitos: “Tem acúmulo.”, “Tire o acúmulo antes de mudar de função.” e “Com acúmulo, a permuta e a troca pedem que o acúmulo saia antes.”" |
| 9. No ESE | Modelos de guarnição, Incêndio, "No ESE · 1ª SB", "Quando acumula", "+ Combinação": Combatente, Socorrista, COMBATENTE; "Gravar combinação" | "No ESE, quem acumula vai com a função da combinação. Ela fica na guarnição da função principal: em Quando acumula, cadastre a principal, as acumuladas e a função do ESE." / "Se uma guarnição só tem militares que acumulam outra guarnição inteira, a exportação usa o bloco acumulado, e a guarnição absorvida não vai ao ESE." |
| 10. Resumindo | A tela da guarnição | "Resumindo: o acúmulo é por turno. Na Escala do mês, a aba Acumulando; nas Funções padrão, até 3 por militar, em cada mês; na Grade, o Trocar." / "A vaga conta como preenchida, e as horas contam uma vez. Remover o militar da vaga dele leva os acúmulos junto." / "Permuta e troca pedem tirar o acúmulo antes. No ESE, a combinação fica na guarnição da função principal." |

## Onde o vídeo se afasta do roteiro da UNIVERSIDADE

Ela aceitou estes pontos em 29/12/2026 e mandou as falas novas.

- **O acúmulo é por turno.** O Sd DANTAS tira 24 h; o vídeo faz o acúmulo do dia, e o da noite já vem do cenário.
- **O selo cinza mostra só a outra vaga** ("Combatente Incêndio", "Socorrista Resgate"); "acumula com" não aparece escrito. O "completo" do cartão é um visto, sem palavra. Depois do clique em "Acumular" não há aviso.
- **"Acumular mesmo assim: …" não é texto visível:** a passagem saiu.
- **As funções padrão são por mês.** A cena é feita em fevereiro (rascunho), emendada com o "Gerar pré-escala", que diz "14 acúmulos das funções padrão." (um por turno em cada dia da Alfa).
- **Na Escala do mês, o "Remover da vaga" não pergunta nem avisa:** age na hora. O aviso "Sai também de: Socorrista Resgate." é mostrado na janela do trecho, no Efetivo do dia, sem clicar em "Remover".
- **No "Registrar permuta", o serviço de quem acumula só fica hachurado no segundo passo** (como serviço do colega). As frases "Tire os acúmulos na escala antes de permutar." e "…antes de trocar." só aparecem como recusa; a legenda leva as três que a tela mostra sem erro.
- **No ESE, o botão é "+ Combinação"** ("Nova combinação" é o título do formulário), e a combinação fica na guarnição da função principal (o Incêndio). A função do ESE escolhida é "COMBATENTE".
- **A regra do "desativar a guarnição"** não tem texto na tela: fica só como legenda.

O que mais difere, e ela ainda não viu:

- **A janela "Escolher militar" do dia 13 já abre na aba "Acumulando"** (ninguém livre marcou o voluntariado); o clique na aba aparece mesmo assim.
- **Na Grade, o painel do Sd DANTAS é mostrado depois do "Trocar"** do Sd CUNHA, e a pergunta diz os nomes sem o posto: "Trocar CUNHA por MOURA, que acumula esta vaga com Combatente Incêndio?".
- **A cena das horas vem antes do Efetivo do dia** (a Grade já estava aberta), e o Painel do mês mostra o detalhe do dia 13: 144 h, 6 militares.
- **O dia do Efetivo é escolhido no calendário** (a tela abre no dia 12, o "hoje" do cenário).
- **O "Cancelar" do registro de permuta pede dois cliques** (o primeiro volta ao passo anterior).
- **O resumo virou três legendas** de frase inteira.
- **Quem grava é o 2º Sgt FONSECA,** escalante, que também aparece como militar do Adm.
