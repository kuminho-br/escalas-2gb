# 6.322: Desligar, só na unidade, uma escala herdada

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** a unidade desliga, só para ela e para as de baixo, uma escala herdada que não usa, a partir de um mês. O caso é o Ordinário e o PE-Seguro do CBMPE na 1ª SB. A escala some das listas e leituras da unidade. O que já foi alocado nela continua aparecendo até ser removido.

**Architecture:**
- **A tabela nova `escala_desligada`** (migração 0136) segue o molde de `equipe_desligada` (0064, 6.98.1).
- **A leitura da herança** (`candidatos` em `cadastros/heranca.ts`) marca a escala desligada para a unidade no mês como não apta. Assim o encobrimento e as leituras do mês a deixam de fora sem mexer em cada tela: a lista de Escalas, o seletor da Escala do mês, o Escalar da Grade, os blocos do voluntariado, o Efetivo do dia e o Painel.
- **A lista de Escalas** a traz de volta só quando pedida "com as desligadas", para o "Mostrar desativadas".
- **Duas rotas** desligam e religam.

**Tech Stack:** Postgres (migração idempotente), Hono, React.

**Spec:** item 273 do pool da VALIDAÇÃO, decidido pelo usuário em 29/12. As decisões e as propostas aprovadas estão abaixo.

## O que o usuário decidiu (29/12, item 273)

1. **A unidade desliga, só para ela, a escala herdada** que não interessa, a partir de um mês.
2. **O que já foi alocado na herdada nesse mês continua aparecendo até ser removido.** Quem escala remove e realoca à mão na escala da unidade. Nada some sozinho.
3. **"PE Seguro" e "PE-Seguro" são nomes diferentes.** A regra do nome único fica como está.
4. **O bloqueio do assunto Escalas, vindo de cima, não impede desligar.** Ele só impede criar, e desligar só esconde na unidade o que ela não usa.

Propostas da VALIDAÇÃO, aprovadas com o envio:

- **Onde.** Na tela Escalas, a escala herdada ganha "Desligar nesta unidade", com o mês de início (pode ser o mês corrente). A desligada sai da lista e aparece em "Mostrar desativadas", com a marca "Desligada aqui desde dez/2026" e o botão "Religar", que volta a valer a partir do mês escolhido.
- **Quem.** O gestor da unidade e o administrador: os mesmos que mudam a marca "Entra nos blocos" de uma herdada (6.236).
- **O que some.** A partir do mês, a escala sai de todas as listas e leituras da unidade, menos o que já estava alocado nela: Escalas, Escala do mês, funções do Escalar na Grade, blocos do voluntariado, Painel do mês e Exportar para o ESE.
- **Alcance.** Vale para a unidade e para as de baixo, como a equipe desligada (6.98.1). As de baixo não desfazem o desligamento de uma unidade de cima. Religa quem desligou ou o administrador.
- **Não é desativar.** A escala continua valendo para a dona e para as outras unidades. O desligamento fica registrado (quem, desde, até).
- **Só a herdada se desliga.** A escala da própria unidade continua com o desativar de hoje.

Decisões pequenas da PLANEJAMENTO (o executor não muda; o usuário pode corrigir):

- **D1. O mês do desligar e do religar é o corrente ou um depois**, como na equipe ("Só dá para mudar a partir de …"). O religar fecha o desligamento no dia 1 do mês escolhido. Se esse mês não é depois do começo, o desligamento é apagado: mesmo código de `mudarLigamento` em `cadastros/equipes.ts`.
- **D2. Onde aparece o que já foi alocado.** As alocações feitas antes não mudam no banco e continuam onde o serviço do militar aparece, sem filtro por escala:
  - na linha da Grade, que traz todas as alocações do militar no mês;
  - no Efetivo do dia, tela e PDF, que lê as alocações do dia "em qualquer escala da seção";
  - na Minha escala e nos Próximos serviços;
  - no calendário do voluntariado.

  O escalante as remove pela Grade. A Escala do mês não oferece mais a escala desligada. O caminho pelo endereço direto continua lendo, porque a leitura por id não passa pela herança, mas nenhuma tela o oferece.
- **D3. Desligada a partir de um mês que ainda não chegou:** a escala continua na lista ativa, com a marca "Desliga aqui a partir de jan/2027" e o "Religar", que desfaz.
- **D4. A desligada por uma unidade de cima** aparece, na de baixo, com "Desligada pelo 2º GB desde dez/2026", sem botão. O botão só existe na unidade que desligou. O administrador religa abrindo essa unidade, como na equipe.

