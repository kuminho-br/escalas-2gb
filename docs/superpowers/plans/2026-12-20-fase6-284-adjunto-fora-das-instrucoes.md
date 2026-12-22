# 6.284 — A função do adjunto sai das Instruções, e qualquer militar da unidade registra a instrução

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Telas: frontend-design:frontend-design. Sonnet high executa, Opus medium revisa (model explícito).

**Goal:** desfazer o acoplamento A01 (a escala lê a função do adjunto de dia nas Instruções). Daqui em diante, qualquer militar da unidade registra a instrução do dia.

**Architecture:**
- A função do adjunto passa a ser uma configuração da escala, por unidade, com a mesma herança da unidade de cima. Ela fica numa tabela própria (`funcao_do_adjunto`), num módulo de `escala/`. A migração 0122 copia o valor de `instrucao_config` e apaga a tabela antiga.
- A escala para de importar `instrucoes/`.
- As Instruções perdem o adjunto pré-marcado, e o "quem pode registrar" passa a ser a lotação no dia.

**Tech Stack:** Hono + Postgres (pglite nos testes), React, zod (contratos), vitest.

**Origem:**
- pedido da DOMÍNIO (19/12, catálogo dos acoplamentos, A01);
- decisão do usuário: "qualquer pessoa pode abrir uma instrução, não precisa mais ser adjunto";
- resposta do usuário em 20/12: **qualquer militar da unidade** registra, mesmo sem estar de serviço. O prazo (até as 08h do dia seguinte) e a foto (RN-148, RN-149) não mudam.

## Global Constraints

- Migração **0122**: idempotente e sem prefixo de esquema, vale para o real e para o espelho do Laboratório. Não aplicar no banco real.
- `apps/api/src/escala/**` não importa nada de `apps/api/src/instrucoes/**`. Um teste guarda isso.
- Nada preso ao tipo da unidade (teste `nada-preso-ao-tipo`).
- Rotas novas registradas em `apps/api/test/registros-alheios.ts`, para que entrem em `isolamento-entre-unidades` e `so-consulta`.
- Nomes fictícios nos testes.
- O escalante nunca é bloqueado de fechar a escala. O aviso do adjunto (6.163) continua sendo só aviso.
- Não tocar em:
  - `escala/elegibilidade.ts`, `EscolherMilitar.tsx` e `inicio/CaixasDoMural.tsx` (6.282 e 6.283, que vêm antes nesta sessão);
  - `componentes/efetivo-por-dia/`, `Placa.tsx` e `routes/_app/efetivo-por-dia.tsx` (6.281, na DESENVOLVIMENTO 2).

## Decisões deste plano (provisórias, para o usuário conferir no teste)

1. **Onde a função foi parar.** Numa tabela própria, `funcao_do_adjunto (unidade_id pk, funcao_id)`, lida por `escala/funcao-do-adjunto.ts`. Na tela, ela fica em **Configurações da escala**, na mesma aba das Equipes do ciclo do Pronto. O porquê:
   - a função do adjunto é regra da pré-escala e do aviso da escala (RN-139), como as equipes;
   - o parâmetro genérico (`parametro`) é por mês e guarda texto, o que perderia a chave estrangeira para `funcao`;
   - a herança continua a de hoje: vale a escolha da própria unidade ou a da unidade de cima mais próxima que escolheu.
   - Quem edita é o mesmo nível de hoje (GESTAO). A trava passa a ser a `regras`, a mesma da aba, e não mais a `cronograma`.
2. **"Qualquer militar da unidade".** Pode registrar a instrução da unidade U no dia D:
   - quem tem lotação vigente em D (no `rastreio`) na própria U ou numa unidade abaixo dela. É a mesma regra de quem vê a instrução (`militarVeAUnidade`), e o subordinado que vê a instrução também pode registrá-la;
   - quem tem alocação em U no dia, como hoje (`deServicoNoDia`), para o externo que tirou serviço ali continuar podendo;
   - o gestor (GESTAO), como hoje.

   A frase de recusa passa a ser: **"Só quem é desta unidade, ou estava de serviço nela no dia, registra a instrução."**
