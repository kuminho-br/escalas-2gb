# 6.213 Economia de tráfego do banco (URGENTE) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Cortar o tráfego de saída do banco (egress do Supabase, plano Free: 6,62 GB de 5 GB no ciclo 17/11–17/12; a carência vai até 13/01/2027, depois o projeto pode ser restringido e o sistema sair do ar no meio do piloto). Ritmo hoje: 250 a 850 MB/dia; o Free aguenta cerca de 170 MB/dia.

**Architecture:** Duas decisões do usuário (a Grade geral sai da Visualização; o Laboratório fecha) e cinco cortes técnicos aprovados por ele (a opção A): o cache das consultas no site, a enquete mais espaçada, as guarnições lidas uma vez por pedido, a introspecção da partida feita uma vez, e os arquivos e imagens com 304 e cache longo. Sem migração.

**Tech Stack:** Hono, Postgres, React/TanStack Query, Vitest.

**Spec:** o pedido do usuário de 15/12, pela SAC, com o ranking do `pg_stat_statements` que ele rodou (todo o tráfego é "Shared Pooler", ou seja, vem da API). O topo por linhas lidas: `grade/grade.ts:113` (cerca de 1.100 linhas por chamada; 4 variantes somam 4,4 milhões de linhas); `escala/horarios.ts:61` `alocacoesDaJanela` (465 linhas, 8,3 mil chamadas); uma introspecção de schema (`SELECT ns.nspname AS "schema", c.relname AS "table", … "isView", … "isForeign", … "dataType"`, 720 linhas, cerca de 7 mil chamadas, que bate com o `select nome from migracao_aplicada` de `migracoes-pendentes.ts`: parece rodar a cada partida da função; não está no nosso código, deve ser o introspector do Kysely, talvez pelo better-auth); `efetivo/efetivo-do-dia.ts:127` (cerca de 1.000 linhas); `escala/leitura.ts:117`; `enquete/quem.ts:24`; e as consultas uma a uma `cadastros/guarnicoes.ts:61` (composição, 105 mil chamadas), `guarnicoes.ts:54` (versões, 104 mil) e `cadastros/escalas.ts:75` (52 mil).

## Decisões do usuário (15/12)

1. **A Grade geral sai da Visualização de escalas** e fica só na Confecção de escalas, para quem tem nível de acesso. O militar comum fica com Minha escala, Escalas e Efetivo do dia. Muda a decisão de 09/12 do item 159 (plano da 6.159).
2. **O Laboratório fecha**, de forma reversível e sem apagar o espelho (leitura da SAC e da PLANEJAMENTO: nenhuma conta entra no Laboratório; o espelho fica como está; reabrir é mudar uma constante e publicar). A VALIDAÇÃO deixa de ter o Laboratório para os testes.
3. **O Quiz não muda** (a consulta de 1 s e a de 10 s ficam): ainda não está em uso.
4. A opção A da SAC para o resto (itens a até e abaixo).

## Global Constraints

- Sem migração. Nenhuma consulta ao banco real (a medição é do usuário, depois do deploy: `select pg_stat_statements_reset();` e o ranking de novo um ou dois dias depois).
- Não mexer em `cota-do-servico.ts`, `cotas.ts`, `escala/lote.ts`, `grade/dia.ts`, no `cotasRestantes` do Efetivo do dia nem no "JES restam" dos oficiais (a 6.211, urgente, com a DESENVOLVIMENTO). Se um corte pedir mudança num desses arquivos, avise a PLANEJAMENTO antes.
- Nenhuma tela perde informação nem fica errada: o que muda é quando e quanto se busca.
- Memória apertada: os testes afetados e os guardas; a suíte completa fica com a CI.

## Review Focus

