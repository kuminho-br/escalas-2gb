# 6.103, 6.104 e 6.105: sobras da 6.95, o poder da competência que sobe e o voluntário PJES — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** O poder da competência passa a subir na hierarquia e a não descer (6.104). As sobras da 6.95 ficam resolvidas (6.103): o painel da busca mostra tudo, o externo sem vínculo fica marcado, "De outras unidades" não oferece quem já está no alcance, a busca não perde ninguém e o mapa do lote fica rápido. A regra do voluntário passa a valer para todo serviço do tipo PJES, e o atributo passa a se chamar "voluntário PJES" (6.105).

**Architecture:**
- **6.104:** inverte a comparação de caminho que liga quem tem nível de acesso à unidade dona da competência, nos três lugares em que ela aparece (`acesso.ts`, `alcance-de-escalas.ts` e a lista de competências). O alcance não muda.
- **6.103:** são ajustes locais no painel do dia, na Grade, na busca e na Consulta. O mapa do lote passa a ler uma vez por mês o que hoje lê a cada dia.
- **6.105:** a elegibilidade confere só pelo tipo do serviço, e o atributo é renomeado em tudo.
- **Banco:** uma migração, a `0073_voluntario_pjes.sql`, que só renomeia a coluna `militar.voluntario_jes`. A 6.103 e a 6.104 não mexem no banco.

**Tech Stack:** Hono + Postgres (PGlite nos testes), React + TanStack Query, zod em `pacotes/contratos`, Vitest.

**Spec:**
- Decisões do usuário de 3/12/2026 em `docs/decisoes.md`.
- Item "Sem herança" e seção 4 de `docs/superpowers/specs/2026-11-30-estrutura-e-competencias-design.md`.
- Linhas 6.103 e 6.104 do roadmap.
- O plano anterior, `2026-12-03-fase6-95-efetivo-pelo-alcance.md`, dá o contexto da 6.95.

## Global Constraints

**A regra da 6.104 (decisão de 3/12):**
- O **poder** da competência é de quem tem nível de acesso na unidade dona ou numa unidade **acima** dela. Ele não desce: quem tem nível numa unidade abaixo da dona não ganha nada.
- O **alcance** não muda: a unidade fixa, mais as de baixo quando "e as de baixo" está marcado.
- A hierarquia não muda: o nível de acesso age sobre a unidade e as de baixo, em todos os assuntos.
- No banco real, a competência Escalas com alcance na DA está cadastrada na 1ª SB, e a Divisão de Operações não tem nenhuma. Com a 6.104, a DivOp passa a tê-la sem cadastro, e a 1ª SB não perde nada.

**A Grade das unidades de cima:** a Grade (e a pré-escala) de uma unidade U usa as competências Escalas de U e das unidades abaixo de U.

**Duas unidades com a DA no alcance:** a primeira que gerar a pré-escala leva o expediente, e é assim mesmo, porque a pré-escala só automatiza o que o escalante faria à mão. Nada muda nesse ponto.

**Busca da Grade (decisão de 3/12):**
- O painel de quem a busca acha mostra o afastamento, com o motivo, a disponibilidade marcada e o voluntariado, como para qualquer outro.
- A linha "Achados pela busca" mostra os afastamentos e as horas pedidas.
- Escalar continua exigindo trazer o militar como Externo: a linha continua com todos os dias em `foraDoVinculo`.

**Textos exatos:**
- Na lista de competências: `vem ${artigoDaSigla(sigla)} ${sigla}`, com `artigoDaSigla(s) = /^\d+º/.test(s) ? 'do' : 'da'`.
- Lista de competências vazia: "Esta unidade não tem competência própria nem das unidades de baixo."
- Em "De outras unidades", para quem está no alcance: "Já pode ser escalado aqui."

**Limites:**
- O painel do dia continua com o teto atual de consultas (42 no Pronto, 44 no Adm, em `grade-dia.test.ts`).
- O mapa do lote faz no máximo `2 × dias + 12` consultas.

