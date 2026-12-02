# 6.98: herança de configurações e travas — desenho

01/12/2026 · PLANEJAMENTO · a partir da ideia `docs/ideias/heranca-de-configuracoes.md` (CONCEPÇÃO, decisões 1 a 20 do usuário)

## Para que serve

Hoje cada seção cadastra de novo o que é igual em todo o grupamento: serviços, turnos, escalas e guarnições. Além disso, a unidade de cima não tem como impedir que a de baixo mude o que deve ser igual para todos. A 6.98 faz a configuração descer pela hierarquia e dá à unidade de cima a trava. Ela também tira do código o ciclo fixo de 4 equipes do Pronto.

## Como está hoje (conferido na main, 01/12)

- **A herança já existe para parte da configuração.** O item fica na unidade dona e as de baixo o enxergam pela árvore (`un.caminho @> alvo.caminho`). É assim nos feriados (`cadastros/feriados.ts`), nas equipes (`cadastros/equipes.ts`), nas funções da guarnição (`cadastros/guarnicoes.ts`), no endereço (`cadastros/endereco-da-unidade.ts`) e nos parâmetros (`cadastros/configuracoes.ts`, a unidade mais próxima com a chave vence). A unidade de baixo vê o item herdado, mas não o muda.
- **Serviços e turnos, escalas, guarnições e cotas não descem.** O filtro é `unidade_id = <a unidade>`. Além disso, 17 arquivos da API descobrem a unidade de uma alocação pelo dono do serviço ou da escala (`s.unidade_id`, `e.unidade_id`). É o caso da Grade, do Efetivo, da pré-escala, das permutas, do voluntariado e dos oficiais. A alocação e o estado da escala (`escala_estado`) não guardam a unidade.
- **O turno não tem vigência.** Mudar o horário altera o turno no lugar (`PATCH /turnos/:id`). A guarnição já tem versões por mês (`guarnicao_versao`).
- **Ciclo do Pronto:** `CICLO_EQUIPES` tem 4 posições fixas em `pacotes/dominio/src/pre-escala.ts`. A API busca as equipes de posição 1 a 4 (`apps/api/src/escala/pre-escala.ts`), e a unidade só cria equipe do tipo ADM.
- **Competências (6.93 e 6.93.1):** existem para Pecúlio, Escalas e Instrução, e `podeNoAssunto` soma a hierarquia e a competência.

## As partes, na ordem

A 6.98 é grande demais para uma entrega só. São sete partes, cada uma com o seu PR, e cada uma funciona sozinha.

- **01/12:** a parte das tabelas do mês foi separada da parte em que os cadastros descem. É a de maior risco, porque muda chaves de tabelas com dados reais.
- **02/12:** a escala do mês por unidade (cerca de 25 rotas, a leitura, os candidatos, a pré-escala, o estado e o passado) foi separada da descida dos cadastros, que muda as listas e as telas.

| Parte | O quê | Decisões da ideia | Banco |
|---|---|---|---|
| 6.98.1 | O ciclo do Pronto vira configuração; a unidade cria uma equipe a mais ou desliga uma herdada só para si | 6, 10, 13, 20 | 0064: `equipe_desligada` |
| 6.98.2 | Os assuntos da configuração e a trava do tema: quem trava, quem tira, a recusa na gravação e o aviso "Travado por" nas telas | 3, 4, 7, 12, 14, 15 (tema), 17, 18 | 0065: `trava` |
| 6.98.3 | A unidade nas tabelas do mês: a alocação, a remoção, o estado da escala, a prévia e o dia vermelho guardam a unidade, e as leituras usam essa coluna. Sem mudança visível | 1, 5 (alicerce) | 0066: `unidade_id` nas cinco tabelas, preenchido com a dona da escala |
| 6.98.4 | A escala do mês por unidade: as rotas da escala do mês aceitam a unidade (a dona ou uma de baixo), e a leitura, os candidatos, a pré-escala, o estado, as cotas e o passado passam a ser da unidade do mês. Sem mudança visível | 1, 5 | — |
| 6.98.5 | Serviços e turnos, guarnições e escalas passam a descer (só leitura embaixo). O item próprio ativo de mesmo nome encobre o herdado. A seção lança a escala herdada no seu mês | 1, 14 | — |
| 6.98.6 | A adaptação item por item, com vigência, e a trava do item | 2, 8, 9, 15 (item), 16 | 0067: adaptação por tipo de item |
| 6.98.7 | A mudança de cima: forçar ou só avisar; o aviso às unidades com adaptação; a adaptação guardada sob mudança forçada | 11, 19 | 0068: mudança e aviso |

