# Estrutura organizacional e competências (6.92, 6.93 e 6.94): plano de implementação

> **Para quem executa:** SUB-SKILL OBRIGATÓRIA: use superpowers:subagent-driven-development (recomendada) ou superpowers:executing-plans para executar este plano tarefa a tarefa. Os passos usam caixas (`- [ ]`) para o acompanhamento.

**Objetivo:** a árvore continua sendo a linha de comando, e a unidade ganha competências, cada uma com um assunto e um alcance. O plano tem três entregas:

- **6.92:** o tipo de unidade ganha duas marcas, e o rótulo da lotação passa a ser um só, montado por elas.
- **6.93:** as competências passam a existir, e o acesso ao Pecúlio, à Instrução e aos módulos sai delas, e não mais da posição na árvore.
- **6.94:** o quinto nível (Coordenador, `gestor_lateral`) deixa de existir.

O efetivo das escalas pelo alcance (6.95) não entra aqui: o usuário quer ver isso depois.

**Arquitetura:**
- **As marcas** são duas colunas em `tipo_unidade`, e uma função só monta o rótulo.
- **A competência** é uma tabela com herança pela árvore. A unidade mais próxima com o assunto vale.
- **Uma função de acesso só**, `podeNoAssunto`, soma a linha (o nível de acesso numa unidade) e a competência (o assunto e o alcance). Ela troca as regras de "nível acima da lotação" do Pecúlio.
- **O `/api/eu`** passa a dizer os assuntos de cada unidade, e o site para de decidir os módulos por papel.
- **A carga inicial** reproduz o acesso de hoje antes de qualquer corte, para ninguém perder o que já faz.

**Tecnologia:** API Hono + Postgres (PGlite nos testes), contratos zod, React 19, Vitest + Testing Library.

**Spec:**
- `docs/superpowers/specs/2026-11-30-estrutura-e-competencias-design.md` (DOMÍNIO, 30/11).
- As respostas do usuário de 30/11/2026 em `docs/decisoes.md`:
  - o Pecúlio é "tudo com as duas";
  - a ordem: o Adm é lotado nas suas seções, e o efetivo das escalas fica para depois;
  - o Coordenador vira gestor;
  - as seções que faltam o usuário cadastra.
- Linhas 6.92 a 6.95 do roadmap.

## Restrições gerais

- **Três entregas, em sequência:** cada uma tem a sua branch e o seu PR, e a seguinte sai da main depois do merge da anterior.
  - `fase6-92-marcas-do-tipo-e-rotulo` (migração `0060`)
  - `fase6-93-competencias` (migração `0061`)
  - `fase6-94-sem-coordenador` (migração `0062`)
- **Migrações:** uma transação só, idempotentes e sem `public.` (valem para o real e para o espelho). Cada tabela nova tem auditoria.
- **Nenhuma regra nova lê o código ou o nome do tipo de unidade.** Toda regra lê a marca ou a competência cadastrada (anti-objetivo da spec). O código do tipo só aparece na carga inicial das migrações.
- **Ninguém perde o acesso que tem hoje.** A carga inicial reproduz o que cada pessoa faz agora. Cada entrega tem um teste que compara o acesso antes e depois para os perfis do Laboratório.
- **Pecúlio "tudo com as duas"** (usuário, 30/11):
  - não há campo nem ação só da dona;
  - a dona (a Seção de Pessoal, quando o usuário a cadastrar com a competência de alcance "2º GB") edita e confere o Pecúlio do GB inteiro;
  - a linha (a Divisão de Operações e as SBs) edita o da própria árvore.
- **Escolhas da DOMÍNIO, mantidas** (o usuário não as recusou):
  - quem recebe a competência é quem tem nível de acesso na unidade, e não qualquer lotado nela;
  - quem configura a competência é quem edita a estrutura daquela unidade;
  - o alcance é sempre sobre militares. Gerir as coisas da própria unidade (as escalas, a meta, as guarnições) continua vindo da linha.
- **Nada muda no efetivo das escalas nesta série.** `elegibilidade.ts`, `pre-escala.ts` e `grade/grade.ts` continuam com "lotados na unidade". Isso é a 6.95.
- **Textos fixos:**
  - no tipo de unidade: "Aparece na lotação" e "Mostra a unidade de cima";
  - na Estrutura: "Competências", "Nova competência", "Assunto", "Alcance", "A própria árvore", "Uma unidade fixa", "Desde" e "Até";
  - os assuntos: "Pecúlio", "Escalas" e "Instrução";
  - a recusa: "Você não cuida do Pecúlio deste militar.".