3. **O campo "Adjunto" do registro continua**, opcional e escolhido entre quem estava de serviço, mas **não vem pré-marcado**. O nome dele sai de "adjunto" e passa a ser "Adjunto de dia (opcional)". A coluna `instrucao_aplicacao.adjunto_id` não muda, e o aviso do adjunto que saiu por afastamento (6.184) continua.
4. **O cartão "Registrar a instrução de hoje" da tela inicial** (`registrarHoje`, em `/minhas-instrucoes`) deixa de ir só ao adjunto escalado. Ele passa a aparecer para quem está de serviço hoje na unidade da lotação, que é quem dá a instrução no dia. Assim, não aparece para a unidade inteira. Os outros da unidade chegam ao registro pelo menu.

## Review Focus

- Unidade que nunca escolheu a função e cuja unidade de cima escolheu: depois da migração, a pré-escala põe o mesmo adjunto de antes (a herança não pode se perder na cópia).
- O mesmo militar lotado numa SB, abrindo o registro da seção de baixo e o do GB de cima: abre o da seção (que está abaixo da lotação? não) — ver o teste da Task 4: a lotação precisa estar **na unidade do registro ou abaixo dela**, então quem é do GB registra a da SB? Não: quem é lotado na SB registra a do GB? Também não. Registra a da própria unidade e as de cima? Fica decidido pelo teste: lotação em U ou numa de baixo de U (o militar da seção registra a instrução aplicada no GB, quando o registro é do GB; o do GB não registra a da seção, salvo gestor).
- O militar que mudou de lotação no meio do mês: vale a lotação no dia da instrução, e não a de hoje.
- Migração rodada duas vezes, ou num banco onde `instrucao_config` já não existe: não falha e não duplica.
- A rota antiga `/unidades/:u/instrucoes/config` some, e uma aba velha que ainda a chama recebe 404, sem quebrar a tela.

---

### Task 1: A tabela nova e a migração 0122

**Files:**
- Create: `apps/api/banco/migracoes/0122_funcao_do_adjunto_na_escala.sql`
- Test: `apps/api/test/migracao-0122.test.ts`

- [ ] **Step 1: o teste da migração.** Monte o banco até a 0121. Grave `instrucao_config` para três unidades fictícias: GB com função F1, SB sem linha e seção com F2. Rode a 0122 e confira:
  - `funcao_do_adjunto` tem as mesmas linhas, (GB, F1) e (seção, F2);
  - `to_regclass('instrucao_config')` é null;
  - rodar a 0122 de novo não falha e não muda nada.
- [ ] **Step 2: rodar o teste.** Deve FALHAR, porque a migração ainda não existe.
- [ ] **Step 3: escrever a migração.**
  - `create table if not exists funcao_do_adjunto (id uuid not null unique default gen_random_uuid(), unidade_id uuid primary key references unidade (id), funcao_id uuid not null references funcao (id))`.
  - Num bloco `do $$`: se `to_regclass('instrucao_config')` não for null, faça `insert into funcao_do_adjunto (unidade_id, funcao_id) select unidade_id, funcao_adjunto_id from instrucao_config where funcao_adjunto_id is not null on conflict (unidade_id) do nothing` e depois `drop table instrucao_config`.
  - A auditoria da tabela nova, no padrão das migrações recentes (copie o bloco de gatilho da 0120).
- [ ] **Step 4: rodar.** `pnpm --filter api exec vitest run test/migracao-0122.test.ts test/migrar-espelho.test.ts test/checagem-do-schema.test.ts`. Deve PASSAR.
- [ ] **Step 5: commit.**

### Task 2: O módulo da escala e as rotas da configuração

