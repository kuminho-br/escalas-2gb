# 6.313.2: os oficiais externos e a regra única de quem é oficial — plano

> **Para quem executa:** use superpowers:executing-plans, tarefa por tarefa. Os passos usam caixas (`- [ ]`). Sonnet high executa; Opus medium revisa (só leitura).

**Objetivo:**
- A escala dos oficiais passa a ter oficiais de outras unidades, por um vínculo próprio.
- "Oficial" passa a ter uma definição só no sistema: está no QOC ou no QOA. "Praça" é quem está no QBMG. Quem está sem quadro continua nas escalas das praças.

**Spec:** [docs/superpowers/specs/2026-12-27-escala-dos-oficiais-papel-e-cotas-design.md](../specs/2026-12-27-escala-dos-oficiais-papel-e-cotas-design.md), seções 2.4 e 2.5. Aprovada pelo usuário em 27/12/2026.

**Base:** a `main` depois da 6.313.1. **Migração 0135**, aplicada DEPOIS do deploy.

## Regras (fixas)

1. **A tabela `oficiais_externo`** (0135): `id`, `escala_id` (referencia `escala`), `militar_id` (referencia `militar`), `desde date not null`, `ate date` (nulo = sem fim), `observacao text` e a auditoria padrão das tabelas novas.
   - Os períodos do mesmo militar na mesma escala não se sobrepõem. Use a mesma forma do `vinculo_externo`, com `exclude` ou um gatilho, o que ele usar.
   - Só serve escala com `distribuicao = 'rodada_de_cotas'`. A API recusa as outras.
2. **Quem traz:** o gestor da unidade da escala, com o mesmo acesso de quem marca os participantes da rodada (RN-126). Rotas:
   - `GET /escalas/:id/oficiais-externos`;
   - `POST /escalas/:id/oficiais-externos` (militarId, desde, ate?, observacao?);
   - `PATCH` e `DELETE /escalas/:id/oficiais-externos/:vinculoId`.

   Recusas com 400 e textos exatos:
   - o militar não é oficial: `Só oficial (QOC ou QOA) entra na escala dos oficiais.`
   - o período se sobrepõe a outro: `Este oficial já está na escala nesse período.`
   - o militar é lotado na unidade da escala ou numa de baixo: `Este oficial já é da unidade: ele entra pela lista dos participantes.`
3. **Na rodada** (`oficiais/participantes.ts`, `elegiveisDoMes` e `afastamentosDoMes`):
   - os elegíveis do mês são os lotados na unidade ou nas de baixo **mais** os externos com vínculo que toca o mês;
   - o gestor escolhe se o externo participa, como os da casa;
   - a presença do externo são os dias do vínculo dentro do mês, menos os afastamentos, e entra no rateio como a de qualquer um;
   - o saldo acumulado fica em `oficiais_saldo.unidade_id`, a unidade da escala, como o dos outros.
4. **Só na escala dos oficiais:** o vínculo não põe o oficial em outra escala, na Grade, nas operações, no Efetivo do dia nem na lista de Militares da unidade. A lotação dele não muda. O `vinculo_externo` (RN-32) não muda.
5. **A tela, mínima até a refatoração:** na escala dos oficiais, um bloco "Oficiais de outras unidades".
   - A lista mostra o posto, o nome de guerra, a unidade de lotação e o período.
   - "Trazer oficial": a busca de militar que já existe, a data de início e a de fim, opcional.
   - Cada linha tem "Tirar", que apaga o vínculo, e "Mudar o fim".
   - Se a tela passar de ~80 linhas, pare e me peça o desenho.
