# Design — Nexus (migração do Sistema de Escalas 2º GB)

16/11/2026 · aprovado em 16/11/2026 · sintetizado em 20/11/2026 · conferido com o sistema em 31/12/2026

Como o sistema novo é pensado hoje. A ordem das fases está no roadmap (`docs/superpowers/plans/2026-11-16-roadmap-migracao.md`); o histórico de cada decisão, em `docs/decisoes.md`. Os detalhes de tela ficam nas specs de cada tema, listadas no fim.

## 1. Decisões técnicas

| # | Decisão | Escolha |
|---|---|---|
| D1 | Linguagem e framework da API | TypeScript + Hono |
| D2 | Banco e hospedagem do teste | Supabase (só Postgres) + Vercel, região São Paulo |
| D3 | Login | Better Auth no nosso Postgres, com código no e-mail institucional |
| D4 | Interface | React + Vite, Tailwind + shadcn/ui, TanStack Query, Router e Table |
| D5 | Documentos | PDF montado pela API (pdf-lib); planilhas em .xlsx (ExcelJS) |
| D6 | Repositório | Um repositório, protótipo em `prototipo/`, pnpm workspaces |
| D7 | Dados pessoais no teste | Dados reais no teste, com CPF, nascimento e endereço desde 22/11/2026; fictícios no desenvolvimento e no GitHub |

### D1 — TypeScript + Hono

- **Escolha:** API em TypeScript com Hono. As regras ficam num módulo puro (`pacotes/dominio`), sem banco nem tela, portado do protótipo.
- **Por quê:** aproveita as regras e os testes já em JavaScript; o Hono roda igual no Vercel e num servidor Node comum, o que facilita a ida para o servidor do Estado.
- **Descartadas:** Next.js com tudo num app (prende a API ao app); Python + FastAPI (reescrita completa e duas linguagens).
- **Ressalva:** se a TI do Estado exigir outra linguagem, rever antes da fase 11.

### D2 — Supabase + Vercel, em São Paulo

- **Escolha:** Postgres no Supabase, usado só como Postgres (sem Supabase Auth, sem funções, sem o navegador falar com o banco). API e site no Vercel. Tudo em São Paulo.
- **Por quê:** custo zero, dados no Brasil, e a saída para o Estado é uma cópia do banco.
- **Cuidados:** o plano grátis pausa após 7 dias sem uso, então uma tarefa agendada consulta o banco de tempos em tempos. Uma cópia semanal (`pg_dump`) fica guardada, criptografada, fora do Supabase.
- **Descartadas:** Neon + Vercel (sem ganho que justifique a troca); servidor próprio (custo e manutenção).

### D3 — Better Auth, com código por e-mail

- **Escolha:** login próprio com Better Auth, integrado à API, com usuários, sessões e senhas no nosso Postgres. Entrada por e-mail e senha.
- **Só quem está no cadastro entra:** o login é o e-mail institucional da ficha do militar. No primeiro acesso e em "Esqueci minha senha", o militar pede um código por e-mail (enviado pelo Brevo) e cria a senha. Para quem não recebe o e-mail, o auxiliar ou o gestor gera uma senha provisória na ficha (RS-08).
- **Níveis de acesso:** dados na ficha do militar, por unidade e por período. Quem não tem nível é militar comum.
- **Por quê:** os usuários vão junto com o banco para o Estado; "Entrar com Google" ou um login institucional entram depois como opções, sem refazer usuários.
- **Descartadas:** Supabase Auth (prende os usuários ao Supabase); só "Entrar com Google" (depende de contas pessoais).

### D4 — React + Tailwind + shadcn/ui + TanStack

- **Escolha:** site em React com Vite, em TypeScript, com Tailwind e componentes shadcn/ui seguindo os tokens das telas (vinho `#8E1B1B`, Barlow e Barlow Semi Condensed, cor por serviço).
- **TanStack Query** busca e atualiza os dados e invalida o que depende de cada gravação. **Router** dá um endereço a cada visão (mês, escala, dia, militar aberto). **Table** serve aos cadastros e ao Histórico.
- **Sem grade de planilha:** as telas da escala não são editadas como planilha; a edição é pelos painéis e pela lista "Escolher militar". Por isso não há AG Grid.
- **Descartadas:** MUI (visual padrão Google, pesado); componentes feitos à mão (acessibilidade por conta própria).

### D5 — Documentos em PDF, montados pelo servidor