**Files:**
- Create: `apps/api/src/escala/funcao-do-adjunto.ts`
- Modify: `pacotes/contratos/src/instrucoes.ts`. `ConfigDoAdjunto` e `ConfigDoAdjuntoNova` saem dele e vão para `pacotes/contratos/src/escala-do-mes.ts` ou para um arquivo novo `pacotes/contratos/src/funcao-do-adjunto.ts`, exportado no índice, com o mesmo formato `{ funcaoAdjuntoId, propria, daUnidade }`.
- Modify: `apps/api/src/instrucoes/rotas.ts` (saem o GET e o PUT de `/unidades/:u/instrucoes/config`) e `apps/api/src/instrucoes/cronograma.ts` (sai `configDoAdjunto`).
- Create: as rotas `GET` e `PUT /unidades/:u/funcao-do-adjunto` num arquivo de rotas da escala (por exemplo `apps/api/src/escala/funcao-do-adjunto-rotas.ts`), registradas em `rotas-do-sistema.ts`.
- Modify: `apps/api/test/registros-alheios.ts`.
- Test: `apps/api/test/funcao-do-adjunto.test.ts` (novo).

**Interfaces:**
- Produces:
  - `funcaoDoAdjunto(c: Consulta, unidadeId: string): Promise<ConfigDoAdjunto>`. Usa uma consulta só, pelas unidades de cima, com `unidade.caminho @> (select caminho from unidade where id = $1)`, ordenada da mais próxima para a mais distante.
  - `adjuntoNoDia(c, unidadeId, data, funcaoId?): Promise<{ militarId, nome, funcao } | null>`. É o corpo de `adjuntoComFuncao`, movido de `instrucoes/aplicacao.ts` sem mudar o resultado.

- [ ] **Step 1: os testes.**
  - A herança: a seção sem escolha herda F1 do GB, com `daUnidade` igual ao GB e `propria` null.
  - A escolha própria vence a herdada.
  - O PUT de quem não tem GESTAO recebe 403.
  - O PUT com uma função de outra árvore recebe 400, com a frase de hoje ("Escolha uma função desta unidade ou de uma unidade de cima.").
  - O PUT com `funcaoAdjuntoId: null` apaga a linha, e a unidade volta a herdar.
  - Com a trava `regras` da unidade de cima, o PUT recebe a recusa da trava.
  - `adjuntoNoDia` traz o titular antes de quem acumula e, empatados, o mais antigo (os mesmos casos de `instrucoes-aplicacao.test.ts` que hoje testam `adjuntoEscalado`; mova-os).
- [ ] **Step 2: rodar.** Deve FALHAR.
- [ ] **Step 3: implementar.** Siga as interfaces. A validação da função usa a mesma cadeia de unidades de cima.
- [ ] **Step 4: rodar.** `funcao-do-adjunto`, `isolamento-entre-unidades`, `so-consulta`, `acesso-rotas`, `travas-nas-rotas` e `nada-preso-ao-tipo`. Deve PASSAR.
- [ ] **Step 5: commit.**

### Task 3: A escala lê só o próprio módulo

**Files:**
- Modify: `apps/api/src/escala/pre-escala.ts` (perto da linha 795), `apps/api/src/escala/funcoes-padrao.ts` (linhas 119 e 258) e `apps/api/src/escala/adjunto-do-dia.ts`. Troque `configDoAdjunto` por `funcaoDoAdjunto` e `adjuntoComFuncao` por `adjuntoNoDia`. O comentário de `adjunto-do-dia.ts` ("o nome da função vem do cadastro das Instruções") passa a dizer "das Configurações da escala".
- Test: `apps/api/test/escala-nao-importa-instrucoes.test.ts` (novo).

