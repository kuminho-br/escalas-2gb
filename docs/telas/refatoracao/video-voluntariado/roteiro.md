# Vídeo: como preencher o voluntariado

Roteiro da segunda versão, de 17/12/2026, com os ajustes que o usuário pediu depois de ver a primeira. Vertical (1080×1920), 60 segundos, sem voz: legendas grandes e uma trilha suave. Dentro do celular roda o site de verdade, com um militar e serviços fictícios. O prazo para marcar vai na mensagem do grupo, não no vídeo.

| Tempo | Cena | Legenda |
|---|---|---|
| 0:00–0:03 | Abertura: a barra do dia enche, bloco a bloco | Voluntariado. Diga quando você pode tirar serviço extra |
| 0:03–0:08 | A tela inicial de verdade, com o Meu voluntariado em evidência | Na tela inicial, abra o Meu voluntariado. |
| 0:08–0:15 | Toque num bloco; depois, no número do dia | Cada dia é uma linha. Toque num bloco para marcar o horário. / Toque no número para marcar o dia inteiro. |
| 0:15–0:22 | Os blocos: os serviços cortam o dia, e o que se cruza divide o bloco | Os horários dos serviços dividem o dia em blocos. / Quando dois serviços se cruzam, o bloco se divide em dois. |
| 0:22–0:32 | **Sempre aberto:** o dia de hoje anda; quando o mês vira, o mês novo abre | Sempre aberto: não existe período de abertura nem de encerramento. / Vale de hoje até o último dia do mês que vem. Virou o mês, abre mais um. |
| 0:32–0:37 | O mês atual: uma marca de dezembro é retirada | O mês atual também pode mudar, menos onde você já está escalado. |
| 0:37–0:44 | Cadeado | Cadeado: o escalante já te colocou num serviço, mesmo sem a escala publicada. Para tirar a marca, fale com ele. |
| 0:44–0:48 | Cinza | Cinza: você foi escalado e a escala já foi publicada. |
| 0:48–0:53 | O dia que passou e o de hoje | Mais claro: o dia já passou e não muda. / A faixa vinho marca o dia de hoje. |
| 0:53–0:57 | Salvar, até a frase "Voluntariado de dezembro salvo: 3 dias mudados." | Marcou? Toque em Salvar. Sem salvar, nada vale. |
| 0:57–1:00 | Fecho: o brasão | 2º GB |

## O que ficou de fora

- O computador: o vídeo mostra só o celular.
- Na tela inicial, o Quiz da instrução e os Retornos do Laboratório. A Confecção de escalas e a Árvore hierárquica também não aparecem, porque o militar sem nível de acesso não as vê.
- O nome do sistema, que ainda não é definitivo, e a frase sobre dúvidas.

## A legenda do cinza, para o usuário decidir

Pela RN-146, o horário fica cinza desde a prévia da escala, e não só depois de publicada; o que separa o cinza do cadeado é haver marca do militar num serviço que considera o voluntariado (PJES, diária). Por isso há uma opção B, que vale nos dois casos: "Cinza: você já está de serviço nesse horário. Não dá para marcar."

## Como refazer o vídeo

Os passos estão no alto de `render.mjs`. `servidor.mjs` serve o build do site com respostas fictícias (o dia, as marcas e os serviços do exemplo estão lá); `relogio.js` fixa o dia em 17/12/2026 e faz o tempo do site andar junto com o do vídeo; `cena.js` tem os textos e os tempos; `musica.mjs` gera a trilha.
