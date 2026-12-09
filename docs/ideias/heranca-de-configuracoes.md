# Herança de configurações e travas por assunto

01/12/2026 · modelada e pontos fechados; pronta para a PLANEJAMENTO elaborar o plano · CONCEPÇÃO · origem: usuário, via VALIDAÇÃO (itens 27 e 29 do pool da validação, 01/12/2026)

## A ideia

A configuração desce pela hierarquia de unidades: do CBMPE até a seção. Cada unidade pode adaptar o que recebe. Por padrão, quem está embaixo pode editar. A trava é a exceção, e é marcada por quem é dono do assunto, item a item ou no tema inteiro.

## Decisões do usuário (01/12/2026)

1. A configuração desce pela hierarquia, inclusive serviços e turnos, escalas e guarnições, salvo o que é só de entrada periódica (ver 14).
2. A unidade de baixo pode adaptar o que recebe. A adaptação é feita **item por item**: a 1ª SB muda só o horário do Pronto e continua recebendo de cima o que não mexeu.
3. Por padrão, quem está embaixo pode editar. A trava é a exceção.
4. A trava vale por **assunto**, em qualquer tela onde o assunto aparece, não só em Configurações. Travado embaixo: sem botões de edição e com o aviso "Travado por <unidade>".
5. **O que é do mês nunca desce nem trava:** grade, escala do mês, efetivo, coleta do voluntariado, meta de ativação, permutas e pré-escala.
6. **O tamanho do ciclo do Pronto é uma configuração do usuário,** e não mais um número fixo no código. Substitui a decisão de 26/11/2026 (ciclo fixo em 1×3) e a primeira versão desta ideia.
7. **Quem é dono:** o nó hierárquico. O órgão assessor com a competência do assunto (ver `docs/superpowers/specs/2026-11-30-estrutura-e-competencias-design.md`) também é dono da configuração da sua área, e marca as travas dela em nome da unidade assessorada.
8. **A adaptação cria a versão da unidade,** valendo dali em diante; nunca muda o item de cima nem as escalas já lançadas.
9. **Trava depois de adaptação:** a adaptação fica guardada e não vale enquanto a trava estiver.
10. **Equipes do Pronto:** a unidade cria uma equipe a mais; para ter menos, desliga a equipe herdada só para si. A mudança vale a partir da data de vigência, sem mexer no que já foi escalado.
11. **Mudança no item de cima:** a unidade de cima decide, a cada mudança, se força nas de baixo ou só avisa.
12. **O administrador fica acima da hierarquia:** é o superusuário, o "administrador de TI" materializado no sistema. Pode tudo, não é travado por ninguém e cuida dos catálogos únicos. Esses catálogos não descem nem travam.
13. **O motor da pré-escala muda:** deixa de ter quatro posições fixas e usa o tamanho do ciclo configurado.
14. **Os grupos (01/12, após a conferência com o usuário):**
    - **Grupo A, configuração de verdade** (desce, gestor edita): serviços e turnos, guarnições, funções da guarnição, equipes, regras do processo, ajuda, endereço da unidade.
    - **Grupo C que desce** (desce, auxiliar administrativo edita): escalas, feriados.
    - **Grupo C que não desce** (cada unidade lança o seu, auxiliar administrativo edita): cotas, voluntariado, cronograma de instruções.
15. **Duas travas por assunto:** uma no tema inteiro e outra em cada item. Tema travado: item novo já nasce travado. Item travado com tema livre: item novo nasce livre.
16. **Com o tema travado, não há exceção solta por item.** Quem quer travar alguns e liberar outros trava item por item.
17. **Quem tira uma trava:** quem a marcou ou alguém acima. A unidade de baixo nunca tira.
18. **O auxiliar administrativo não trava** os dados do grupo C. Ele edita; travar é decisão de gestão, do gestor.
19. **Mudança forçada sobre uma adaptação:** a adaptação fica guardada, sem valer. Se a trava sair, a unidade pode reativá-la.
20. **Ciclo do Pronto diferente do número de equipes:** o sistema só avisa. O escalante nunca é bloqueado.
21. **O gestor pode dar poderes de gestor a um auxiliar administrativo,** com data de início e fim opcional, como os níveis de acesso. Vale fora da herança. O desenho final é do DOMÍNIO.
22. **Permuta ganha o campo "número SEI do documento",** opcional. Muita permuta é lançada antes de o documento existir. Vale fora da herança.

