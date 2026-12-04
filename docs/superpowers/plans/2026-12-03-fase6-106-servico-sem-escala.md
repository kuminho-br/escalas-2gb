# 6.106: serviço sem escala e o turno que passa da meia-noite no Efetivo do dia — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Qualquer serviço pode ser marcado "Não usa escala nem guarnição" (o Expediente é só um deles); quem foi tirado de um serviço assim volta pelo painel do dia da Grade; o Efetivo do dia mostra esses serviços num bloco próprio; e o turno que começou no dia anterior aparece no dia seguinte como o trecho que continua.

**Architecture:**
- **Banco:** a migração `0074_servico_sem_escala.sql` cria `servico.sem_escala` e troca a exceção pelo nome ("expediente") no gatilho `alocacao_coerente` pela marca.
- **API:** o cadastro do serviço lê e grava a marca. O painel do dia oferece os serviços marcados como opção sem escala. O Efetivo do dia ganha o bloco `semEscala` e passa a ler o dia anterior para os turnos que passam da meia-noite.
- **Site:** a caixa no cadastro do serviço (Turnos), a opção no painel do dia e os dois desenhos novos do Efetivo do dia.

**Tech Stack:** Hono + Postgres (PGlite nos testes), React + TanStack Query, zod em `pacotes/contratos`, Vitest.

**Spec:** itens 109 e 83 do pool da VALIDAÇÃO (grupo F), com as decisões do usuário de 2 e 3/12/2026 em `docs/decisoes.md`; linha 6.106 do roadmap.

## Global Constraints

**A marca (item 109, decisão de 2/12):**
- No cadastro do serviço (tela Turnos), a caixa "Não usa escala nem guarnição". Ela substitui a exceção fixa no código: hoje o banco só deixa o serviço de nome "Expediente" ficar sem escala (migração 0043, gatilho reescrito na 0067).
- Qualquer serviço pode ter a marca. O Expediente da unidade nasce marcado (a migração marca os que existem), e no serviço fixo Expediente a caixa vem marcada e travada, porque a pré-escala do Adm depende dele (escolha da PLANEJAMENTO).
- A pré-escala continua lançando o expediente do Adm no serviço fixo Expediente, como hoje. A marca não muda a pré-escala.
- Uma alocação de serviço marcado não tem escala nem guarnição nem função. A alocação sem escala de um serviço sem a marca continua proibida pelo banco, com a frase "Este serviço usa escala: escolha a escala." (no lugar de "Só o serviço Expediente pode ficar sem escala").

**O caminho de volta (item 109):** no painel do dia da Grade, os serviços marcados que a unidade enxerga no mês aparecem como opção, cada turno uma opção, sem escolher escala. Lançar passa pelas mesmas conferências de hoje (choque, afastamento, voluntariado quando o tipo pede, cota quando o tipo pede). O expediente tirado pelo escalante volta por aqui; a pré-escala continua sem devolvê-lo ("o expediente que o escalante removeu não volta").

**O bloco do Efetivo do dia (item 109):** os serviços marcados aparecem num bloco próprio, "Sem escala", depois das guarnições e antes de "Alocados sem função". Um grupo por serviço e turno, na ordem de início; cada linha com a placa do militar e, na mesma linha, a seção dele (o rótulo da lotação da 6.92, `rotuloDaLotacao`). Só as alocações lançadas pela unidade do Efetivo.

**O turno que passa da meia-noite (item 83, decisão de 3/12):**
- No dia seguinte, a guarnição mostra o trecho que continua: das 00h até o fim do turno (ex.: "até 08h"), com a marca "vem do dia 30" (o dia do mês em que o serviço começou).
- Clicar nesse trecho leva ao Efetivo do dia em que o serviço começa. Ele não abre as ações de vaga nem de remoção no dia seguinte.
- A meta e as cotas contam só no dia do início: o trecho que continua não ativa a guarnição, não fecha vaga, não entra em "faltas" nem nas cotas restantes.
- Vale para as guarnições e para "Alocados sem função".

**Dados:** nenhum dado pessoal real; matrículas de teste no padrão de cada arquivo, nunca `990xxx-x`.

## Review Focus