- **Testes:** nada de dado pessoal real. Use nomes fictícios e matrículas `100xxx-x`.
- **Telas:** ative a skill de design front-end (frontend-design) e siga o padrão das telas vizinhas: Tipos de unidade e Estrutura. Confira em 1440, 768 e 390 px. Não há mockup: as peças novas são campos e listas no padrão de hoje.
- **Antes de cada entrega:** `pnpm test && pnpm typecheck && pnpm build:vercel`.
- **Modelos:** execução no Sonnet (high) e revisão no Opus (medium), com o modelo explícito, sem trocar no meio.

## Foco da revisão

1. **Perda de acesso na troca da regra do Pecúlio.** Hoje vale "nível de acesso numa unidade acima da lotação", e na raiz vale o próprio papel. Depois da 6.93, quem editava continua editando. A única mudança é que o escalante da SB passa a editar o Pecúlio da própria SB, e isso foi decidido (decisão 5 da spec). O teste compara os perfis.
2. **Militar sem lotação, ou lotado em unidade extinta:** o rótulo não quebra e sai vazio. O acesso cai no administrador, como hoje.
3. **Competência com alcance "uma unidade fixa" que é extinta depois:** a competência continua valendo para os militares que ainda estão lotados abaixo dela. Uma unidade extinta não some da árvore, então o alcance segue a árvore.
4. **Duas competências do mesmo assunto na linha de cima:** vale a mais próxima. Não há soma de alcances entre a própria e a herdada. Duas competências do mesmo assunto na mesma unidade e com vigências sobrepostas são recusadas, como os níveis de acesso.
5. **Coordenador que já é gestor na mesma unidade e no mesmo período:** a conversão não duplica a linha e não viola a regra de períodos sobrepostos.

## Antes de mexer nas lotações reais (para o usuário)

A escala de uma SB só pega quem está lotado **nela** até a 6.95. Se o Adm da 1ª SB for lotado nas seções da Divisão Administrativa antes da 6.95, ele **some do Saldo da 1ª SB**, inclusive no piloto de dezembro. A PLANEJAMENTO avisa o usuário: mudar essas lotações no banco real só depois da 6.95, ou aceitando a perda no piloto.

---

## Entrega 6.92: as marcas do tipo e o rótulo da lotação

### Tarefa 1: as duas marcas e o tipo "Seção administrativa"

**Arquivos:**
- Criar: `apps/api/banco/migracoes/0060_marcas_do_tipo_de_unidade.sql`
- Modificar: `pacotes/contratos/src/estrutura.ts` (o tipo ganha `apareceNaLotacao` e `mostraUnidadeDeCima`) e as rotas dos tipos de unidade (`apps/api/src/cadastros/tipos-de-unidade.ts`)
- Modificar: `apps/web/src/componentes/configuracoes/TiposDeUnidade.tsx` (as duas caixas, só para o administrador)
- Teste: `apps/api/test/migracao-0060.test.ts` e os testes dos tipos de unidade (API e site)

A migração faz o seguinte:
- **Colunas novas:** `tipo_unidade.aparece_na_lotacao boolean not null default true` e `tipo_unidade.mostra_unidade_de_cima boolean not null default false`.
- **Carga dos tipos que existem:**
  - o tipo de código `divisao` fica com `aparece_na_lotacao = false`;
  - o tipo de código `secao` passa a se chamar "Seção de Bombeiros", com `mostra_unidade_de_cima = true`;
  - entra o tipo "Seção administrativa", com o código `secao_administrativa`, a mesma ordem do `secao`, `aparece_na_lotacao = true` e `mostra_unidade_de_cima = false`. Se o código já existir, nada é inserido.
- **O que a migração não faz:** não muda o tipo de nenhuma unidade, porque as seções que faltam o usuário cadastra (30/11).

- [ ] **Passo 1: os testes que falham**
  - `it('a 0060 roda duas vezes')`
  - `it('Divisão não aparece na lotação; Seção de Bombeiros mostra a de cima; existe o tipo Seção administrativa')`
  - `it('o administrador muda as marcas de um tipo; o gestor recebe 403')`
