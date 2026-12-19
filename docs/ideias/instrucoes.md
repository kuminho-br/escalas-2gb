# Módulo de instruções

28/11/2026 · modelada (estrutura); saída do Laboratório modelada em 14/12/2026 · CONCEPÇÃO · origem: usuário (25/11/2026), esclarecida em 28/11/2026

## A ideia

Um módulo novo, com foco em aprendizado, em três áreas:

1. **Cronograma de instruções** (a "Instrução do dia"): o cronograma da unidade e as atividades ligadas a ele, como o registro da instrução do dia. É a área detalhada neste documento.
2. **Quiz:** a competição ao vivo, os baralhos e as deficiências. Está em `quiz.md`.
3. **Acervo:** a biblioteca, com o registro dos documentos, para uso nas instruções e para consulta geral. Fica para depois.

O usuário confirmou essa divisão em 14/12/2026.

## Instrução do dia

**Para que serve:** publicar o cronograma. Hoje cada unidade tem mais ou menos um tema por semana, ministrado durante o serviço. O sistema mostra o que há nesta semana, qual é o material de estudo, e registra quem leu e quem participou.

**Quem vê o quê:** a árvore de unidades decide. Cada unidade tem o seu cronograma.

**Onde está:** desde a 6.205, o cronograma está no sistema real, e não no Laboratório (RN-150).

### Decisões do usuário (28/11/2026)

1. **O cronograma é registrado pelo responsável** da unidade: o efetivo da SICT (Seção de Instrução e Coordenação Técnica), isto é, o gestor e o auxiliar administrativo. Tema, período e material são livres, sem lista fixa no código.
2. **Quem ministra é texto livre,** não um militar do cadastro: pode ser o adjunto de dia, o mais antigo do dia, funcionários de uma empresa, o secretário de defesa social etc. Vale no cronograma e no registro do adjunto.
3. **O material tem arquivo ou link:** ao cadastrar, o responsável envia o arquivo ou anexa um link.
4. **O militar precisa ler e registrar:** abre a instrução, lê o material e marca que leu. Todos os militares têm conta; quem ainda não criou o acesso tem a leitura registrada pela SICT, por ele.
5. **O militar participa no dia em que está de serviço.** O adjunto (graduado) de dia recebe a lista, preenche a presença e envia o registro.
6. **Quem conta como "de serviço"** é quem estava de serviço no horário em que a instrução foi ministrada. O adjunto registra o horário; o sistema vê, pelo efetivo do dia, quem já tinha assumido o serviço nesse horário.
7. **Quem faltou:** o efetivo previsto é o da escala do dia. Quem não foi fica ausente, com o motivo, conforme o caso.
8. **Adjunto que não registra:** o dia fica "sem registro" no painel. Nada mais.
9. **O envio de fotos de comprovação fica fora da primeira etapa.** A estrutura deixa o lugar pronto.
10. **O afastado** (licença, férias) previsto na escala sai sozinho das contas de leitura e de participação do painel.
11. **O painel está aprovado** e é modelado aqui. **O quiz da semana está aprovado,** mas será projetado mais à frente.

### Como está hoje

- **O adjunto de dia já existe:** é uma vaga do Apoio Operacional Aquartelado (RN-96). O sistema sabe quem é o adjunto de cada dia e quem está escalado.
- **A árvore de unidades e os níveis de acesso** já dizem quem publica e quem vê.
- **O sistema não guarda arquivos.** Com a decisão 3, o depósito de arquivos entra já na primeira etapa, para o material. Ele também servirá às fotos e ao Acervo.

### Esboço da estrutura

Só entidades, colunas e relações. Nomes provisórios.

- **Instrução** (uma linha por tema e período): unidade, título, objetivo, início e fim da vigência (uma semana é o comum; o período é livre), quem ministra (texto livre), quem cadastrou.
- **Material da instrução** (várias linhas por instrução): instrução, título, **link ou arquivo** (um dos dois). Mais tarde, pode apontar para um documento do Acervo.
- **Arquivo** (depósito, novo): referência do arquivo, nome, tipo, tamanho, quem enviou e quando. O Material o usa; as fotos e o Acervo usarão depois.
- **Leitura:** instrução, militar, quando marcou, e **quem registrou** (o próprio militar ou o responsável da SICT, por ele). Uma por militar e instrução.
- **Aplicação** (o registro do adjunto, uma por unidade, instrução e dia): instrução, dia, **horário em que foi ministrada**, **quem ministrou** (texto livre), unidade, adjunto que registrou, quando enviou, observação.
- **Participação** (uma linha por militar previsto): aplicação, militar, presente (sim ou não), motivo (se não). A lista nasce da escala do dia: quem estava de serviço no horário informado. Fica guardada como estava ao abrir o registro.
- **Foto da aplicação (etapa seguinte):** aplicação, arquivo, quem enviou.
- **Depois:** o baralho do quiz poderá apontar para a instrução.