**O voluntário PJES (6.105, decisão de 3/12):** a regra é do tipo de serviço PJES, não do serviço JES. O tipo é ordinário, PJES ou diária. A diária não exige o atributo. O nome em tudo é "voluntário PJES", e a planilha usa o cabeçalho `VOLUNTÁRIO PJES`.

**Dados:** nenhum dado pessoal real. As matrículas de teste seguem o padrão de cada arquivo, e nada usa `990xxx-x`.

## Review Focus

1. **O auxiliar administrativo da 1ª SB** (dona da competência Escalas com alcance na DA) continua escalando o Adm da DA depois da 6.104. É a regressão que pararia o piloto. O teste fica na Task 1.
2. **Quem só tem nível numa irmã ou numa filha da dona** (2ª SB; uma unidade abaixo da 1ª SB) não ganha a competência. Quem tem nível na DivOp ou no 2º GB ganha. O teste fica na Task 1.
3. **A competência com `ate` no passado** não sobe: a DivOp perde junto com a dona. O teste fica na Task 1.
4. **Mapa do lote no 1º e no último dia do mês,** com alocação no último dia do mês anterior e no 1º do seguinte (o turno que passa da meia-noite). Célula a célula, o mapa sai igual ao de hoje. O teste fica na Task 5.
5. **Busca da Grade com mais de 200 militares de mesmo nome de guerra** na Grade do mês e um só fora dela: a busca acha esse um. O teste fica na Task 3.

---

### Task 1: O poder da competência sobe e não desce (6.104, API)

**Files:**
- Modify: `apps/api/src/acesso.ts`. Em `podeNoAssunto` (o `exists` da competência) e em `alcancesDe` (o `join unidade uk`), troque `uk.caminho @> n.caminho` por `n.caminho @> uk.caminho`.
- Modify: `apps/api/src/escala/alcance-de-escalas.ts`. Em `competenciasDeEscalas`, troque `uk.caminho @> u.caminho` por `u.caminho @> uk.caminho`. Em `noAlcanceNoPeriodo`, troque `na_uk.caminho @> na_u.caminho` por `na_u.caminho @> na_uk.caminho`. Reescreva o comentário do topo: "Vale a competência do assunto `escalas` da própria unidade ou de uma de baixo".
- Modify: `apps/api/src/cadastros/competencias.ts`, em `competenciasDaUnidade`:
  - troque `da.caminho @> u.caminho` por `u.caminho @> da.caminho`;
  - ordem: a própria primeiro, depois `nivel` crescente (a de baixo mais próxima antes), depois a ordem dos assuntos, depois `desde` decrescente;
  - os comentários do topo e da função passam a falar em "as de baixo".
- Modify: `pacotes/contratos/src/estrutura.ts`:
  - no comentário de `CompetenciaDaUnidade`, `daUnidadeId` é "a unidade que a tem (a própria ou uma de baixo)";
  - acrescente `export const artigoDaSigla = (sigla: string): 'do' | 'da' => (/^\d+º/.test(sigla) ? 'do' : 'da');`.
- Modify: `apps/api/src/escala/alcance-de-escalas.ts`. `nomeDoGrupoDoAlcance` passa a usar `artigoDaSigla`.
- Test: `apps/api/test/acesso-por-competencia.test.ts`, `apps/api/test/competencias.test.ts`, `apps/api/test/alcance-de-escalas.test.ts`. Ajuste também os testes que hoje contam com a herança para baixo: `travas.test.ts`, `publicacoes.test.ts`, `pre-escala-expediente.test.ts`, `missoes-alcance.test.ts`, `registros-alheios.ts`. Em cada um, troque o cenário para a dona ser a unidade de baixo, sem mudar o que o teste quer provar.

**Interfaces:**
- Consumes: nada novo.
- Produces:
  - as assinaturas de `podeNoAssunto`, `alcancesDe`, `competenciasDeEscalas`, `alcancesDeEscalas`, `noAlcance`, `noAlcanceNoDia`, `noAlcanceNoPeriodo` e `competenciasDaUnidade` ficam iguais;
  - `artigoDaSigla(sigla: string): 'do' | 'da'` em `contratos`.