- [ ] **Step 1: o teste de fronteira.** Leia todos os `.ts` de `apps/api/src/escala/` e confira que nenhum tem `from '../instrucoes/`. Hoje ele FALHA.
- [ ] **Step 2: trocar os imports e as chamadas.**
- [ ] **Step 3: rodar.** O teste novo deve passar. Rode também os testes que exercitam o adjunto da pré-escala, das funções padrão e do aviso da 6.163, sem mudar nenhuma expectativa: `pre-escala*`, `funcoes-padrao*`, `adjunto-do-dia*` e `escala-pronto-*`, via `git grep -l adjunto apps/api/test`. Os gabaritos de `trafego-*` não podem mudar no número de consultas.
- [ ] **Step 4: commit.**

### Task 4: Quem registra a instrução, e o fim do pré-marcado

**Files:**
- Modify: `apps/api/src/instrucoes/aplicacao.ts`:
  - `podeRegistrar` passa a seguir a decisão 2;
  - `adjuntoEscalado` e `adjuntoComFuncao` saem, porque o segundo foi para a escala na Task 2;
  - `lerAplicacao` deixa de mandar `adjuntoEscalado`.
- Modify: `apps/api/src/instrucoes/rotas.ts`:
  - a frase nova nas três recusas, nas linhas 219 a 276 de hoje (GET e PUT `/aplicacao` e POST `/aplicacao/fotos`). Ponha a frase numa constante, `MSG_QUEM_REGISTRA`, em `pacotes/contratos/src/instrucoes.ts`;
  - `/minhas-instrucoes`: o `registrarHoje` passa a ir para quem está de serviço hoje na unidade da lotação (decisão 4).
- Modify: `pacotes/contratos/src/instrucoes.ts`: `AplicacaoDoDia` perde `adjuntoEscalado`.
- Test: `apps/api/test/instrucoes-aplicacao.test.ts` e `apps/api/test/instrucoes-quem-registra.test.ts` (novo).

- [ ] **Step 1: os testes.**
  - O militar lotado na unidade e sem serviço no dia abre e grava o registro, com foto e no prazo.
  - O lotado numa unidade **abaixo** da do registro também grava.
  - O lotado numa unidade **acima**, sem GESTAO e sem serviço, recebe 403 com `MSG_QUEM_REGISTRA`.
  - O de outra árvore recebe 403.
  - O externo com alocação no dia, lotado em outra unidade, continua gravando.
  - O militar que saiu da unidade depois do dia D grava o de D, e o que só chegou depois de D recebe 403, porque vale a lotação no dia.
  - O gestor, como hoje.
  - O prazo das 08h e a foto obrigatória não mudam: rode os testes atuais da RN-148 e da RN-149.
  - A resposta de `GET /aplicacao` não tem `adjuntoEscalado`.
  - O cartão `registrarHoje` aparece para quem está de serviço hoje na unidade, e não para o lotado que está de folga.
  - Ajuste os testes antigos que esperavam `adjuntoEscalado` (linhas 172, 354, 459 e 462): eles passam a testar `adjuntoNoDia` em `funcao-do-adjunto.test.ts` (Task 2).
- [ ] **Step 2: rodar.** Deve FALHAR.
- [ ] **Step 3: implementar `podeRegistrar(c, unidadeId, data, usuarioId)`.** Ele dá verdadeiro em três casos:
  - o usuário tem GESTAO na unidade;
  - o militar da conta tem `rastreio` vigente em `data` numa unidade `u` com `u.caminho <@ (caminho da unidade do registro)`. É uma consulta só;
  - o militar está em `deServicoNoDia`.
- [ ] **Step 4: rodar.** `instrucoes-*`, `isolamento-entre-unidades`, `so-consulta`, `acesso-rotas` e `nada-preso-ao-tipo`. Deve PASSAR.
- [ ] **Step 5: commit.**

### Task 5: As telas