1. **O Expediente de hoje continua funcionando depois da migração:** a pré-escala lança e o escalante tira, como antes. O teste fica na Task 1, com o banco migrado do zero.
2. **Serviço marcado depois de já ter alocações com escala:** as alocações antigas ficam como estão (a marca vale para o que se lança depois). O teste fica na Task 1.
3. **Turno de 24 h (07h–07h) e o de 12 h noturno (19h–07h)** no dia seguinte: o trecho é 00h–07h nos dois. O teste fica na Task 3.
4. **Virada do mês:** o turno do dia 30/11 aparece no Efetivo de 01/12, e o clique leva a 30/11. O teste fica na Task 3.
5. **O Efetivo do dia não fica mais lento:** o dia anterior entra na mesma consulta das entradas, não numa consulta por guarnição. O teste conta as consultas na Task 3.

---

### Task 1: A marca no banco e no cadastro do serviço

**Files:**
- Create: `apps/api/banco/migracoes/0074_servico_sem_escala.sql`
- Modify: `apps/api/src/cadastros/servicos.ts`, `apps/api/src/cadastros/adaptacao.ts` (a cópia leva a marca), `pacotes/contratos/src/servicos.ts`
- Modify: o formulário do serviço em `apps/web/src/componentes/configuracoes/` (a tela Turnos)
- Test: `apps/api/test/servicos.test.ts` (ou o arquivo de cadastro de serviços que já existe), `apps/api/test/pre-escala.test.ts`, o teste web do formulário de serviço

**Interfaces:**
- Produces: coluna `servico.sem_escala boolean not null default false`; campo `semEscala: boolean` no contrato do serviço (leitura e gravação).

- [ ] **Step 1: Testes que falham.**
  - Criar um serviço "Plantão de Sobreaviso" com `semEscala: true` e lançar uma alocação dele sem escala: aceita. O mesmo serviço sem a marca: recusa com "Este serviço usa escala: escolha a escala.".
  - O Expediente da carga de exemplo vem com `semEscala: true`, e o PATCH que tenta desmarcar no serviço fixo devolve 400 com "O Expediente não usa escala: a marca não sai.".
  - A pré-escala continua lançando o expediente do Adm (o teste de hoje passa sem mudar).
- [ ] **Step 2:** Rode e confira que falham. Run: `pnpm --filter api test -- servicos pre-escala`.
- [ ] **Step 3: Migração.** `alter table servico add column sem_escala boolean not null default false; update servico set sem_escala = true where lower(btrim(nome)) = 'expediente';` e recrie `alocacao_coerente` a partir da versão da 0067, trocando a condição pelo nome por `servico.sem_escala`. Confira com `git grep -n "lower(btrim(nome)) = 'expediente'" apps/api/banco` se outra função do banco depende do nome; se depender, troque pela marca na mesma migração.
- [ ] **Step 4: API e site.** O cadastro lê e grava `sem_escala`; a adaptação copia a marca; no formulário, a caixa "Não usa escala nem guarnição", marcada e travada no Expediente fixo, com a dica "Lançado direto no dia, sem escala nem guarnição.".
- [ ] **Step 5:** Rode `pnpm --filter api test -- servicos pre-escala adaptacao` e o teste web do formulário. Expected: PASS.
- [ ] **Step 6: Commit.** `git commit -am "6.106: a marca Não usa escala nem guarnição no cadastro do serviço"`

### Task 2: O painel do dia lança o serviço sem escala

**Files:**
- Modify: `apps/api/src/grade/dia.ts` (as opções do painel), `apps/api/src/escala/alocacoes.ts` (lançar com `escalaId` nulo quando o serviço é marcado), a rota de escalar em `apps/api/src/escala/rotas.ts`, `pacotes/contratos/src/grade.ts`
- Modify: `apps/web/src/componentes/grade/PainelDoDia.tsx`
- Test: `apps/api/test/grade-dia.test.ts`, `apps/api/test/escala-alocacao.test.ts`, `apps/web/src/__testes__/painel-do-dia-expediente.test.tsx`

**Interfaces:**
- Consumes: `servico.sem_escala` (Task 1).
- Produces: no painel do dia, as opções de serviço marcado com `escalaId: null` e `semEscala: true`; a rota de escalar aceita `escalaId` nulo só para serviço marcado.

- [ ] **Step 1: Testes que falham.**
  - Militar do Adm com o expediente tirado no dia 05: o painel do dia 05 oferece "Expediente A"; lançar grava a alocação sem escala, e o painel volta a mostrá-lo no expediente.
  - Lançar sem escala um serviço sem a marca: 400.
  - O lançamento confere o choque como hoje: com um Saldo no mesmo horário, a recusa é a de choque.
  - No site, a opção aparece no painel e, ao escolher, não pede escala nem guarnição.