## Global Constraints

- **Migração `0136_escala_desligada.sql`.** É idempotente e não usa o prefixo do esquema. Vale para o real e para o espelho, como a 0064. Ela é aplicada depois do deploy, e quem aplica é a PLANEJAMENTO.
- **A rodada dos oficiais não desce**, porque `listaDeEscalas` filtra a `distribuicao`. Logo, ela não se desliga.
- **Os textos são exatamente estes:**
  - os botões: "Desligar nesta unidade" e "Religar";
  - as marcas: "Desligada aqui desde dez/2026", "Desligada pelo 2º GB desde dez/2026" e "Desliga aqui a partir de jan/2027", com o mês curto de `mesCurto`;
  - as recusas, iguais às da equipe, com "escala" no lugar de "equipe":
    - "Esta escala é desta unidade: desative-a em vez de desligar.";
    - "Esta escala já está desligada nesta unidade.";
    - "Esta escala não está desligada nesta unidade.";
    - "Só dá para mudar a partir de {mês}.".
- **Os testes usam dados fictícios**, como em `cadastros-descem.test.ts`.

## Review Focus

1. **A alocação já feita na escala desligada** continua na linha da Grade e no Efetivo do dia daquele dia, inclusive quando a guarnição dela só existe na escala desligada. Ela sai quando é removida pela Grade. (Tarefa 2)
2. **O desligamento da unidade de cima vale nas de baixo:** o 2º GB desliga e a 1ª SB não vê. Desligar na 1ª SB não esconde no 2º GB. (Tarefa 1)
3. **A trava do assunto Escalas de cima não impede desligar nem religar.** Sem nível de gestão, 403. (Tarefa 1)
4. **Os blocos do voluntariado da unidade deixam de ser cortados pelos turnos da escala desligada**, a partir do mês dela, e não antes. (Tarefa 1)
5. **A escala da própria unidade e a adaptação ligada não se desligam** (400 com a frase). Nas outras unidades, a dona e as irmãs continuam vendo a escala. (Tarefa 1)

---

### Task 1: A migração, a herança e as rotas

**Files:**
- Create: `apps/api/banco/migracoes/0136_escala_desligada.sql`
- Modify: `apps/api/src/cadastros/heranca.ts` (`candidatos`, só para `tipo === 'escala'`)
- Modify: `apps/api/src/cadastros/escalas.ts` (`listaDeEscalas` com a opção, as duas rotas e a GET com `?comDesligadas=1`)
- Modify: `pacotes/contratos/src/escalas.ts` (o campo em `LinhaEscala`) e `pacotes/contratos/src/militares.ts`, reaproveitando o esquema `MudancaDeLigamentoDaEquipe` (`{ aPartirDe: Mes }`)
- Test: `apps/api/test/escala-desligada.test.ts`

**Interfaces:**
- **A migração:** a mesma forma da `equipe_desligada`, mais quem desligou.
  ```sql
  create table if not exists escala_desligada (
    id uuid primary key default gen_random_uuid(),
    escala_id uuid not null references escala (id) on delete cascade,
    unidade_id uuid not null references unidade (id),
    desde date not null check (extract(day from desde) = 1),
    ate date check (ate is null or ate > desde),
    desligada_por uuid references usuario (id)
  );
  create unique index if not exists escala_desligada_aberta on escala_desligada (escala_id, unidade_id) where ate is null;
  create index if not exists escala_desligada_unidade on escala_desligada (unidade_id);
  -- e o gatilho auditoria_registro, como na 0064
  ```
- **A herança (`candidatos`, `tipo === 'escala'`):**
  - Ganha a coluna `desligada`, verdadeira quando há linha em `escala_desligada` para a escala numa unidade `du` com `du.caminho @> alvo.caminho`, `desde <= $2::date` e `(ate is null or ate > $2::date)`.
  - O `apto` passa a incluir `and not desligada`. O encobrimento e o `paraLeitura` já tiram a herdada que não é apta.
  - Os outros tipos não mudam.
- **O contrato:** `LinhaEscala` ganha `desligada?: { desde: string /* aaaa-mm */; por: string | null /* a sigla da unidade de cima que desligou; nulo quando foi esta */ }`. Ele vem com qualquer desligamento aberto que alcance a unidade, inclusive o que começa num mês futuro (D3).
- **A lista:** `listaDeEscalas(c, u, mes?, opcoes: { comDesligadas?: boolean } = {})`.
  - Sem a opção, a lista é a de hoje: a desligada no mês não vem, e a que só desliga no futuro vem, com o campo.
  - Com a opção, a desligada também vem, com o campo.
  - A GET `/unidades/:u/escalas` liga a opção com `?comDesligadas=1`.