- [ ] **Passo 2:** rodar os testes. Esperado: FALHA.
- [ ] **Passo 3:** implementar.
- [ ] **Passo 4:** rodar `pnpm --filter api test` e `pnpm --filter web test tipos`. Esperado: PASSA.
- [ ] **Passo 5:** commit `6.92: as marcas do tipo de unidade e o tipo Seção administrativa`.

### Tarefa 2: o rótulo da lotação, um só

**Arquivos:**
- Criar: `apps/api/src/cadastros/rotulo-da-lotacao.ts` com `rotuloDaLotacao(c, unidadeIds: string[], hoje): Promise<Map<string, string>>`.
- Modificar os lugares que montam o rótulo hoje: `importacao/caminho-da-unidade.ts` (`rotulosDoBanco` passa a usar a função nova ou é trocada por ela), `usuarios/rotas.ts:103` (`mae_sigla`), `visao/busca.ts`, `visao/consulta.ts` e `visao/exportar.ts`. No site, `FichaDeConsulta.tsx`, `minha-ficha.tsx` e a placa passam a mostrar o rótulo que vem da API, sem montar o seu.
- Teste: `apps/api/test/rotulo-da-lotacao.test.ts`, mais o ajuste dos testes que casam o rótulo antigo.

A regra é esta, e é só ela:
- O rótulo começa pela sigla da própria unidade, que sempre aparece. Quem está lotado na própria divisão vê "DA".
- Se o tipo da unidade tem `mostra_unidade_de_cima`, junta-se " / " e a sigla da primeira unidade acima cujo tipo tem `aparece_na_lotacao`.
- Exemplos: "1ª SB / 2º GB", "SP" e "2º GB".
- Onde unidades de lugares diferentes se misturam, a desambiguação de hoje ("1ª SB (2º GB)") continua.

- [ ] **Passo 1: os testes que falham**
  - `it('Seção de Bombeiros: "1ª SB / 2º GB", pulando a Divisão de Operações')`
  - `it('seção administrativa: só a própria sigla')`
  - `it('lotado na própria divisão: a sigla dela')`
  - `it('sem lotação: vazio, sem erro')`
  - `it('a ficha de consulta, a Minha ficha e a busca usam o mesmo rótulo')`
- [ ] **Passo 2:** rodar os testes. Esperado: FALHA.
- [ ] **Passo 3:** implementar.
- [ ] **Passo 4:** rodar a suíte da API e do site. Esperado: PASSA.
- [ ] **Passo 5:** commit `6.92: um rótulo só para a lotação, pelas marcas do tipo`.
- [ ] **Entrega 6.92:** `pnpm test && pnpm typecheck && pnpm build:vercel`. Enviar a branch e o resumo à PLANEJAMENTO, com a 0060 para aplicar no merge.

---

## Entrega 6.93: as competências e o acesso por elas

### Tarefa 3: a tabela das competências e a carga que reproduz o acesso de hoje

**Arquivos:**
- Criar: `apps/api/banco/migracoes/0061_competencias.sql`
- Criar: `apps/api/src/cadastros/competencias.ts` (leitura, herança e rotas)
- Modificar: `pacotes/contratos/src/estrutura.ts` (`Competencia`, `NovaCompetencia`, `ASSUNTOS`)
- Teste: `apps/api/test/migracao-0061.test.ts` e `apps/api/test/competencias.test.ts`

**Interfaces:**
- Produz, na migração, a tabela:
  ```sql
  competencia (
    id uuid primary key default gen_random_uuid(),
    unidade_id uuid not null references unidade,
    assunto text not null check (assunto in ('peculio', 'escalas', 'instrucao')),
    alcance text not null check (alcance in ('propria_arvore', 'unidade_fixa')),
    alcance_unidade_id uuid null references unidade,
    check ((alcance = 'unidade_fixa') = (alcance_unidade_id is not null)),
    desde date not null,
    ate date null,
    check (ate is null or ate >= desde)
  )
  ```
  - Tem um `exclude` (ou um gatilho) que recusa dois períodos sobrepostos do mesmo assunto na mesma unidade.