- **Documentos:** a escala do mês, o Efetivo do dia, a escala executada e a Minha ficha.
- **Geração:** a API desenha o PDF com a biblioteca pdf-lib, sem serviço separado; no servidor do Estado, nada a mais para instalar.
- **O que o escalante escolhe:** no cadastro da escala, o título, os militares e os dias que aparecem, o resumo por militar e quem assina.
- **Histórico:** cada PDF gerado fica guardado, com a hora, quem gerou e o aviso "Desatualizado" quando a escala muda depois (RN-121).
- **Planilhas:** a API gera e lê .xlsx com ExcelJS (os modelos de importação, a planilha de pagamento das cotas e a das alocações, esta só para backup).
- **Descartados:** o modelo .xlsx editável, com PDF pelo LibreOffice num serviço separado (a escolha de 16/11, trocada na 6.161); gerar no Google Planilhas.

### D6 — Um repositório, protótipo em pasta própria

- **Estrutura:** `prototipo/` (Apps Script, com o `.clasp.json` na raiz apontando para ela), `pacotes/dominio/` (regras), `pacotes/contratos/` (esquemas zod da API e do site), `apps/api/`, `apps/web/` e `casos/` (casos gravados do protótipo, que rodam contra os dois sistemas).
- **Ferramentas:** pnpm workspaces, Vitest e testes automáticos a cada envio ao GitHub.
- **Descartadas:** protótipo na raiz com o código novo ao lado (risco de mandar código novo ao Apps Script); dois repositórios (os casos de teste divergiriam).

### D7 — Dados pessoais

- **Teste:** o ambiente usado pelos escalantes recebe dados reais, os do 2º GB inteiro. Os dados já estão em contas pessoais do Google, então o teste não piora a situação.
- **Campos:** o que o sistema usa e os campos do Pecúlio. Desde 22/11/2026 o banco de teste tem também o CPF, a data de nascimento e o endereço, que só veem quem tem nível acima da lotação, o administrador e o próprio militar (RN-133).
- **Afastamentos:** só período e tipo, sem motivo de saúde (sem CID, sem laudo).
- **Desenvolvimento, testes, GitHub e prévias:** só dados fictícios. A matrícula `990…` existe de verdade (26/11/2026): o que é de teste tem a marca `de_teste`. Serviços, guarnições, escalas e estrutura são os reais.
- **Arquivos de origem** (Pecúlio, almanaques) ficam em `docs/fontes de dados/`, fora do Git.
- **Salvaguardas não adotadas:** apagar o banco de teste com data marcada; anuência escrita do Chefe da SB.

## 2. Atores e permissões

O resumo; a lista completa está em `docs/casos-de-uso.md`, e as regras, da RN-115 à RN-138.

| Nível de acesso | O que faz |
|---|---|
| Administrador | Edita tudo, em toda a árvore, e os catálogos do sistema; o nível só existe na raiz. |
| Coordenador | O que o gestor faz, e vê as unidades irmãs e as de baixo delas, sem editar. |
| Gestor | O que o auxiliar faz, na unidade dele e nas de baixo; publica a escala, autoriza as permutas, altera o passado e cuida das configurações. Pode delegar os seus poderes a um auxiliar, por um período. |
| Auxiliar administrativo (o escalante) | Monta as escalas e mantém os cadastros da unidade dele e das de baixo. |
| Militar comum | Quem não tem nível. Vê o que é dele, as escalas publicadas de toda a corporação e a prévia da unidade em que está lotado; marca o próprio voluntariado e pede permuta. Não vê a montagem. |

- O militar comum vê o próprio e as publicações porque é o que já circula hoje no documento impresso. O que cada um vê dos outros militares vem das camadas de visão (Configurações › Quem vê o quê, RN-133).
- **Competência:** uma unidade pode cuidar de um assunto (Pecúlio, Escalas, Instrução ou Ocorrências) de outras unidades (`docs/superpowers/specs/2026-11-30-estrutura-e-competencias-design.md`).
- Design da fase 6: `docs/superpowers/specs/2026-11-21-usuarios-e-modulos-design.md`.

## 3. Modelagem

O esquema completo está em `docs/superpowers/specs/2026-11-16-esquema-banco.md`.

- **Unidades em árvore:** configurações e feriados pertencem a uma unidade e valem para ela e as de baixo; a mais próxima vence. Os cadastros descem do mesmo jeito: a unidade usa o que vem de cima ou o especializa, e a de cima pode travar um assunto (`docs/superpowers/specs/2026-12-22-heranca-especializacao-generalizacao-design.md`).
- **Militar de outra unidade** só é escalado por vínculo de militar externo com a unidade da escala.
- **Permuta:** o militar pede, o colega aceita e o gestor autoriza, tudo no sistema; a Grade só muda depois de autorizada (RN-86 a RN-88).
- **Auditoria:** o banco grava o registro de alterações em toda tabela de negócio desde a fase 1.

