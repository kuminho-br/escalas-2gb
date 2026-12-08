# Painel do mês das escalas

07/12/2026 · modelada, com o mockup aprovado; urgente · CONCEPÇÃO · origem: usuário, 07/12/2026

## A ideia

Uma tela própria no módulo de escalas, um painel do mês, que cresce aos poucos. A primeira peça, e a principal, responde a uma pergunta só, de relance: **em que dias de serviço há muito trabalho lançado e em que dias há pouco.** É um gráfico de barras empilhadas: uma coluna por dia de serviço (das 08h às 08h), a altura é a soma das horas lançadas no dia e cada fatia é um serviço, na cor dele, que vem do cadastro.

Outras peças entram depois (a distribuição dos serviços pelos militares, por exemplo). Esta ideia fixa a tela e a primeira peça.

## Decisões do usuário (07/12/2026)

1. **Dia de serviço:** das 08h às 08h. O turno que passa da meia-noite fica no dia em que começa, como na Grade e na 6.106.
2. **A peça principal:** o gráfico de barras empilhadas por dia, em horas, com uma fatia por serviço.
3. **Seletor de serviços:** o escalante liga e desliga cada serviço no gráfico. O **Expediente** vem **desligado por padrão**. Os serviços marcados "Não usa escala nem guarnição" (o sobreaviso, por exemplo) também vêm desligados.
4. **Alcance:** como na Grade: a unidade do cabeçalho, com o botão "Unidades subordinadas" para incluir as de baixo.
5. **O que conta:** como no Resumo do dia (6.110): o que a unidade lançou nas escalas dela e, com o alcance aberto, o que as unidades de baixo lançaram. O serviço que um militar da unidade faz na escala de outra unidade não conta.
6. **Filtro de estado da escala:** rascunho, prévia, publicada, retificada. O escalante escolhe quais entram.
7. **Onde mora:** tela própria no módulo de escalas, e não uma aba da Grade. "Painel do mês" é o primeiro item do segundo grupo do menu de escalas, antes de Voluntariado e Cotas. O mês escolhido acompanha o da Grade.
8. **A escolha fica lembrada** no aparelho, por pessoa, como os filtros da Grade: o modo, a medida do modo Cotas, os itens ligados em cada modo e os estados. Trocar de mês não zera.

## Decisões do usuário com a DESIGN (07/12/2026, mockup aprovado)

Mockup: branch `docs-manual-painel-do-mes` (0ba4dbc), em `docs/telas/refatoracao/painel-do-mes/`, pranchas 1 e 2; a linha de 07/12 em `docs/decisoes.md`.

9. **Prancha 1:** a linha da média; o detalhe do dia num painel ao lado (no celular, uma folha); sábado, domingo e feriado marcados no eixo; no celular, as barras deitadas, uma linha por dia.
10. **Três modos do gráfico:** Serviços, Guarnições e Cotas.
    - **Serviços:** a fatia é o serviço (o que está acima).
    - **Guarnições:** a fatia é o modelo de guarnição, com "Sem função" (alocados no turno sem vaga) como item. Expediente e Sobreaviso ficam de fora.
    - **Cotas:** a fatia é cada cota do mês (serviços PJES e diária). Um seletor Horas | Cotas escolhe a medida da coluna, começando em horas. A linha de referência vira o ritmo (quantidade do mês ÷ dias), e os dias com meta da cota ganham uma marca na coluna.
11. **Três paletas:** a dos serviços é a do cadastro; guarnições e cotas têm paleta própria, fixa no código, dada pela ordem (a meta padrão; a prioridade da cota). Não viram cadastro.
12. **O modo Metas** fica para uma peça seguinte.

## Propostas da CONCEPÇÃO (o usuário confirma)

- **Filtro de estado, padrão:** todos os estados que a pessoa pode ver ficam ligados. Quem não vê a escala em rascunho na Grade não a vê aqui.
- **Quem vê:** quem lê a Grade, pelo nível de acesso ou pela competência Escalas.
- **Cores:** as do cadastro de cada serviço, como na Grade e na legenda. A DESIGN não redesenha as cores.

## O modelo

Não há tabela nova nem migração. Tudo é consulta sobre as alocações do mês, com as mesmas regras do Resumo do dia:

- a alocação **removida** não conta;
- a alocação **permutada** conta para quem faz o serviço;
- o militar **afastado** com serviço lançado conta nas horas;
- as horas vêm do horário do turno (`horarios.ts`).

A preferência do seletor de serviços e do filtro de estados fica no aparelho (armazenamento do navegador), e não no banco.

## Para o plano

- **A consulta do mês:** uma só, que devolve, por dia, as horas e os militares distintos por serviço, por modelo de guarnição (com "sem função") e por cota, com a quantidade e os dias com meta de cada cota. A Grade e o Resumo do dia já fazem esse cálculo por dia; o plano decide se reaproveita a função ou faz uma consulta agregada no banco, mais leve para 31 dias.
- **Fidelidade ao mockup:** o plano segue o mockup aprovado o mais fielmente possível (pedido do usuário). O gráfico é desenhado à mão, como no mockup (barras em HTML e CSS), sem biblioteca de gráficos.
- **Próximas peças**, já levantadas com o usuário, para a mesma tela, em entregas seguintes: horas por militar no mês, com a média da unidade; vagas lançadas contra as que a escala pede; cotas usadas contra as disponíveis; afastados por dia sobre o gráfico; permutas do mês; o mês anterior por trás das barras.
- **Urgência:** o usuário pediu o plano e a execução pela DESENVOLVIMENTO com urgência.
