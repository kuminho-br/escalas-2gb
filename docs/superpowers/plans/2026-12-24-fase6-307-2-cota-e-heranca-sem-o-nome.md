# 6.307.2: a cota e a herança sem o nome

> **Para quem executa:** use superpowers:executing-plans, tarefa por tarefa. Os passos usam caixas (`- [ ]`).

**Objetivo:** a segunda das três partes da etapa 5 da herança.
- A **cota** deixa de achar o serviço fixo pelo nome (6.211) e passa a usar o id do serviço.
- A **herança** deixa de esconder o item de cima pelo nome: só a ligação da adaptação (`adapta_id`) esconde.
- A aba **Ordinário** do Adicionar serviço na Grade deixa de escolher pelo nome dos fixos.

Nada muda para quem usa o sistema com os dados de hoje.

**Origem:** a [spec da herança, etapa 5](../specs/2026-12-22-heranca-especializacao-generalizacao-design.md). O usuário mandou planejar em 24/12. Vem depois da [6.307.1](2026-12-24-fase6-307-1-o-rodizio-pelo-papel.md).

**Por que agora dá:** as fusões da 6.301 deixaram um serviço só para cada fixo (o do CBMPE). Com a 6.306, nenhum nome se repete na linha. A procura pelo nome não acha mais nada que o id não ache.

**Arquitetura:** sem migração.

## Restrições gerais

- **Comportamento igual:** com os dados de teste de hoje, as cotas (tela, exportação, importação, cópia, a barra da Grade, o efetivo do dia, os oficiais e o voluntariado) dão os mesmos números. O modelo de teste é `apps/api/test/cota-fixo-pelo-nome.test.ts`: o que ele prova continua valendo, agora pelo id.
- **A aba Ordinário (decisão da PLANEJAMENTO):** a escala que reúne um serviço de papel (rodízio, administrativo ou operacional) é a escala ordinária. Nela, o que não é diária vai para a aba Ordinário, e a diária vai para Operações. Nas outras escalas, tudo vai para Operações. Com os dados de hoje, isso dá a mesma separação que os fixos davam (Pronto, Saldo, Expediente e JES na escala Ordinário). Se um teste mostrar diferença, parar e avisar a PLANEJAMENTO.
- **A herança:** `agrupar` (`apps/api/src/cadastros/heranca.ts:23`) passa a juntar só por `adaptaId`. Saem `normalizar(nome)` e as leituras que escolhem um item pelo nome. A adaptação continua escondendo a origem, até a etapa 6 trocá-la pelo "criar a partir de".
- Nomes fictícios.

## Foco da revisão

- `importacao/cotas.ts:110` acha o serviço da planilha pelo nome. Ali o nome é a entrada da planilha e **fica**: com o nome único na linha, ele aponta para um serviço só. Só sai a procura do fixo da cadeia.
- `painel-do-mes/painel.ts:22` (`FIXOS`) ordena pelo nome. A ordem passa a ser `escala_servico.ordem`. Conferir que, com os dados de teste, a ordem é a mesma.
- `grade/dia.ts:297-316` (a aba) e as linhas sem escala (`:316`) usam a mesma regra nova.

---

### Tarefa 1: a cota pelo id

**Arquivos:**
- Alterar: `apps/api/src/cadastros/chave-da-cota.ts`. `fixoDaCadeiaSql`, `equivalentesSql`, `chaveDaCotaSql`, `contaComoSql`, `chaveDaCota` e `servicosEquivalentes` passam a ser o próprio id. Se o arquivo ficar vazio, ele sai, e os chamadores usam o id direto.
- Alterar: os chamadores listados em `cota-do-servico.ts`, `cotas.ts`, `copia-de-cotas.ts`, `escalados-da-cota.ts`, `exportar-cotas.ts`, `efetivo/efetivo-do-dia.ts`, `escala/leitura.ts`, `importacao/cotas.ts`, `oficiais/leitura.ts` e `voluntariado/leitura.ts`. Achar todos com `grep -rn "chaveDaCota\|servicosEquivalentes\|fixoDaCadeia\|contaComo" apps/api/src`.
- Teste: `cota-fixo-pelo-nome.test.ts` vira `cota-pelo-servico.test.ts`. Ele prova o mesmo e mais `cotaDoFixoRenomeado`: o JES do CBMPE renomeado ("JES Geral") continua com a cota.

- [ ] **Passo 1:** o teste novo falha (hoje o renomeado perde a cota).
- [ ] **Passo 2:** a troca.
- [ ] **Passo 3:** passam o teste novo e os de `cotas`, `cota-do-servico`, `exportar-cotas`, `copia-de-cotas`, `importacao-cotas`, `efetivo`, `oficiais` e `voluntariado`.
- [ ] **Passo 4: commit** `6.307.2: a cota pelo id do serviço`.

### Tarefa 2: a herança sem o nome e a aba Ordinário

**Arquivos:**
- Alterar: `apps/api/src/cadastros/heranca.ts` e os chamadores de `encobrir` e `paraLeitura`: `escala/horarios.ts`, `escala/sem-escala.ts`, `efetivo/efetivo-do-dia.ts`, `grade/dia.ts`, `voluntariado/leitura.ts`, `cadastros/escalas.ts`, `cadastros/guarnicoes.ts` e `cadastros/servicos.ts`.
- Alterar: `apps/api/src/grade/dia.ts` (a aba, pela regra das restrições) e `apps/api/src/painel-do-mes/painel.ts` (a ordem).
- Teste: `heranca.test.ts` ganha:
  - `adaptacaoEsconde`: a adaptação continua escondendo a origem;
  - `mesmoNomeSemAdaptacaoNaoEsconde`: um item de baixo com o mesmo nome e sem ligação não esconde o de cima. O caso só existe no espelho antigo; criá-lo no teste direto no banco, com a regra da 0130 desligada só nesse teste.

  O teste da Grade (Adicionar serviço) ganha `abaOrdinarioPelaEscala`: o Pronto renomeado continua na aba Ordinário, e uma diária na mesma escala continua em Operações.

- [ ] **Passo 1:** os testes que falham.
- [ ] **Passo 2:** a troca.
- [ ] **Passo 3:** `pnpm test && pnpm typecheck && pnpm build:vercel` passam.
- [ ] **Passo 4: commit** `6.307.2: a herança e a aba Ordinário sem o nome`.

**Ao fim:** no [LEIAME dos planos](LEIAME.md), a linha passa a "em produção (branch, sem PR ainda)". Enviar a branch e o resumo à PLANEJAMENTO.