- Produz, na carga inicial: na unidade raiz, os três assuntos com o alcance `propria_arvore` e `desde = '2026-01-01'`.
  - Assim, quem tem nível de acesso numa unidade cuida do Pecúlio, das escalas e da instrução da própria árvore. É o que a pessoa faz hoje, acrescido do Pecúlio da própria unidade para o escalante da SB (decisão 5).
  - As competências de alcance fixo ("2º GB" para a Seção de Pessoal e para a SICT) entram quando o usuário cadastrar essas seções.
- Produz, em `competencias.ts`:
  - `competenciaEmVigor(c, unidadeId, assunto, hoje): Promise<{ alcance: 'propria_arvore' | 'unidade_fixa'; alcanceUnidadeId: string | null; daUnidadeId: string } | null>`. Devolve a da própria unidade ou a da mais próxima acima.
  - `alcanceDe(c, unidadeId, assunto, hoje): Promise<string | null>`. É o id da unidade cuja árvore é o alcance: a própria unidade, para `propria_arvore`, ou a fixa.
- Produz as rotas:
  - `GET /unidades/:u/competencias` (`CADASTRO`): as próprias e as herdadas, com a origem;
  - `POST /unidades/:u/competencias` e `PATCH` ou `DELETE /competencias/:id`: só quem edita a estrutura daquela unidade, ou seja, o administrador ou o gestor acima (`temPapelAcima` com `GESTAO`, como em `cadastros/estrutura.ts:158`).
  - Ao criar, o alcance padrão é `unidade_fixa`, apontando para a unidade assessorada: a primeira acima cujo tipo tem `aparece_na_lotacao`.

- [ ] **Passo 1: os testes que falham**
  - `it('a 0061 roda duas vezes e põe os três assuntos na raiz')`
  - `it('a competência vale para a unidade e as de baixo; a mais próxima vence')`
  - `it('o alcance fixo é o mesmo para todas que herdam; o da própria árvore é relativo')`
  - `it('o padrão ao criar é a unidade assessorada, pulando a divisão')`
  - `it('dois períodos sobrepostos do mesmo assunto na mesma unidade são recusados')`
  - `it('só quem edita a estrutura cria competência')`
- [ ] **Passo 2:** rodar os testes. Esperado: FALHA.
- [ ] **Passo 3:** implementar.
- [ ] **Passo 4:** rodar os testes. Esperado: PASSA.
- [ ] **Passo 5:** commit `6.93: as competências, com a herança e a carga`.

### Tarefa 4: uma função de acesso só, e o Pecúlio por ela

**Arquivos:**
- Modificar: `apps/api/src/acesso.ts`.
  - Cria `podeNoAssunto(c, usuarioId, assunto, alvo: { militarId: string } | { unidadeId: string }, hoje): Promise<boolean>`.
  - Saem `temNivelDeCima`, `siglaDaUnidadeDeCima` e `exigirPapelDeCimaDasSecoes`.
  - `temPapelAcima` continua, porque é da linha: quem cria unidade abaixo e quem dá nível de acesso.
- Modificar os lugares do Pecúlio que usam as funções que saem:
  - `apps/api/src/cadastros/militares.ts:239`, `323` e `477`;
  - `cadastros/alterar-situacao.ts:83`;
  - `importacao/peculio.ts:211`;
  - `importacao/rotas.ts:31` e `49`.
- Teste: `apps/api/test/acesso-por-competencia.test.ts`, com os testes atuais do Pecúlio ajustados.

`podeNoAssunto` diz sim quando qualquer uma destas vale:
- a pessoa é administrador;
- existe uma unidade U onde ela tem nível de acesso vigente (gestor ou auxiliar administrativo) em que, ao mesmo tempo:
  - `competenciaEmVigor(U, assunto)` existe;
  - o alvo está na árvore de `alcanceDe(U, assunto)`. Para um militar, vale a unidade da lotação dele em `hoje`.

Aplicado às ações:
- Criar militar, importar a planilha e mudar a situação passam a perguntar `podeNoAssunto('peculio', …)` sobre a unidade de destino.
- Mover a lotação pede o assunto sobre as duas unidades, a de origem e a de destino. Nada é exclusivo da dona: é "tudo com as duas".
- A recusa usa a frase fixa.

