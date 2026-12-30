# Análise do projeto e diretrizes (29/12/2026)

Escrita pela PLANEJAMENTO a pedido do usuário, que sentiu que uma etapa grande está terminando: os ciclos de desenvolvimento ficaram menos frequentes e menos intensos.

## O ritmo

| Período | PRs mesclados por dia | Entregas de código por dia |
|---|---|---|
| 7 a 19/12 | 16 a 33 | 6 a 24 |
| 20 a 28/12 | 3 a 18 | 2 a 10 |

Em 43 dias (16/11 a 29/12): cerca de 900 PRs, 135 migrações e mais de 300 entregas. O ritmo caiu porque o trabalho mudou de natureza, não porque travou.

## O que as entregas recentes fazem

Quase nada é função nova. São três tipos:

1. **Pagar dívida do modelo:** a herança (o nome do serviço deixou de decidir), o papel do serviço na escala, os oficiais de outras unidades, quem é oficial numa regra só.
2. **Polimento:** textos, concordância, formato da hora, acessibilidade pelo teclado.
3. **Documentação acompanhando o código:** por exemplo, a RN-32 corrigida em 29/12.

É o sinal de um sistema que saiu da construção e entrou em uso: o piloto de dezembro rodou, e o que aparece agora são as arestas do uso real.

## O que está de pé

As fases 0 a 7 estão concluídas. Na fase 8, falta a 6.275 (.xlsx das alocações). Na fase 9, a remessa e a escala executada estão no ar. Funcionam a montagem da escala do mês, a publicação, a Minha escala, o voluntariado pelo próprio militar, as permutas, o PDF, a exportação para o ESE, o Pecúlio e os níveis de acesso.

## O que falta

- **Espera modelagem ou desenho:** a 6.275; a linha do tempo, o comparativo e a busca de quem troca (fase 9, mockup da DESIGN); a tela dos oficiais refeita (resto da 6.82, entrevista com o escalante dos oficiais); a 6.210.6 (ocorrências sem sinal, decisão de LGPD).
- **Fase 10:** operações por função, equilíbrio na compulsória, a ajuda pelas telas.
- **Fase 11:** níveis acima do GB, servidor do Estado, CPF e nascimento. É a mudança de escala do projeto (nome Nexus e escopo de todo o CBMPE).

## Riscos que pesam mais agora

1. **Validação acumulada:** cerca de 60 roteiros "para validar à mão" no roadmap; sem o retorno, não se sabe o que está aprovado de fato.
2. **"Espera você" envelhecido:** muitos itens resolvidos ou sem sentido; a lista não mostra mais o que depende do usuário.
3. **Dívida técnica conhecida:** os débitos D01 a D13 e o acoplamento A25 (DOMÍNIO), a suíte de testes que trava no computador da DESENVOLVIMENTO, os dois formatadores de data. Nada quebra o uso, mas encarece a fase 11.
4. **Infraestrutura de teste:** banco gratuito (pausa, limite de tráfego) e dados pessoais numa nuvem comercial; aceitável no piloto, não na operação do CBMPE.
5. **Militar comum:** a Grade geral ainda não foi validada com ele.

## Diretrizes sugeridas

Fechar a etapa formalmente antes de abrir a próxima:

1. **Fechar as fases 8 e 9:** a 6.275, e a linha do tempo e a busca de quem troca (depende da conversa do usuário com a DESIGN).
2. **Mutirão de validação:** a VALIDAÇÃO passa pelos roteiros pendentes; a PLANEJAMENTO limpa o "Espera você" e deixa só o que é real; o que sobrar vira entregas pequenas.
3. **Consolidação técnica antes da fase 11:** os débitos da DOMÍNIO, a suíte de testes, o tráfego do banco com a BACK-END e o painel do dia da Grade geral mais leve (vindo da fase 8, decisão do usuário de 30/12). O ritmo mais calmo é o momento certo.
4. **Só então abrir a fase 11**, com a CONCEPÇÃO e a DOMÍNIO, porque o salto para o CBMPE inteiro muda o domínio.

São sugestões da PLANEJAMENTO; viram regra só com a decisão do usuário.
