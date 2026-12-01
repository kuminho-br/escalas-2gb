# Herança de configurações e travas por assunto

01/12/2026 · modelada (estrutura), com cinco pontos em aberto · CONCEPÇÃO · origem: usuário, via VALIDAÇÃO (itens 27 e 29 do pool da validação, 01/12/2026)

## A ideia

Toda a configuração desce pela hierarquia de unidades: da corporação (CBMPE) até a seção. Serviços e turnos, escalas e guarnições passam a ser cadastrados no CBMPE, e as unidades de baixo os recebem. Cada unidade pode adaptar o que recebe. Por padrão, todo nível de baixo pode editar. A trava é a exceção, marcada por quem é dono do assunto.

## Decisões do usuário (01/12/2026, pela VALIDAÇÃO)

1. Toda a configuração desce pela hierarquia, inclusive serviços e turnos, escalas e guarnições.
2. A unidade de baixo pode adaptar o que recebe.
3. Por padrão, todo nível de baixo pode editar. A trava é a exceção, marcada por quem é dono do assunto.
4. A trava vale por **assunto** (Serviços e turnos, Escalas, Guarnições, Feriados, Equipes, Funções, Regras do processo…), em qualquer tela onde o assunto aparece, não só em Configurações. Travado embaixo: sem botões, com o aviso "Travado por <unidade>".
5. **O que é do mês nunca desce nem trava:** Grade, Escala do mês, Efetivo, cotas, coleta do voluntariado, meta de ativação, permutas e pré-escala.
6. **Ciclo do Pronto:** em vez de travar a criação de equipe do Pronto, deixa-se criar, e o ciclo acompanha. Com 5 equipes, cada uma volta a cada 5 dias; com 3, a cada 3.

## Como está hoje

Conferido na `main`:

- **Já desce**, e a unidade vê o de cima e pode ter o seu: regras do processo (`cadastros/configuracoes.ts`, parâmetro próprio, herdado ou padrão), feriados, equipes, funções da guarnição, textos de ajuda, endereço da unidade e instruções.
- **Não desce** (filtro por `unidade_id`): serviços e turnos, escalas, guarnições e modelos, e cotas.
- **Catálogos únicos do administrador:** tipos de afastamento, situações do militar, funções do militar, postos, tipos de unidade e "Quem vê o quê".
- **Ciclo do Pronto:** a regra escrita é a RN-22 (`docs/negocio/regras/carga-expediente-choques.md`): a pré-escala segue o rodízio das equipes do ciclo (Alfa, Bravo, Charlie, Delta). O número 4 fica no código, não na regra: `pacotes/dominio/src/pre-escala.ts` (o módulo 4, nas linhas 29 e 91) e `pacotes/dominio/src/equipes.ts` (a posição de 1 a 4). Quando o ciclo virar o da unidade, a RN-22 muda.
- **Conferência:** a regra do ciclo é a RN-22, não a RN-32 (que, no glossário, é o militar externo). A correção veio da VALIDAÇÃO em 01/12/2026.

## O modelo

Só entidades, colunas e relações. Nomes provisórios.

- **Assunto** (catálogo fixo do sistema): código, nome. Ex.: serviços e turnos, escalas, guarnições, feriados, equipes, funções, regras do processo.
- **Item de configuração** (o que a unidade cadastra ou herda): unidade dona, assunto, o conteúdo do item (serviço, turno, escala, guarnição etc.), ativo. A unidade dona é quem cadastrou.
- **Herança:** um item de um nível de cima aparece em um nível de baixo como referência, não como cópia. Só a adaptação cria uma linha própria.
- **Adaptação** (a versão da unidade): unidade, item de origem, conteúdo próprio, vigência a partir de uma data. Vale daquela data em diante; nunca altera o item de cima nem as escalas já lançadas.
- **Trava:** unidade dona do assunto, assunto, ativa. Um assunto travado num nível vale para todos os níveis abaixo, até a trava sair.
- **Adaptação guardada sob trava:** quando um dono trava depois que a unidade já adaptou, a adaptação fica guardada e não vale enquanto a trava estiver ativa.
- **Ciclo do Pronto:** o número de equipes do tipo Pronto ativas na unidade define o tamanho do ciclo. A data em que a mudança passa a valer também precisa de campo.

## Pontos em aberto

Propostas da VALIDAÇÃO, com a minha análise.

a. **Adaptar um item herdado não pode mudar o do CBMPE**, que mudaria para todos, nem as escalas já lançadas. Proposta: a adaptação cria a versão da unidade, valendo dali em diante. Concordo: é o único jeito de respeitar a regra 2 sem quebrar o histórico.

b. **Se o dono travar depois que uma unidade já adaptou:** proposta: guardar o que ela fez, sem valer enquanto a trava estiver. Concordo. A trava não pode apagar a adaptação, senão a unidade perde o trabalho.

c. **Quem é o dono de um assunto e quem pode marcar a trava.** Proposta: a unidade que cadastrou o item é a dona; a trava é marcada por quem tem nível de acesso na unidade dona. Pendente do usuário, porque depende da estrutura organizacional (sessão DOMÍNIO, documento `estrutura-e-competencias`).

d. **Ciclo do Pronto:**
   - Quem cria a 5ª equipe? Proposta: a unidade, por ser só do Pronto dela.
   - Como "reduzir para 3" se as quatro vêm da corporação? Proposta: a unidade desliga a equipe para ela; a equipe da corporação continua existindo para as outras.
   - De que dia o ciclo novo conta? Proposta: da data de vigência, para não mexer no que já foi escalado.

e. **O usuário vai rever os módulos** para dizer o que migra para Configurações. Por isso a trava fica por assunto, e não por tela. Nada a resolver agora.

## Para o Laboratório

Não se aplica como ferramenta nova. Mas a adaptação e a trava se testam no espelho, com usuários de cada nível, o que dá um bom caso para a validação.