- [ ] **Step 1: Escreva os testes que falham** em `acesso-por-competencia.test.ts`, com a árvore 2º GB → DivOp → 1ª SB → (uma unidade abaixo da 1ª SB) e 2º GB → DivOp → 2ª SB, e 2º GB → DA. A competência Escalas é da 1ª SB, com alcance na DA, `inclui_abaixo` ligado e `desde` no passado.

```ts
it('o poder da competência sobe: quem tem nível na dona, na DivOp ou no 2º GB pode em Escalas sobre a DA', async () => {
  for (const pessoa of [auxiliar1aSb, gestorDivOp, gestorGb]) expect(await podeNoAssunto(banco, pessoa, 'escalas', { unidadeId: da }, hoje)).toBe(true);
});
it('o poder não desce nem vai para a irmã: quem tem nível só abaixo da 1ª SB ou na 2ª SB não pode em Escalas sobre a DA', async () => {
  for (const pessoa of [auxiliarAbaixoDa1aSb, auxiliar2aSb]) expect(await podeNoAssunto(banco, pessoa, 'escalas', { unidadeId: da }, hoje)).toBe(false);
});
it('a competência encerrada não sobe', async () => {
  // a mesma competência com ate = ontem
  expect(await podeNoAssunto(banco, gestorDivOp, 'escalas', { unidadeId: da }, hoje)).toBe(false);
});
it('alcancesDe traz a DA como competência para o gestor da DivOp e nada para o auxiliar abaixo da 1ª SB', async () => {
  expect(await alcancesDe(banco, gestorDivOp, 'escalas', hoje)).toContainEqual({ unidadeId: da, incluiAbaixo: true, origem: 'competencia' });
  expect((await alcancesDe(banco, auxiliarAbaixoDa1aSb, 'escalas', hoje)).some((a) => a.unidadeId === da)).toBe(false);
});
```

Em `competencias.test.ts`:

```ts
it('a lista da DivOp traz a competência da 1ª SB (de baixo, não própria) e a lista da unidade abaixo da 1ª SB não traz', async () => {
  const daDivOp = await competenciasDaUnidade(banco, divOp, hoje);
  expect(daDivOp).toContainEqual(expect.objectContaining({ daUnidadeId: sb1, daUnidadeSigla: '1ª SB', propria: false, alcanceUnidadeId: da }));
  expect((await competenciasDaUnidade(banco, abaixoDa1aSb, hoje)).some((k) => k.daUnidadeId === sb1)).toBe(false);
});
```

Em `alcance-de-escalas.test.ts`:

```ts
it('a Grade da DivOp usa a competência Escalas da 1ª SB; a da unidade abaixo da 1ª SB não usa', async () => {
  expect((await competenciasDeEscalas(banco, divOp, '2026-12-01', '2026-12-31')).map((k) => k.unidadeId)).toEqual([da]);
  expect(await competenciasDeEscalas(banco, abaixoDa1aSb, '2026-12-01', '2026-12-31')).toEqual([]);
});
```

- [ ] **Step 2: Rode e confira que falham**

Run: `pnpm --filter api test -- acesso-por-competencia competencias alcance-de-escalas`
Expected: FAIL nos casos novos.

- [ ] **Step 3: Faça as trocas de caminho listadas em Files e acrescente `artigoDaSigla`.**

- [ ] **Step 4: Rode a suíte da API e ajuste os testes que contavam com a herança para baixo, como descrito em Files.**

Run: `pnpm --filter api test`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git commit -am "6.104: o poder da competência sobe na hierarquia e não desce"
```

### Task 2: A lista de competências mostra as de baixo (6.104, site)

**Files:**
- Modify: `apps/web/src/componentes/configuracoes/CompetenciasDaUnidade.tsx`:
  - a origem passa a ser `k.propria ? 'desta unidade' : \`vem ${artigoDaSigla(k.daUnidadeSigla)} ${k.daUnidadeSigla}\``;
  - a lista vazia diz "Esta unidade não tem competência própria nem das unidades de baixo.";
  - o comentário do topo passa a dizer "as próprias e as das unidades de baixo; todas somam".
