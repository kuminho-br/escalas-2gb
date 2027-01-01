# 9.1: várias guarnições do mesmo modelo no mesmo dia (em cinco partes) — Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. **Cada parte é uma entrega, com a sua branch e o seu PR**, na ordem 9.1.1 → .2 → .3 → .4 → .5. Não comece uma parte antes de a anterior estar mesclada (e, na 9.1.1, migrada). Sonnet (high) executa; Opus (medium) revisa, com o modelo explícito em cada chamada.

**Goal:** Uma unidade põe na rua, no mesmo dia, várias guarnições do mesmo modelo (ABS - SEDE, ABS - QCG…). Cada uma tem o seu cartão, as suas vagas e a sua ativação.

**Architecture:**
- **9.1.1, a renomeação (migração 0137):** a tabela `guarnicao` de hoje é o **modelo** e passa a se chamar `modelo_guarnicao`, com as tabelas e as colunas que apontam para ela (`guarnicao_id` vira `modelo_id`), no banco, na API, nos contratos e no site. Só troca de nome: nada muda para o usuário.
- **9.1.2, a fundação (migração 0138):** com o nome livre, o cadastro novo `guarnicao` é a **guarnição**: o modelo, a unidade, o nome e se está ativa. As tabelas do dia a dia ganham `guarnicao_id` e mantêm o `modelo_id`; um gatilho confere que o modelo da linha é o da guarnição ou uma adaptação dele (G6). Um gatilho de transição preenche a guarnição quando o código não a manda. Para o usuário, nada muda.
- **9.1.3 e 9.1.4** levam a guarnição às telas e às regras (a meta e o Efetivo; escalar, a pré-escala e a função padrão). **9.1.5** leva a guarnição às saídas, às permutas e às ocorrências e troca o gatilho por `not null` (migração 0139).
- Ficam no modelo a escala, a ordem de escalação, o ESE, as versões, a adaptação e a viatura (débito D14).

**Tech Stack:** Postgres (migrações em `apps/api/banco/migracoes`), API Hono, contratos zod, site React, motor `pacotes/dominio` (quase não muda: a ativação já é calculada por guarnição, e quem agrupa é a API).