Os planos da 6.98.1 a 6.98.5 estão prontos. Os da 6.98.6 e da 6.98.7 serão escritos um de cada vez, depois do merge da parte anterior, porque cada um se apoia no código da anterior. As escolhas de base de cada parte já ficam fixadas aqui.

**Dependência da 6.95** (escalas pelo alcance, que espera o usuário): a 6.98.1 e a 6.98.2 não dependem dela. A competência que a trava usa já existe desde a 6.93.1. A 6.95 não bloqueia a série: o usuário mandou implementá-la em 01/12. A 6.98.3, a 6.98.4 e a 6.98.5 não mudam quem lê nem quem grava a escala, só de onde vem a configuração e a unidade guardada na linha.

## Escolhas de base (minhas, da PLANEJAMENTO)

1. **Herança por referência, como já é nos feriados e nas equipes.** O item continua na unidade dona e as de baixo o enxergam pela árvore. Nada é copiado (decisão da ideia: "referência, não cópia"). Só a adaptação (6.98.6) cria uma linha própria.
2. **A adaptação é do item inteiro, e não campo a campo.** Leio a decisão 2 assim: a 1ª SB adapta o item "Pronto" e continua recebendo de cima os itens que não adaptou. O item adaptado deixa de acompanhar o de cima até a unidade desfazer a adaptação, e por isso a decisão 11 prevê o aviso. **Perguntado ao usuário em 01/12, sem resposta antes de ele dormir; a série segue esta leitura até ele dizer o contrário (6.98.6).**
3. **A alocação passa a guardar a unidade em que foi escalada (6.98.3).** O item próprio ativo de mesmo nome encobre o herdado (6.98.5), como nos parâmetros, em que a unidade mais próxima vence: é o caminho para a seção trocar o seu Pronto pelo do grupamento. Com o serviço e a escala descendo, várias seções usam a mesma escala e o mesmo serviço. A unidade da alocação, do estado da escala e da cota não pode mais vir do dono do serviço. A migração preenche a coluna com o dono de hoje, sem mudar nada do que já está lançado.
4. **O ciclo do Pronto é um parâmetro**, com a chave `CICLO_DO_PRONTO_EQUIPES` e vigência por mês, herdado pela árvore como as outras regras. A pré-escala é mensal, e trocar o tamanho no meio do mês quebraria o rodízio. Vai de 2 a 8, com padrão 4.
5. **A trava é marcada numa unidade e vale para as de baixo dela, nunca para ela mesma.** Quem pode marcar ou tirar a trava na unidade U:
   - o administrador;
   - o gestor de U ou de uma unidade acima;
   - o gestor de uma unidade que tem a competência do assunto com alcance sobre U.
   
   O auxiliar administrativo não trava (decisão 18). A unidade de baixo de U não tira (decisão 17), porque não tem poder sobre U. O registro guarda quem marcou de fato.
6. **O administrador nunca é travado** (decisão 12). Os catálogos únicos (tipos de afastamento, situações, funções do militar, postos, tipos de unidade e "Quem vê o quê") ficam fora dos assuntos.
7. **O assunto da configuração é outro catálogo, separado do assunto da competência.** O código já tem `Assunto` (peculio, escalas, instrucao). O novo se chama `AssuntoDaConfiguracao` e diz qual competência o rege: Escalas para quase todos, Instrução para o cronograma, nenhuma para ajuda e endereço.

