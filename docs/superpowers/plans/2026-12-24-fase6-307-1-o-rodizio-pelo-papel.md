# 6.307.1: o Pronto, o Expediente e o JES pelo papel, não pelo nome

> **Para quem executa:** use superpowers:executing-plans, tarefa por tarefa. Os passos usam caixas (`- [ ]`).

**Objetivo:** a primeira das três partes da etapa 5 da herança ("o nome sai do código"). As leituras que ainda acham o Pronto, o Expediente ou o JES **pelo nome** passam a usar o papel do serviço, que veio na 6.300, ou o tipo dele. Nada muda para quem usa o sistema: a prova é um serviço do rodízio renomeado ("Prontidão") que continua funcionando em tudo.

**Origem:** a [spec da herança, etapa 5](../specs/2026-12-22-heranca-especializacao-generalizacao-design.md). O usuário mandou planejar em 24/12. Vem depois da [6.306](2026-12-24-fase6-306-nome-unico-na-linha.md), que tem de estar mesclada antes.

**Arquitetura:** sem migração. Usar `servicosDoPapelNoCaminho` e `ehDoPapelSql` de `apps/api/src/cadastros/servico-do-papel.ts`, que a elegibilidade (`escala/elegibilidade.ts:163`) e o serviço sem escala (`escala/sem-escala.ts:12`) já usam. O motor (`pacotes/dominio`) não muda: `PRE_ESCALA.SERVICO` continua sendo o padrão dos casos do protótipo, e a API passa ao motor o nome do serviço que achou pelo papel.

## Restrições gerais

- **Comportamento igual com os dados de hoje:** onde o serviço do papel rodízio é o Pronto, tudo dá o mesmo resultado de antes. O modelo de teste é `apps/api/test/servico-do-papel-comportamento.test.ts`, que compara antes e depois.
- **Sem serviço do rodízio** na unidade (nem herdado), a leitura se comporta como hoje se comporta sem o Pronto. Não pode quebrar.
- Nomes fictícios nos testes.

## Foco da revisão

- `voluntariado/leitura.ts:238` compara `s.nome = $2` exato, sem normalizar. Com o papel, um "pronto" minúsculo que hoje passa batido passaria a contar. Conferir que o teste cobre esse caso.
- A Escala do mês no site (`routes/_app/escala-do-mes.tsx:83`) decide pelo nome `=== 'pronto'`. Ela passa a receber da API a marca `rodizio: boolean` por serviço.
- A permuta (`apps/web/src/componentes/permutas/escolha-da-permuta.ts:14`) decide `servico === 'Expediente'`. Ela passa a receber `administrativo: boolean`.
- Os oficiais (`oficiais/leitura.ts:76`) acham o JES por `normalizar(nome) === 'JES'`. Passam a usar `tipo = 'pjes'` entre os serviços da escala dos oficiais. Se a escala tiver mais de um PJES, o resultado tem de ser o de hoje com os dados de teste; se não der, parar e avisar a PLANEJAMENTO.

---

### Tarefa 1: as leituras da API pelo papel

**Arquivos (alterar):**
- `apps/api/src/escala/pre-escala.ts:134`
- `apps/api/src/escala/funcoes-padrao.ts:38`
- `apps/api/src/escala/zerar.ts:28`
- `apps/api/src/escala/ciclo-do-mes.ts:71` e `:91`
- `apps/api/src/voluntariado/leitura.ts:238`
- `apps/api/src/oficiais/leitura.ts:76`

Teste: `apps/api/test/rodizio-pelo-papel.test.ts`.

- [ ] **Passo 1: os testes que falham.**
  - `prontidaoFunciona`: numa unidade de teste, o serviço do papel rodízio tem o nome "Prontidão". A pré-escala, as funções padrão, o Zerar escala, o ciclo do mês e o voluntariado dão o mesmo resultado que dão com "Pronto".
  - `semRodizioNaoQuebra`: numa unidade sem serviço do rodízio, as cinco leituras respondem como hoje sem o Pronto, sem erro 500.
  - `jesDosOficiaisPeloTipo`: o JES dos oficiais renomeado ("JES Oficiais") continua sendo achado.
- [ ] **Passo 2:** os testes falham.
- [ ] **Passo 3:** trocar o nome pelo papel nos arquivos listados.
- [ ] **Passo 4:** os novos passam, e também `servico-do-papel-comportamento`, `pre-escala`, `funcoes-padrao`, `zerar`, `ciclo` e `voluntariado`.
- [ ] **Passo 5: commit** `6.307.1: as leituras do Pronto e do JES pelo papel e pelo tipo`.

### Tarefa 2: o site recebe as marcas

**Arquivos:**
- Alterar: `pacotes/contratos/src/`, no esquema da resposta da Escala do mês e no da permuta: `rodizio: boolean` e `administrativo: boolean` por serviço.
- Alterar: a API dessas duas respostas, com as marcas calculadas por `ehDoPapelSql`.
- Alterar: `apps/web/src/routes/_app/escala-do-mes.tsx:83` e `apps/web/src/componentes/permutas/escolha-da-permuta.ts:14`, que passam a ler as marcas.
- Teste: em `apps/web/__testes__/`, com o padrão dos testes dessas telas, o serviço do rodízio de nome "Prontidão" se comporta como o "Pronto". O mesmo vale para o administrativo de nome "Adm".

- [ ] **Passo 1:** os testes que falham.
- [ ] **Passo 2:** as marcas no contrato, na API e no site.
- [ ] **Passo 3:** `pnpm test && pnpm typecheck && pnpm build:vercel` passam.
- [ ] **Passo 4: commit** `6.307.1: a Escala do mês e a permuta pelas marcas do papel`.

**Ao fim:** no [LEIAME dos planos](LEIAME.md), a linha passa a "em produção (branch, sem PR ainda)". Enviar a branch e o resumo à PLANEJAMENTO.