- Test: `apps/web/src/__testes__/estrutura-competencias.test.tsx`. Os casos `k2` e `k3` passam a vir de uma unidade de baixo, por exemplo `daUnidadeSigla: '1ª SB'`.

**Interfaces:**
- Consumes: `artigoDaSigla` (Task 1).
- Produces: nada.

- [ ] **Step 1: Ajuste o teste.** Ele deve esperar `vem da 1ª SB` numa competência de baixo, `vem do 2º GB` não aparece em lugar nenhum, e a frase nova da lista vazia.
- [ ] **Step 2: Rode o teste e confira que falha.** Run: `pnpm --filter web test -- estrutura-competencias`. Expected: FAIL.
- [ ] **Step 3: Faça as trocas de texto.**
- [ ] **Step 4: Rode o teste e confira que passa.** Run: `pnpm --filter web test -- estrutura-competencias estrutura`. Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -am "6.104: a lista de competências mostra as das unidades de baixo"`

### Task 3: Painel da busca completo, externo sem vínculo marcado e busca que não perde ninguém (6.103)

**Files:**
- Modify: `apps/api/src/grade/dia.ts`:
  - tire `so_alocacoes` do tipo `Dados` e de todo o painel: o afastamento, a disponibilidade e o voluntariado passam a ser lidos sempre;
  - em `dadosDoMilitar`, o caminho "achável" (sem ligação no mês) passa a exigir também `SO_QBMG_OU_SEM_QUADRO`, com o quadro do período que vale hoje, como em `busca.ts`. Assim o painel não abre para um oficial que a busca não acharia;
  - continua uma consulta só para o caso comum, e o caso achável pode acrescentar a sua.
- Modify: `apps/api/src/grade/grade.ts`:
  - no grupo `'outras'` ("Externos"), `fora` passa a ser sempre `dias.filter((d) => !vinculoNoDia(p.id, d))`, sem a condição `vinculos.some(...)`. O externo sem vínculo nenhum no mês fica com todos os dias fora;
  - no grupo `'busca'`, tire `afastamentos: [], horasPedidas: 0`: a linha usa o que `montarLinha` dá.
- Modify: `apps/api/src/grade/busca.ts`. Antes do `order by`/`limit`, tire do SQL quem já aparece na Grade do mês: quem tem lotação na unidade ou no alcance (`noAlcanceNoPeriodo`) que se sobrepõe ao mês, alocação na unidade no mês ou vínculo externo que se sobrepõe ao mês. O filtro de `montarGradeDoMes` fica como segurança, e `CONFERIDOS` continua 200.
- Test: `apps/api/test/grade-dia.test.ts`, `apps/api/test/grade-busca.test.ts`, `apps/api/test/grade-outras-unidades.test.ts`, `apps/web/src/__testes__/grade-lote.test.tsx`.

**Interfaces:**
- Consumes: `noAlcanceNoPeriodo` (Task 1, com o mesmo nome e os mesmos parâmetros).
- Produces: `PainelDoDia` igual ao de hoje, com `afastamento` e `disponibilidade` preenchidos também para quem a busca acha.

- [ ] **Step 1: Escreva os testes que falham.**

```ts
// grade-dia.test.ts
it('o painel de quem a busca acha mostra o afastamento, a disponibilidade e o voluntariado', async () => {
  const p = await montarPainelDoDia(banco, secao, achadoComLts, dia);
  expect(p!.afastamento).toEqual(expect.objectContaining({ tipo: 'LTS' }));
  expect(p!.disponibilidade.length).toBeGreaterThan(0);
  expect(p!.semLancar).toBe('Fora do período em que este militar está nesta unidade.');
});
it('o painel não abre para o oficial que só a busca acharia', async () => {
  expect(await montarPainelDoDia(banco, secao, oficialAchavel, dia)).toBeNull();
});
// grade-outras-unidades.test.ts
it('o externo escalado aqui sem vínculo no mês tem todos os dias em foraDoVinculo', async () => {
  const linha = linhaDe(await montarGradeDoMes(banco, secao, MES), 'outras', externoSemVinculo);
  expect(linha.foraDoVinculo).toEqual(diasDoMes(MES));
});
// grade-busca.test.ts
it('acha o único fora da Grade entre mais de 200 de mesmo nome de guerra', async () => {
  // 201 militares 'SILVA' lotados na seção no mês e um 'SILVA' que teve lotação aqui em outro mês
  expect((await buscarNaGrade(banco, secao, MES, 'silva', hoje)).map((l) => l.militarId)).toEqual([silvaDeFora]);
});
it('a linha da busca traz os afastamentos do militar', async () => {
  const [linha] = await buscarNaGrade(banco, secao, MES, 'lts', hoje);
  expect(linha!.afastamentos.length).toBeGreaterThan(0);
});
```

No site, em `grade-lote.test.tsx`, a célula de um externo com `foraDoVinculo` em todos os dias fica travada com `MOTIVO_FORA_DO_VINCULO`, e não com "Este militar não está no lote.".

- [ ] **Step 2: Rode e confira que falham.** Run: `pnpm --filter api test -- grade-dia grade-busca grade-outras-unidades && pnpm --filter web test -- grade-lote`. Expected: FAIL nos casos novos.
- [ ] **Step 3: Faça as mudanças listadas em Files.**
- [ ] **Step 4: Rode e confira que passam,** inclusive o teto de consultas do painel. Run: o mesmo comando do Step 2. Expected: PASS, com o teto de 42/44 mantido.
- [ ] **Step 5: Commit.** `git commit -am "6.103: o painel da busca mostra tudo, o externo sem vínculo fica marcado e a busca não perde ninguém"`

### Task 4: "De outras unidades" não oferece quem já está no alcance (6.103)

**Files:**
- Modify: `pacotes/contratos/src/consulta.ts`. Em `LinhaDaConsulta`, acrescente `noAlcance?: boolean` com o comentário: "Só vem com a unidade de trabalho: o militar está, hoje, no alcance da competência Escalas dela, então já pode ser escalado lá sem ser trazido."
- Modify: `apps/api/src/visao/consulta.ts`:
  - em `buscarMilitares`, quando `unidadeDeTrabalho` vem, calcule `no_alcance` no mesmo `select`, com `noAlcanceNoDia('un.id', 6, 1)` (o parâmetro 6 é a unidade de trabalho e o 1 é hoje);
  - em `fichaDeConsulta`, o bloco `externo` não vem quando o militar está no alcance da unidade de trabalho, pela mesma regra.
- Modify: `apps/web/src/componentes/configuracoes/MilitaresDeOutrasUnidades.tsx`. Depois de `m.daUnidade`, quando `m.noAlcance` vem, mostre "Já pode ser escalado aqui." no lugar do botão Trazer.
- Test: `apps/api/test/externos.test.ts` (ou o teste da busca da Consulta com `unidadeDeTrabalho`) e `apps/web/src/__testes__/militares-de-outras-unidades.test.tsx`.

**Interfaces:**
- Consumes: `noAlcanceNoDia` (Task 1).
- Produces: `LinhaDaConsulta.noAlcance?: boolean`.

- [ ] **Step 1: Escreva os testes que falham.**
  - API: na busca com `unidadeDeTrabalho` = 1ª SB, o Adm da DA vem com `noAlcance: true` e um militar de fora do alcance vem com `noAlcance: false`.
  - API: a ficha do Adm da DA pedida com `?unidade=` da 1ª SB não traz `externo`.
  - Site: a linha com `noAlcance: true` mostra "Já pode ser escalado aqui." e não tem o botão "Trazer".
- [ ] **Step 2: Rode e confira que falham.** Run: `pnpm --filter api test -- externos consulta && pnpm --filter web test -- militares-de-outras-unidades`. Expected: FAIL.
- [ ] **Step 3: Faça as mudanças listadas em Files.**
- [ ] **Step 4: Rode e confira que passam.** Run: o mesmo comando do Step 2. Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -am "6.103: De outras unidades não oferece quem já está no alcance"`