### Painel

Mostra, por unidade e semana, e nunca guarda dado próprio (tudo sai das tabelas acima):

- **Leitura:** quantos militares da unidade leram a instrução vigente.
- **Participação:** dos dias de serviço da semana, quantos têm registro do adjunto, e quais ficaram sem.
- **Militares pendentes:** quem esteve de serviço e não aparece como presente, e quem ainda não leu.
- Painel sucinto, com pouca informação na tela. Nada trava: o painel só mostra, não bloqueia o fechamento da escala.

## Saída do Laboratório (decisões do usuário, 14/12/2026)

As decisões 13 a 16 (o dia de serviço e as fotos) estão na 6.204, com as regras RN-148 e RN-149; as 12 e 17 (a saída para o sistema real e o quiz) ficam para a 6.205.

O cronograma foi construído e testado no Laboratório (6.88 e 6.117). Agora vai para o sistema real.

12. **O cronograma e o quiz saem do Laboratório** e vão para o sistema real, com o efetivo real. O Laboratório continua existindo, sem essas duas ferramentas. O que foi gravado nos testes fica no espelho: no real, as duas começam vazias.
13. **O registro do adjunto vale até o fim do dia de serviço,** das 08h às 08h: a instrução dada às 21h pode ser registrada até as 08h da manhã seguinte por quem não é gestor. Hoje, fora da gestão, só se registra no próprio dia do calendário (pendência da 6.117).
14. **As fotos de comprovação entram agora e são obrigatórias:** o registro só é enviado com pelo menos uma foto, também quando o gestor registra depois do prazo. Não há limite de fotos por registro, por enquanto. Sem foto, o dia fica "sem registro" no painel; nada mais trava.
15. **O gestor e o efetivo da SICT excluem fotos,** para gerenciar o armazenamento.
16. **O zeramento das fotos é manual e mensal:** a SICT (e, desde a 6.270, o auxiliar administrativo e o gestor da unidade) apaga as fotos de um mês da sua unidade quando quiser (por exemplo, "Apagar as fotos de novembro"). O registro do adjunto continua valendo, com a marca "foto apagada em…", como o material que mostra "arquivo apagado".
17. **O quiz da semana não ganha campo novo:** a sessão do quiz já guarda, opcional, a instrução em que foi aberta (`quiz_sessao.instrucao_id`). Com as duas no real, o vínculo já funciona.

### O que muda na estrutura

- **Foto da aplicação** (sai da "etapa seguinte" e entra agora): aplicação, arquivo (ou "arquivo apagado"), quem enviou, quando; e, se apagada, quando e por quem. Várias por aplicação.
- **A regra de envio:** a aplicação só se envia com pelo menos uma foto. Uma aplicação já enviada cujas fotos foram apagadas continua enviada.
- **O depósito de arquivos** (`arquivo`, 0057) recebe as fotos.

### Para o plano

- **Reduzir a foto no celular, antes do envio** (por exemplo, o lado maior com 1600 px, em JPEG): cerca de 300 KB por foto. Com a estimativa do usuário, 15 fotos por dia, dá uns 450 por mês: **cerca de 135 MB por mês** reduzidas, contra 1 a 2 GB sem redução (2 a 5 MB cada). O depósito guarda os arquivos no próprio banco e aceita até 4 MB por arquivo; muita foto de celular passa disso, e seria recusada.
- **O zeramento** apaga só as fotos, nunca os registros nem o material.
- **A saída do Laboratório** troca a carta "Instruções" e as rotas do quiz, hoje só no Laboratório, para o real; as tabelas já existem nas duas estruturas.

## Perguntas em aberto

Nenhuma. A forma como a SICT entra nos níveis de acesso foi resolvida pela competência Instrução (6.93), e o limite do depósito pela 6.88 (até 4 MB por arquivo).

## Mockups

**Aprovados pelo usuário na versão 2 (28/11/2026).** A DESIGN desenhou as telas no computador e no celular: militar ("Esta semana"), adjunto de dia ("Registrar a instrução de hoje", com o horário e quem ministrou, e a lista de quem estava de serviço nesse horário), SICT ("Cronograma") e painel, além do cartão na tela inicial em três estados. Estão na área "Instrução do dia" do Manual de Identidade Visual e em `docs/telas/refatoracao/instrucoes/`, na branch `docs-manual-instrucoes-v2`. O mockup é guia, não gabarito: as propostas da DESIGN vêm marcadas na própria página.

## Para o Laboratório (histórico)

A área nasce como ferramenta em teste (ver `laboratorio.md`): o retorno do efetivo já tem lugar. Sugestão de corte da primeira etapa: cronograma, material com arquivo ou link, leitura, aplicação e participação, e o painel. Ficam de fora fotos, Acervo e Quiz.