## Como o assessor age (decisão 7, com a consequência que eu tirei)

Quando a unidade assessora com a competência trava, destrava ou configura algo, ela age **em nome da unidade assessorada**. A trava pertence à unidade dona, e o registro guarda quem a marcou de fato (o assessor). Por isso a trava é uma só por tema ou item, e não duas. Minha consequência: quem tira é a unidade dona ou alguém acima, como na decisão 17.

## Como está hoje

Conferido na `main`:

- **Já desce**, com parâmetro próprio, herdado ou padrão: regras do processo (`cadastros/configuracoes.ts`), feriados, equipes, funções da guarnição, textos de ajuda, endereço da unidade e instruções.
- **Não desce** (filtro por `unidade_id`): serviços e turnos, escalas, guarnições e modelos, e cotas. Pelas decisões 1 e 14, serviços, turnos, escalas, guarnições e feriados passam a descer.
- **Catálogos únicos do administrador:** tipos de afastamento, situações do militar, funções do militar, postos, tipos de unidade e "Quem vê o quê".
- **Ciclo do Pronto:** a regra escrita é a RN-22 (`docs/negocio/regras/carga-expediente-choques.md`), com rodízio das equipes do ciclo. O número 4 fica no código: `pacotes/dominio/src/pre-escala.ts` (linhas 29 e 91) e `pacotes/dominio/src/equipes.ts`. Com a decisão 6, a RN-22 muda.

## O modelo

Só entidades, colunas e relações. Nomes provisórios.

- **Assunto** (catálogo fixo do sistema): código, nome, grupo (A, C que desce ou C que não desce). Lista atual: Serviços e turnos, Guarnições, Funções da guarnição, Equipes, Regras do processo, Ajuda, Endereço da unidade (grupo A); Escalas e Feriados (C que desce); Cotas, Voluntariado e Cronograma de instruções (C que não desce).
- **Tema de configuração:** o assunto dentro da unidade dona, e a trava do tema, quando houver.
- **Item de configuração:** unidade dona, assunto, conteúdo (serviço, turno, escala, guarnição etc.), ativo, trava própria (sim ou não). O item nasce travado se o tema estiver travado.
- **Herança:** o item de cima aparece embaixo como referência, não como cópia. Só a adaptação cria uma linha própria.
- **Adaptação** (a versão da unidade): unidade, item de origem, conteúdo próprio, vigência a partir de uma data, guardada (sim quando uma trava ou uma mudança forçada a suspende).
- **Mudança de cima:** item, nova versão, modo (forçar ou avisar), quem mudou e quando. **Aviso de mudança:** a unidade de baixo que tem adaptação, a mudança, lido ou não.
- **Trava:** assunto, tema ou item (um dos dois), unidade dona, quem marcou de fato (o assessor, se for o caso), quando, ativa.
- **Ciclo do Pronto:** unidade, tamanho do ciclo, vigência a partir de uma data. Assunto: Equipes.
- **Gestor delegado:** pessoa, unidade, quem concedeu, data de início, data de fim (opcional). Fora da herança. Desenho final do DOMÍNIO (07/12/2026): RN-138, e o nível de gestor ganha a coluna `delegado_de`.
- **Administrador:** não entra na herança nem nas travas.

## Pontos fechados

Todos os pontos que estavam em aberto foram decididos em 01/12/2026: a lista de assuntos (decisão 14), a adaptação por item (decisão 2), o ciclo versus o número de equipes (decisão 20), quem tira a trava (decisão 17) e a adaptação sob mudança forçada (decisão 19).

## Para o DOMÍNIO

- Os níveis de acesso precisam aceitar o gestor delegado (decisão 21).
- O conceito de unidade assessora em nome da unidade dona precisa constar da ontologia da estrutura organizacional.

## Para o Laboratório

Não se aplica como ferramenta nova. A adaptação e a trava se testam no espelho, com usuários de cada nível, o que dá um bom caso para a validação.