**Files:**
- Modify: `apps/web/src/componentes/instrucoes/CronogramaDaUnidade.tsx`. Sai o bloco "Função do adjunto de dia" (linhas 151 a 180 de hoje).
- Create: `apps/web/src/componentes/configuracoes/FuncaoDoAdjunto.tsx`. É o mesmo bloco: a lista das funções das guarnições da unidade e das de cima, e a frase "Hoje vale a escolhida em {sigla}." quando a função é herdada. Ele usa a rota nova e respeita a trava `regras`.
- Modify: `apps/web/src/routes/_app/configuracoes-da-escala.tsx`. O bloco novo entra na mesma aba das `EquipesDaUnidade`, logo abaixo delas.
- Modify: `apps/web/src/api/instrucoes.ts`. Saem a consulta e a gravação da configuração, que vão para `apps/web/src/api/escalas.ts` ou para um arquivo novo `api/funcao-do-adjunto.ts`.
- Modify: `apps/web/src/componentes/instrucoes/RegistrarInstrucao.tsx`:
  - sem o pré-marcado (as linhas 85 e 99 de hoje);
  - o rótulo passa a ser "Adjunto de dia (opcional)";
  - a lista de escolha é só `deServicoNoDia`.
- Test: `apps/web/src/__testes__/instrucoes.test.tsx` (as linhas 151, 321 e 686 perdem `adjuntoEscalado`), `apps/web/src/__testes__/configuracoes.test.tsx` e `travas-nas-telas.test.tsx`.

- [ ] **Step 1: os testes.**
  - O Cronograma não mostra mais "Função do adjunto de dia".
  - Configurações da escala mostra o bloco para o gestor, salva e mostra "Função do adjunto de dia salva.". O militar comum vê o bloco só para leitura, ou não o vê, como as Equipes.
  - A frase da herança aparece.
  - O Registrar não vem com nenhum adjunto marcado.
- [ ] **Step 2: rodar.** Deve FALHAR.
- [ ] **Step 3: implementar.**
- [ ] **Step 4: rodar.** A suíte do site: `pnpm --filter web test`. Deve PASSAR.
- [ ] **Step 5: commit.**

### Task 6: Documentação e verificação final

**Files:**
- Modify: `docs/negocio/regras/servicos-e-guarnicoes.md`. Na RN-139, "a função cadastrada nas Instruções" passa a ser "a função do adjunto de dia, cadastrada em Configurações da escala (herdada da unidade de cima)".
- Modify: `docs/negocio/regras/sistema-e-interface.md`. A RN-148 passa a dizer:
  - registra quem é da unidade no dia (lotação vigente na unidade ou numa de baixo), quem estava de serviço nela no dia ou o gestor;
  - o adjunto deixa de ser pré-marcado;
  - o prazo continua o mesmo.

  A RN-149 só ganha uma frase se citar o adjunto.
- Modify: `docs/negocio/glossario.md`. No verbete do adjunto de dia, a função vem das Configurações da escala. Se o verbete não existir, crie uma linha curta.
- Modify: `docs/decisoes.md`. Uma linha de 20/12/2026 com três colunas: as Instruções deixam de depender do adjunto, qualquer militar da unidade registra, a função vai para as Configurações da escala (A01) e "Onde está" aponta para RN-139/RN-148. Confira se o arquivo foi dividido por data.
- Modify: copie este plano para `docs/superpowers/plans/` e ponha a linha dele no `docs/superpowers/plans/LEIAME.md`, se esse índice já estiver na main.

- [ ] **Step 1: escrever os textos.**
- [ ] **Step 2: rodar tudo.** `pnpm test && pnpm typecheck && pnpm build:vercel`, mais todos os `apps/api/test/migracao-*` e `trafego-*`. Tudo verde.
- [ ] **Step 3: commit, push e resumo nas 8 partes.** Ponha no resumo:
  - para a PLANEJAMENTO: aplicar a 0122 depois do deploy e regenerar o DER, porque sai `instrucao_config` e entra `funcao_do_adjunto`;
  - para a DOMÍNIO: marcar o A01 como resolvido.