- [ ] **Step 2:** Rode e confira que falham. Run: `pnpm --filter api test -- grade-dia escala-alocacao` e `pnpm --filter web test -- painel-do-dia-expediente`.
- [ ] **Step 3: Implemente.** As opções vêm dos serviços marcados que a unidade enxerga no mês (`escalasParaLeitura`/herança, como o resto do painel), um item por turno. O teto de consultas do painel em `grade-dia.test.ts` sobe no máximo 1.
- [ ] **Step 4:** Rode os mesmos testes. Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -am "6.106: o painel do dia põe de volta no serviço sem escala"`

### Task 3: O Efetivo do dia: o bloco "Sem escala" e o trecho que vem do dia anterior

**Files:**
- Modify: `apps/api/src/efetivo/efetivo-do-dia.ts`, `pacotes/contratos/src/efetivo-do-dia.ts`
- Modify: os componentes do Efetivo do dia em `apps/web/src/componentes/` (`Encaixe.tsx`, `Placa.tsx` e o painel que monta a tela) e a rota `efetivo-do-dia`
- Test: `apps/api/test/efetivo-do-dia.test.ts` (ou o arquivo do Efetivo que já existe), o teste web do Efetivo do dia

**Interfaces:**
- Produces:
  - `EfetivoDoDia.semEscala: { servico: { id: string; nome: string; cor: string }; inicio: string; fim: string; militares: { alocacaoId: string; militarId: string; posto: string; nomeGuerra: string; lotacao: string; motorista: boolean; cnh: ... }[] }[]`;
  - `AlocacaoNoTrecho.vemDoDia?: string` (`'YYYY-MM-DD'`) e o mesmo campo nas linhas de `semFuncao`.

- [ ] **Step 1: Testes que falham.**
  - Bloco: dois militares no Expediente A e um num serviço marcado "Sobreaviso": `semEscala` tem dois grupos, em ordem de início, e cada militar traz `lotacao` com o rótulo da 6.92.
  - Pronto B 19h–07h lançado em 30/11: no Efetivo de 01/12, a guarnição mostra o trecho 00:00–07:00 com `vemDoDia: '2026-11-30'`; `ativada`, `faltas`, `meta` e `cotas` de 01/12 saem iguais aos de um 01/12 sem esse serviço.
  - Turno de 24 h 07h–07h de 30/11: o trecho em 01/12 é 00:00–07:00.
  - O número de consultas do Efetivo do dia não cresce mais que 2 (o contador de `grade-dia.test.ts` serve de modelo).
- [ ] **Step 2:** Rode e confira que falham.
- [ ] **Step 3: Implemente na API.** As entradas do dia passam a trazer também, na mesma consulta, as alocações de `data - 1` cujo turno termina depois da meia-noite (`t.fim <= t.inicio`), com o intervalo cortado em 00h–fim e `vemDoDia`. Essas entradas só desenham a linha do tempo: ficam fora de `avaliarAtivacao`, de `faltas` e de `alocados`. O bloco `semEscala` lê as alocações do dia com `escala_id is null` e serviço marcado, da unidade.
- [ ] **Step 4: Implemente no site.** O trecho que continua aparece com a marca "vem do dia 30" e, ao clicar, navega para o Efetivo do dia do início. O bloco "Sem escala" fica depois das guarnições e antes de "Alocados sem função", com a seção na linha.
- [ ] **Step 5:** Rode `pnpm --filter api test -- efetivo` e `pnpm --filter web test -- efetivo`. Expected: PASS.
- [ ] **Step 6: Commit.** `git commit -am "6.106: o Efetivo do dia mostra o serviço sem escala e o turno que vem do dia anterior"`

### Task 4: Verificação e revisão

- [ ] **Step 1:** `pnpm test && pnpm typecheck && pnpm build:vercel`. Expected: saída 0.
- [ ] **Step 2:** No site local, com dados fictícios, em 1440, 768 e 390 px: tirar e pôr de volta o expediente pelo painel do dia; o bloco "Sem escala" no Efetivo; o trecho "vem do dia 30" em 01/12 e o clique.
- [ ] **Step 3:** Revisão final no Opus medium; corrija os críticos e importantes, cada um com um teste.
- [ ] **Step 4:** Envie a branch `fase6-106-servico-sem-escala` à PLANEJAMENTO, com o resumo, as escolhas e o que ficou de fora. Não aplique a migração 0074 no banco real.

## Fora desta entrega

- A pré-escala continua só com o Expediente fixo; outros serviços marcados são lançados à mão.
- O resumo do dia (grupo I, 6.110) conta o Expediente em Ordinário; não depende desta entrega.
