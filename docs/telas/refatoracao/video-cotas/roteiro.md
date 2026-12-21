# Vídeo 2.6: cadastro e gerenciamento de cotas

Vídeo do curso do sistema (trilha do escalante), para o Acervo das Instruções. O roteiro das dez cenas e das falas é da UNIVERSIDADE (21/12/2026). Esta pasta guarda o que grava o vídeo. O arquivo do vídeo fica fora do repositório.

## O que o usuário decidiu (21/12/2026)

- **A fala vira legenda.** Não há voz; há uma trilha de fundo, como no vídeo do voluntariado.
- **O site de verdade, com dados inventados.** Nada de imagem nem de dado da produção.
- **Formato em pé** (1080 × 1920), como o vídeo do voluntariado. O site aparece no tamanho do celular.

## Como é gravado

1. **A API do vídeo** (`api/servidor-video.ts` e `api/semente-video.ts`). São cópias: para rodar, ficam em `apps/api/.dados/` de uma pasta com a `main`. A API sobe na porta 8787 com um banco PGlite em memória: a carga de exemplo do projeto (53 militares fictícios da 1ª SB) e o cenário de dezembro de 2026. A cada subida o banco nasce igual, porque a gravação mexe nos dados (adiciona, copia, salva).
2. **O site**: `pnpm --filter web build`, e `node servidor.mjs <pasta dist>` (porta 5199). O servidor entrega o site e a cena, e repassa `/api` para a API do vídeo.
3. **O Edge sem janela**, com a porta de depuração 9333.
4. **`node render.mjs <pasta dos quadros>`** grava os quadros, 30 por segundo. Com `--so 12,40.5` ou `--cada 9` grava só alguns instantes, para conferir.
5. **`node musica.mjs <toques.json> musica.wav`** gera a trilha, e o ffmpeg junta tudo (o comando está no fim do `render.mjs`).

O roteiro do vídeo está em `roteiro.js`: uma lista de passos em ordem (dizer, tocar, digitar, escolher numa lista, esperar). O tempo de cada legenda sai do tamanho do texto, 14 letras por segundo. O `cena.js` desenha cada quadro: a legenda, o capítulo, o destaque e o dedo, e faz os toques de verdade no site.

## O cenário (tudo inventado)

1ª SB, dezembro de 2026, visto em 21/12/2026 pelo 2º Sgt FONSECA. Os números são os da fala do roteiro:

| Cota | Quantidade | Distribuídas | Dias |
|---|---|---|---|
| JES | 190 | 190 | Só o total |
| CPRH | 21 | 21 | 7 dias com meta |
| Defensoria | 26 | 26 | 13 dias com meta |
| Bioma | 150 | 149 | Só o total; acumula para janeiro |
| PE Seguro | 166 | 165 | Só o total |

A "Operação Verão" é um serviço de diária criado só para a cena de adicionar, editar e remover.

## Onde o vídeo se afasta do roteiro da UNIVERSIDADE

- **Cena 2:** entra uma legenda que não é fala, "As cotas ficam na Confecção de escalas, no menu, em Cotas.", enquanto o dedo faz o caminho.
- **Cena 4:** a caixa "Acumula para o mês seguinte" aparece marcada, porque é assim que o site abre a janela. O roteiro dizia "sem marcar". A cena também edita a cota (de 40 para 45) antes de remover.
- **Cena 5:** a ordem das falas mudou para a demonstração fechar a conta. Primeiro a meta do dia 30 desce a zero, depois o "Copiar do mês anterior" traz o dia 29, e só então vêm a soma das metas e o "mais" que para de funcionar. No cenário, o dia 30 estava com a meta no lugar errado: o serviço foi escalado no dia 29.
- **Cena 7:** as unidades de baixo não aparecem na tela, só na legenda. A 1ª SB não tem unidade abaixo, e a troca de unidade pelo seletor do topo não respondeu ao toque simulado.
- **Cena 8:** a etiqueta "acima da cota" fica só na legenda, como o roteiro previa: nenhuma cota do cenário estoura.
- **No celular**, a tabela de cotas rola de lado. O vídeo mostra isso ao falar das colunas Distribuídas e Dias.
- **A duração** ficou perto de 6 minutos e 45 segundos, não 8 minutos: a legenda se lê mais depressa do que a fala.
