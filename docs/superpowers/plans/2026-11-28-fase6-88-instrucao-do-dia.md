# Plano de implementação da 6.88: Instrução do dia, etapa 1

> **Para quem executa:** SUB-SKILL OBRIGATÓRIA: use superpowers:subagent-driven-development (recomendada) ou superpowers:executing-plans para executar este plano tarefa a tarefa. Os passos usam caixas (`- [ ]`) para o acompanhamento.

**Objetivo:** criar o módulo "Instruções", com a área "Instrução do dia". Ela tem quatro partes:
- a SICT cadastra o cronograma, com material em arquivo ou link;
- o militar lê o material e marca que leu;
- o adjunto de dia registra a instrução e a presença de quem estava de serviço;
- o painel mostra a leitura, os dias registrados e os pendentes.

O módulo nasce no Laboratório.

**Arquitetura:**
- **Banco:** um módulo novo no servidor (`apps/api/src/instrucoes/`) com seis tabelas: instrução, material, arquivo, leitura, aplicação e participação.
- **Arquivos:** o depósito guarda o conteúdo no Postgres (`bytea`), como o `modelo_impressao` já faz. Assim não entra serviço novo nem configuração da Vercel.
- **Lista de presença:** sai das alocações do dia no horário informado, sem os afastados, e é guardada como estava ao abrir o registro.
- **Painel:** só lê e não guarda nada.
- **Laboratório:** o menu e o cartão só aparecem no modo Laboratório (`emLaboratorio()`). O servidor trabalha no esquema da sessão, como todo o resto.

**Tecnologia:** API Hono + Postgres (PGlite nos testes, `apps/api/test`), contratos zod (`pacotes/contratos`), React 19 + TanStack, Vitest + Testing Library.

**Spec:**
- A ideia: `docs/ideias/instrucoes.md`.
- O mockup aprovado na versão 2: `docs/telas/refatoracao/instrucoes/` (`index.html`, `instrucoes.js`, `instrucoes.css`). As propostas da DESIGN da versão 2 entram como aprovadas, junto com a versão: "Desfazer" a leitura, todos começam marcados, correção até o fim do dia, aviso de períodos que se cruzam e o cartão com o contorno vinho para o adjunto.
- As decisões de 28/11/2026 sobre a Instrução do dia em `docs/decisoes.md`.
- A linha 6.88 do roadmap.
- O mockup é guia, não gabarito.

## Restrições gerais

- Branch `fase6-88-instrucao-do-dia`. Uma entrega e um PR.
- Migração `0057_instrucoes.sql` (a 0056 é do endereço da unidade, na 6.87), ou o próximo número livre. Uma transação só, idempotente e sem `public.` (vale para o real e para o espelho). Com a auditoria das tabelas, no padrão das outras.
- **Depósito de arquivos** (decisão da PLANEJAMENTO, a confirmar com o usuário):
  - no máximo 4 MB por arquivo, porque o corpo do pedido na Vercel vai até 4,5 MB;
  - tipos aceitos: PDF, DOCX, XLSX, PPTX, JPG e PNG;
  - frases da recusa: "O arquivo passa de 4 MB." e "Este tipo de arquivo não é aceito. Envie PDF, Word, Excel, PowerPoint, JPG ou PNG.".
- **Quem faz o quê:**
  - o cronograma, e "Registrar a leitura" por outro militar: gestor da unidade (`GESTAO`). O auxiliar da SICT fica para quando o DOMÍNIO definir a estrutura;
  - registrar a aplicação do dia: quem estava de serviço na unidade naquele dia (o adjunto escalado, ou quem o substituiu), ou o gestor;
  - ler e marcar a leitura: qualquer militar com conta.
- **O adjunto de dia** (resposta do usuário em 28/11: "o escalado pode vir pré-marcado, mas é pra deixar o usuário mudar, se quiser"):
  - o registro tem o campo "Adjunto de dia". Ele vem pré-marcado com quem está alocado, naquele dia, numa vaga da função escolhida como adjunto, e quem registra pode trocar por outro militar de serviço no dia;
  - a função se escolhe por unidade, na tela do cronograma, em "Função do adjunto de dia". Ela é herdada da unidade de cima e não fica fixa no código. Sem função escolhida, o campo vem vazio, e quem registra escolhe;
  - o adjunto escolhido fica guardado no registro (`adjunto_id`).