1. A Grade some da Visualização (o item do menu, a rota do site e as três rotas `/visualizacao/unidades/:u/grade…` da API, que passam a responder 404) e continua igual na Confecção.
2. O Laboratório fechado: a carta e o atalho somem; `/api/lab/*` responde 404 com `"O Laboratório está fechado."`; quem estava em modo Laboratório volta ao real ao recarregar; o espelho não é tocado. Reabrir é uma constante só (`LABORATORIO_ABERTO`), com um teste para os dois estados.
3. O site não busca de novo ao voltar à aba, e as telas pesadas (Grade, Efetivo do dia, Escala do mês, Escolher militar) usam o que já tem por 60 s; depois de gravar algo, a tela ainda mostra o novo na hora (as invalidações de hoje continuam valendo).
4. A enquete: o acompanhamento relê a cada 30 s (era 5 s).
5. A imagem do módulo e os arquivos das Instruções: com o `If-None-Match` igual, a resposta é 304 sem ler o conteúdo do banco; o arquivo que não muda vai com cache longo (`private, max-age=86400, immutable` quando o endereço muda a cada troca; senão `private, max-age=3600` com ETag).

---

### Task 1: A Grade sai da Visualização e o Laboratório fecha (decisões 1 e 2)

**Files:**
- Modify: `apps/web/src/lib/modulos.ts` (sai o item "Grade" da Visualização, linha 133), a rota `/grade-da-corporacao` do site (sai, ou leva à tela inicial com `aviso`), `apps/api/src/escala/visualizacao-rotas.ts` (as três rotas da Grade saem)
- Create: `pacotes/contratos/src/laboratorio.ts` (`export const LABORATORIO_ABERTO = false;` com o comentário de como reabrir)
- Modify: `apps/api/src/app.ts` (com `LABORATORIO_ABERTO` falso, `/api/lab/*` responde 404 com a frase), `apps/web/src/lib/cartas-da-inicial.ts` (sem a carta do Laboratório), `apps/web/src/laboratorio/modo.ts` (fechado, nunca entra no modo; quem tinha o modo guardado sai dele)
- Modify: `docs/decisoes.md` (duas linhas de 15/12: a Grade fora da Visualização, mudando a de 09/12 do item 159; o Laboratório fechado, reversível), as regras da Visualização e do Laboratório
- Test: `modulos.test.ts`, o teste da Visualização na API, `laboratorio.test.tsx`, `laboratorio-isolamento.test.ts` (os testes do Laboratório rodam com a constante aberta, por injeção, para não perder a cobertura de quando ele reabrir)

- [ ] **Step 1: Testes que falham:** Review Focus 1 e 2.
- [ ] **Step 2:** ver falhar; **Step 3:** implementar; **Step 4:** ver passar.
- [ ] **Step 5:** commit (`6.213: a Grade fora da Visualização e o Laboratório fechado`).

### Task 2: O cache do site e a enquete (itens a e b)

**Files:**
- Modify: `apps/web/src/lib/consultas.ts` (`criarQueryClient`: `staleTime: 30_000` e `refetchOnWindowFocus: false` por padrão), e `staleTime: 60_000` nas consultas da Grade, do Efetivo do dia, da Escala do mês e do Escolher militar (procurar as `consulta…` delas em `apps/web/src/api/`); `apps/web/src/api/enquete.ts:28` (`refetchInterval` de 30 s)
- Conferir: as telas que dependem de tempo real (as ocorrências, 10 s; o quiz; a sala da enquete) continuam com o intervalo delas; o que for gravado continua invalidando a consulta
- Test: `consultas.test.ts` (o padrão novo), o teste da enquete, e um teste de cada tela pesada que grava e mostra o novo na hora

- [ ] **Step 1: Testes que falham:** Review Focus 3 e 4.
- [ ] **Step 2:** ver falhar; **Step 3:** implementar; **Step 4:** ver passar.
- [ ] **Step 5:** commit (`6.213: o site não busca de novo ao voltar à aba, e a enquete a cada 30 s`).

### Task 3: As guarnições uma vez por pedido (item c)