## Assuntos da configuração (decisão 14)

| Código | Nome na tela | Grupo | Competência que rege | Rotas que gravam (hoje) |
|---|---|---|---|---|
| `servicos` | Serviços e turnos | A | escalas | `cadastros/servicos.ts`: POST `/unidades/:u/servicos`, PATCH `/servicos/:id`, POST `/servicos/:id/situacao`, POST `/servicos/:id/turnos`, PATCH e DELETE `/turnos/:id` |
| `guarnicoes` | Guarnições | A | escalas | `cadastros/guarnicoes.ts`: POST `/unidades/:u/guarnicoes`, PATCH `/guarnicoes/:id`, POST `/guarnicoes/:id/situacao`, PUT `/guarnicoes/:id/versoes/:mes` |
| `funcoes` | Funções da guarnição | A | escalas | `cadastros/guarnicoes.ts`: POST `/unidades/:u/funcoes`, PATCH `/funcoes/:id` |
| `equipes` | Equipes | A | escalas | `cadastros/equipes.ts`: POST `/unidades/:u/equipes`, PATCH e DELETE `/equipes/:id`; o parâmetro `CICLO_DO_PRONTO_EQUIPES` |
| `regras` | Regras do processo | A | escalas | `cadastros/configuracoes.ts`: POST `/unidades/:u/parametros` (menos o ciclo) |
| `ajuda` | Textos de ajuda | A | nenhuma | `ajuda/rotas.ts`: PUT e DELETE `/unidades/:u/ajuda/:chave` |
| `endereco` | Endereço da unidade | A | nenhuma | `cadastros/estrutura.ts`: PUT `/unidades/:id/endereco` |
| `escalas` | Escalas | C que desce | escalas | `cadastros/escalas.ts`: POST `/unidades/:u/escalas`, PATCH `/escalas/:id`, POST `/escalas/:id/situacao`, PUT `/escalas/:id/servicos`, PUT `/escalas/:id/vinculos/:mes` |
| `feriados` | Feriados | C que desce | escalas | `cadastros/feriados.ts`: POST `/unidades/:u/feriados`, PATCH e DELETE `/feriados/:id`, POST `/unidades/:u/feriados/copiar-fixos` |
| `cotas` | Cotas | C que não desce | escalas | `cadastros/cotas.ts`: POST `/unidades/:u/cotas`, PATCH `/cotas/:id`, PUT `/cotas/:id/dias`, DELETE `/cotas/:id`, POST `/unidades/:u/cotas/copiar` |
| `voluntariado` | Voluntariado | C que não desce | escalas | `cadastros/escalas.ts`: PATCH `/escalas/:id/blocos-do-voluntariado` |
| `cronograma` | Cronograma de instruções | C que não desce | instrucao | `instrucoes/rotas.ts`: POST `/unidades/:u/instrucoes`, PATCH e DELETE `/instrucoes/:id`, POST `/instrucoes/:id/materiais`, DELETE `/materiais/:id`, PUT `/unidades/:u/instrucoes/config` |

**Nunca travam** (decisão 5): Grade, Escala do mês, Efetivo, coleta do voluntariado, meta de ativação, permutas, pré-escala, leitura de instrução e aplicação.

## Riscos que a revisão de cada parte olha

- O escalante nunca é bloqueado de fechar a escala. A trava só some com botões de configuração, nunca com os de escalar.
- O ciclo que muda de tamanho de um mês para o outro: a equipe do dia 1 não se descobre pelo mês anterior, e o sistema pede a escolha (6.98.1).
- O preenchimento da unidade nas tabelas do mês, no banco real: cada linha recebe a dona da escala, sem mudar mais nada (6.98.3).
- A alocação já lançada não muda de unidade nem de horário com a herança ou a adaptação (6.98.3 a 6.98.6).