### Task 5: O mapa do lote lê o mês uma vez (6.103)

**Files:**
- Modify: `apps/api/src/escala/elegibilidade.ts`:
  - acrescente `export type LeiturasDoMes` e `export async function lerLeiturasDoMes(...)`;
  - `avaliarFaixa` ganha `opcoes.doMes?: LeiturasDoMes`.
- Modify: `apps/api/src/escala/lote.ts`. `mapaDoLote(c, escalaId, mes, turnoId, unidadeId, opcoes: { semLeiturasDoMes?: boolean } = {})` lê o mês uma vez e passa `doMes` a cada dia. `semLeiturasDoMes` serve só para o teste comparar com o caminho de hoje.
- Test: `apps/api/test/lote-da-grade.test.ts` (ou `lote-trava.test.ts`, onde já houver o cenário do mapa).

**Interfaces:**
- Consumes: nada novo.
- Produces:

```ts
export type LeiturasDoMes = {
  ids: Set<string>;                         // a população lida (o militar fora dela é lido do jeito de hoje)
  regras: Awaited<ReturnType<typeof horariosDaUnidade>>; // lida uma vez; cada dia usa uma CÓPIA (somarOutrasUnidades altera as regras)
  flexibilidadeMin: number;
  afastados: Set<string>;                   // `${militarId}|${data}`
  disponibilidade: Map<string, Faixa[]>;    // `${militarId}|${data}`
  alocacoes: Awaited<ReturnType<typeof alocacoesDaJanela>>; // do último dia do mês anterior ao 1º do seguinte
};
export async function lerLeiturasDoMes(c: Consulta, unidadeId: string, mes: string): Promise<LeiturasDoMes>;
```

