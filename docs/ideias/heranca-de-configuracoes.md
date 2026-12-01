# Herança de configurações e travas por assunto

01/12/2026 · em modelagem (estrutura) · CONCEPÇÃO · origem: usuário, via VALIDAÇÃO (itens 27 e 29 do pool da validação, 01/12/2026)

## A ideia

Toda a configuração desce pela hierarquia de unidades: da corporação (CBMPE) até a seção. Serviços e turnos, escalas e guarnições passam a ser cadastrados no CBMPE, e as unidades de baixo os recebem. Cada unidade pode adaptar o que recebe. Por padrão, todo nível de baixo pode editar. A trava é a exceção, marcada por quem é dono do assunto.

## Decisões do usuário (01/12/2026)

1. Toda a configuração desce pela hierarquia, inclusive serviços e turnos, escalas e guarnições.
2. A unidade de baixo pode adaptar o que recebe.
3. Por padrão, todo nível de baixo pode editar. A trava é a exceção, marcada por quem é dono do assunto.
4. A trava vale por **assunto** (Serviços e turnos, Escalas, Guarnições, Feriados, Equipes, Funções, Regras do processo…), em qualquer tela onde o assunto aparece, não só em Configurações. Travado embaixo: sem botões, com o aviso "Travado por <unidade>".
5. **O que é do mês nunca desce nem trava:** Grade, Escala do mês, Efetivo, cotas, coleta do voluntariado, meta de ativação, permutas e pré-escala.
6. **O tamanho do ciclo do Pronto é uma configuração do usuário,** e não mais um número fixo no código. Isso substitui a decisão de 26/11/2026 (ciclo fixo em 1×3, `equipes.md`) e a primeira versão desta (o ciclo acompanha o número de equipes).
7. **Quem é dono e quem trava:** a trava é, por natureza, do nó hierárquico. O órgão assessor (abaixo na hierarquia, mas com a competência do assunto, ver `docs/superpowers/specs/2026-11-30-estrutura-e-competencias-design.md`) também é dono da configuração da sua área e pode marcar as travas da sua competência, em paralelo com o nó.
8. **A adaptação cria a versão da unidade,** valendo dali em diante; nunca muda o item de cima nem as escalas já lançadas.
9. **Trava depois de adaptação:** a adaptação fica guardada e não vale enquanto a trava estiver.
10. **Equipes do Pronto:** a unidade cria a equipe a mais; para ficar com menos, desliga a equipe herdada só para si; a mudança conta da data de vigência, sem mexer no que já foi escalado.
11. **Mudança no item de cima:** a unidade de cima decide, a cada mudança, se força a mudança nas de baixo ou se só as avisa.
12. **O administrador fica acima da hierarquia:** é o superusuário, o "administrador de TI" materializado no sistema. Pode tudo, não é travado por ninguém e cuida dos catálogos únicos (tipos de afastamento, situações do militar, funções do militar, postos, tipos de unidade, Quem vê o quê), que não descem nem travam.
13. **O motor da pré-escala muda:** deixa de ter quatro posições fixas e passa a usar o tamanho do ciclo configurado.

## Como está hoje

Conferido na `main`:

- **Já desce**, e a unidade vê o de cima e pode ter o seu: regras do processo (`cadastros/configuracoes.ts`, parâmetro próprio, herdado ou padrão), feriados, equipes, funções da guarnição, textos de ajuda, endereço da unidade e instruções.
- **Não desce** (filtro por `unidade_id`): serviços e turnos, escalas, guarnições e modelos, e cotas.
- **Catálogos únicos do administrador:** tipos de afastamento, situações do militar, funções do militar, postos, tipos de unidade e "Quem vê o quê".
- **Ciclo do Pronto:** a regra escrita é a RN-22 (`docs/negocio/regras/carga-expediente-choques.md`): a pré-escala segue o rodízio das equipes do ciclo (Alfa, Bravo, Charlie, Delta). O número 4 fica no código, não na regra: `pacotes/dominio/src/pre-escala.ts` (o módulo 4, nas linhas 29 e 91) e `pacotes/dominio/src/equipes.ts` (a posição de 1 a 4). Com a decisão 6, a RN-22 muda.

## O modelo

Só entidades, colunas e relações. Nomes provisórios.

- **Assunto** (catálogo fixo do sistema): código, nome. Cada configuração pertence a um assunto; a trava se marca por assunto.
- **Item de configuração:** unidade dona, assunto, o conteúdo (serviço, turno, escala, guarnição etc.), ativo. A unidade dona é quem cadastrou.
- **Herança:** o item de cima aparece embaixo como referência, não como cópia. Só a adaptação cria uma linha própria.
- **Adaptação** (a versão da unidade): unidade, item de origem, conteúdo próprio, vigência a partir de uma data, guardada (sim quando uma trava ou uma mudança forçada a suspende).
- **Mudança de cima:** item, nova versão, modo (forçar ou avisar), quem mudou e quando. **Aviso de mudança:** a unidade de baixo que tem adaptação, a mudança, lido ou não.
- **Trava:** assunto, unidade que travou (o nó ou o órgão assessor com a competência), alcance (o que está abaixo do nó, ou o alcance da competência), quem marcou e quando, ativa.
- **Ciclo do Pronto:** unidade, tamanho do ciclo, vigência a partir de uma data. Assunto: Equipes. Herda e trava como os outros.
- **Administrador:** não entra na herança nem nas travas; os catálogos únicos continuam dele.

## Pontos em aberto

1. **A lista fechada de assuntos.** A decisão 4 termina em "…": falta dizer quais são todos os assuntos, um por um. Proposta abaixo, a confirmar.
2. **Adaptação por item ou por assunto:** a modelar com o usuário.
3. **Ciclo e número de equipes:** se o ciclo é 5 e a unidade tem 4 equipes do Pronto, o sistema só avisa, ou exige que os dois batam?
4. **Duas travas no mesmo assunto** (a do nó e a do assessor): quem pode tirar cada uma.
5. **Mudança forçada sobre uma adaptação:** a adaptação fica guardada (como na trava) ou é apagada?

## Para o Laboratório

Não se aplica como ferramenta nova. Mas a adaptação e a trava se testam no espelho, com usuários de cada nível, o que dá um bom caso para a validação.