**Spec:** `docs/ideias/guarnicoes-do-modelo.md` (CONCEPÇÃO, aprovada pelo usuário em 30/12/2026; PR #922), com as respostas do usuário de 30 e 31/12 e a conferência da DOMÍNIO de 31/12 (abaixo). Regras: RN-108, RN-109, RN-10 em `docs/negocio/regras/servicos-e-guarnicoes.md`; P-30 em `docs/negocio/regras/normativo-a-validar.md`.

## As decisões que este plano segue

Do usuário (30/12/2026), além das decisões 1 a 8 do documento da ideia:
- **Confirmadas as três propostas provisórias:** a meta do dia segue a RN-108; a ordem da meta decide quem é completada primeiro (resposta da P-30); cada guarnição conta sozinha na ativação (RN-109 por guarnição).
- **A função padrão escolhe a guarnição, e não o modelo.** Palavras do usuário: "atualmente acredita-se que se escolhe o modelo porque foi admitida uma relação 1:1, entre modelo:instância, e isso está mudando a partir de agora".
- **As ocorrências** (a baixa da viatura e o empenho) apontam para a guarnição.
- **A viatura fica no modelo por enquanto.** Débito técnico aceito (D14 no catálogo da DOMÍNIO), a pagar no módulo de frota.

Do usuário (31/12/2026), depois da conferência da DOMÍNIO:
- **D1 A função padrão exige a guarnição**, sem recorrer à "primeira guarnição do modelo".
- **D2 A tabela `guarnicao` vira `modelo_guarnicao`**, numa entrega própria antes da fundação ("é melhor a longo prazo"). Substitui a G1 antiga (manter o nome).
- **D3 A troca de nome vai até o fim:** banco (tabelas e colunas), API, contratos e site.
- **D4 A virada numa janela curta:** mesclar à noite, esperar o deploy e migrar logo em seguida, com cópia de segurança da BACK-END antes. No intervalo, a API responde a todas as telas "O sistema está sendo atualizado. Tente de novo em alguns minutos; se continuar, avise o administrador." (o guarda de migração pendente, `migracoes-pendentes.ts`), e nada é gravado errado.
- **D5 Desativar uma guarnição** que tem alocação futura ou função padrão: deixa desativar, com aviso e a lista do que aponta para ela, sem desescalar ninguém (proposta da DOMÍNIO).
- **D6 No dia em que a guarnição da função padrão não está na meta**, a pré-escala deixa o militar sem guarnição e avisa (proposta da DOMÍNIO).

Da conferência da DOMÍNIO (31/12), já no plano: o preenchimento cobre todas as tabelas que apontam para o modelo (não só a meta e a alocação); a baixa aberta única passa a ser por guarnição; as duas colunas levam o `check` das duas nulas ou das duas preenchidas; a meta de uma unidade só lista guarnições dessa unidade (o modelo pode vir de cima; a guarnição, não).

Da PLANEJAMENTO (decisões pequenas):
- **G1 (nova):** depois da 9.1.1, no banco e no código, `modelo_id` / `modeloId` é o modelo e `guarnicao_id` / `guarnicaoId` é a guarnição (a partir da 9.1.2). Nas telas, "guarnição" é a ABS - SEDE e "modelo de guarnição" é o ABS (decisão 8).
- **G2:** a guarnição pertence à unidade que a põe na rua, e não à unidade do modelo. O nome sem escolha do usuário é o nome do modelo para a primeira e "<modelo> 2", "<modelo> 3"… para as seguintes.
- **G3:** no ESE, o lançamento e a função continuam vindo do modelo, e o ponto-base da unidade (decisão 6). As absorções da exportação passam a ser por guarnição.
- **G4:** sem mockup. As telas repetem por guarnição o que já existe por modelo; o usuário confere na validação. A exceção é o editor da meta (9.1.3), com a skill frontend-design e fotos.
- **G6 (a adaptação de modelo, conferência da DOMÍNIO de 31/12, saída a):** a adaptação cria outro modelo (`adapta_id`), e a meta guarda o modelo de origem enquanto a alocação usa o adaptado (`guarnicao_em_vigor`, `efetivo/meta.ts:21`). Por isso **a guarnição pertence ao modelo de origem**: no lugar da chave composta, `guarnicao_id` tem FK simples, e um gatilho aceita na linha o modelo da guarnição ou uma adaptação dele; o preenchimento agrupa pela origem. Assim a mesma ABS - SEDE serve à meta e à alocação.
- **G7 (a unidade no preenchimento):** a remoção e a permuta usam a unidade delas (`remocao.unidade_id`, `permuta.unidade_id`); o empenho e a baixa usam a unidade da alocação daquele modelo no dia (do empenho; da baixa) e, sem ela, a unidade do dono do modelo. O gatilho de transição segue as mesmas regras.
- **G8 (renomear o modelo):** as guarnições com nome automático ("<modelo>", "<modelo> 2"…) mudam de nome junto com o modelo; as que o usuário nomeou ficam.
- **G9 (o nome já tomado):** quando o gatilho ou `guarnicaoPadrao` cria a guarnição e o nome do modelo já é de uma guarnição desativada da unidade, a nova leva o próximo número ("<modelo> 2").
- **G5:** a migração da 9.1.2 (aditiva, com o gatilho de transição) pode ir **antes do deploy**, com a autorização do usuário. A da 9.1.1 não: ela vai depois do deploy, na janela (D4).

## Global Constraints

- **Quem tem cada modelo uma vez por dia não vê mudança nenhuma**, em nenhuma parte. É o caso de todas as unidades hoje.
- Nenhuma migração apaga dado.
- Nenhum dado real em teste. Militares e unidades de teste levam a marca `de_teste`, com nomes fictícios. Teste nunca grava no banco real; a migração no banco real vai só com a autorização do usuário.
- Toda tabela nova tem o gatilho `auditoria_registro` e o seu nome em português em `heranca/relatorio.ts` (`TABELA`) e em `ROTULOS` de `cadastros/estrutura.ts` (os testes `levantamento-heranca` e `estrutura-rotulos` conferem).
- Nenhum tipo de unidade fixo no código (o teste `nada-preso-ao-tipo`).

## Review Focus

1. **Duas guarnições do mesmo modelo na mesma faixa.** Um militar posto na ABS - SEDE fecha a função só dela. A ABS - QCG continua com a vaga aberta, e cada uma tem a sua ativação.
2. **A fusão de modelos na herança** (`heranca/fusoes.ts`). Ao juntar o modelo A no B, as guarnições de A vão para B; se houver o mesmo nome na mesma unidade, as duas se juntam. O gatilho do modelo da guarnição não pode recusar nenhum passo da fusão.
3. **O que o banco guarda pelo nome** (9.1.1): funções e gatilhos com o nome da tabela em texto, o registro da auditoria, o espelho do Laboratório. Nada pode continuar procurando `guarnicao` depois da renomeação.
4. **O código antigo com o banco novo** (9.1.2). Alocar, acumular, remover, permutar e lançar a meta sem mandar a guarnição continua funcionando: o gatilho põe a guarnição da unidade.
5. **O acúmulo e a remoção guardam a guarnição.** Quem acumula a função da ABS - QCG acumula nela. A remoção devolvida volta para a mesma guarnição, inclusive pelo JSON `remocao.acumulos`.

---

## Parte 9.1.1: a renomeação (migração 0137)

Branch `fase9-1-1-modelo-guarnicao`. Só troca de nome; nenhum comportamento muda.

### Tarefa 1.1: O inventário e a migração 0137

**Files:**
- Create: `apps/api/banco/migracoes/0137_modelo_guarnicao.sql`
- Create: `apps/api/test/migracao-0137.test.ts`

**A regra dos nomes:**
- **Tabelas do modelo:** `guarnicao` → `modelo_guarnicao`; `guarnicao_versao` → `modelo_guarnicao_versao`; `escala_guarnicao` → `escala_modelo_guarnicao`; `guarnicao_ese` → `modelo_guarnicao_ese`; `guarnicao_ese_funcao` → `modelo_guarnicao_ese_funcao`; `guarnicao_funcao_ese` → `modelo_guarnicao_funcao_ese`; e qualquer outra que o inventário achar e descreva o modelo.
- **`guarnicao_baixa` fica com o nome:** a baixa será da guarnição (9.1.2). Só a coluna dela muda.
- **Colunas que apontam para o modelo:** `guarnicao_id` → `modelo_id`; `guarnicao_versao_id` → `modelo_versao_id`; `guarnicao_ese_id` → `modelo_ese_id`; `guarnicao_original_id` → `modelo_original_id`; `guarnicao_depois_id` → `modelo_depois_id`. Em todas as tabelas, inclusive `guarnicao_baixa`.
- Índices, restrições e sequências com "guarnicao" no nome acompanham, para o nome continuar dizendo o que são.
- **A auditoria acha a unidade pelo nome das colunas:** `registrar_auditoria()` (versão em vigor na 0113, linhas 37 a 42) procura `guarnicao_versao_id` e `guarnicao_id` na linha e consulta `guarnicao_versao` e `guarnicao`. A 0137 recria a função com `modelo_versao_id`, `modelo_id` e as tabelas novas.
- **`remocao.acumulos` (jsonb)** guarda hoje a chave `guarnicaoId` com o id do modelo (`escala/alocacoes.ts:197`): a 0137 troca a chave para `modeloId` em todas as linhas, e o código passa a gravar `modeloId`.

- [ ] **Step 1: O inventário**, no começo do commit e no resumo: listar, no banco de teste migrado até a 0136, toda tabela, coluna, índice, restrição, função, gatilho e visão cujo nome ou corpo cite `guarnicao` (`pg_class`, `pg_attribute`, `pg_constraint`, `pg_proc.prosrc`, `pg_trigger`, `pg_views`). A DOMÍNIO já apontou: a função da 0130 (nome único na linha), com `'guarnicao'` na lista de tabelas; as funções e os gatilhos do ESE (0117 e 0131).
- [ ] **Step 2: Testes que falham** (`migracao-0137.test.ts`, no molde de `migracao-0131.test.ts`): depois da migração, não existe tabela nem coluna com o nome antigo (fora `guarnicao_baixa`); as linhas e as chaves estão todas lá (contagem antes e depois); as funções do inventário funcionam (um caso de cada: o nome único na linha recusa nome repetido num modelo; o gatilho do ESE dispara); a auditoria de uma mudança num modelo grava `modelo_guarnicao` **e a unidade certa** (e a de uma linha com `modelo_versao_id` também); `remocao.acumulos` fica com `modeloId` e sem `guarnicaoId`.
- [ ] **Step 3: A migração:** `alter table … rename`, `alter table … rename column`, `alter index … rename`, `alter table … rename constraint`; `create or replace` das funções do inventário com os nomes novos; `update auditoria set tabela = 'modelo_guarnicao' where tabela = 'guarnicao'` (e o mesmo para as outras tabelas renomeadas). O `antes` e o `depois` antigos da auditoria ficam como estão (com `guarnicao_id` dentro). A regra para quem lê: se a linha tem `modelo_id` (ou `modelo_original_id`…), `guarnicao_id` é a guarnição; se não tem, é o modelo.
- [ ] **Step 4: Rodar e ver passar.** O espelho do Laboratório recebe a migração pelo mesmo `scripts/migrar.ts`: conferir no banco de teste que o espelho fica igual ao real.
- [ ] **Step 5: Commit** `9.1.1: o modelo de guarnição com o nome dele no banco (migração 0137)`.

### Tarefa 1.2: O código com os nomes novos

**Files:** todo `apps/api/src`, `apps/api/test`, `pacotes/contratos`, `pacotes/dominio`, `apps/web/src` que citam os nomes antigos (a DOMÍNIO mediu cerca de 1.500 linhas em uns 270 arquivos).

**A regra:**
- SQL e API: os nomes do banco novos.
- Contratos, domínio e site: o identificador que é do modelo passa a `modeloId` (e `modeloNome`, `modeloVersaoId`…). Tipos com "Guarnicao" no nome que descrevem o modelo passam a "ModeloDeGuarnicao". O identificador que já era da guarnição do dia (o cartão do dia, por exemplo) fica, se houver.
- **Textos que o usuário lê não mudam** nesta parte (as telas já dizem "Modelos de guarnição" onde é o modelo).
- Rotas da API: os caminhos que o site chama podem ficar como estão; os campos do corpo e da resposta seguem a regra acima, junto no mesmo PR.

- [ ] **Step 1:** trocar os nomes com o typecheck como guia (`pnpm typecheck` em cada pacote, até zero erro), sem mudar lógica.
- [ ] **Step 2:** `git grep -n -E "\bguarnicao_id\b|guarnicao_versao|escala_guarnicao|guarnicao_ese|\bguarnicaoId\b"` em `apps` e `pacotes` só acha o que a regra deixa (planos históricos, migrações antigas, `guarnicao_baixa`, testes de migrações antigas). Listar o que sobrou no resumo.
- [ ] **Step 3:** a suíte inteira (ou por pasta, listando), sem editar asserção de comportamento: os testes só trocam nomes. Os tetos de tráfego (`trafego-*`) continuam iguais.
- [ ] **Step 4: Commit(s)** `9.1.1: os nomes novos na API`, `… nos contratos e no domínio`, `… no site`.

### Tarefa 1.3: Fechamento da 9.1.1

- [ ] Revisão do Opus (medium), com o Review Focus 3.
- [ ] `pnpm test && pnpm typecheck && pnpm build:vercel` e as varreduras (guarda-de-estilo, tema-escuro, so-consulta, levantamento-heranca, textos-adm, nada-preso-ao-tipo, estrutura-rotulos).
- [ ] Resumo à PLANEJAMENTO, com o inventário. **A virada (D4) é da PLANEJAMENTO:** cópia da BACK-END, merge à noite, o deploy, a 0137 logo depois, a conferência das telas.

---

## Parte 9.1.2: a fundação (migração 0138 e a API sem mudança de tela)

Branch `fase9-1-2-guarnicoes-fundacao`.

### Tarefa 2.1: A migração 0138

**Files:** Create `apps/api/banco/migracoes/0138_guarnicao.sql`, `apps/api/test/migracao-0138.test.ts`.

**O que a migração faz:**
- **A tabela `guarnicao`** (o cadastro novo): `id uuid pk default gen_random_uuid()`, `modelo_id uuid not null references modelo_guarnicao (id)`, `unidade_id uuid not null references unidade (id)`, `nome text not null check (btrim(nome) <> '')`, `ativa boolean not null default true`, `criada_em timestamptz not null default now()`; `unique (unidade_id, modelo_id, nome)`, com `modelo_id` sempre o modelo de origem (nunca uma adaptação, G6); o gatilho de auditoria.
- **As colunas `guarnicao_id`.** Em cada tabela abaixo entra `guarnicao_id uuid references guarnicao (id)`, com o gatilho `conferir_modelo_da_guarnicao()` (o `modelo_id` da linha é o modelo da guarnição ou uma adaptação dele, G6; senão recusa) e `check ((modelo_id is null) = (guarnicao_id is null))`. A fusão (Review Focus 2) move as linhas pela função dela, sem depender de cascata:
  - `meta_padrao_item`, `meta_dia_item`, `alocacao`, `alocacao_acumulo`, `alocacao_acumulo_retirado`, `remocao`, `funcao_padrao`, `funcao_padrao_acumulo`, `guarnicao_baixa`, `ocorrencia_empenho`;
  - `permuta_item`, com duas: `guarnicao_original_id` e `guarnicao_depois_id`, com `modelo_original_id` e `modelo_depois_id`.
- **O preenchimento:** para cada par (modelo de origem, unidade) que aparece em **qualquer** dessas tabelas (as onze, não só a meta e a alocação; o modelo adaptado conta como a origem dele, G6), cria-se uma guarnição com o nome do modelo. A unidade de cada linha (G7): `meta_padrao_versao.unidade_id`, `meta_dia.unidade_id`, `alocacao.unidade_id` (o acúmulo e o retirado pela alocação), `remocao.unidade_id`, `permuta.unidade_id`, `funcao_padrao*.unidade_id`; o empenho e a baixa pela unidade da alocação daquele modelo no dia e, sem ela, a do dono do modelo. Depois, as colunas novas são preenchidas; em `remocao.acumulos` (jsonb), cada elemento ganha `guarnicaoId`.
- **As restrições únicas** passam a usar a guarnição: `meta_padrao_item (versao_id, guarnicao_id)`, `meta_dia_item (meta_dia_id, guarnicao_id)`, `alocacao_acumulo (alocacao_id, guarnicao_id, funcao_id)`, as chaves primárias de `alocacao_acumulo_retirado` e `funcao_padrao_acumulo`, **`guarnicao_baixa_aberta (guarnicao_id) where voltou_em is null`** (senão, com a ABS - QCG em baixa, a ABS - SEDE não pode ser baixada), `ocorrencia_empenho (ocorrencia_id, guarnicao_id)` e o índice `alocacao_guarnicao_data (guarnicao_id, data)`. As `unique (…, ordem)` ficam.
- **A auditoria:** `registrar_auditoria()` passa a olhar o `guarnicao_id` novo **antes** do `modelo_id`: a unidade certa é a da guarnição, porque o modelo pode ser de cima.
- **A guarnição é da unidade:** um gatilho (ou `check` por função) recusa, na meta, a guarnição de outra unidade que não a da meta (o modelo pode vir de cima; a guarnição, não).
- **O gatilho de transição** `preencher_guarnicao()`, `before insert or update` em cada tabela: quando a linha tem o modelo e não tem a guarnição, ou o modelo mudou e a guarnição é de outro, põe a guarnição ativa da unidade da linha se houver uma só; cria uma com o nome do modelo se não houver nenhuma; recusa com `'Este modelo tem mais de uma guarnição na unidade: escolha qual.'` se houver mais de uma. Comentário: sai na 9.1.5.
- **A função padrão exige a guarnição (D1):** `funcao_padrao.guarnicao_id` e `funcao_padrao_acumulo.guarnicao_id` ficam `not null` já nesta migração, sem recurso à "primeira guarnição do modelo".

- [ ] **Step 1: Testes que falham** (`migracao-0138.test.ts`): cada modelo usado em qualquer das onze tabelas ganha uma guarnição por unidade (inclusive o que só aparece em `funcao_padrao`, `remocao`, `permuta_item`, `guarnicao_baixa` e `ocorrencia_empenho`); todas as linhas ficam com a guarnição; uma alocação nova sem guarnição recebe a da unidade; com duas guarnições ativas do modelo, a alocação sem guarnição é recusada com a frase; o gatilho recusa guarnição de outro modelo; o `check` recusa modelo sem guarnição e guarnição sem modelo; duas baixas abertas de guarnições diferentes do mesmo modelo passam, e duas da mesma não; a meta recusa guarnição de outra unidade; com um modelo adaptado, a meta (origem) e a alocação (adaptado) caem na mesma guarnição, e a ativação fecha; o gatilho recusa um modelo que não é o da guarnição nem adaptação dele; a ABS da 2ª SB empenhada numa ocorrência da 1ª SB fica guarnição da 2ª SB; a guarnição nova, com o nome do modelo tomado por uma desativada, vira "<modelo> 2"; `remocao.acumulos` ganha `guarnicaoId`.
- [ ] **Step 2: Rodar e ver falhar; escrever a migração; rodar e ver passar**, e também `migracao-0055`, `migracao-0131`, `migracao-0137`, `levantamento-heranca`, `meta`, `escala-acumulo`, `fusoes-heranca`.
- [ ] **Step 3: Commit** `9.1.2: a guarnição como cadastro preso ao modelo (migração 0138)`.

### Tarefa 2.2: A API lê e grava a guarnição, sem mudar o que a tela vê

**Files:** os contratos de `pacotes/contratos/src` (`meta.ts`, `escala-do-mes.ts`, `efetivo-do-dia.ts`, `funcoes-padrao.ts`, `grade.ts`, `visualizacao.ts`, `ocorrencias.ts`); as gravações (`escala/alocacoes.ts`, `escala/rotas.ts`, `escala/funcoes-padrao.ts`, `efetivo/meta.ts`, `permutas/permutas.ts`, `ocorrencias/ciclo.ts`, `ocorrencias/painel.ts`, `grade/lancar-no-dia.ts`, `escala/trocar.ts`, `escala/lote.ts`); `heranca/fusoes.ts`, `heranca/relatorio.ts`, `cadastros/estrutura.ts` (`ROTULOS`). Create `apps/api/src/cadastros/guarnicoes-da-unidade.ts`. Test `guarnicoes-da-unidade.test.ts`, `fusoes-com-guarnicao.test.ts`.

**Interfaces:**
- **Contratos:** os tipos de entrada que levam `modeloId` numa vaga ganham `guarnicaoId?: string` (`NovaAlocacao`, `NovoAcumulo`, `VagaDoMovimento`, `VagaDoTurno`, `VagaDoLote`, `DesfazerEscalada`, `NovoEmpenho`); a linha da função padrão leva `guarnicaoId` obrigatório (D1). Os de leitura ganham `guarnicaoId` e `guarnicaoNome` (`CardDaGuarnicao`, `ItemDaMeta`, o cartão do Efetivo, a guarnição do serviço na Minha escala).
- **`guarnicoes-da-unidade.ts`:** `guarnicaoPadrao(c, modeloId, unidadeId): Promise<string>` (a ativa, única, ou cria a do nome do modelo; com mais de uma, `Recusa` com a frase do gatilho); `guarnicoesDaUnidade(c, unidadeId, modeloIds?): Promise<GuarnicaoDaUnidade[]>` com `{ id, modeloId, nome, ativa }`.
- **As gravações** mandam sempre a guarnição: a recebida ou a de `guarnicaoPadrao`. O gatilho é rede de segurança. As consultas que agrupam por modelo nas vagas e nos ocupantes (`ocupantesDasFuncoes`, `pre-escala.ts`, `lote.ts`, `trocar.ts`) passam a agrupar por `guarnicao_id`; com uma guarnição por modelo, o resultado é o mesmo.
- **A fusão** trata `guarnicao` antes da troca genérica: para cada guarnição do modelo A, se B já tem uma com o mesmo nome na mesma unidade, as linhas da de A passam para a de B **trocando `guarnicao_id` e `modelo_id` no mesmo update** (senão o gatilho recusa o estado do meio), e a de A sai; se as duas têm baixa aberta (o índice `guarnicao_baixa_aberta`), fica aberta a mais antiga, e a outra é encerrada no momento da fusão, com o registro da auditoria; senão, `update guarnicao set modelo_id = B`, e a troca genérica (`chavesPara`) leva o `modelo_id` das outras tabelas, como hoje.
- **Renomear o modelo (G8):** as guarnições com nome automático mudam junto; teste em `guarnicoes-da-unidade`.

- [ ] **Step 1: Testes que falham:** `guarnicoes-da-unidade` (a padrão, a criação, a recusa com duas, o nome tomado por uma desativada, o renomear do modelo com nome automático e com nome dado pelo usuário); `fusoes-com-guarnicao` (A em B sem nome igual; com o mesmo nome na unidade; com acúmulo e função padrão nas duas; com baixa aberta nas duas guarnições de mesmo nome). Os testes antigos da escala, do efetivo, da pré-escala, das permutas, das ocorrências e da fusão continuam verdes **sem edição de comportamento**.
- [ ] **Step 2: Rodar e ver falhar; implementar; rodar a suíte da API** (ou por pasta) e os tetos de `trafego-*`; o site por arquivo se travar.
- [ ] **Step 3: Commit** `9.1.2: a API grava e lê a guarnição (sem mudança de tela)`.

### Tarefa 2.3: Fechamento da 9.1.2

- [ ] Revisão do Opus (medium), com o Review Focus 2 e 4. `pnpm test && pnpm typecheck && pnpm build:vercel`. Resumo à PLANEJAMENTO (a 0138 no espelho só com a autorização do usuário).

---

## Parte 9.1.3: a meta e o Efetivo por dia com as guarnições

Branch `fase9-1-3-meta-e-efetivo`. Sem migração.

**O que muda:**
- **Meta padrão** (`MetaDeAtivacao.tsx`): cada modelo aparece com as suas guarnições, uma linha por guarnição, com o nome e o lugar na ordem; acrescentar uma guarnição do modelo (escolher uma cadastrada da unidade ou dar um nome novo, que vira cadastro; sem nome, vale o número, G2); renomear e desativar; a ordem é das guarnições. Só aparecem guarnições da unidade da meta.
- **Meta do dia** (`EditorDaMeta.tsx`, `AdicionarGuarnicao.tsx`): o mesmo, no dia, com as regras de hoje (RN-108).
- **Os cartões e a ativação** (`efetivo/efetivo-do-dia.ts`, `efetivo-por-dia.tsx`, `LinhaDoTempoDaGuarnicao.tsx`, `lib/paineis-do-efetivo.ts`): um cartão por guarnição, com o nome dela; os horários vêm das escalas do modelo; os ocupantes e a ativação são por guarnição; a contagem diz "3 de 5 ABS ativadas" quando o modelo tem mais de uma guarnição (com uma só, como hoje).
- **Desativar** (`efetivo/meta.ts`, `efetivo/rotas.ts`, e o cadastro): desativa uma guarnição só, com o desfazer dela. **Com alocação futura ou função padrão apontando para ela (D5)**, a desativação passa, com um aviso e a lista (os dias e os militares escalados, as funções padrão), sem desescalar ninguém.
- **Contratos:** `NovaMetaPadrao` e `NovaMetaDoDia` recebem `guarnicoes: { modeloId, guarnicaoId?: string, nome?: string }[]`; o modelo pode repetir, a guarnição não; um nome novo cria a guarnição na gravação.
- **O PDF do Efetivo do dia** segue a ordem das guarnições da meta, com o nome de cada uma.
- **Rotas de cadastro** (gestor e escalante da unidade): `PATCH /guarnicoes-da-unidade/:id` (nome, ativa) e `GET /unidades/:u/guarnicoes-da-unidade`.

**Testes** (antes, ver falhar): a meta padrão com "ABS × 3" e nomes; a meta do dia com uma guarnição nova que vira cadastro; a meta recusa guarnição de outra unidade; cartões e ativação por guarnição (Review Focus 1); a desativação de uma só, com o desfazer; a desativação com alocação futura e função padrão (passa, com o aviso e a lista); com uma guarnição por modelo, tudo igual.

**Fechamento:** frontend-design no editor da meta; fotos (claro, escuro, celular) com dados fictícios; varreduras; revisão do Opus (medium); `pnpm test && pnpm typecheck && pnpm build:vercel`; resumo à PLANEJAMENTO.

---

## Parte 9.1.4: escalar nas guarnições (Escala do mês, Grade, pré-escala e função padrão)

Branch `fase9-1-4-escalar-nas-guarnicoes`. Sem migração.

**O que muda:**
- **Escala do mês** (`escala/leitura.ts`, `CardDaGuarnicao.tsx`): um cartão por guarnição em cada turno, na ordem da meta do dia, com o nome dela.
- **Alocar à mão** (`EscolherMilitar.tsx`, `DarFuncao.tsx`, `lib/dar-funcao.ts`, `AdicionarServico.tsx`, `TrocarServico.tsx`, `useLoteDaGrade.ts`, `grade/dia.ts`): as vagas são da guarnição; com mais de uma guarnição do modelo no dia, a escolha mostra a guarnição ("Motorista da ABS - QCG"); com uma só, ela vem sozinha. O motivo de não caber e a CNH continuam pela versão do modelo.
- **Elegibilidade** (`escala/elegibilidade.ts`): os ocupantes da vaga são os da guarnição (Review Focus 1).
- **Acúmulo, remoção, mover e devolver** (`escala/alocacoes.ts`): o acúmulo é numa guarnição certa; a remoção devolve à mesma (Review Focus 5); o mover troca de guarnição quando o destino é outra.
- **Pré-escala** (`escala/pre-escala.ts`, `escala/rotas.ts`): para cada modelo, as vagas da ordem de escalação são preenchidas guarnição por guarnição, na ordem da meta do dia; a primeira se completa antes de a segunda começar (P-30). A ordem de escalação continua por modelo, função e nº da vaga (P-33 em aberto).
- **Função padrão** (`escala/funcoes-padrao.ts`, `FuncoesPadrao.tsx`): o escalante escolhe a guarnição, obrigatória (D1). A pré-escala põe o militar na guarnição da sua função padrão. **Se ela não está na meta do dia (D6)**, o militar fica sem guarnição naquele dia e a pré-escala avisa ("A ABS - QCG não está na meta de 12/01: Fulano ficou sem guarnição."), sem pôr o militar noutra guarnição.
- **Contratos:** `guarnicaoId` passa a obrigatório na entrada das vagas. O gatilho ainda existe, mas nenhum caminho da tela depende dele.

**Testes** (antes, ver falhar): duas guarnições do modelo na mesma faixa: alocar, acumular e a ativação de cada uma; a pré-escala completa a ABS - SEDE antes da ABS - QCG; a função padrão na ABS - QCG põe o militar nela; a função padrão numa guarnição fora da meta do dia deixa o militar sem guarnição, com o aviso; a remoção devolvida volta à guarnição certa; o lote da Grade e o Trocar com duas guarnições; com uma guarnição por modelo, nada muda (os vizinhos de hoje: `lote-da-grade`, `funcoes-padrao`, `pre-escala-funcoes-padrao`, `trocar`, `movimentos-no-turno`, `escala-alocacao`, `escala-acumulo`, `escala-do-mes-por-unidade`, `dar-funcao*`, `escala-do-mes`, `grade-lote`).

**Fechamento:** como na 9.1.3 (frontend-design nas escolhas de vaga; fotos; varreduras; revisão; build; resumo).

---

## Parte 9.1.5: as saídas, as permutas, as ocorrências e o fim do gatilho (migração 0139)

Branch `fase9-1-5-saidas-e-ocorrencias`.

**O que muda:**
- **O nome da guarnição em todas as saídas:** a Minha escala (`escala/visualizacao-rotas.ts`, `Servicos.tsx`, `DetalheDoServico.tsx`, `TurnoDoDia.tsx`, `DiaCompacto.tsx`; os colegas do serviço são os da mesma guarnição); o PDF da escala do mês (`documentos/escala-do-mes.ts`, `folha.ts`); o passado (`escala/passado.ts`); a planilha das alocações (`grade/exportar-alocacoes.ts`, a coluna "Guarnição" com o nome dela, ao lado de "Modelo"); as Instruções (`instrucoes/aplicacao.ts`); o painel da Grade (`PainelDoDia.tsx`); os Motoristas do dia; o Efetivo da corporação (`escala/efetivo-da-corporacao.ts`).
- **Permutas** (`permutas/permutas.ts`, `antes-das-permutas.ts`, `mural.ts`, `JanelaPermuta.tsx`): `permuta_item` grava a guarnição original e a de depois; "como estava" volta à guarnição certa; o mural e a janela dizem a guarnição; a função diferente compara a vaga pela guarnição e a CNH pelo modelo.
- **Ocorrências** (`ocorrencias/painel.ts`, `ciclo.ts`, `acesso.ts`, `rotas.ts`, `consultas.ts`, `marca.ts`, `cadastros.ts`, `Empenhar.tsx`, `lib/fila-sem-sinal.ts`): o quadro lista as guarnições; a baixa e o empenho são da guarnição; "na escala agora" diz a guarnição; a fila sem sinal guarda a guarnição (um empenho antigo da fila, sem ela, usa a única guarnição do modelo na unidade ou é recusado com a frase de escolher).
- **ESE** (`ese/exportacao.ts`): as absorções por guarnição (G3).
- **A migração 0139:** tira o gatilho de transição; põe `not null` onde o modelo é obrigatório, com o `check` das nulas juntas onde é opcional. Antes, a DESENVOLVIMENTO confere no banco de teste que nenhuma linha está sem guarnição.

**Testes** (antes, ver falhar): a Minha escala e os PDFs com duas guarnições; a permuta entre guarnições do mesmo modelo, e o desfazer; o empenho e a baixa por guarnição, com a fila sem sinal antiga; o ESE com duas guarnições na mesma faixa (dois blocos); `migracao-0139`; os vizinhos (`permutas`, `ese-exportacao`, `ocorrencias*`, `fila-sem-sinal`, `minha-escala*`, `escala/pdf/ese-antes-das-permutas`, `painel-do-mes-por-funcao`).

**Fechamento:** como na 9.1.3.

---

## Depois das cinco partes (PLANEJAMENTO)

- No PR da 9.1.5: a RN-108 e a RN-109 com o texto novo do documento da ideia (seção "Regras afetadas"); a P-30 respondida; a P-33 tocada e em aberto; o glossário com "Modelo de guarnição" (fica) e "Guarnição" (a guarnição cadastrada, de um modelo, em que os militares são alocados; "ativada" é a situação dela no dia, RN-109), como a DOMÍNIO propôs.
- A DOMÍNIO revê o catálogo de acoplamentos (o A20 continua, agora com guarnições na meta).
- A UNIVERSIDADE atualiza o Manual (com a ordem do usuário).
