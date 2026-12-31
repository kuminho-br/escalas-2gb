# Linha do tempo da escala, comparativo e busca de quem troca

03/12/2026 · **abandonada em 31/12/2026 (a linha do tempo e o comparativo; decisão do usuário). A busca de quem troca já existe (6.140.1 e o mural).** · CONCEPÇÃO · origem: usuário, 03/12/2026

## A ideia

Três funções novas para o militar comum, todas a partir da escala dele:

1. **Ver a própria escala numa linha do tempo.**
2. **Achar quem pode permutar com ele:** ele escolhe um serviço seu, e o sistema lista os colegas com quem a troca cabe.
3. **Comparar a escala dele com a de outros militares,** para achar os dias de troca e ter uma visão geral.

Não há entidade nova. É uma tela nova sobre dados que já existem (alocações, escalas e o estado de cada escala) e uma consulta nova, a dos candidatos à permuta.

Ela responde à "Escala por militar" que o roadmap deixa "a decidir" (fase 8). O que se compara, quantos militares, se a tela escala ou só mostra (só mostra) e como se liga às outras telas estão decididos abaixo. A hipótese do roadmap se confirma: o uso principal é a permuta.

## Como está hoje (main, 147b78c)

- **Minha escala (7.5, `apps/web/src/routes/_app/minha-escala.tsx`):** os serviços do mês do militar da conta, nas escalas que já saíram do rascunho, numa lista por dia.
- **Pedir permuta (6.86):** o militar pede pela Minha escala, escolhendo à mão o colega e o serviço do colega. Acompanha o pedido em "Minhas permutas". O gestor autoriza (RN-88).
- **As regras do par** estão em `apps/api/src/permutas/permutas.ts`:
  - mesma seção (linha 68) e mesmo mês;
  - mesma duração;
  - mesmo serviço e mesma função, salvo os parâmetros `PERMUTA_SERVICOS_DIFERENTES` e `PERMUTA_FUNCOES_DIFERENTES`;
  - sem acúmulo;
  - a escala resultante respeita as regras de alocação: choque, voluntário JES, uma diária por dia e afastamento (RN-87, RN-88).
- **Linha do tempo:** já existe no Efetivo por dia (6.76), com as placas sobre as horas do dia (`Placa.tsx`, `Encaixe.tsx`).

## Decisões do usuário (03/12/2026)

**A linha do tempo**

1. Os serviços do mês aparecem como **blocos**. O comprimento de cada bloco é proporcional à duração do serviço, e o espaço entre um bloco e outro, ao tempo de folga. A folga não leva rótulo: é só o vazio.
2. Cada bloco tem a cor do serviço, que vem de Configurações, como hoje. Ao tocar num bloco, aparecem o detalhe e as ações: "Pedir permuta", que já existe, e "Achar quem troca", que é nova.

**O comparativo**

3. **Para que serve:** achar os dias em que dá para trocar de serviço com o colega, e ter uma visão geral das escalas lado a lado.
4. **Forma:** uma linha do tempo por militar, todas empilhadas no mesmo eixo de horas. A Minha escala é o caso de um militar só, e as duas são a mesma tela.
5. **Quem pode entrar:** qualquer militar do sistema, porque a escala publicada já é pública.
6. **Os dias de troca:** quando o colega acrescentado é da mesma seção, os blocos dele que trocam com algum dos meus ganham uma marca, e ao tocar aparece "Pedir permuta". Com colega de outra seção não há marca, porque não há permuta.
7. **Período:** um mês por vez, com setas para o anterior e o seguinte. Aparecem só as escalas que o militar já vê hoje (publicada e retificada).
8. **Acrescentar militar:** pelo nome de guerra ou pela matrícula, como na busca do Pecúlio Digital. São até 8 militares de uma vez.
9. **Ordem:** a pessoa da conta fica sempre na primeira linha. Os outros aparecem na ordem em que entraram, e cada um sai com um "×".
10. **Celular:** a linha do tempo rola para o lado, com uma semana por tela, e os nomes ficam fixos à esquerda.
11. **Afastamentos e férias não aparecem.** A linha mostra só serviços, e o motivo de um afastamento não fica exposto por aqui.
12. **Guardar o comparativo:** nada fica salvo no servidor. O navegador lembra os últimos militares comparados, como conveniência.
13. **Onde fica:** na Minha escala, com o botão "Comparar com…".

**A busca de quem troca**

14. O militar escolhe um serviço seu e toca em "Achar quem troca". O sistema procura, na mesma seção, os colegas que têm um serviço que forme com o dele um par válido pelas regras da permuta.
15. **Aparece só quem cabe.** Quem não cabe não aparece, e a tela não diz por quê. Para um colega fora da lista, o pedido à mão da 6.86 continua disponível e mostra a recusa com o motivo.
16. **O resultado:** a lista de colegas, cada um com os serviços que ele pode dar em troca, e "Pedir permuta", que abre o pedido da 6.86 já preenchido com o colega e o serviço escolhidos.

Esboço do resultado:

```
Quem pode tirar o seu Pronto de sáb, 12/12 (07h–07h)

SD COSTA        dá em troca:  ter 15/12 · qui 17/12 · seg 21/12   [Pedir permuta]
CB ALMEIDA      dá em troca:  dom 20/12                              [Pedir permuta]
```

## Estrutura

- **Nenhuma tabela nova.**
- **Consulta nova, dos candidatos à permuta:** para um serviço do militar, os pares válidos com os serviços dos colegas da seção no mesmo mês. A regra tem de ser a mesma da validação de hoje (`permutas.ts`), num lugar só. Se a busca e o pedido divergirem, a lista vai mostrar colegas cujo pedido depois é recusado.
- **Consulta da escala de outro militar:** os serviços de qualquer militar no mês, só nas escalas publicadas ou retificadas, sem afastamentos.
- **No navegador:** os últimos militares comparados.

## Para o plano

- **A busca de candidatos pode pesar:** um serviço contra todos os serviços da seção no mês, e para cada par as regras de alocação. O plano decide se o motor confere todos os pares de uma vez ou só os da mesma duração e do mesmo serviço primeiro.
- **A marca dos dias de troca no comparativo (decisão 6)** é a mesma busca, feita para todos os meus serviços contra os de um colega.
- **Mockup:** a linha do tempo e o comparativo são telas novas. A DESIGN pode desenhá-las, mas só começa quando o usuário falar com ela.
