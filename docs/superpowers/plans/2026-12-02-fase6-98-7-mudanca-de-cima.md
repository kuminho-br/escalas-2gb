# 6.98.7: a mudança de cima (forçar ou só avisar) — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** quando a unidade dona muda um serviço, uma guarnição ou uma escala que uma unidade de baixo adaptou, a mudança é avisada a essa unidade. O gestor da dona pode forçar a mudança: o item fica travado e as adaptações ficam guardadas, até a unidade voltar a usá-las depois que a trava sair.

**Architecture:** três tabelas novas (0068). `registrarMudanca` é chamada pelas rotas que gravam o item, e só grava quando há adaptação aberta embaixo. Forçar marca a trava do item (a da 6.98.6) e abre uma guarda em cada adaptação. A guarda entra na função `adaptacao_cede` da 0067, que já é usada pelo encobrimento (`candidatos`) e pelas funções `*_em_vigor`. Assim, nenhuma leitura do mês precisa mudar.

**Tech Stack:** Hono + Postgres (PGlite nos testes), zod (`pacotes/contratos`), React + TanStack Query, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-01-heranca-de-configuracoes-design.md` (parte 6.98.7, decisões 11 e 19 da ideia `docs/ideias/heranca-de-configuracoes.md`). Base: o código da 6.98.6 (`apps/api/src/cadastros/adaptacao.ts`, `heranca.ts`, `travas/travas.ts`, `0067_adaptacao.sql`).

## Escolhas deste plano (da PLANEJAMENTO)

1. **O padrão é avisar.** Toda gravação no item de origem com adaptação aberta embaixo vira uma "mudança" e um aviso para cada adaptação. Forçar é um passo a mais, na ficha da dona, sobre a última mudança do item. Por isso as rotas de gravação não mudam de corpo nem de resposta.
2. **Forçar = trava do item + guarda das adaptações.** A decisão 19 fala em "se a trava sair", e por isso forçar marca a trava do item na dona (se o item e o tema ainda não estiverem travados lá). Quem não pode travar (o auxiliar administrativo, decisão 18) também não força: a mudança dele fica só avisada.
3. **A guarda começa no mês seguinte ao de forçar**, como a trava da 6.98.6, e nunca esconde mês com lançamento na adaptação: vale a mesma regra de `copia_com_dados`.
4. **Diferença para a trava comum.** Pela trava comum (6.98.6, decisão 9), a adaptação volta sozinha quando a trava sai. Na mudança forçada (decisão 19), ela fica guardada até a unidade escolher "Voltar a usar a adaptação", e isso só pode ser feito sem trava.
5. **Agrupamento:** as gravações da mesma pessoa, no mesmo item e no mesmo dia (hora de Recife) formam uma mudança só, enquanto ela não tiver sido forçada. O "o que mudou" vai somando os trechos, sem repetir, e o aviso volta a "não lido".
6. **O aviso vai só para a adaptação direta** (`adapta_id = item`). A adaptação de uma adaptação não recebe aviso da origem de duas unidades acima. Ela recebe aviso só quando a unidade do meio muda a cópia dela.
7. **Fora, de propósito:** a importação (não registra mudança), os blocos do voluntariado (assunto voluntariado, que não desce) e o aviso fora da ficha e das listas (painel, e-mail).

## Global Constraints

- Migração `apps/api/banco/migracoes/0068_mudanca_de_cima.sql`: idempotente, numa transação só, sem prefixo do esquema. O teste roda a migração duas vezes.
- Nenhum id gravado muda. Mês com lançamento na adaptação continua com ela. O escalante nunca é bloqueado: nada nesta entrega recusa gravação na Escala do mês.
- O administrador nunca é travado (como na 6.98.2) e pode forçar.
- Dados de teste fictícios. Matrícula de teste `100xxx-x`, nunca `990xxx-x`.
- Mês no formato `aaaa-mm`, com o mês por extenso via `mesPorExtenso`. Data do aviso em `dd/mm/aaaa`.
- Textos exatos (copiar como estão):
  - `MSG_SO_O_GESTOR_FORCA = 'Só o gestor força a mudança. Ela foi avisada às unidades de baixo.'`
  - `MSG_SO_A_ULTIMA = 'Só a última mudança do item pode ser forçada.'`
  - `MSG_JA_FORCADA = 'Esta mudança já foi forçada.'`
  - `MSG_NAO_GUARDADA = 'Esta adaptação não está guardada.'`
  - `MSG_VOLTA_NO_MES = 'A adaptação volta a valer a partir deste mês ou de um mês seguinte.'`
  - trava sobre a origem: `` `O cadastro de cima continua travado por ${sigla}. Para voltar a usar a adaptação, a trava precisa sair.` ``
  - lançamento: `` `Já há escala lançada com o cadastro de cima em ${mesPorExtenso(m)}. A adaptação pode voltar a valer a partir de ${mesPorExtenso(somarMeses(m, 1))}.` ``
  - O que mudou (`oQue`), por rota:
    - `'os dados'`: PATCH do item;
    - `'a situação'`: POST `.../situacao`;
    - `'os turnos'`: POST `/servicos/:id/turnos`, PATCH e DELETE `/turnos/:id`;
    - `` `a versão de ${mesPorExtenso(mes)}` ``: PUT `/guarnicoes/:id/versoes/:mes`;
    - `'os serviços'`: PUT `/escalas/:id/servicos`;
    - `` `os vínculos de ${mesPorExtenso(mes)}` ``: PUT `/escalas/:id/vinculos/:mes`;
    - `` `a ordem de ${mesPorExtenso(mes)}` ``: PUT `/escalas/:id/ordem/:mes`.

## Review Focus

1. **Mês já lançado com a adaptação depois de forçar:** ele continua com a adaptação, na Escala do mês e na Grade. O teste é `forçar não esconde o mês lançado com a adaptação`, na T1.
2. **A trava sai e a unidade não reativa:** a adaptação continua guardada, e vale o item de cima. Teste `sem a trava, a guarda continua até a unidade voltar`, na T1.
3. **Dez edições seguidas do gestor** (turno a turno) geram um aviso só por adaptação. Teste `gravações do mesmo dia somam numa mudança`, na T2.
4. **Desfazer uma adaptação guardada antes de ela começar:** a cópia é apagada e não sobra guarda nem aviso órfão. Teste `desfazer apaga a guarda e os avisos da cópia`, na T3.
5. **O auxiliar administrativo da dona edita uma escala adaptada embaixo:** ele avisa, mas não vê "Forçar a mudança", e a API devolve 403. Teste `o auxiliar avisa e não força`, na T3.

---

### Task 1: a migração 0068 e a guarda no que vale no mês

**Files:**
- Create: `apps/api/banco/migracoes/0068_mudanca_de_cima.sql`
- Test: `apps/api/test/mudanca-de-cima-banco.test.ts`

**Interfaces:**
- Produz as tabelas abaixo.
  - `mudanca_de_cima`, para a mudança na dona:
    - `id uuid pk default gen_random_uuid()`
    - `assunto text not null check in ('servicos','guarnicoes','escalas')`
    - `item_id uuid not null`
    - `unidade_id uuid not null references unidade`
    - `o_que text[] not null`
    - `modo text not null default 'avisar' check in ('avisar','forcar')`
    - `feita_por uuid not null references usuario`
    - `feita_em timestamptz not null default now()`
    - `forcada_por uuid references usuario`
    - `forcada_em timestamptz`
    - check `(modo = 'forcar') = (forcada_em is not null)`
    - índice `(item_id, feita_em desc)`
  - `aviso_de_mudanca`, com a `unidade_id` da cópia:
    - `id uuid pk`
    - `mudanca_id uuid not null references mudanca_de_cima on delete cascade`
    - `adaptacao_id uuid not null`
    - `unidade_id uuid not null references unidade`
    - `lido_em timestamptz`
    - `lido_por uuid references usuario`
    - `unique (mudanca_id, adaptacao_id)`
    - índice parcial `(adaptacao_id) where lido_em is null`
  - `adaptacao_guardada`:
    - `id uuid pk`
    - `assunto text not null` (mesmo check)
    - `adaptacao_id uuid not null`
    - `unidade_id uuid not null references unidade`
    - `mudanca_id uuid not null references mudanca_de_cima`
    - `desde date not null`
    - `ate date`
    - as checks de dia 1 e `ate >= desde`, como na 0067
    - índice único `(adaptacao_id) where ate is null`
  - Auditoria nas três tabelas, com o gatilho `auditoria_registro` igual ao da `trava` (0065).
- Produz `adaptacao_guardada_no_mes(p_assunto text, p_copia uuid, p_mes date) returns boolean`. É verdadeira quando existe guarda da cópia com `desde <= mes` e `ate` nulo ou `>= mes`, e o mês não tem dados na cópia (`mes_com_dados(p_assunto, p_copia, <unidade da cópia>, p_mes, false)` é falso).
- Substitui `adaptacao_cede(p_assunto, p_copia, p_origem, p_unidade, p_mes)`, com a mesma assinatura e o corpo da 0067 `or adaptacao_guardada_no_mes(p_assunto, p_copia, p_mes)`. Com isso, `candidatos` (apto) e as funções `*_em_vigor` passam a respeitar a guarda sem mudança no TypeScript.

- [ ] **Step 1: Escrever os testes que falham** em `mudanca-de-cima-banco.test.ts`. Use o roteiro de `adaptacao-banco.test.ts`: GB com serviço Pronto e 1ª SB com a adaptação desde o mês M.
  - `a migração roda duas vezes`
  - `com a guarda aberta desde M+1, servico_em_vigor devolve a origem em M+1 e a cópia em M`
  - `forçar não esconde o mês lançado com a adaptação`: com uma alocação da cópia em M+1, `servico_em_vigor` devolve a cópia em M+1.
  - `sem a trava, a guarda continua até a unidade voltar`: trava do item marcada e retirada, guarda aberta, e `servico_em_vigor` em M+3 devolve a origem.
  - `guarda fechada (ate = M+2) devolve a cópia em M+3`
  - O mesmo para `guarnicao_em_vigor` e `servicos_da_escala`, um caso cada.
- [ ] **Step 2:** Rodar `pnpm --filter api test mudanca-de-cima-banco`. Esperado: FAIL, porque as tabelas não existem.
- [ ] **Step 3:** Escrever a 0068 pelo Interfaces.
- [ ] **Step 4:** Rodar de novo. Esperado: PASS. Rodar também `adaptacao-banco` e `adaptacao-no-mes`, que devem continuar PASS.
- [ ] **Step 5:** Commit `6.98.7: a migração da mudança de cima e a guarda da adaptação no que vale no mês`.

### Task 2: registrar a mudança e avisar

**Files:**
- Create: `apps/api/src/cadastros/mudanca.ts`
- Modify:
  - `apps/api/src/cadastros/servicos.ts`: as rotas PATCH, situacao, turnos (POST), PATCH `/turnos/:id` e DELETE `/turnos/:id`.
  - `apps/api/src/cadastros/guarnicoes.ts`: as rotas PATCH, situacao e PUT `versoes/:mes`.
  - `apps/api/src/cadastros/escalas.ts`: as rotas PATCH, situacao, PUT `servicos` e PUT `vinculos/:mes`.
  - `apps/api/src/escala/rotas.ts`: a rota PUT `/escalas/:id/ordem/:mes`.
- Test: `apps/api/test/mudanca-de-cima.test.ts`

**Interfaces:**
- Produz `registrarMudanca(tx: Consulta, tipo: Herdavel, itemId: string, oQue: string, usuarioId: string): Promise<void>`.
  - As cópias que entram são as com `adapta_id = itemId` e `adaptacao_ate` nulo ou maior ou igual ao mês de hoje. Sem nenhuma, a função não faz nada.
  - Se já existe uma mudança do mesmo item, da mesma pessoa e do mesmo dia de Recife com `modo = 'avisar'`:
    - acrescenta `oQue` ao `o_que`, sem repetir;
    - atualiza `feita_em`;
    - faz o upsert dos avisos (`on conflict (mudanca_id, adaptacao_id) do update set lido_em = null, lido_por = null`).
  - Se não existe, cria a mudança, com `unidade_id` = a dona do item, e um aviso por cópia.
- A chamada fica na mesma transação da gravação, quando a rota já usa `comUsuario`. Quando não usa, a rota passa a usar.
- A rota chama a função só depois de a gravação dar certo. Se a gravação foi recusada (trava, validação), nada é registrado.

- [ ] **Step 1: Testes que falham** em `mudanca-de-cima.test.ts`:
  - `mudar o item sem adaptação embaixo não registra nada`
  - `mudar os turnos do Pronto avisa a 1ª SB, com o que mudou "os turnos"`
  - `gravações do mesmo dia somam numa mudança`: três PATCH em turnos mais um PATCH no serviço dão uma mudança só, com `o_que = ['os turnos', 'os dados']` e um aviso não lido.
  - `aviso lido volta a não lido com nova gravação no mesmo dia`
  - `mudança no dia seguinte é outra mudança` (com `fixarHoje()`)
  - `a adaptação desfeita antes de hoje não recebe aviso`
  - Um caso por rota da lista de `oQue`, conferindo o texto exato.
- [ ] **Step 2:** Rodar `pnpm --filter api test mudanca-de-cima`. Esperado: FAIL.
- [ ] **Step 3:** Implementar `registrarMudanca` e as chamadas nas rotas.
- [ ] **Step 4:** Rodar de novo (PASS), e depois `pnpm --filter api test` inteiro.
- [ ] **Step 5:** Commit `6.98.7: a mudança no item de cima fica registrada e avisa as unidades que o adaptaram`.

### Task 3: forçar, voltar a usar, "ciente" e as fichas

**Files:**
- Modify:
  - `apps/api/src/cadastros/mudanca.ts`: as rotas.
  - `apps/api/src/cadastros/adaptacao.ts`: `adaptacaoNaFicha`, `apagar` e a rota de voltar a usar.
  - `apps/api/src/cadastros/heranca.ts`: `COLUNAS_DA_ADAPTACAO` e `marcasDaAdaptacao`.
  - `apps/api/src/rotas-do-sistema.ts`.
  - `pacotes/contratos/src/adaptacao.ts`.
- Test: `apps/api/test/mudanca-de-cima.test.ts` (continua)

**Interfaces:**
- **`POST /mudancas/:id/forcar`**, sem corpo, devolve `{ id }`.
  - 404 se a mudança não existe.
  - 403 com `MSG_SO_O_GESTOR_FORCA` sem `podeTravar(dona, assunto)`. O administrador pode.
  - 409 com `MSG_SO_A_ULTIMA` se não é a mudança mais recente do item.
  - 409 com `MSG_JA_FORCADA` se já foi forçada.
  - Numa transação:
    1. Passa o `modo` para `forcar` e preenche `forcada_por` e `forcada_em`.
    2. Se a dona não tem trava ativa do item nem do tema, insere a trava do item com `marcada_por` = quem forçou.
    3. Abre uma guarda em cada cópia com aviso nesta mudança, com `desde` = o mês seguinte ao de hoje. A cópia que já tem guarda aberta fica como está.
- **`POST /servicos|guarnicoes|escalas/:id/voltar-a-usar-adaptacao`**, com corpo `VoltarAUsarAdaptacao = z.object({ desde: Mes })`, sobre a cópia. Devolve `{ id }`.
  - 404 se o item não existe.
  - `exigirPapel(CADASTRO)` na unidade da cópia.
  - 400 com `MSG_NAO_E_ADAPTACAO` (o da 6.98.6) se o item não é uma adaptação.
  - 409 com `MSG_NAO_GUARDADA` se não há guarda aberta.
  - 400 com `MSG_VOLTA_NO_MES` se `desde` é anterior ao mês de hoje.
  - 409 com a frase da trava quando `travasSobreOItem(banco, unidadeDaCopia, origemId, assunto)` acha trava.
  - 409 com a frase do lançamento quando `ultimoMesLancado(tipo, origemId, unidadeDaCopia, desde)` acha um mês. Exportar a função de `adaptacao.ts`.
  - Se `desde <= guarda.desde`, apaga a guarda. Se não, a guarda passa a ter `ate = desde - 1 mês`.
- **`POST /avisos-de-mudanca/:id/ciente`**, devolve `{ id }`.
  - `exigirPapel(CADASTRO)` na `unidade_id` do aviso.
  - Preenche `lido_em` e `lido_por`. Repetir não dá erro.
- **`apagar`** (6.98.6) também apaga os avisos e as guardas da cópia.
- **`NaFicha`** ganha, só quando há o que dizer:
  - `abaixo?: { unidades: { sigla: string; guardadaDesde: string | null }[]; ultimaMudanca: { id: string; oQue: string[]; feitaEm: string /* aaaa-mm-dd */; forcada: boolean; podeForcar: boolean } | null }`. Vai na ficha lida pela dona e lista as cópias diretas abertas ou futuras.
  - `mudancaDeCima?: { avisoId: string; de: string /* sigla da dona da origem */; oQue: string[]; feitaEm: string; forcada: boolean }`. É o aviso não lido mais recente da cópia.
  - `guardadaPorMudanca?: { desde: string; travadaPor: string | null; podeVoltar: boolean }`. É a guarda aberta da cópia. `podeVoltar` exige que não haja trava e que quem lê tenha CADASTRO na unidade.
- **Listas:**
  - `COLUNAS_DA_ADAPTACAO` traz `"mudouEmCima"`, que diz se existe aviso não lido da cópia, e `"guardadaDesde"`, a guarda aberta (`aaaa-mm`).
  - `marcasDaAdaptacao` devolve `mudouEmCima: true` quando é o caso.
  - Quando a guarda já começou no mês da lista, `marcasDaAdaptacao` também devolve `guardadoPor` = a sigla da origem. Assim a marca "guardado" da 6.98.6 serve aqui também.

- [ ] **Step 1: Testes que falham:**
  - `forçar marca a trava do item na dona e guarda as adaptações a partir do mês seguinte`
  - `forçar com o tema travado na dona não cria trava do item`
  - `o auxiliar avisa e não força`: o auxiliar recebe 403 com a frase exata, e a mudança dele foi registrada.
  - `só a última mudança se força` e `forçar duas vezes é 409`
  - `voltar a usar sob trava é recusado com a sigla`
  - `sem a trava, voltar a usar a partir do mês fecha a guarda e a cópia vale de novo` (confere por `servico_em_vigor`)
  - `voltar a usar com escala lançada na origem é recusado com o mês seguinte`
  - `ciente marca o aviso como lido`, e a ficha deixa de trazer `mudancaDeCima`
  - `desfazer apaga a guarda e os avisos da cópia`
  - `a ficha da dona traz abaixo com as siglas e a última mudança` e `a ficha da cópia traz mudancaDeCima e guardadaPorMudanca`
  - `a lista marca mudouEmCima e guardado`
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** PASS, com o `pnpm --filter api test` inteiro.
- [ ] **Step 5:** Commit `6.98.7: a dona força a mudança, e a unidade fica ciente e volta a usar a adaptação`.

### Task 4: as telas

Ativar a skill `frontend-design:frontend-design`. Os textos abaixo são exatos, e o arranjo é da DESENVOLVIMENTO, no padrão de `componentes/Adaptacao.tsx`.

**Files:**
- Modify:
  - `apps/web/src/componentes/Adaptacao.tsx`: os componentes `AdaptadoAbaixo`, `MudancaDeCima` e `VoltarAUsar`, usados dentro de `AvisosDaAdaptacao` e `AcoesDoItem`.
  - `apps/web/src/api/adaptacao.ts`.
  - `apps/web/src/componentes/MarcaDeHerdado.tsx`: a marca "mudou em cima".
- Test: `apps/web/src/__testes__/mudanca-de-cima.test.tsx`

**Os textos, na ficha da dona** (`abaixo`):
- Sempre: "Adaptado por 1ª SB e 2ª SB." As siglas vêm separadas por vírgula, com "e" antes da última. A unidade com guarda leva " (guardada)" depois da sigla.
- Com a última mudança só avisada: "A mudança de 02/12/2026 (os turnos e os dados) foi avisada a elas. As adaptações continuam valendo." O "o que mudou" vem separado por vírgula, com "e" antes do último trecho.
  - Com `podeForcar`, aparece o botão "Forçar a mudança".
  - O botão abre a confirmação, com o título "Forçar a mudança", o texto "O item fica travado para as unidades de baixo, e as adaptações ficam guardadas a partir de janeiro de 2027. Os meses já lançados não mudam. Elas só voltam a usar a adaptação depois que a trava sair." e os botões "Forçar" e "Cancelar".
- Com a última mudança forçada: "A mudança de 02/12/2026 foi forçada. As adaptações estão guardadas a partir de janeiro de 2027."

**Os textos, na ficha da cópia:**
- Com `mudancaDeCima` só avisada: "GB mudou o Pronto em 02/12/2026 (os turnos). A sua adaptação continua valendo." Com o botão "Ciente".
- Com `mudancaDeCima` forçada: "GB forçou a mudança no Pronto em 02/12/2026 (os turnos)." Com o botão "Ciente".
- Com `guardadaPorMudanca`: "A sua adaptação está guardada a partir de janeiro de 2027. Vale o Pronto de GB."
  - Com trava: "Para voltar a usar a adaptação, a trava de GB precisa sair."
  - Com `podeVoltar`: o botão "Voltar a usar a adaptação". Ele abre a confirmação com o título "Voltar a usar a adaptação", o campo "A partir de" (mês) e os botões "Voltar a usar" e "Cancelar".
  - O mês já vem preenchido com o maior entre o mês de hoje e o `desde` da guarda.
  - Os erros da API aparecem no campo.

**Na lista:** a marca "mudou em cima" fica ao lado de "adaptado de GB" quando `mudouEmCima` é verdadeiro.

Depois de forçar, de "Ciente" e de voltar a usar, o site recarrega as consultas como já faz na adaptação.

- [ ] **Step 1: Testes que falham** em `mudanca-de-cima.test.tsx`:
  - `a dona vê quem adaptou e força com confirmação`
  - `sem podeForcar não aparece Forçar`
  - `a cópia vê o aviso e marca ciente`
  - `a cópia guardada com trava não oferece voltar`
  - `a cópia guardada sem trava volta a usar a partir do mês`
  - `a lista mostra mudou em cima`
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** PASS.
- [ ] **Step 5:** Conferir as telas em 1440, 768 e 390 px, no PGlite local com dados fictícios.
- [ ] **Step 6:** Commit `6.98.7: as fichas avisam a mudança de cima, a dona força e a unidade volta a usar a adaptação`.

### Task 5: verificação, revisão e envio

- [ ] `pnpm test && pnpm typecheck && pnpm build:vercel`, todos com saída 0.
- [ ] No diff, nenhuma matrícula `990` e nenhum `.env`. A única migração é a 0068.
- [ ] Revisão final do branch com o Opus medium (model explícito). Corrigir os Critical e os Important, cada um com um teste que falhava antes.
- [ ] Push da branch `fase6-98-7-mudanca-de-cima`. Mandar à PLANEJAMENTO o resumo: as escolhas (com o custo, se erradas), o que ficou de fora de propósito e os minors adiados.
