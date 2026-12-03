# Publicações e missões cadastradas

03/12/2026 · modelada; pronta para a PLANEJAMENTO elaborar o plano · CONCEPÇÃO · origem: tela inicial v4 (6.102), via PLANEJAMENTO, 02/12/2026

Base: a spec `docs/superpowers/specs/2026-12-02-tela-inicial-v4-design.md` (decisões 5, 6, 7 e 20; itens 8 e 10; "Dados novos", 1 e 2; critérios de aceite 7 e 8) e o mockup `docs/telas/refatoracao/inicio-v4/` (proposta F). Modelo de referência para "quem vê": o aviso da 6.56 (`apps/api/banco/migracoes/0047_aviso.sql`).

Só estrutura: entidades, colunas e relações. Os nomes são provisórios. As telas, os textos e o game feel são os da spec e não se repetem aqui.

## Decisões do usuário

**Da spec (01 e 02/12/2026), aqui só lembradas:**

- Aviso e publicação são coisas diferentes. O aviso é um lembrete curto. A publicação é um texto maior, com documento ou link, no estilo de um blog, que abre grande e tem endereço próprio.
- Quem publica e quem cadastra missão: o gestor e os auxiliares, conforme a hierarquia e a competência de cada um.
- As missões pendentes juntam as que o sistema acha sozinho e as cadastradas. As automáticas são consultas e não têm tabela.

**Da conversa com a CONCEPÇÃO (02 e 03/12/2026):**

1. **Como a missão se cumpre:** quem cadastra escolhe entre "cada um cumpre a sua" e "uma vez basta". O padrão é "cada um cumpre a sua". No primeiro modo, cada destinatário marca a sua, e o autor vê "12 de 30 cumpriram". No segundo, o primeiro que marca cumpre por todos.
2. **Para quem vai a missão:** para uma pessoa, uma unidade, uma equipe do Pronto, um nível de acesso, ou uma lista de pessoas marcadas na hora. Não existe cadastro de grupos com nome. Se fizer falta, vem depois.
3. **A lista de destinatários fica fixa no cadastro:** o sistema guarda quem estava na unidade, na equipe ou no nível de acesso naquele momento. Quem chega depois não recebe a missão; para ele, o autor cadastra de novo. Quem sai da unidade continua na lista; o autor pode tirá-lo.
4. **Missão para uma unidade** chega também às de baixo, como no aviso. O autor pode marcar "só esta unidade".
5. **Prazo:** é opcional. Sem prazo, a tela diz "sem prazo".
6. **Prazo vencido:** a missão continua na lista, marcada "Atrasada" em âmbar. Não some sozinha.
7. **Quem marca como cumprida:** o próprio destinatário. Na missão "uma vez basta", qualquer pessoa da lista. O autor também pode marcar por alguém, e o sistema guarda quem marcou, como na leitura da instrução registrada pela SICT.
8. **Desfazer:** quem marcou pode desmarcar enquanto o prazo não vence.
9. **O que o autor pode mudar depois:** o texto, o prazo e a lista (tirar alguém). Também pode cancelar a missão, que sai das telas e fica guardada no banco.
10. **Acompanhamento:** o autor vê quem cumpriu e quem falta.
11. **Alcance de quem cadastra:** só pode mandar missão para quem está no seu alcance, isto é, nas unidades onde tem nível de acesso ou na sua competência.

## Escolhas da CONCEPÇÃO nas publicações (a confirmar no plano)

O usuário mandou seguir. Nestes pontos a spec não decide, e eu decidi seguindo o aviso e o depósito das Instruções. A PLANEJAMENTO pode confirmar com o usuário ou seguir.