- [ ] **Passo 1: os testes que falham**
  - `it('o gestor do 2º GB edita o Pecúlio de um militar da 1ª SB, como hoje')`
  - `it('o escalante da 1ª SB passa a editar o Pecúlio da 1ª SB (decisão 5)')`
  - `it('o escalante da 1ª SB não edita o Pecúlio da 2ª SB')`
  - `it('com a competência de alcance fixo "2º GB" numa seção, quem tem nível nela edita o GB inteiro')`
  - `it('importar a planilha e mudar a situação seguem a competência')`
  - `it('ninguém dos perfis do Laboratório perde acesso que tinha')`: compare uma tabela de casos montada com a regra antiga.
  - `it('a recusa diz "Você não cuida do Pecúlio deste militar."')`
- [ ] **Passo 2:** rodar os testes. Esperado: FALHA.
- [ ] **Passo 3:** implementar.
- [ ] **Passo 4:** rodar a suíte da API. Esperado: PASSA.
- [ ] **Passo 5:** commit `6.93: o Pecúlio pela competência, numa função de acesso só`.

### Tarefa 5: os módulos e a Instrução pelo `/api/eu`

**Arquivos:**
- Modificar: a rota `/api/eu` e o seu contrato. Ela ganha `assuntos: { unidadeId: string; assunto: 'peculio' | 'escalas' | 'instrucao' }[]`, com as unidades em que a pessoa tem nível de acesso e o assunto em vigor.
- Modificar: `apps/web/src/api/eu.ts` (uma função `temAssunto(eu, assunto, unidadeId?)`) e `apps/web/src/lib/modulos.ts`. O `ve` dos itens do Pecúlio, da Estrutura e das Instruções passa a usar `temAssunto`, e não `temPapel` nem `ehGestorNaUnidade`, onde a decisão é sobre o assunto.
  - A gestão das coisas da unidade continua com o papel: a Escala dos oficiais, as Configurações da escala e o Cronograma das instruções (que é gerir a instrução da unidade).
  - A Instrução usa `temAssunto('instrucao')` no Painel e no Registrar.
- Modificar: as rotas das instruções (`apps/api/src/instrucoes/`), que usam o mesmo critério: gerir é da linha, e o alcance é da competência.
- Teste: `apps/web/src/__testes__/modulos-por-assunto.test.tsx` e os testes da `/api/eu`.

- [ ] **Passo 1: os testes que falham**
  - `it('o /api/eu traz os assuntos por unidade')`
  - `it('o Pecúlio da unidade aparece para quem tem o assunto Pecúlio')`
  - `it('sem nível de acesso, os módulos de todos continuam: Minha ficha, Visualização e Consulta')`
  - `it('o Painel das instruções aparece para quem tem o assunto Instrução')`
- [ ] **Passo 2:** rodar os testes. Esperado: FALHA.
- [ ] **Passo 3:** implementar.
- [ ] **Passo 4:** rodar a suíte do site e da API. Esperado: PASSA.
- [ ] **Passo 5:** commit `6.93: os módulos aparecem pelo assunto, vindo do /api/eu`.

### Tarefa 6: as competências na tela Estrutura

**Arquivos:**
- Modificar: `apps/web/src/componentes/configuracoes/Estrutura.tsx` (ou `AcoesDaEstrutura.tsx`). No detalhe da unidade entra a seção "Competências".
- Teste: `apps/web/src/__testes__/estrutura.test.tsx`

O que entra na tela:
- **A lista:** as competências próprias e as herdadas, com o assunto, o alcance ("A própria árvore" ou a sigla da unidade fixa), as datas e a origem ("desta unidade" ou "vem do {sigla}").
- **"Nova competência":** só para quem edita a estrutura daquela unidade. Pede o assunto, o alcance (com a unidade fixa escolhida na árvore, `EscolherUnidade`) e as datas. O alcance vem preenchido com a unidade assessorada.
- **Editar e encerrar:** a competência própria pode ser editada ou encerrada (a data "Até"), no padrão dos níveis de acesso.

- [ ] **Passo 1: os testes que falham**
  - `it('a seção Competências mostra as próprias e as herdadas, com a origem')`
  - `it('Nova competência vem com a unidade assessorada no alcance')`
  - `it('quem não edita a estrutura vê a lista sem os botões')`
- [ ] **Passo 2:** rodar os testes. Esperado: FALHA.
- [ ] **Passo 3:** implementar.
- [ ] **Passo 4:** rodar os testes. Esperado: PASSA. Conferir nas três larguras.
- [ ] **Passo 5:** commit `6.93: as competências na tela Estrutura`.
- [ ] **Entrega 6.93:** `pnpm test && pnpm typecheck && pnpm build:vercel`. Enviar a branch e o resumo à PLANEJAMENTO, com a 0061 para aplicar no merge.