**Como funciona:**
- `lerLeiturasDoMes` lê numa consulta a população do mês: quem tem lotação na unidade ou no alcance (`noAlcanceNoPeriodo`) que se sobrepõe ao mês, mais quem tem vínculo externo com a unidade que se sobrepõe ao mês. Depois faz uma leitura de cada coisa para o mês inteiro, e o total fica em ≤ 8 consultas.
- Com `doMes`, `avaliarFaixa` troca as leituras do afastamento, dos horários, das alocações da janela, da disponibilidade e do parâmetro pelo recorte do dia:
  - as alocações de `[data − 1, data + 1]`, menos `ignorarAlocacoes`;
  - a disponibilidade de `data` e `data + 1`.
- O resultado tem que ser idêntico ao de hoje.
- Os turnos e os candidatos continuam por dia.
- Se algum candidato do dia não estiver em `doMes.ids`, o dia é lido do jeito de hoje.

- [ ] **Step 1: Escreva os testes que falham.**

```ts
it('o mapa do lote sai igual, célula a célula, ao que cada dia daria sozinho', async () => {
  // cenário com alocação em 30/11 às 20h (passa da meia-noite), afastamento cobrindo 01/12, disponibilidade em 31/12 e vínculo externo de 10 a 20/12
  const rapido = await mapaDoLote(banco, escala, MES, turnoB, secao);
  const diaADia = await mapaDoLote(banco, escala, MES, turnoB, secao, { semLeiturasDoMes: true });
  expect(rapido).toEqual(diaADia);
});
it('o mapa do lote faz no máximo 2 × dias + 12 consultas', async () => {
  expect(await contarConsultas(() => mapaDoLote(contador, escala, MES, turnoB, secao))).toBeLessThanOrEqual(2 * diasDoMes(MES).length + 12);
});
```

Use o contador de consultas de `grade-dia.test.ts` (um `Consulta` que soma `n` a cada `query`).