- **Anexo:** nenhum ou um, por arquivo (pelo depósito, até 4 MB) ou por link. A spec fala sempre em "o anexo", no singular.
- **Capa:** opcional. É uma imagem (PNG ou JPG) no mesmo depósito.
- **Endereço curto:** sai do título no momento de publicar, sem acentos e com hífens, e é único (em caso de repetição, ganha "-2", "-3"…). Não muda se o título mudar depois, para o link copiado continuar valendo. A publicação retirada continua no endereço, mas mostra "Esta publicação foi retirada".
- **A marca "Nova":** aparece enquanto a pessoa não abriu a publicação. Para isso, o sistema guarda quem abriu e quando, o que também serve de estatística ao autor.
- **Quem pode alterar e retirar:** o autor ou quem tem nível de acesso na unidade da publicação ou numa de cima, como no aviso (`pode_alterar`). A publicação alterada mostra "atualizada em".
- **Limites:** título até 120 caracteres; resumo até 200, que são as duas linhas da lista; texto até 20 000.
- **A unidade assessora publica em nome da unidade assessorada,** como na herança de configurações (decisão 7 de `heranca-de-configuracoes.md`). A unidade da publicação é a assessorada, e o autor é quem escreveu.
- **Fora, por ora:** rascunho, agendamento, comentários e reações. A publicação vale assim que é publicada.

## O modelo

### Publicação

- **publicacao:** unidade (de quem é, e por ela se acha quem vê), autor, título, resumo, texto, capa (arquivo, opcional), endereço curto (único), publicada em, atualizada em (opcional), retirada em, retirada por (as duas juntas ou nenhuma, como no aviso).
- **Anexo**, na própria publicação, como no material da instrução (`instrucao_material`): link, arquivo ou "arquivo apagado", no máximo um dos três, ou nenhum. Se o arquivo for apagado do depósito, a publicação fica com "arquivo apagado".
- **publicacao_leitura:** publicação, militar, aberta em. Uma linha por militar e publicação.
- **Quem vê:** os lotados hoje na unidade da publicação e nas de baixo, como no aviso. Não precisa de tabela.
- **Auditoria:** com o gatilho `registrar_auditoria`, como o aviso.

### Missão cadastrada

- **missao:** unidade (em nome de quem), autor, texto, prazo (opcional), modo ("cada um" ou "uma vez basta"), como foi o destino (pessoa, unidade, equipe, nível de acesso ou lista), a referência do destino (a unidade, com "só esta unidade" ou "com as de baixo"; a equipe; o nível de acesso e a unidade dele), criada em, cancelada em, cancelada por.
- **missao_destinatario:** missão, militar, incluído em, tirado em, tirado por, cumprida em, marcada por. A lista se grava no cadastro (decisão 3). A pessoa tirada sai das telas e continua no banco.
- **No modo "uma vez basta":** o cumprimento fica na própria missão (cumprida em, cumprida por, marcada por), e não em cada destinatário.
- **Regras para o banco:**
  - No modo "cada um", a missão não tem cumprimento próprio. No modo "uma vez basta", os destinatários não têm cumprimento.
  - "Marcada por" é a conta que marcou: o próprio destinatário, um colega da lista ou o autor.
- **Auditoria:** a mesma das publicações.
- **As missões automáticas:** continuam como consultas. A tela junta as duas listas.

### O que já existe e se reaproveita

- `arquivo` (0057), o depósito: capa e anexo da publicação.
- O cálculo de quem vê o aviso (`apps/api/src/avisos/avisos.ts`): quem vê a publicação e quem pode alterá-la.
- As equipes do Pronto (6.64) e os níveis de acesso: o destino da missão.
- As competências (6.93): o alcance de quem publica e de quem cadastra missão.

## Pontos para o plano

- **Destinatário sem conta:** o destinatário é o militar. Quem ainda não tem conta conta na lista, mas só vê a missão quando ganhar uma. O "12 de 30" inclui essa pessoa.
- **O "Cumpridas nesta semana" da spec:** usa a data em que a missão foi marcada (`cumprida em`).
- **A quantidade de missões no losango vermelho:** soma as automáticas e as cadastradas abertas da pessoa, incluindo as atrasadas.
