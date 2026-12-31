# 9.1: várias guarnições do mesmo modelo no mesmo dia (em quatro partes) — Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. **Cada parte é uma entrega, com a sua branch e o seu PR**, na ordem 9.1.1 → .2 → .3 → .4. Não comece uma parte antes de a anterior estar mesclada.

**Goal:** Uma unidade põe na rua, no mesmo dia, várias guarnições do mesmo modelo (ABS - SEDE, ABS - QCG…). Cada uma tem o seu cartão, as suas vagas e a sua ativação.

**Architecture:**
- A tabela `guarnicao` de hoje passa a ser o **modelo**, e não muda de nome no banco. Um cadastro novo, `guarnicao_instancia`, é a **guarnição**: o modelo, a unidade, o nome e se está ativa.
- As tabelas do dia a dia ganham `guarnicao_instancia_id` e mantêm o modelo, com chave composta: a meta, a alocação, o acúmulo, a remoção, a permuta, a função padrão e as ocorrências.
- Ficam no modelo a escala, a ordem de escalação, o ESE, as versões e a adaptação.
- A parte 1 é só fundação: a migração cria uma guarnição por modelo e unidade, e um gatilho de transição preenche a guarnição quando o código não a manda. Para o usuário, nada muda.
- As partes 2 e 3 levam a guarnição às telas e às regras. A parte 4 leva a guarnição às saídas e às ocorrências, e troca o gatilho por `not null`.

**Tech Stack:** Postgres (migrações em `apps/api/banco/migracoes`), API Hono, contratos zod, site React, motor `pacotes/dominio` (quase não muda: a ativação já é calculada por guarnição, e quem agrupa é a API).