## 4. Cadastros

### Conceitos

- **Serviço** é de onde vem a hora (Pronto, JES, Saldo, Diária, PJES): rege cota, pagamento e quem pode ser escalado. O serviço que cumpre um **papel** (rodízio, administrativo ou operacional: hoje o Pronto, o Expediente e o Saldo) é escolhido no cadastro, e não reconhecido pelo nome (6.300 a 6.307.3).
- **Modelo de guarnição** é o posto operacional: composição (funções com mínimo, máximo e CNH), viatura só informativa e versões por mês. A atividade saiu do cadastro dele.
- **Escala** reúne serviços (que têm os turnos) e diz quais modelos de guarnição cada faixa de horário guarnece.

### Catálogos

- **Funções:** catálogo por unidade (RN-94). Renomear uma função muda o nome em todos os modelos.
- **Tipos de afastamento** (Férias, LTS, Curso, Outro): catálogo do sistema todo, editado pelo administrador em Configurações.
- **Atividades:** saíram do modelo de guarnição e das telas; a tabela fica no banco, sem uso.
- **Nome único:** o nome de serviço, escala, guarnição, função e equipe não se repete entre a unidade, as de cima e as de baixo (6.306).

### Militares

- **Ficha:** identificação, motorista e CNH, afastamentos e, no fim e recolhida, a lotação com histórico ("1ª SB, Adm desde novembro de 2026"). A ficha completa é a do Pecúlio, e o bloco do fim é o "Histórico funcional" (`docs/superpowers/specs/2026-11-20-peculio-design.md`).
- **Lotação é a posição do militar na estrutura organizacional** (a unidade), termo da corporação. Equipe e jornada são atributos do militar; o conjunto no tempo (lotação, equipe, jornada) é o **histórico funcional** (no banco, `rastreio`; RN-136).
- **Lotação:** "Registrar transferência" aparece ao abrir o bloco.
- **Afastamentos:** a lista aparece sempre; o formulário fica atrás de "Incluir afastamento" e fecha depois de gravar. Aceita qualquer intervalo (férias em partes). Não há atalho "Mês inteiro".
- **Motorista:** botões por categoria, pequenos (ver CNH, na seção 5).
- **Edição:** cada bloco grava sozinho, e só os campos que mudaram. Dois escalantes mexendo em campos diferentes não se atrapalham; no mesmo campo, vale o último.
- **Antiguidade repetida:** o sistema não renumera nem bloqueia; os dois militares ganham a pendência "Antiguidade repetida com <nome>", na ficha, na lista e na prévia da importação. Renumerar foi descartado porque a antiguidade vem de um ranking do GB que o sistema só tem em parte.
- **Pendência de cadastro** aparece em âmbar; vermelho fica para erro e choque.

### Modelos de guarnição

- Ficam no menu da Confecção de escalas, com a ficha e as versões por mês.
- **Máximo vazio vale o mínimo**; a função pode ser marcada "sem limite" (RN-11).
- **Excluir é desativar:** "Desativar agora" (com confirmação) ou "a partir de <mês>". Desativar a partir de um mês vale também para as versões posteriores.
- A composição se lê como frase ("de 1 a 2 militares", "Exige CNH D").

### Serviços e escalas

- **Turnos:** cada serviço tem os seus, com início e fim. Não existe turno único: o serviço de um turno só usa o A.
- **A ficha do serviço** mostra a régua do dia (0h a 24h), com o turno que passa da meia-noite desenhado até onde vai no dia seguinte, e a cor escolhida numa grade como a do Google Planilhas.
- **Vínculo da escala com a guarnição é por faixa de horário**, não por letra. Cada coluna da matriz é uma faixa distinta entre os turnos dos serviços da escala; serviços com a mesma faixa dividem a coluna. A coluna mostra a letra só quando ela não é ambígua.
- **"Todos os turnos" não existe na tela;** cada faixa é marcada separada. Mudar o horário de um turno deixa órfãos os vínculos da faixa antiga, e a ficha avisa.
- **Importação (GUARNIÇÕES POR ESCALA):** a coluna TURNO aceita vazio ou TODOS (todas as faixas da escala), letras ("A", "A, B") quando não são ambíguas na escala, ou a faixa ("08:00-20:00"). Letra ambígua vira problema, com a solução de escrever a faixa.
- **Descartados:** catálogo de turnos com ligação entre serviços (refaria turnos e alocações); vínculo por turno de cada serviço (serviço novo ficaria sem guarnição).
- O serviço diz se considera o voluntariado, quem pode ser escalado nele (Pronto, Adm ou os dois) e se usa escala (RN-141, RN-174).