- [ ] **Step 2: Rode e confira que o segundo falha.** Run: `pnpm --filter api test -- lote-da-grade`. Expected: o teste do número de consultas FAIL (hoje são cerca de 8 por dia).
- [ ] **Step 3: Implemente `lerLeiturasDoMes` e o `doMes` em `avaliarFaixa`, e passe-o em `mapaDoLote`.** Os outros chamadores de `avaliarFaixa` não mudam.
- [ ] **Step 4: Rode a suíte da escala e confira que passa.** Run: `pnpm --filter api test -- lote elegibilidade escala grade`. Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -am "6.103: o mapa do lote lê o mês uma vez"`

### Task 6: O voluntário é do tipo PJES, não do serviço JES (6.105)

**Regra (decisão do usuário de 3/12):** serviço e tipo de serviço são coisas diferentes. O tipo é ordinário, PJES ou diária. O atributo do voluntário vale para todo serviço do **tipo PJES** (JES, CPRH, Defensoria…), e não só para o serviço chamado JES. A diária não exige o atributo. O atributo passa a se chamar **"voluntário PJES"** em tudo: banco, contratos, planilha e telas.

**Files:**
- Create: `apps/api/banco/migracoes/0073_voluntario_pjes.sql`
- Modify: `apps/api/src/escala/elegibilidade.ts`, `apps/api/src/permutas/permutas.ts`, `apps/api/src/importacao/peculio.ts`, `apps/api/src/visao/exportar.ts`, `apps/api/src/ajuda/textos-iniciais.ts` e os outros arquivos de `apps/api/src` que leem `voluntario_jes` (`cadastros/lote.ts`, `cadastros/militares.ts`, `carga/exemplo.ts`, `grade/dia.ts`, `oficiais/*`, `rotas/eu.ts`, `visao/busca.ts`, `visao/consulta.ts`, `voluntariado/leitura.ts`)
- Modify: `pacotes/contratos/src/` (`consulta`, `exportacao`, `grade`, `lote`, `militares`, `oficiais`, `usuarios`, `voluntariado`)
- Modify: as telas que mostram o atributo (`PainelDoDia`, `FichaDeConsulta`, `Identificacao`, `NovoMilitar`, `alteracoes.ts`, `AtualizarEmLote`, `EtiquetasDosCriterios`, `FiltrosDaPesquisa`, `CalendarioDoVoluntariado`, `meu-voluntariado`, `minha-ficha`)
- Modify (documentos): `CLAUDE.md` (linha "Voluntário" do Domínio), `docs/negocio/glossario.md`, `docs/negocio/regras/cotas-voluntariado-permutas.md` (RN-04, RN-46)
- Test: os testes da API, dos contratos e do site que usam o nome antigo

**Interfaces:**
- Produces: coluna `militar.voluntario_pjes`; campo `voluntarioPjes` nos contratos; motivo `'Não é voluntário PJES'`; cabeçalho da planilha e da exportação `'VOLUNTÁRIO PJES'`.

**Decisões de escopo (da PLANEJAMENTO):**
- **O motor fica como está.** `exigeVoluntarioJes`, `violacoesJesVoluntario` e `distribuirCotas` em `pacotes/dominio` são o porte do protótipo e têm casos gravados (`casos/exigeVoluntarioJes_.json` e outros). Nenhuma rota da API os usa para a regra do voluntário, a não ser `exigeVoluntarioJes` na elegibilidade, que sai. O protótipo e os casos não mudam, e `pnpm --filter dominio test` continua passando sem regravar.
- **A planilha é contrato:** o cabeçalho passa a ser `VOLUNTÁRIO PJES`, sem aceitar o antigo. Quem envia se adapta.
- **Os textos iniciais da ajuda** estão no código, e não no banco. Basta mudar o texto.

- [ ] **Step 1: Escreva os testes que falham.**
  - Em `escala-candidatos.test.ts`, crie um serviço fictício "CPRH" do tipo `pjes` e um militar sem o atributo. Espere `motivo === 'Não é voluntário PJES'`. Repita com um serviço do tipo `diaria` e espere nenhum motivo de voluntário.
  - Em `importacao-peculio.test.ts`: uma planilha com a coluna `VOLUNTÁRIO PJES` grava `voluntario_pjes`; e a coluna `VOLUNTÁRIO JES` não é reconhecida.
  - Em `exportar-militares.test.ts`: o cabeçalho exportado é `VOLUNTÁRIO PJES`.
- [ ] **Step 2: Rode e confira que falham.** Run: `pnpm --filter api test -- escala-candidatos importacao-peculio exportar-militares`. Expected: FAIL (o motivo e os cabeçalhos ainda dizem JES).
- [ ] **Step 3: Migração `0073_voluntario_pjes.sql`.** Conteúdo: `alter table militar rename column voluntario_jes to voluntario_pjes;`. Antes, confira com `git grep voluntario_jes apps/api/banco` se alguma função ou visão do banco usa a coluna; se usar, recrie-a na mesma migração.
- [ ] **Step 4: Renomeie no código.**
  - `voluntario_jes` vira `voluntario_pjes`, e `voluntarioJes` vira `voluntarioPjes`, na API, nos contratos e no site.
  - Na elegibilidade (`elegibilidade.ts:204`), a condição fica só `turno.tipo === 'pjes'`. A metade por nome sai, junto com o import de `exigeVoluntarioJes`.
  - Os textos das telas passam a dizer "Voluntário PJES" e "Não é voluntário PJES".
  - A recusa da permuta passa a dizer `${inicio} não tem o cadastro de voluntário PJES, que o serviço ${servico} exige.`.
  - Os textos iniciais da ajuda: "Para ser escalado num serviço do tipo PJES (JES, CPRH, Defensoria…), o militar precisa ter o atributo "voluntário PJES" no cadastro." e "O atributo "voluntário PJES" também vem do cadastro. Sem ele, o militar não é escalado em nenhum serviço do tipo PJES."
  - Confira que nada sobrou com `git grep -n -i "volunt.rio jes\|voluntario_jes\|voluntarioJes" apps pacotes/contratos`. Expected: nenhuma linha.
- [ ] **Step 5: Atualize os documentos.**
  - `CLAUDE.md`, linha "Voluntário": "**Voluntário:** a regra vale para o tipo de serviço, não para o nome. Todo serviço do tipo PJES (JES, CPRH, Defensoria…) exige o atributo "voluntário PJES" no cadastro; a diária não exige (basta o formulário mensal) (RN-04, RN-46)."
  - No glossário, o termo "Voluntário JES" vira "Voluntário PJES". As outras linhas que dizem "voluntário JES" (PJES, Tipo de serviço, Diária) passam a dizer "voluntário PJES".
  - Em RN-04 e RN-46: "voluntário PJES"; e "Só é escalado em serviço do tipo PJES (JES, CPRH, Defensoria…) quem o tem".
- [ ] **Step 6: Rode tudo.** Run: `pnpm test && pnpm typecheck`. Expected: PASS.
- [ ] **Step 7: Commit.** `git add -A && git commit -m "6.105: o voluntário é do tipo PJES, e o atributo passa a se chamar voluntário PJES"`

### Task 7: Verificação, tempos e revisão

- [ ] **Step 1:** Rode `pnpm test && pnpm typecheck && pnpm build:vercel`. Expected: saída 0 nos três. A migração 0073 só é aplicada no banco real pela PLANEJAMENTO, depois do merge e do deploy.
- [ ] **Step 2: Meça os tempos** no cenário da 6.95: 3.600 militares fictícios e alcance de 630.
  - Expected: mapa do lote < 1,5 s.
  - A Grade, o painel e a busca não podem piorar mais de 10% em relação aos tempos da 6.95: Grade 500 ms, painel 39 ms e busca 500 ms.
- [ ] **Step 3: Confira no site local, com dados fictícios, em 1440, 768 e 390 px:**
  - a lista de competências da DivOp mostra "vem da 1ª SB";
  - o painel de um achado pela busca mostra o afastamento;
  - "De outras unidades" mostra "Já pode ser escalado aqui.";
  - a ficha do militar e o painel do dia dizem "Voluntário PJES".
- [ ] **Step 4:** Peça a revisão final no Opus medium e corrija os pontos críticos e os importantes, cada um com um teste que falhava antes.
- [ ] **Step 5:** Envie a branch `fase6-103-104-sobras-e-competencia` à PLANEJAMENTO, com o resumo, os tempos e as escolhas que fez.

## Fora desta entrega

- **A linha do alcance sem linha na Grade:** é o militar do alcance que não é escalável no mês nem tem serviço. Ele continua caindo em "Achados pela busca", e o painel dele abre só para leitura, com "Fora do período em que este militar está nesta unidade.". É o comportamento certo da busca.
- **`exigirLeituraDaEscala` pela soma das competências:** fica como estava no plano da 6.95.