**Files:**
- Modify: `apps/api/src/cadastros/guarnicoes.ts` (as leituras das linhas 54 e 61, a versão e a composição) e `apps/api/src/cadastros/escalas.ts:75`: quem as chama dentro de laços (por escala, por dia) passa a ler uma vez por pedido, para todos os ids de uma vez (`= any($1)`), e a reaproveitar o resultado (um cache em memória do pedido, passado por parâmetro, nunca global entre pedidos)
- Test: um teste por ponto mudado que conta as consultas feitas (como o teste de consultas do lote da 6.103) antes e depois, e os testes de hoje sem mudança de resultado

- [ ] **Step 1: Testes que falham:** a contagem de consultas cai (escreva o número de antes no teste e o teto novo).
- [ ] **Step 2:** ver falhar; **Step 3:** implementar; **Step 4:** ver passar.
- [ ] **Step 5:** commit (`6.213: as guarnições, a composição e as escalas lidas uma vez por pedido`).

### Task 4: A introspecção da partida (item d)

**Files:**
- Investigar: quem roda a introspecção (`SELECT ns.nspname AS "schema", c.relname AS "table" …`): procurar no better-auth e no adaptador do Kysely em `apps/api/src/auth.ts` e em `node_modules` (só ler; nada de mudar dependência sem avisar). Conferir também `migracoes-pendentes.ts` (o `select nome from migracao_aplicada` a cada partida).
- Modify: cortar a introspecção, se for opcional (por exemplo, uma opção do adaptador que desliga a checagem do schema), ou fazer a checagem uma vez por instância (guardada em memória do processo), e o mesmo para o `migracoes-pendentes`
- Test: um teste que liga a API duas vezes na mesma instância e conta uma checagem só

- [ ] **Step 1:** achar a origem e escrever no resumo de onde vem.
- [ ] **Step 2: Teste que falha;** **Step 3:** implementar; **Step 4:** ver passar.
- [ ] **Step 5:** commit (`6.213: a checagem do schema e das migrações uma vez por instância`).

### Task 5: Os arquivos e as imagens com 304 e cache (item e)

**Files:**
- Modify: `apps/api/src/inicio/imagens.ts` (a rota `/modulos/:modulo/imagem`: compara o `If-None-Match` com o ETag, que só depende de `posta_em`, **antes** de ler `conteudo`, e responde 304; com o `&v=` no endereço, `Cache-Control: private, max-age=86400, immutable`), `apps/api/src/instrucoes/arquivos.ts:55` (o arquivo e a foto da instrução: ETag pelo id e pela data do arquivo, 304 sem ler o conteúdo, `private, max-age=3600`; sem `no-store`)
- Test: os testes das imagens e dos arquivos (o 304 não lê o conteúdo: conferir pela consulta feita)

- [ ] **Step 1: Testes que falham:** Review Focus 5.
- [ ] **Step 2:** ver falhar; **Step 3:** implementar; **Step 4:** ver passar.
- [ ] **Step 5:** commit (`6.213: as imagens e os arquivos com 304 sem ler o banco e cache longo`).

### Fim

- [ ] Typecheck, build:vercel, os testes afetados, os guardas e as varreduras; a suíte completa fica com a CI.
- [ ] No resumo: uma estimativa, por item, do que cada corte economiza (pelos números do ranking do usuário), e o que **não** foi cortado e ainda pesa (a `grade.ts:113` na Confecção, a `alocacoesDaJanela`, o Efetivo do dia), com a sugestão do próximo corte.
- [ ] Revisão do Opus medium; push e o resumo à PLANEJAMENTO.

**Roteiro da VALIDAÇÃO (6.213):**
1. Como militar comum: a Visualização sem a Grade (Minha escala, Escalas, Efetivo do dia). Na Confecção, quem tem nível de acesso continua com a Grade.
2. O Laboratório não aparece mais na tela inicial; o endereço do Laboratório não abre.
3. Grave algo na Grade e na Escala do mês: aparece na hora. Troque de aba e volte: a tela não pisca de novo carregando.
4. A tela inicial com a foto de um módulo: abre normal; recarregue: a foto vem do cache.
5. O usuário, depois do deploy: `select pg_stat_statements_reset();` e o ranking de novo em um ou dois dias.