- **De qual unidade é a instrução do militar:** a da lotação dele no dia. Se essa unidade não tiver instrução no período, vale a da unidade de cima mais próxima que tenha.
- **Quem conta na leitura:** os militares lotados na unidade e nas de baixo, sem os afastados no período inteiro da instrução.
- **Quem estava de serviço:** quem tem alocação, nas escalas da unidade ou no expediente lançado, cujo turno cobre o horário informado naquele dia. Isso inclui o turno do dia anterior que passa da meia-noite. Sai quem está afastado naquele dia.
- **Textos fixos:**
  - item do menu e cartão: "Instruções";
  - botões e títulos: "Li o material", "Desfazer", "Registrar a instrução de hoje", "Enviar o registro", "Nova instrução", "Registrar a leitura";
  - estados e avisos: "sem registro", "O período cruza com outra instrução desta unidade.";
  - os outros textos seguem o mockup.
- **Nada trava:** o painel só mostra, e nada impede fechar a escala.
- Nada de dado pessoal real em teste: nomes fictícios e matrículas `100xxx-x`.
- **Telas:** ative a skill de design front-end (frontend-design) e confira no navegador em 1440, 768 e 390 px, sem rolagem lateral. No celular, linhas da presença com 44 px.
- Antes de entregar: `pnpm test && pnpm typecheck && pnpm build:vercel`.
- Execução no Sonnet (high) e revisão no Opus (medium), com o modelo explícito, sem trocar no meio.

## Foco da revisão

1. **Horário da madrugada:** às 03:00, quem está no turno das 19h às 7h que começou no dia anterior entra na lista. O teste usa uma alocação do dia 2 de 19h às 7h e o horário 03:00 do dia 3.
2. **O adjunto muda o horário depois de abrir a lista:** a lista é recalculada. Quem ele já desmarcou e continua na lista nova fica desmarcado, com o motivo. Ao enviar, a lista é guardada como estava, e uma mudança posterior na escala não a altera.
3. **Duas instruções da mesma unidade no mesmo período:** salvar é permitido, com o aviso. O militar vê as duas, e o painel conta cada uma.
4. **Arquivo apagado de um material:** o material sai e as leituras ficam. Baixar um arquivo de outra unidade é recusado (403), como os outros dados da unidade.
5. **Correção do registro "até o fim do dia":** depois das 23h59 do dia da aplicação (hora de Recife), corrigir é recusado com "O registro só pode ser corrigido até o fim do dia.". O gestor ainda corrige.

---

### Tarefa 1: o banco e o depósito de arquivos

**Arquivos:**
- Criar: `apps/api/banco/migracoes/0057_instrucoes.sql`
- Criar: `apps/api/src/instrucoes/arquivos.ts` (enviar, ler e apagar arquivo)
- Teste: `apps/api/test/migracao-0057.test.ts` e `apps/api/test/arquivos.test.ts`

**Interfaces:**
- Produz as tabelas (nomes de coluna em português, como no resto do banco):
  - `arquivo` (id, `unidade_id`, nome, tipo, tamanho, conteudo `bytea`, `enviado_por` usuario, `enviado_em`). Há um `check` de tamanho de no máximo 4 MB;
  - `instrucao` (id, `unidade_id`, titulo, objetivo, `inicio date`, `fim date` com `check (fim >= inicio)`, `quem_ministra text`, `cadastrada_por`, `cadastrada_em`);
  - `instrucao_material` (id, `instrucao_id` com `on delete cascade`, titulo, link `text null`, `arquivo_id null` com `on delete set null`, ordem). Há um `check`: link ou arquivo, um dos dois;
  - `instrucao_leitura` (`instrucao_id`, `militar_id`, `lida_em`, `registrada_por` usuario, `pelo_proprio boolean`), com `primary key (instrucao_id, militar_id)`;
  - `instrucao_aplicacao` (id, `instrucao_id`, `unidade_id`, data, horario `time`, `quem_ministrou text`, `adjunto_id` militar, nulo, `registrada_por`, `enviada_em`, observacao), com `unique (instrucao_id, unidade_id, data)`;
  - `instrucao_participacao` (`aplicacao_id` com `on delete cascade`, `militar_id`, presente `boolean`, motivo `text null`), com `primary key (aplicacao_id, militar_id)`;
  - `instrucao_config` (`unidade_id` como chave, `funcao_adjunto_id` uuid de função, nulo).