---

## Entrega 6.94: o Coordenador sai

### Tarefa 7: a conversão e a limpeza

**Arquivos:**
- Criar: `apps/api/banco/migracoes/0062_sem_coordenador.sql`, que faz, na ordem:
  1. Converte cada `papel_usuario` com `papel = 'gestor_lateral'` em `gestor` na mesma unidade e no mesmo período (usuário, 30/11). Se a pessoa já tem `gestor` na mesma unidade com um período que se sobrepõe, a linha do Coordenador é apagada em vez de convertida, para não ferir a regra de períodos sobrepostos. A migração avisa com `raise notice` quantas linhas foram convertidas e quantas foram apagadas.
  2. Apaga a borda da camada em `visao_bloco` (a camada do quinto nível) e troca o `check` da coluna `camada` para só `('todos', 'oficial')`.
  3. Troca o `check` de `papel_usuario.papel` para `('administrador', 'gestor', 'escalante')` e apaga o gatilho e a função `papel_gestor_lateral_fora_da_raiz` (0035).
- Modificar o código onde o nível aparece (a lista é da varredura na main `c7fcab6`; refaça o `grep gestor_lateral` antes):
  - API: `acesso.ts` (o tipo `Papel`, `CADASTRO` e `GESTAO`), `cadastros/estrutura.ts`, `usuarios/rotas.ts`, `visao/visao.ts` e `visao/rotas.ts` (a camada e `ehChefeSobre` saem) e `laboratorio/espelho.ts` (o perfil "Quinto nível de teste" sai, e o Laboratório passa a ter quatro perfis);
  - contratos: `contratos/usuarios.ts` e `contratos/visao.ts`;
  - site: `web/api/eu.ts`, `QuemVeOQue.tsx` (a borda da camada sai), `AcessoAoSistema.tsx`, `lib/papeis.ts` e `routes/_app/grade.tsx:68`.
- Teste: `apps/api/test/migracao-0062.test.ts`, com os testes atuais ajustados.

- [ ] **Passo 1: os testes que falham**
  - `it('a 0062 converte o Coordenador em gestor na mesma unidade e no mesmo período')`
  - `it('quem já era gestor no mesmo período não ganha linha duplicada')`
  - `it('a 0062 roda duas vezes')`
  - `it('o nível gestor_lateral não pode mais ser gravado')`
  - `it('Quem vê o quê não tem mais a camada do quinto nível')`
  - `it('o Laboratório tem quatro perfis')`
- [ ] **Passo 2:** rodar os testes. Esperado: FALHA.
- [ ] **Passo 3:** implementar. No fim, `grep -rn gestor_lateral apps pacotes` só pode achar as migrações antigas (que ficam) e a 0062.
- [ ] **Passo 4:** rodar a suíte completa. Esperado: PASSA.
- [ ] **Passo 5:** commit `6.94: o Coordenador vira gestor e o quinto nível sai`.
- [ ] **Entrega 6.94:** `pnpm test && pnpm typecheck && pnpm build:vercel`. Enviar a branch e o resumo à PLANEJAMENTO, com a 0062 para aplicar no merge. Antes, a PLANEJAMENTO conta no banco real, só lendo, quantas linhas `gestor_lateral` existem.

---

## Fora deste plano (vai para o roadmap)

- **6.95, o efetivo das escalas pelo alcance da competência Escalas.** A escala tira militares do GB inteiro, inclusive no ordinário e no JES, e o vínculo externo fica só para quem está fora do alcance. Vem depois de o usuário lotar o Adm nas seções e ver "como ele vai aparecer na escala da 1ª SB" (30/11). Precisa de decisão sobre o "Escolher militar" (o grupo "do resto do GB") e confirma a escolha da DOMÍNIO: a pré-escala do Pronto continua só na própria árvore.
- **Mesma família de acoplamentos, registrada sem fazer agora:** os serviços fixos reconhecidos pelo nome (migração 0020 e `SERVICOS_FIXOS`) e o `quadro.oficial` como camada de visão.
- **SBs com Instrução na própria árvore:** a carga da raiz já dá isso. Quando o usuário puser a SICT com alcance "2º GB", decide se as SBs mantêm a própria competência.