- **As rotas:** `POST /unidades/:u/escalas/:id/desligar` e `POST /unidades/:u/escalas/:id/religar`, com o corpo `{ aPartirDe }`.
  - `exigirPapel(c, u, GESTAO)`, sem `exigirSemTrava` (decisão 4).
  - A escala tem de ser herdada e estar entre as que a unidade vê no mês, isto é, `listaDeEscalas` com as desligadas. Senão, 404.
  - A escala própria dá 400.
  - O desligar grava `desligada_por` com o usuário.
  - O religar só fecha o desligamento aberto **desta** unidade (D4).
  - A resposta é a linha da escala como a unidade a vê.

- [ ] **Step 1: Escrever os testes que falham.** O cenário é fictício: o CBMPE (a raiz) com o "Ordinário CBMPE", o 2º GB e a 1ª SB com o "Ordinário 1ª SB" próprio, e uma unidade irmã da 1ª SB. O mês é dezembro de 2026, com `fixarHoje('2026-12-17')`. Os testes, um `it` cada:
  - `a migração cria a tabela, o índice do aberto e a auditoria`: confira o catálogo, como em `migracao-0064` se houver; senão, só a tabela e o índice.
  - `desligar na 1ª SB tira a escala herdada das leituras da 1ª SB e das de baixo, a partir do mês`:
    - depois do POST com `aPartirDe` '2026-12', `listaDeEscalas(1ª SB, '2026-12')` não traz o Ordinário CBMPE;
    - `escalasParaLeitura` e `idsParaLeitura('escala')` também não;
    - em '2026-11', a lista ainda traz a escala.
  - `a dona e a irmã continuam vendo a escala`: as listas do CBMPE e da irmã não mudam.
  - `com ?comDesligadas=1, a desligada vem com o campo`: `desligada: { desde: '2026-12', por: null }`. No 2º GB desligado, a lista da 1ª SB traz `por: '2º GB'`.
  - `desligar a partir de um mês futuro mantém a escala na lista ativa até lá` (D3).
  - `religar fecha o desligamento; religar no mesmo mês do começo o apaga` (D1).
  - `as recusas`:
    - a escala própria dá 400;
    - desligar duas vezes dá 409;
    - religar sem desligamento dá 409;
    - um mês passado dá 409;
    - religar na 1ª SB o que o 2º GB desligou dá 409 "Esta escala não está desligada nesta unidade.";
    - quem só tem nível de cadastro dá 403.
  - `a trava do assunto Escalas de cima não impede desligar nem religar`: com a trava do CBMPE ligada, os dois dão 200.
  - `os blocos do voluntariado deixam de ser cortados pelos turnos da escala desligada`:
    - um serviço que considera o voluntariado, só no Ordinário CBMPE, com turno das 7h às 19h;
    - `blocosDaSecao(1ª SB, '2026-12')` perde os cortes das 7h e das 19h depois de desligar;
    - em novembro, mantém os cortes.
  - `o registro guarda quem desligou e desde quando`: confira `desligada_por` e `desde`.
- [ ] **Step 2:** `pnpm --filter api test -- escala-desligada` → FAIL.
- [ ] **Step 3: Implementar** a migração, a coluna, a opção, as rotas e o contrato.
- [ ] **Step 4:**
  - `pnpm --filter api test -- escala-desligada`;
  - os vizinhos: `pnpm --filter api test -- cadastros-descem`, `pnpm --filter api test -- adaptacao`, `pnpm --filter api test -- blocos` e `pnpm --filter api test -- equipes`;
  - Esperado: PASS.
- [ ] **Step 5: Commit:** `6.322: a escala herdada se desliga só na unidade (migração 0136), e as leituras da herança a deixam de fora`.

### Task 2: O que já foi alocado continua aparecendo

**Files:**
- Test: `apps/api/test/escala-desligada-alocacoes.test.ts`
- Modify: só o que o teste mostrar que precisa. A expectativa é nenhum código, porque a Grade e o Efetivo do dia leem as alocações sem a herança (D2).

**Interfaces:**
- **Consumes:** a Task 1.