- Produz em `arquivos.ts`:
  - `guardarArquivo(tx, unidadeId, usuarioId, f: { nome: string; tipo: string; conteudo: Uint8Array }): Promise<{ id: string; nome: string; tipo: string; tamanho: number }>`;
  - `lerArquivo(c, id): Promise<{ unidadeId: string; nome: string; tipo: string; conteudo: Uint8Array } | null>`;
  - `TIPOS_ACEITOS`, com os seis tipos MIME, e `TAMANHO_MAXIMO = 4 * 1024 * 1024`.

- [ ] **Passo 1: os testes que falham**
  - `it('a 0057 roda duas vezes no mesmo banco')`
  - `it('o material tem link ou arquivo, nunca os dois nem nenhum')`
  - `it('arquivo maior que 4 MB é recusado com a frase')`
  - `it('tipo fora da lista é recusado com a frase')`
  - `it('apagar o arquivo deixa o material sem ele')`
- [ ] **Passo 2:** rodar `pnpm --filter api test migracao-0057 arquivos`. Esperado: FALHA.
- [ ] **Passo 3:** implementar.
- [ ] **Passo 4:** rodar os testes. Esperado: PASSA.
- [ ] **Passo 5:** commit `6.88: o banco das instruções e o depósito de arquivos`.

### Tarefa 2: o cronograma, o material e a leitura (servidor)

**Arquivos:**
- Criar: `apps/api/src/instrucoes/cronograma.ts` e `apps/api/src/instrucoes/rotas.ts` (registrar no app como os outros módulos)
- Criar: `pacotes/contratos/src/instrucoes.ts` (exportar em `index.ts`)
- Teste: `apps/api/test/instrucoes-cronograma.test.ts`

**Interfaces:**
- Contratos:
  - `NovaInstrucao = z.object({ titulo, objetivo, inicio: Data, fim: Data, quemMinistra: z.string().trim().min(2).max(200) })`;
  - `MaterialNovo = z.union([z.object({ titulo, link: z.string().url() }), z.object({ titulo, arquivoId: Id })])`;
  - `Instrucao = { id; unidade: { id; sigla }; titulo; objetivo; inicio; fim; quemMinistra; materiais: { id; titulo; link: string | null; arquivo: { id; nome; tipo; tamanho } | null }[]; lidaPorMim: boolean | null; avisos: string[] }`.
- Rotas:
  - `GET /unidades/:id/instrucoes?de=&ate=` (`CADASTRO`): o cronograma da unidade;
  - `POST /unidades/:id/instrucoes`, `PATCH /instrucoes/:id` e `DELETE /instrucoes/:id` (`GESTAO`). Período que cruza com outro dá o aviso "O período cruza com outra instrução desta unidade." em `avisos`, e não impede;
  - `POST /instrucoes/:id/materiais` (`GESTAO`), em JSON para link e em `multipart/form-data` para arquivo (campo `arquivo`, guardado por `guardarArquivo`). `DELETE /materiais/:id` (`GESTAO`);
  - `GET /arquivos/:id` (`exigirSessao`): baixa o arquivo, com `Content-Disposition` e o nome original. Precisa ver a unidade do arquivo, pela árvore, senão 403;
  - `GET /minhas-instrucoes`: a instrução vigente hoje e as próximas, para o militar da conta (unidade da lotação ou a de cima mais próxima com instrução no período);
  - `POST /instrucoes/:id/leitura` e `DELETE /instrucoes/:id/leitura` (o próprio, para "Li o material" e "Desfazer");
  - `POST /instrucoes/:id/leituras` (`GESTAO`), corpo `{ militarId }`, para "Registrar a leitura" por quem não criou o acesso.
  - `GET` e `PUT /unidades/:id/instrucoes/config` (`GESTAO`), corpo `{ funcaoAdjuntoId: Id | null }`. A leitura herda da unidade de cima mais próxima.

- [ ] **Passo 1: os testes que falham**
  - `it('o gestor cria, muda e apaga uma instrução; o escalante só lê')`
  - `it('período cruzado salva com o aviso')`
  - `it('material com link e com arquivo; baixar o arquivo de outra unidade é 403')`
  - `it('o militar vê a instrução da lotação e, sem ela, a da unidade de cima')`
  - `it('Li o material e Desfazer')`
  - `it('o gestor registra a leitura por outro militar, com pelo_proprio falso')`
  - `it('a função do adjunto é herdada da unidade de cima')`
