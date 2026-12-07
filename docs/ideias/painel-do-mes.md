# Painel do mês das escalas

07/12/2026 · modelada · CONCEPÇÃO · origem: usuário, 07/12/2026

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
7. **Onde mora:** tela própria no módulo de escalas, e não uma aba da Grade. O mês escolhido acompanha o da Grade.
8. **A escolha fica lembrada** no aparelho, por pessoa, como os filtros da Grade. Trocar de mês não zera.

## Propostas da CONCEPÇÃO (o usuário confirma)

- **Linha de referência:** a média de horas por dia do mês, atravessando o gráfico, para o olho separar os dias acima e abaixo sem ler números.
- **Detalhe do dia:** ao tocar na coluna, as horas por serviço e quantos militares distintos. É o mesmo cálculo do Resumo do dia.
- **Fim de semana e feriados** marcados no eixo dos dias, porque é neles que a leitura muda.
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

- **A consulta do mês:** uma só, que devolve, por dia e por serviço, a soma das horas e os militares distintos. A Grade e o Resumo do dia já fazem esse cálculo por dia; o plano decide se reaproveita a função ou faz uma consulta agregada no banco, mais leve para 31 dias.
- **O gráfico:** o site não tem biblioteca de gráficos hoje. O plano escolhe entre desenhar em SVG próprio (31 colunas empilhadas são simples) ou trazer uma biblioteca. Minha recomendação: SVG próprio, para não pesar o site por um gráfico.
- **Celular:** 31 colunas em 390 px precisam rolar para o lado ou agrupar; a DESIGN decide.
- **Próximas peças**, já levantadas com o usuário, para a mesma tela, em entregas seguintes: horas por militar no mês, com a média da unidade; vagas lançadas contra as que a escala pede; cotas usadas contra as disponíveis; afastados por dia sobre o gráfico; permutas do mês; o mês anterior por trás das barras.
- **Mockup:** a tela é da DESIGN. Ela só começa quando o usuário falar com ela.