- [ ] **Step 1: Escrever os testes**, no cenário da Task 1, com uma alocação de dezembro no Ordinário CBMPE (na guarnição dele) feita antes de desligar:
  - `a alocação feita antes de desligar continua na linha da Grade do militar` (`montarGradeDoMes`).
  - `a alocação continua no Efetivo do dia daquele dia`, nos dois casos:
    - a guarnição está também no Ordinário 1ª SB;
    - a guarnição só existe no Ordinário CBMPE.

    Se o Efetivo do dia não a mostrar no segundo caso, a correção vai em `efetivo-do-dia.ts`: as guarnições das entradas do dia entram mesmo sem vínculo de escala ativa. É a única mudança de código que esta tarefa pode pedir; se houver, avise no resumo.
  - `remover a alocação pela Grade a tira de tudo`, pelo caminho de remover de hoje.
  - `o "Adicionar serviço neste dia" da Grade não oferece mais a escala desligada` (`opcoesDoDia`).
- [ ] **Step 2:** `pnpm --filter api test -- escala-desligada-alocacoes`. Se passar de primeira, prove a sensibilidade, por exemplo apagando a alocação antes da leitura, e anote no resumo.
- [ ] **Step 3: Commit:** `6.322: o que já foi alocado na escala desligada continua na Grade e no Efetivo do dia até ser removido`.

### Task 3: A tela Escalas

**Files:**
- Modify: `apps/web/src/api/escalas.ts`:
  - `consultaEscalasComDesligadas(unidadeId)`, com a chave `['escalas', unidadeId, 'com-desligadas']`;
  - `desligarEscala(unidadeId, id, aPartirDe)` e `religarEscala(unidadeId, id, aPartirDe)`, que invalidam `['escalas']`.
- Modify: `apps/web/src/routes/_app/escalas.tsx` (a lista usa `consultaEscalasComDesligadas`)
- Modify: `apps/web/src/routes/_app/escalas/$id.tsx` (as ações da herdada)
- Test: `apps/web/src/__testes__/escala-desligada.test.tsx`

**Interfaces:**
- **A lista:**
  - a desligada no mês corrente só aparece com "Mostrar desativadas", com a marca "Desligada aqui desde dez/2026" ou "Desligada pelo 2º GB desde dez/2026", no lugar do "desativada";
  - a que desliga num mês futuro fica na lista ativa, com "Desliga aqui a partir de jan/2027".
- **A ficha da herdada (`$id.tsx`):**
  - para o gestor ou o administrador (`ehGestorOuAdministrador(eu)`), o botão "Desligar nesta unidade" abre o campo do mês, que começa no mês corrente. A confirmação segue o mesmo padrão do `Item` de `EquipesDaUnidade.tsx`, com o mês e o botão de confirmar;
  - desligada por esta unidade, aparece "Religar", com o mesmo campo;
  - desligada por uma de cima, aparece só a frase da marca;
  - a escala própria não tem nenhum dos dois.
- **Os outros usos de `consultaEscalas`** ficam como estão: a Escala do mês, o lote da Grade, as Configurações da escala e os Turnos. A API não manda a desligada para eles.

- [ ] **Step 1: Ativar a skill `frontend-design:frontend-design`.** Siga o padrão do `Item` de `EquipesDaUnidade.tsx`; não há mockup.
- [ ] **Step 2: Escrever os testes que falham:**
  - `a herdada tem "Desligar nesta unidade"; confirmar com o mês manda o POST e a escala sai da lista`;
  - `a desligada aparece com "Mostrar desativadas" e a marca, e "Religar" manda o POST`;
  - `a desligada por uma de cima mostra a marca da sigla, sem botão`;
  - `a escala própria não tem o botão`;
  - `quem só tem nível de cadastro não vê os botões`;
  - `a que desliga num mês futuro fica na lista ativa com a marca`.
- [ ] **Step 3:** `pnpm --filter web test -- escala-desligada` → FAIL.
- [ ] **Step 4: Implementar.**
- [ ] **Step 5:**
  - `pnpm --filter web test -- escala-desligada`;
  - os vizinhos: `pnpm --filter web test -- escalas` e `pnpm --filter web test -- configuracoes`;
  - Esperado: PASS.
- [ ] **Step 6: Commit:** `6.322: a tela Escalas desliga e religa a escala herdada na unidade`.

### Task 4: Verificação final

- [ ] `pnpm test && pnpm typecheck`. Se a suíte inteira travar, rode os arquivos tocados e os vizinhos e diga o que rodou.
- [ ] `pnpm build:vercel` → exit 0.
- [ ] Conferir o merge com a `origin/main` por `git merge-tree`.
- [ ] Revisão do branch (Opus), com estes focos:
  - a coluna `desligada` em `candidatos`, contra a Review Focus;
  - a migração idempotente;
  - as rotas sem a trava;
  - as telas que usam `consultaEscalas` sem mudança.