- [ ] **Passo 2:** rodar os testes. Esperado: FALHA.
- [ ] **Passo 3:** implementar.
- [ ] **Passo 4:** rodar os testes. Esperado: PASSA.
- [ ] **Passo 5:** commit `6.88: o cronograma, o material e a leitura`.

### Tarefa 3: o registro do adjunto e o painel (servidor)

**Arquivos:**
- Criar: `apps/api/src/instrucoes/aplicacao.ts` e `apps/api/src/instrucoes/painel.ts`
- Modificar: `rotas.ts` e `pacotes/contratos/src/instrucoes.ts`
- Teste: `apps/api/test/instrucoes-aplicacao.test.ts`

**Interfaces:**
- `deServicoNoHorario(c, unidadeId, data, horario): Promise<{ militarId; posto; nomeGuerra; servico: string; letra: string }[]>`: segue a regra das Restrições gerais. A ordem é por antiguidade, como nas outras listas.
- `adjuntoEscalado(c, unidadeId, data): Promise<{ militarId; nome } | null>`: quem tem alocação naquele dia numa vaga da função escolhida em `instrucao_config` (o primeiro, se houver mais de um). É o valor pré-marcado do campo "Adjunto de dia".
- `podeRegistrar(c, unidadeId, data, usuario): Promise<boolean>`: o gestor, ou um militar com alocação na unidade naquele dia.
- Rotas:
  - `GET /unidades/:id/aplicacao?data=&horario=`: a instrução vigente no dia, o registro já enviado (se houver) e a lista de presença.
    - Sem registro, todos vêm marcados como presentes.
    - Com registro, vem a lista guardada. Pedir outro horário recalcula a lista e mantém os desmarcados que continuam nela.
    - Traz também `adjuntoEscalado`, o valor pré-marcado.
    - Pode quem passa em `podeRegistrar`.
  - `PUT /unidades/:id/aplicacao`, com corpo `{ instrucaoId, data, horario, quemMinistrou, adjuntoId: Id | null, observacao?, participacao: { militarId, presente, motivo? }[] }`. O `adjuntoId` precisa estar de serviço na unidade naquele dia.
    - Grava ou substitui o registro e a lista inteira numa transação.
    - Quem não é gestor só corrige até o fim do dia da aplicação (hora de Recife). Depois, a recusa é "O registro só pode ser corrigido até o fim do dia.". O gestor corrige sempre.
  - `GET /unidades/:id/instrucoes/painel?semana=AAAA-MM-DD` (`CADASTRO`): a segunda-feira da semana. A resposta tem o formato:
    ```ts
    {
      instrucoes: {
        id; titulo;
        leitura: { leram: number; total: number };
        dias: { data: string; registrado: boolean }[];
        pendentes: {
          naoLeram: { militarId; nome; semAcesso: boolean }[];
          ausentes: { militarId; nome; data; motivo: string | null }[];
        };
      }[]
    }
    ```
    - O dia sem registro aparece como `registrado: false`, que a tela mostra como "sem registro".
    - `semAcesso` é verdadeiro para quem não tem usuário ativo ou ainda está com a senha provisória (`senha_provisoria_ate` não nula).
    - Os afastados ficam fora das contas.

- [ ] **Passo 1: os testes que falham**
  - `it('a lista das 10:00 traz o turno A; a das 20:00, o B')`
  - `it('às 03:00 entra quem está no turno de 19h às 7h que começou no dia anterior')`
  - `it('o afastado no dia não entra na lista')`
  - `it('sem registro, todos vêm marcados')`
  - `it('enviar grava a lista, e a escala mudar depois não muda o registro')`
  - `it('o adjunto escalado vem pré-marcado e pode ser trocado por outro militar de serviço no dia')`
  - `it('quem estava de serviço registra; militar de folga recebe 403; o gestor registra')`
  - `it('adjuntoId de quem não está de serviço no dia é recusado')`
  - `it('o adjunto corrige no mesmo dia e é recusado no dia seguinte; o gestor corrige')`
  - `it('o painel conta leram e total sem os afastados, marca os dias sem registro e lista os pendentes, com semAcesso')`