### Cotas e feriados

- **A cota aponta direto para o serviço** (PJES ou diária), sem campo de operação. Cota de serviço desativado é recusada.
- **O feriado é da unidade** e vem herdado de cima. "Copiar feriados fixos" leva só os que caem no mesmo dia todo ano; o de data móvel entra como móvel.

### Importação

- Feita na própria tela, com prévia (novos, alterados, iguais, problemas com a solução). Só grava ao confirmar. Os dados reais vão direto para o banco de teste, sem passar pelo GitHub.
- **Linha com problema é pulada** e o resto entra. Importar o mesmo arquivo de novo não grava nada.
- **Modelo para baixar:** a API gera o .xlsx na hora (`GET /api/unidades/:u/importacao/:cadastro/modelo`), com as abas exigidas, o cabeçalho pronto e a aba `AJUDA` com os valores reais da unidade. Cada importador declara as colunas uma vez, e a leitura e o modelo usam a mesma lista. O modelo não traz linha de exemplo.
- O sistema procura as abas pelo nome exato (`MILITARES`, `CONFIGURAÇÕES`…). A sandbox inteira continua aceita; o modelo é o caminho recomendado, porque o Google Planilhas exporta corrompida uma sandbox muito grande. As mensagens de "aba que falta" e "não foi possível ler" sugerem o modelo.
- **A planilha de importação é o contrato do sistema** (como um DTO): o modelo para baixar diz exatamente o que o sistema espera naquele momento. Quem envia se adapta ao contrato; o sistema não se molda a cada planilha que chega.
- Por isso a importação de CONFIGURAÇÕES e de GUARNIÇÕES POR ESCALA recusa vigência de mês que já passou, como a tela. Uma planilha antiga é ajustada antes de enviar: vigência vazia na linha que vale agora (vale desde a criação da seção) e as antigas apagadas.
- As regras da importação de cotas e feriados são mais rígidas que as do protótipo: linha de outra seção, de JES ou com data fora dos formatos aceitos vira problema com a solução.
- **Descartados:** arquivos .xlsx prontos no repositório; gerar o modelo no navegador.

### Telas de cadastro

- A lista fica parada enquanto o detalhe rola. As fichas perguntam antes de sair com alterações não salvas.
- Excluir modelo de guarnição, serviço ou escala é desativar (agora ou a partir de um mês). Serviço e escala ativos mostram só "Desativar", com a explicação na pergunta de confirmação.
- O Salvar de cada bloco fica apagado sem alteração e acende em vinho quando há o que salvar.

## 5. Montagem da escala

- **Barreiras:** o sistema gera a pré-escala do Pronto, já com as funções padrão (barreira de automação); o escalante lança o JES, o Saldo e as operações à mão, com a conferência do sistema (barreira de suporte). Nunca bloqueia o escalante de fechar a escala. As distribuições automáticas do motor ficaram sem uso (18/12/2026).
- **Gerar de novo não sobrescreve** o que já está escalado: só completa lacunas.
- **Remoção:** gerar de novo não devolve um militar a um dia e turno de onde o escalante o tirou. A remoção vale para o militar (militar, dia, serviço, turno), não para a vaga.
  - Fica numa tabela própria (`remocao`), que a pré-escala consulta.
  - Colocar o militar de volta à mão apaga a remoção, e a ficha oferece "Desfazer remoção".
  - Descartados: marcar a alocação como removida (todo filtro esquecido poria no documento alguém já tirado) e deduzir da auditoria (prende regra ao histórico).
- **Escala do mês:** cada guarnição é um card; a ordem é mês › dia › turno › guarnição › função.
- **Ordem de escalação e acúmulo:** `docs/superpowers/specs/2026-11-18-ordem-de-escala-e-acumulo-design.md`.
- **Voluntariado por faixa de horário:** `docs/superpowers/specs/2026-11-19-voluntariado-por-faixa-design.md`.
- **Estados da escala, publicação e remessa:** `docs/superpowers/specs/2026-11-25-fase7-visualizacao-de-escalas-design.md` e `docs/superpowers/specs/2026-12-18-remessa-e-escala-executada-design.md`.
- **Exportação para o ESE:** `docs/ideias/ese.md` (RN-172 e RN-173).
- **Meta de ativação e Efetivo do dia:** `docs/superpowers/specs/2026-11-20-meta-de-ativacao-design.md`.
- **Grade geral:** `docs/superpowers/specs/2026-11-20-grade-geral-design.md` e os ajustes em `docs/superpowers/specs/2026-11-20-grade-geral-ux-design.md`.

