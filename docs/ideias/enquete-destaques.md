# Enquete dos destaques do 2º GB

05/12/2026 · modelada; urgente (ferramenta de última hora) · CONCEPÇÃO · origem: usuário, 05/12/2026

## A ideia

Uma votação para escolher dois militares do 2º GB: o **destaque operacional** e o **destaque administrativo**. Ela é um **módulo próprio** na tela inicial, e não uma missão. O voto é obrigatório, é feito uma vez só e não vale votar em si mesmo. Os oficiais acompanham tudo, nominalmente.

A tela de votar deve ser especial: moderna e cheia de game feel. O desenho é da DESIGN, que espera o usuário falar com ela antes de começar.

## Decisões do usuário (05/12/2026)

1. **Alcance:** só o 2º GB.
2. **Quem vota:** os militares do quadro **QBMG** lotados no 2º GB. Os oficiais (QOC e QOA) votam só se a enquete deixar (opção do cadastro, decisão de 06/12/2026): então o oficial vota como o QBMG e só acompanha depois de votar. Vota e pode ser votado só quem está hoje numa situação que pode ser escalada: reserva, desativado, agregado e adido ficam de fora, mesmo com lotação (06/12/2026).
3. **Quem pode ser votado:** os militares do QBMG lotados no 2º GB.
   - Destaque **operacional**: os da jornada **Pronto**.
   - Destaque **administrativo**: os da jornada **Adm**.
4. **Cada votante escolhe um de cada categoria** (leitura A): o soldado do Pronto também vota no destaque administrativo, e o do Adm também vota no operacional.
5. **Ninguém vota em si mesmo:** a pessoa não aparece na lista dela.
6. **Um voto só, sem mudar:** antes de gravar, a tela pede "Confirmar o voto". Depois de gravado, não muda.
7. **O que os oficiais (QOC e QOA) veem, a qualquer momento:**
   - o voto nominal: quem votou em quem;
   - a apuração parcial, com o ranking de cada categoria;
   - quem votou e quem ainda não votou;
   - se cada votante tem conta e se ela está ativada.
8. **O que o QBMG vê:** só o próprio voto, depois de votar, com "Voto registrado". Não vê a apuração.
9. **Obrigatório sem bloquear:** ninguém é impedido de usar o resto do sistema. Enquanto a pessoa não vota, o cartão do módulo na tela inicial fica **pegando fogo**, com uma animação de chamas, para chamar atenção e dizer que o voto é obrigatório.
10. **Prazo:** a enquete tem abertura e encerramento. Depois do encerramento, o cartão some para o QBMG e fica para os oficiais, com o resultado.
11. **Quem cria:** o administrador cadastra a enquete (título, as duas categorias, quem vota e o prazo). O modelo serve para outras votações, sem código novo a cada uma. Enquanto não há voto, o administrador edita tudo; depois do primeiro voto, só o título e o prazo. Ele também exclui a enquete, e a exclusão apaga tudo, inclusive os votos (06/12/2026). Não há mais "enquete de teste": o teste se faz com uma enquete de verdade, excluída depois.
12. **No sistema real,** e não no Laboratório: a votação é de verdade.
13. **Conta:** para votar, o militar precisa ter conta. Quem não tem aparece para os oficiais em "ainda não votaram", com a marca "sem conta" ou "conta não ativada", para a cobrança ser feita fora do sistema.

## O modelo

Só entidades, colunas e relações. Nomes provisórios.

- **enquete:** título, unidade (o 2º GB, e as unidades de baixo entram), abre em, fecha em, quem criou, quando. Quem vota é um filtro: o quadro (QBMG) e a lotação na unidade ou abaixo dela.
- **enquete_categoria:** enquete, nome ("Destaque operacional", "Destaque administrativo"), ordem, e o filtro de quem pode ser votado: o quadro (QBMG) e a jornada (pronto ou adm), na lotação da unidade da enquete.
- **enquete_voto:** enquete, categoria, votante (militar), votado (militar), votado em. Uma linha por votante e categoria (única). O votante nunca é o votado (regra no banco). O voto não se altera nem se apaga, a não ser pela exclusão da enquete inteira.
- **Quem votou e quem falta:** não tem tabela. É uma consulta: os votantes do filtro menos os que têm voto. A situação da conta vem de `usuario`: sem conta, conta com senha provisória ainda não trocada, ou ativa (`senha_provisoria_ate` e `ativo`, migrações 0002 e 0025).
- **Quem vê a apuração:** os militares dos quadros QOC e QOA lotados no 2º GB ou abaixo dele. Também é uma consulta, sem tabela.
- **Auditoria:** gatilho `registrar_auditoria` nas três tabelas.

## Para o plano

- **Os filtros de lotação e de jornada:** a lista de candidatos e a de votantes valem com a lotação **de hoje** ou a **da abertura**. Minha proposta: a de hoje, que é mais simples. A enquete é curta.
- **Votação simultânea:** dois votos do mesmo militar ao mesmo tempo resolvem-se pela regra de unicidade no banco.
- **A tela de votar e o cartão pegando fogo** vêm do mockup da DESIGN, que só começa quando o usuário falar com ela. Quem pede menos movimento no aparelho vê o cartão aceso, sem chamas.
- **Urgência:** é uma ferramenta de última hora. Cabe à PLANEJAMENTO pôr a entrega à frente da pipeline, com a ordem do usuário.