- [ ] **Passo 2:** rodar os testes. Esperado: FALHA.
- [ ] **Passo 3:** implementar.
- [ ] **Passo 4:** rodar os testes. Esperado: PASSA.
- [ ] **Passo 5:** commit `6.88: o registro do adjunto e o painel`.

### Tarefa 4: as telas

**Arquivos:**
- Criar: `apps/web/src/api/instrucoes.ts`
- Criar: as rotas `apps/web/src/routes/_app/instrucoes.tsx` ("Esta semana"), `instrucoes.registrar.tsx`, `instrucoes.cronograma.tsx` e `instrucoes.painel.tsx`
- Criar: os componentes em `apps/web/src/componentes/instrucoes/`
- Modificar: `apps/web/src/lib/modulos.ts` (o módulo "Instruções", com `IdModulo` novo `'instrucoes'`) e a tela inicial (o cartão)
- Teste: `apps/web/src/__testes__/instrucoes.test.tsx`

**O que muda** (as seções 1 a 4 e "No menu e na tela inicial" do mockup):
- **Menu e cartão:**
  - O item "Instruções" e o cartão só aparecem em `emLaboratorio()`.
  - A marca âmbar do cartão conta os materiais não lidos da pessoa.
  - Para o adjunto, no dia do serviço dele, o cartão ganha o contorno vinho e leva direto a "Registrar a instrução de hoje".
- **"Esta semana", para todo militar com conta:**
  - O tema, o objetivo, quem ministra e o material (arquivo para baixar ou link, cada um com o tipo dito).
  - "Li o material" e, depois de marcado, "Desfazer".
  - Ao lado, as próximas instruções.
- **"Registrar a instrução de hoje":**
  - Aparece para quem estava de serviço na unidade no dia e para o gestor.
  - O campo "Adjunto de dia" vem pré-marcado com o escalado e é uma lista dos militares de serviço no dia, para trocar se quiser.
  - Em cima ficam a instrução, o horário e quem ministrou.
  - Embaixo fica a lista compacta, sem grupos, todos marcados. Desmarcar alguém abre o motivo, em texto livre.
  - Mudar o horário recarrega a lista. "Enviar o registro" grava.
  - O lugar das fotos fica reservado, com o texto "Fotos: em breve.".
- **"Cronograma", para o gestor:**
  - Uma lista por semana, à esquerda, e o formulário ao lado, que no celular ocupa a tela inteira.
  - "Nova instrução", e os materiais com "Enviar arquivo" ou "Adicionar link".
  - O aviso de período cruzado.
  - "Função do adjunto de dia", escolhida entre as funções das guarnições.
- **Painel:**
  - Os números da semana e os dias com "sem registro".
  - Os pendentes. Quem não tem acesso aparece marcado, com "Registrar a leitura".

- [ ] **Passo 1: os testes que falham**
  - `it('fora do Laboratório o módulo não aparece')`
  - `it('Li o material marca, e Desfazer desmarca')`
  - `it('o adjunto vê todos marcados; desmarcar pede o motivo; mudar o horário recarrega')`
  - `it('o campo Adjunto de dia vem com o escalado e troca por outro')`
  - `it('arquivo de 5 MB mostra a frase sem enviar')`
  - `it('o cronograma mostra o aviso de período cruzado e salva')`
  - `it('o painel mostra "sem registro" e Registrar a leitura para quem não tem acesso')`
  - `it('o cartão do adjunto, no dia dele, leva a Registrar a instrução de hoje')`
- [ ] **Passo 2:** rodar os testes. Esperado: FALHA.
- [ ] **Passo 3:** implementar.
- [ ] **Passo 4:** rodar os testes. Esperado: PASSA. Conferir as quatro telas no navegador em 1440, 768 e 390 px, no modo Laboratório, com dados fictícios.
- [ ] **Passo 5:** commit `6.88: as telas da Instrução do dia`.

### Entrega

- [ ] `pnpm test && pnpm typecheck && pnpm build:vercel` com saída 0.
- [ ] Pedir ao administrador que cadastre a ferramenta "Instrução do dia" no Laboratório (tela Laboratório › Ferramentas), para receber os retornos. Isso é cadastro, não código.
- [ ] Enviar a branch e o resumo à PLANEJAMENTO, avisando que a migração deve ser aplicada no merge. Listar também as escolhas que não estão neste plano.