### CNH

A hierarquia segue o CTB e fica fixa no código (RN-12), não no cadastro:

- **A** é isolada: não habilita nenhuma outra e nenhuma outra a habilita.
- **B** habilita B; **C** habilita C e B; **D** habilita D, C e B; **E** habilita E, D, C e B.

Na ficha do militar, marca-se a carteira; as categorias que ela habilita aparecem marcadas também, com "pela E". Só a carteira é gravada.

A CNH é do militar, esteja ou não no quadro de motoristas; **para a escala, ela só vale se ele estiver no quadro** (decisão de 21/11/2026).

## 6. Nome do sistema, login e módulos

- **Nome:** Nexus, com o subtítulo "Sistema Integrado de Gestão do CBMPE" (marca de 31/12/2026, 9.3). Antes, "Sistema de Gestão - 2º GB". O escopo de todo o CBMPE é da fase 11 (`docs/ideias/nexus.md`).
- **Módulos:** Confecção de escalas, Visualização de escalas, Meu voluntariado, Pecúlio Digital, Árvore hierárquica, Instruções (com o Quiz e o Acervo), Ocorrências, Minha ficha, Configurações e Laboratório. O que cada um tem e quem o vê: `docs/casos-de-uso.md`.
- **Módulo em desenvolvimento:** o administrador marca o módulo que ainda não é de todos; só ele e quem ele libera o veem, com dados de teste.
- **Tela de entrar:** a foto do combate e a coluna vinho-escura, com a marca Nexus e o brasão do CBMPE (`docs/telas/refatoracao/marca-nexus/entrar.html`). O login aprovado toca a animação de entrada, versão 3.
- **Tela inicial, versão 5** (6.183): três colunas, com as missões, os módulos em blocos (os mais usados primeiro) e as publicações; em cima, a saudação e a busca; e os avisos e os links úteis.
- **Temas:** Padrão (a tela inicial escura, as outras claras), Claro e Escuro, escolhidos nas Preferências (6.208).
- **Área pessoal do militar:** a Minha escala, com o botão "Permuta" e o mural de ofertas, o Meu voluntariado e a Minha ficha. A linha do tempo e a comparação entre militares foram abandonadas em 31/12/2026.

## 7. Pendências abertas

- **Antiguidade institucional:** dentro do GB, vem da "Ordem" do Pecúlio (fase 5). Acima do GB (fase 11), a ideia é derivá-la dos almanaques, por nível hierárquico. Em aberto: como o almanaque entra (PDF ou digitação) e o que acontece com a antiguidade manual de hoje.
- **Serviço em outra unidade** (registrado em 22/11/2026, a elucidar e modelar; sem fase). Necessidade descrita pelo usuário:
  - **Liberar os militares da unidade** (configuração da unidade, sim ou não). Desligada, os militares dela não tiram serviço em outra unidade. Ligada, o militar se candidata para tirar serviço noutro local; se o local de destino aceita, ele preenche a sua disponibilidade de voluntariado no destino.
  - **Aceitar militares de fora** (configuração da unidade, sim ou não), que a unidade liga e desliga. Ao desligar, ela escolhe se quem já está tirando serviço nela permanece ou é retirado à força das opções de escala.
  - **Ligações com o que existe:** a regra de hoje, "militar de outra unidade só é escalado por vínculo de militar externo" (seção Montagem da escala), e a tabela `vinculo_externo`, que guarda esse vínculo desde a 6.33. A Grade já mostra "os de fora escalados aqui".
  - **Perguntas para a elucidação:**
    - a candidatura vale por mês, por serviço ou por período;
    - quem aceita no destino (o escalante ou o gestor);
    - o que conta: Diária, PJES, o ordinário;
    - o que "retirado das opções" faz com os serviços já escalados no mês;
    - se a unidade de cima pode impor a configuração às de baixo.

## 8. Outros documentos

- Telas: `docs/superpowers/specs/2026-11-16-telas.md` (referência visual em `docs/telas/telas-v12-anonimizado.html`, com dados fictícios).
- Esquema do banco: `docs/superpowers/specs/2026-11-16-esquema-banco.md`.
- Registro de decisões: `docs/decisoes.md`.