6. **A regra única de oficial** (spec 2.5), fixa no código: `export const ehOficialPeloQuadro = (quadro: string | null): boolean => quadro === 'QOC' || quadro === 'QOA'`, num lugar só, de preferência em `pacotes/dominio` ou `pacotes/contratos`, para a API e o site.
   - Ela troca:
     - `escala/quadros-da-escala.ts` (`ehOficial`, hoje "tudo o que não é QBMG");
     - `enquete/quem.ts`;
     - `visao/visao.ts` (`ehOficial`, que olha o quadro do usuário);
     - e o que mais o `grep "QBMG\|QOC\|QOA"` achar decidindo oficial ou praça.
   - Sem quadro: continua nas escalas das praças, com a pendência na ficha (RN-137), como hoje.
   - Um quadro que não é QOC, QOA nem QBMG: deixa de ser oficial. A prévia do script da 6.313.1 listou quem está nesse caso. Se a lista não estava vazia, pare e me avise antes de seguir.
7. **Docs:**
   - RN-126, com os externos nos elegíveis;
   - RN-32, com a linha sobre o outro vínculo;
   - RN-133 e RN-137, com oficial, praça e sem quadro, e sem o "quadro marcado de oficiais";
   - glossário: "Oficial externo";
   - DER regenerado;
   - a DOMÍNIO registra o D13 (os dois vínculos de externo) no artefato de acoplamento, e eu aviso.

## Arquivos

- Criar: `apps/api/banco/migracoes/0135_oficiais_externo.sql`, `apps/api/src/oficiais/externos.ts` (as rotas e a leitura) e o componente do bloco na tela da escala dos oficiais.
- Alterar: `apps/api/src/oficiais/{participantes,rotas,leitura}.ts`, `apps/api/src/escala/quadros-da-escala.ts`, `apps/api/src/enquete/quem.ts`, `apps/api/src/visao/visao.ts`, `apps/api/src/rotas-do-sistema.ts` (se as rotas forem registradas lá) e `pacotes/contratos`.
- Testes:
  - `apps/api/test/oficiais-externos.test.ts`:
    - `traz e lista`;
    - `praçaRecusa` e `periodoSobrepostoRecusa`, com os textos exatos;
    - `daCasaRecusa`;
    - `entraNosElegiveisDoMes`;
    - `presencaPeloVinculo`: um vínculo do dia 10 ao 31, com 3 dias de afastamento, dá presença de 19/31;
    - `naoApareceEmOutrasEscalas`: o externo não aparece na Grade, no Escolher militar das praças nem na lista de Militares;
    - `outraDistribuicaoRecusa`;
    - `escalanteNaoTraz` (403).
  - `apps/api/test/quem-e-oficial.test.ts`:
    - QOC e QOA são oficiais; QBMG é praça;
    - sem quadro fica nas escalas das praças;
    - um quadro de outro nome não é oficial;
    - a enquete e a visão usam a mesma regra.
  - `apps/api/test/migracao-0135.test.ts`.

## Tarefas

### Tarefa 1: a regra única de oficial (regra 6)
- [ ] Os testes de `quem-e-oficial`, vistos falhar; a troca nos quatro lugares; passam `oficiais*`, `enquete*`, `visao*` e `elegibilidade*`. **Commit** `6.313.2: oficial é quem está no QOC ou no QOA, numa regra só`.

### Tarefa 2: o vínculo de oficial externo (regras 1 a 5)
- [ ] Os testes de `oficiais-externos` e `migracao-0135`, vistos falhar; a migração, as rotas, a rodada e a tela; passam os testes. **Commit** `6.313.2: os oficiais de outras unidades na escala dos oficiais (migração 0135)`.

### Tarefa 3: os documentos (regra 7)
- [ ] As RNs, o glossário e o DER; `pnpm test && pnpm typecheck && pnpm build:vercel`. **Commit** `6.313.2: RN-126, RN-32, RN-133, RN-137 e o glossário`.

## Foco da revisão

- Um externo que vira lotado da unidade no meio do mês: ele não pode contar em dobro na presença.
- Um externo com afastamento lançado pela unidade dele: o afastamento conta na presença, porque é o mesmo militar.
- Publicar o mês com um externo: o memorial (RN-131) o lista como os outros, e o PDF também.
- Quem tem acesso só pela competência, sem hierarquia, não traz externos.
