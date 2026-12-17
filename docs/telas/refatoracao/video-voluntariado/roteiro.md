# Vídeo: como preencher o voluntariado

Roteiro aprovado em 16/12/2026. Vertical (1080×1920), 60 segundos, 30 quadros por segundo, sem voz: legendas grandes e uma trilha suave. As telas são as do voluntariado sem coleta (hoje, no vídeo, é 16/12/2026), com um militar fictício. O prazo para marcar não entra no vídeo: vai na mensagem do grupo, e o mesmo vídeo serve todo mês.

| Tempo | Cena | Legenda |
|---|---|---|
| 0:00–0:04 | Abertura: a barra do dia vai enchendo, bloco a bloco | Voluntariado. Diga quando você pode tirar serviço extra |
| 0:04–0:07 | Início: toque em "Meu voluntariado" | Início → Meu voluntariado |
| 0:07–0:14 | **Celular.** Toque num bloco; depois, toque no número do dia | Cada dia é uma linha. Toque num bloco para marcar o horário. / Toque no número do dia para marcar o dia inteiro. |
| 0:14–0:19 | **Computador.** Clique no bloco; o mouse mostra o horário | No computador: clique no bloco. O mouse mostra o horário. |
| 0:19–0:28 | **Os blocos.** Os serviços cortam o dia; onde dois se cruzam, o bloco se divide | O dia é dividido em blocos, de acordo com os horários dos serviços. / Quando dois serviços se cruzam, o bloco se divide em dois. |
| 0:28–0:36 | **Cadeado** | Cadeado: o escalante já te colocou num serviço, mesmo sem a escala publicada. Para tirar a marca, fale com ele. |
| 0:36–0:40 | **Cinza** | Cinza: você foi escalado e a escala já foi publicada. |
| 0:40–0:45 | **Dia que passou** e **hoje** | Cinza claro: o dia já passou e não muda. / A faixa vinho marca o dia de hoje. |
| 0:45–0:50 | **Até quando** | Dá para marcar de hoje até o último dia do mês que vem. |
| 0:50–0:55 | **Salvar** | Marcou? Toque em Salvar. Sem salvar, nada vale. |
| 0:55–1:00 | Fecho | Dúvidas? Fale com o escalante da sua seção. |

## O que mudou depois da primeira versão do roteiro

- **Os blocos:** não são "um turno de serviço cada um". São os pedaços que sobram quando os horários dos serviços se cruzam. A cena mostra três serviços (00h–08h, 08h–16h, 16h–00h); entra um quarto (20h–08h) e o bloco das 16h às 00h se divide em dois (16h–20h e 20h–00h).
- **Cadeado:** o escalante já te colocou num serviço, mesmo que a escala ainda não esteja publicada. Para tirar a marca, só combinando com ele.
- **Cinza:** você foi escalado e a escala já foi publicada.
- **Dia que passou:** um cinza mais claro que o do horário ocupado. **Hoje:** a faixa vinho em cima do dia.

## Como refazer o vídeo

1. Edge sem janela: `msedge --headless=new --remote-debugging-port=9333 --user-data-dir=<pasta> --allow-file-access-from-files about:blank`.
2. `node render.mjs <pasta-dos-quadros>` grava os 1800 quadros e o `toques.json` (a pasta acima dos quadros).
3. `node musica.mjs <pasta>/toques.json <pasta>/musica.wav` gera a trilha.
4. `ffmpeg -framerate 30 -i <quadros>/%05d.jpg -i musica.wav -c:v libx264 -preset slow -crf 20 -pix_fmt yuv420p -c:a aac -b:a 160k -movflags +faststart -shortest saida.mp4`.

`cena.html` (e `cena.css`, `cena.js`) desenha o quadro de qualquer instante: abrir a página e chamar `window.quadro(t)` no console mostra a cena de `t` segundos. Os textos e os tempos estão em `cena.js` (`CUES`, `ACOES`, `FOCO`, `DEDO`).