**Spec:** `docs/ideias/guarnicoes-do-modelo.md` (CONCEPÇÃO, aprovada pelo usuário em 30/12/2026; PR #922), com as respostas do usuário de 30/12 às propostas provisórias (abaixo). Regras: RN-108, RN-109, RN-10 em `docs/negocio/regras/servicos-e-guarnicoes.md`; P-30 em `docs/negocio/regras/normativo-a-validar.md`. A conferência da DOMÍNIO, quando chegar, entra neste plano antes da parte 1 ir à execução.

## As decisões que este plano segue

Do usuário (30/12/2026), além das decisões 1 a 8 do documento da ideia:
- **Confirmadas as três propostas provisórias:**
  - a meta do dia segue a RN-108;
  - a ordem da meta decide quem é completada primeiro (resposta da P-30);
  - cada guarnição conta sozinha na ativação (RN-109 por guarnição).
- **A função padrão escolhe a guarnição, e não o modelo.** A guarnição é obrigatória. Palavras do usuário: "atualmente acredita-se que se escolhe o modelo porque foi admitida uma relação 1:1, entre modelo:instância, e isso está mudando a partir de agora".
- **As ocorrências** (a baixa da viatura e o empenho) apontam para a guarnição.
- **A viatura fica no modelo por enquanto.** É débito técnico aceito, a pagar no módulo de frota: no domínio, a viatura é da guarnição, e o modelo só diz os tipos que cabem nele.

Da PLANEJAMENTO (decisões pequenas):
- **G1:** a tabela `guarnicao` não muda de nome no banco. No código, `guarnicaoId` continua sendo o modelo, e o campo novo se chama `instanciaId`. Nas telas, "guarnição" é a instância e "modelo de guarnição" é o padrão.
- **G2:** a guarnição pertence à unidade que a põe na rua, e não à unidade do modelo (com a herança, o modelo pode vir de cima). O nome sem escolha do usuário é o nome do modelo para a primeira e "<modelo> 2", "<modelo> 3"… para as seguintes.
- **G3:** no ESE, o lançamento e a função continuam vindo do modelo, e o ponto-base continua vindo da unidade (decisão 6). As absorções da exportação passam a ser por guarnição, para não juntar num bloco os militares de duas guarnições do mesmo modelo na mesma faixa.
- **G4:** sem mockup. As telas repetem por guarnição o que já existe por modelo, e o usuário confere na validação. A exceção é o editor da meta (parte 2), onde a DESENVOLVIMENTO usa a skill frontend-design e manda as fotos.
- **G5:** a migração da parte 1 pode ir **antes do deploy**, com a autorização do usuário. O gatilho de transição deixa o código antigo funcionar com o banco novo.

## Global Constraints

- **Quem tem cada modelo uma vez por dia não vê mudança nenhuma**, em nenhuma parte. É o caso de todas as unidades hoje.
- A migração não apaga nada. Ela só cria a tabela e as colunas e preenche a guarnição de cada modelo.
- Nenhum dado real em teste. Militares e unidades de teste levam a marca `de_teste`, com nomes fictícios.
- Teste nunca grava no banco real. A migração no banco real vai só com a autorização do usuário.
- Nas telas, a nomenclatura é a da decisão 8: "guarnição" (ABS - SEDE) e "modelo de guarnição" (ABS).
- Toda tabela nova tem o gatilho `auditoria_registro` e o seu nome em português em `heranca/relatorio.ts` (`TABELA`), porque o teste `levantamento-heranca` confere.

## Review Focus

1. **Duas guarnições do mesmo modelo na mesma faixa.** Um militar posto na ABS - SEDE fecha a função só dela. A ABS - QCG continua com a vaga aberta, e cada uma tem a sua ativação.
2. **A fusão de modelos na herança** (`heranca/fusoes.ts`). Ao juntar o modelo A no B, as guarnições de A vão para B; se houver o mesmo nome na mesma unidade, as duas se juntam. Nenhuma chave composta pode quebrar.
3. **O código antigo com o banco novo** (parte 1). Alocar, acumular, remover, permutar e lançar a meta sem mandar a guarnição continua funcionando: o gatilho põe a guarnição da unidade.
4. **Desativar uma guarnição só.** Com a ABS - SEDE desativada no dia, a ABS - QCG continua, e o desfazer devolve só a SEDE.
5. **O acúmulo e a remoção guardam a guarnição.** Quem acumula a função da ABS - QCG acumula nela. A remoção devolvida volta para a mesma guarnição, inclusive pelo JSON `remocao.acumulos`.

---

## Parte 9.1.1: a fundação (migração 0137 e a API sem mudança de tela)

Branch `fase9-1-1-guarnicoes-fundacao`.

### Tarefa 1.1: A migração 0137

**Files:**
- Create: `apps/api/banco/migracoes/0137_guarnicao_instancia.sql`
- Test: `apps/api/test/migracao-0137.test.ts`

**O que a migração faz:**
- **A tabela `guarnicao_instancia`:**
  - colunas: `id uuid pk default gen_random_uuid()`, `guarnicao_id uuid not null references guarnicao (id)`, `unidade_id uuid not null references unidade (id)`, `nome text not null check (btrim(nome) <> '')`, `ativa boolean not null default true`, `criada_em timestamptz not null default now()`;
  - restrições: `unique (unidade_id, guarnicao_id, nome)` e `unique (id, guarnicao_id)`;
  - o gatilho de auditoria.
- **As colunas `guarnicao_instancia_id`.** Em cada tabela abaixo entra uma coluna `guarnicao_instancia_id uuid`, com a chave composta `foreign key (guarnicao_instancia_id, guarnicao_id) references guarnicao_instancia (id, guarnicao_id) on update cascade`. A cascata existe por causa da fusão (Review Focus 2). Onde o modelo é nulo, a guarnição também é: `check ((guarnicao_id is null) = (guarnicao_instancia_id is null))`. As tabelas:
  - `meta_padrao_item`, `meta_dia_item`, `alocacao`, `alocacao_acumulo`, `alocacao_acumulo_retirado`, `remocao`, `funcao_padrao`, `funcao_padrao_acumulo`, `guarnicao_baixa`, `ocorrencia_empenho`;
  - `permuta_item`, onde são duas colunas, `guarnicao_instancia_original_id` e `guarnicao_instancia_depois_id`, cada uma com a sua chave composta, com `guarnicao_original_id` e com `guarnicao_depois_id`.
- **O preenchimento:**
  - para cada par (modelo, unidade) que aparece nessas tabelas, cria-se uma guarnição com o nome do modelo. A unidade de cada linha vem de: `meta_padrao_versao.unidade_id`, `meta_dia.unidade_id`, `alocacao.unidade_id` (o acúmulo, o retirado e a remoção pela alocação), `funcao_padrao*.unidade_id`, a unidade da ocorrência e a da permuta pela alocação;
  - depois, as colunas novas são preenchidas;
  - em `remocao.acumulos` (jsonb), cada elemento ganha `instanciaId`.
- **As restrições únicas.** Elas passam a usar a guarnição no lugar do modelo:
  - `meta_padrao_item (versao_id, guarnicao_instancia_id)` e `meta_dia_item (meta_dia_id, guarnicao_instancia_id)`;
  - `alocacao_acumulo (alocacao_id, guarnicao_instancia_id, funcao_id)`;
  - as chaves primárias de `alocacao_acumulo_retirado` e `funcao_padrao_acumulo`, com a guarnição no lugar do modelo;
  - `guarnicao_baixa_aberta (guarnicao_instancia_id) where voltou_em is null`;
  - `ocorrencia_empenho (ocorrencia_id, guarnicao_instancia_id)`;
  - o índice `alocacao_instancia_data (guarnicao_instancia_id, data)`.
  - As `unique (…, ordem)` ficam como estão.
- **O gatilho de transição.** A função `preencher_guarnicao_instancia()` roda `before insert or update` em cada uma dessas tabelas. Quando a linha tem o modelo e não tem a guarnição, ou quando o modelo mudou e a guarnição é de outro modelo, o gatilho:
  - põe a guarnição ativa da unidade da linha, se houver uma só;
  - cria uma com o nome do modelo, se não houver nenhuma;
  - recusa com `'Esta guarnição tem mais de uma no dia: escolha qual.'`, se houver mais de uma.
  - Um comentário diz que o gatilho sai na 9.1.4.
- **O `not null` da função padrão.** Como o usuário decidiu, `funcao_padrao.guarnicao_instancia_id` fica `not null` já nesta migração.

- [ ] **Step 1: Escrever os testes que falham** (`migracao-0137.test.ts`, no molde de `migracao-0131.test.ts`, num banco de teste):
  - cada modelo usado ganha uma guarnição com o nome dele, por unidade;
  - todas as linhas ficam com a guarnição;
  - uma alocação nova sem guarnição recebe a da unidade;
  - com duas guarnições ativas do modelo na unidade, a alocação sem guarnição é recusada com a frase;
  - a chave composta recusa uma guarnição de outro modelo;
  - mudar o `guarnicao_id` da guarnição propaga em cascata;
  - `remocao.acumulos` ganha `instanciaId`.
- [ ] **Step 2: Rodar e ver falhar.**
- [ ] **Step 3: Escrever a migração.**
- [ ] **Step 4: Rodar e ver passar**, e também `migracao-0055`, `migracao-0131`, `levantamento-heranca`, `meta`, `escala-acumulo` e `fusoes-heranca`.
- [ ] **Step 5: Commit**: `9.1.1: a guarnição como cadastro preso ao modelo (migração 0137)`.

### Tarefa 1.2: A API lê e grava a guarnição, sem mudar o que a tela vê

**Files:**
- Modify: os contratos de `pacotes/contratos/src`: `meta.ts`, `escala-do-mes.ts`, `efetivo-do-dia.ts`, `funcoes-padrao.ts`, `grade.ts`, `visualizacao.ts` e `ocorrencias.ts`.
- Modify: as gravações da API: `escala/alocacoes.ts`, `escala/rotas.ts` (a aplicação da pré-escala), `escala/funcoes-padrao.ts`, `efetivo/meta.ts`, `permutas/permutas.ts`, `ocorrencias/ciclo.ts`, `ocorrencias/painel.ts`, `grade/lancar-no-dia.ts`, `escala/trocar.ts` e `escala/lote.ts`.
- Modify: `heranca/fusoes.ts`, `heranca/relatorio.ts`.
- Create: `apps/api/src/cadastros/guarnicoes-da-unidade.ts` (as funções da guarnição).
- Test: `apps/api/test/guarnicoes-da-unidade.test.ts`, `apps/api/test/fusoes-com-instancia.test.ts`.

**Interfaces:**
- **Os contratos.** Os tipos que hoje levam `guarnicaoId` numa vaga ganham `instanciaId?: string`: `NovaAlocacao`, `NovoAcumulo`, `VagaDoMovimento`, `VagaDoTurno`, `VagaDoLote`, `DesfazerEscalada`, `NovoEmpenho` e a linha da função padrão. Os de leitura ganham `instanciaId` e `instanciaNome`: `CardDaGuarnicao`, `ItemDaMeta`, o cartão do Efetivo e a guarnição do serviço na Minha escala. Opcional na entrada, obrigatório na saída.
- **As funções da guarnição** (`guarnicoes-da-unidade.ts`):
  - `instanciaPadrao(c, guarnicaoId, unidadeId): Promise<string>`: a ativa, única, ou cria a do nome do modelo; com mais de uma, `Recusa` com a frase do gatilho;
  - `instanciasDaUnidade(c, unidadeId, guarnicaoIds?): Promise<InstanciaDaGuarnicao[]>`, com `{ id, guarnicaoId, nome, ativa }`.
- **As gravações.** Toda gravação passa a mandar a guarnição. Ela é a recebida, ou, sem ela, a de `instanciaPadrao`. O gatilho é rede de segurança, não o caminho. As consultas que agrupam por `guarnicao_id` nas vagas e nos ocupantes (`ocupantesDasFuncoes`, `pre-escala.ts`, `lote.ts`, `trocar.ts`) passam a agrupar por `guarnicao_instancia_id`. Com uma guarnição por modelo, o resultado é o mesmo.
- **A fusão** (`heranca/fusoes.ts`). Ela trata `guarnicao_instancia` antes da troca genérica de chaves. Para cada guarnição do modelo A:
  - se o modelo B já tem uma guarnição com o mesmo nome na mesma unidade, as linhas que apontam para a de A passam para a de B, e a de A sai;
  - se não tem, `update guarnicao_instancia set guarnicao_id = B`, e a cascata leva o modelo às outras tabelas.
  - As colunas `guarnicao_id` que a cascata cobre saem da troca genérica (`chavesPara`), para não serem trocadas duas vezes. O `VINCULOS` remove as linhas repetidas pelas chaves novas.

- [ ] **Step 1: Escrever os testes que falham.**
  - `guarnicoes-da-unidade` (a padrão, a criação e a recusa com duas);
  - `fusoes-com-instancia`, com três casos: a fusão de A em B sem nome igual; com o mesmo nome na unidade; e com acúmulo e função padrão nas duas.
  - Os testes antigos da escala, do efetivo, da pré-escala, das permutas, das ocorrências e da fusão continuam verdes **sem edição**. Esse é o teste de que nada mudou para o usuário.
- [ ] **Step 2: Rodar e ver falhar.**
- [ ] **Step 3: Implementar.**
- [ ] **Step 4: Rodar a suíte da API inteira** (ou por pasta: escala, efetivo, permutas, ocorrências, grade, herança, documentos, ESE) e os tetos de `trafego-*`. Rode também o site: `pnpm --filter web exec vitest run`, por arquivo se travar.
- [ ] **Step 5: Commit**: `9.1.1: a API grava e lê a guarnição (sem mudança de tela)`.

### Tarefa 1.3: Fechamento da parte 1

- [ ] Revisão do Opus (medium) do diff inteiro, com o modelo explícito. O foco é o Review Focus 2 e 3. Corrija os Críticos e Importantes.
- [ ] `pnpm test && pnpm typecheck && pnpm build:vercel` (ou por arquivo, dizendo isso no resumo).
- [ ] Envie a branch e o resumo à PLANEJAMENTO. Diga se a 0137 rodou limpa no espelho (só com a autorização do usuário; sem ela, só no banco de teste).

---

## Parte 9.1.2: a meta e o Efetivo por dia com as guarnições

Branch `fase9-1-2-meta-e-efetivo`. Sem migração.

**O que muda:**
- **Meta padrão** (Configurações da escala, `MetaDeAtivacao.tsx`):
  - cada modelo aparece com a quantidade de guarnições, com o nome de cada uma e o lugar de cada uma na ordem (uma linha por guarnição);
  - acrescentar uma guarnição do modelo: escolher uma cadastrada da unidade ou dar um nome novo, que vira cadastro (decisão 5); sem nome, vale o número (G2);
  - renomear e desativar uma guarnição: a desativada sai das listas e continua no histórico;
  - a ordem é das guarnições, e não dos modelos.
- **Meta do dia** (Efetivo por dia, `EditorDaMeta.tsx`, `AdicionarGuarnicao.tsx`): o mesmo, no dia. Continuam valendo as regras de hoje (RN-108): o escalante acrescenta, tira, desativa uma só, muda a ordem e volta ao padrão sem desescalar ninguém.
- **Os cartões e a ativação** (`efetivo/efetivo-do-dia.ts`, `efetivo-por-dia.tsx`, `LinhaDoTempoDaGuarnicao.tsx`, `lib/paineis-do-efetivo.ts`):
  - um cartão por guarnição, com o nome dela;
  - os horários vêm das escalas do modelo e valem para todas as guarnições dele;
  - os ocupantes e a ativação (`avaliarAtivacao`) são por guarnição;
  - a contagem diz "3 de 5 ABS ativadas", agrupando por modelo quando ele tem mais de uma guarnição; com uma só, fica como hoje.
- **Desativar** (`efetivo/meta.ts`, `efetivo/rotas.ts`): desativa uma guarnição, com o desfazer dela (Review Focus 4).
- **Contratos:** `NovaMetaPadrao` e `NovaMetaDoDia` passam a receber `guarnicoes: { guarnicaoId, instanciaId?: string, nome?: string }[]`. O modelo pode repetir, e a guarnição não: um nome novo cria a guarnição na gravação.
- **O PDF do Efetivo do dia** (`documentos/efetivo-do-dia.ts`) segue a ordem das guarnições da meta, com o nome de cada uma.
- **Rotas novas de cadastro** (gestor e escalante da unidade): `PATCH /guarnicoes-da-unidade/:id` (o nome e se está ativa) e `GET /unidades/:u/guarnicoes-da-unidade`.

**Testes** (escrever antes, ver falhar):
- a meta padrão com "ABS × 3" e nomes;
- a meta do dia com uma guarnição nova que vira cadastro;
- cartões e ativação por guarnição (Review Focus 1, só a ativação);
- a desativação de uma só, com o desfazer (Review Focus 4);
- com uma guarnição por modelo, tudo igual (os testes antigos de `meta`, `efetivo-do-dia` e `efetivo-por-dia` verdes, só com os ajustes de tipo).

**Fechamento:** frontend-design no editor da meta; fotos (claro, escuro, celular) com dados fictícios; varreduras do site (`guarda-de-estilo`, `tema-escuro`, `so-consulta`, `levantamento-heranca`); revisão do Opus (medium); `pnpm test && pnpm typecheck && pnpm build:vercel`; branch e resumo à PLANEJAMENTO.

---

## Parte 9.1.3: escalar nas guarnições (Escala do mês, Grade, pré-escala e função padrão)

Branch `fase9-1-3-escalar-nas-guarnicoes`. Sem migração.

**O que muda:**
- **Escala do mês** (`escala/leitura.ts`, `CardDaGuarnicao.tsx`): um cartão por guarnição em cada turno, na ordem da meta do dia; o nome da guarnição no cartão.
- **Alocar à mão** (`EscolherMilitar.tsx`, `DarFuncao.tsx`, `lib/dar-funcao.ts`, `AdicionarServico.tsx`, `TrocarServico.tsx`, `useLoteDaGrade.ts`, `grade/dia.ts`): as vagas são da guarnição.
  - Se o modelo tem mais de uma guarnição no dia, a escolha mostra a guarnição ("Motorista da ABS - QCG").
  - Com uma só, ela vem sozinha.
  - O motivo de não caber e a CNH da vaga continuam pela versão do modelo.
- **Elegibilidade** (`escala/elegibilidade.ts`): os ocupantes da vaga são os da guarnição (Review Focus 1). A CNH continua pelo modelo.
- **Acúmulo, remoção, mover e devolver** (`escala/alocacoes.ts`): o acúmulo é numa guarnição certa. A remoção devolve à mesma guarnição (Review Focus 5). O mover no turno troca de guarnição quando o destino é outra.
- **Pré-escala** (`escala/pre-escala.ts`, `escala/rotas.ts`). Para cada modelo, as vagas da ordem de escalação são preenchidas guarnição por guarnição, na ordem da meta do dia. A primeira guarnição se completa antes de a segunda começar (resposta da P-30). A ordem de escalação continua por modelo, função e nº da vaga (P-33 continua em aberto).
- **Função padrão** (`escala/funcoes-padrao.ts`, `FuncoesPadrao.tsx`): o escalante escolhe a guarnição, que é obrigatória (decisão do usuário). A pré-escala põe o militar na guarnição da sua função padrão. Se ela não está na meta do dia, vale o "inativa" de hoje.
- **Os contratos:** `instanciaId` passa a ser obrigatório na entrada das vagas. O gatilho ainda existe, mas nenhum caminho da tela depende dele.

**Testes** (escrever antes, ver falhar):
- duas guarnições do modelo na mesma faixa: alocar, acumular e a ativação de cada uma (Review Focus 1);
- a pré-escala completa a ABS - SEDE antes da ABS - QCG;
- a função padrão na ABS - QCG põe o militar nela;
- a remoção devolvida volta à guarnição certa (Review Focus 5);
- o lote da Grade e o Trocar com duas guarnições;
- com uma guarnição por modelo, nada muda (os vizinhos de hoje: `lote-da-grade`, `funcoes-padrao`, `pre-escala-funcoes-padrao`, `trocar`, `movimentos-no-turno`, `escala-alocacao`, `escala-acumulo`, `escala-do-mes-por-unidade`, `dar-funcao*`, `escala-do-mes`, `grade-lote`).

**Fechamento:** como na parte 2 (frontend-design nas escolhas de vaga; fotos; varreduras; revisão; build; resumo).

---

## Parte 9.1.4: as saídas, as permutas, as ocorrências e o fim do gatilho (migração 0138)

Branch `fase9-1-4-saidas-e-ocorrencias`.

**O que muda:**
- **O nome da guarnição em todas as saídas.** Em todo lugar que hoje imprime `g.nome`, passa a sair o nome da guarnição:
  - Minha escala (`escala/visualizacao-rotas.ts`, `Servicos.tsx`, `DetalheDoServico.tsx`, `TurnoDoDia.tsx`, `DiaCompacto.tsx`), e os colegas do serviço são os da mesma guarnição;
  - o PDF da escala do mês (`documentos/escala-do-mes.ts`, `folha.ts`);
  - o passado (`escala/passado.ts`);
  - a planilha das alocações (`grade/exportar-alocacoes.ts`, uma coluna "Guarnição" com o nome dela, ao lado de "Modelo");
  - as Instruções (`instrucoes/aplicacao.ts`);
  - o painel da Grade (`PainelDoDia.tsx`);
  - os Motoristas do dia;
  - o Efetivo da corporação (`escala/efetivo-da-corporacao.ts`).
- **Permutas** (`permutas/permutas.ts`, `antes-das-permutas.ts`, `mural.ts`, `JanelaPermuta.tsx`):
  - `permuta_item` grava a guarnição original e a de depois;
  - "como estava" volta à guarnição certa;
  - o mural e a janela dizem a guarnição;
  - a função diferente compara a vaga pela guarnição e a CNH pelo modelo.
- **Ocorrências** (`ocorrencias/painel.ts`, `ciclo.ts`, `acesso.ts`, `rotas.ts`, `consultas.ts`, `marca.ts`, `cadastros.ts`, `Empenhar.tsx`, `lib/fila-sem-sinal.ts`):
  - o quadro lista as guarnições, e não os modelos;
  - a baixa e o empenho são da guarnição;
  - "na escala agora" diz em que guarnição o militar está;
  - a fila sem sinal guarda a guarnição. Um empenho antigo da fila, sem ela, usa a única guarnição do modelo na unidade ou é recusado com a frase de escolher.
- **ESE** (`ese/exportacao.ts`): as absorções são por guarnição (G3). O lançamento, a função e o ponto-base não mudam.
- **A migração 0138:**
  - tira o gatilho de transição;
  - põe `not null` onde o modelo é obrigatório, com o `check` de nulos juntos onde ele é opcional.
  - Antes de aplicá-la, a DESENVOLVIMENTO confere, no banco de teste, que nenhuma linha está sem guarnição.

**Testes** (escrever antes, ver falhar):
- a Minha escala e os PDFs com duas guarnições;
- a permuta entre guarnições do mesmo modelo, e o desfazer;
- o empenho e a baixa por guarnição, com a fila sem sinal antiga;
- o ESE com duas guarnições na mesma faixa (dois blocos);
- `migracao-0138` (a recusa de linha sem guarnição);
- os vizinhos de hoje: `permutas`, `ese-exportacao`, `ocorrencias*`, `fila-sem-sinal`, `minha-escala*`, `escala/pdf/ese-antes-das-permutas`, `painel-do-mes-por-funcao`.

**Fechamento:** como na parte 2.

---

## Depois das quatro partes (PLANEJAMENTO)

- RN-108 e RN-109 com o texto novo do documento da ideia; P-30 respondida; P-33 tocada e em aberto; o glossário com "Modelo de guarnição" e "Guarnição" (decisão 8). Vão no PR deste plano.
- O débito da viatura no catálogo da DOMÍNIO.
- A UNIVERSIDADE atualiza o Manual (com a ordem do usuário).
