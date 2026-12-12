# 6.176: os acabamentos da pipeline de 11 e 12/12

> **Para quem executa:** use superpowers:executing-plans. Cada tarefa tem o seu ciclo de teste. Rode os testes por pacote, um de cada vez. Antes de enviar a branch: `pnpm test && pnpm typecheck && pnpm build:vercel`. **Tela (Tarefa 2):** ative também a skill `frontend-design:frontend-design`. Não há mockup: só mudam detalhes de telas que já existem.

**Objetivo:** fechar os menores que as revisões finais das 6.174.1, 6.175, 6.102.8 e 6.102.6 deixaram para depois e que não dependem de decisão do usuário.

**Origem:** os resumos da DESENVOLVIMENTO dessas entregas, em 12/12/2026. As perguntas ao usuário que vieram delas ficam fora daqui. Estão no roadmap: limpar as últimas pesquisas ao sair, o Laboratório, o texto do campo no celular, o número da instrução fora do Laboratório, "de serviço hoje" e os itens (a) e (d) da 6.175.

**Branch:** `fase6-176-acabamentos-da-pipeline`. Sem migração.

## Decisões da PLANEJAMENTO (leves, listadas para o usuário)

- **A. "Permutas aguardando" só fica em âmbar para quem pode aprovar** (gestor e administrador, `GESTAO`). O escalante continua vendo o número, sem o âmbar. A missão de permuta já é só de quem tem `GESTAO` (`missoes/automaticas.ts:54`).
- **B. Com a aba nova bloqueada, o PDF é baixado.** Antes não acontecia nada e não havia aviso. Agora o arquivo é baixado, e a tela diz `O navegador bloqueou a aba nova. O PDF foi baixado.`
- **C. A pesquisa só é guardada quando o documento abre.** Na escala e no sistema nada muda: eles abrem na hora, e o texto continua guardado no clique.
- **D. A Gestão à vista fica guardada por 60 s,** e o que foi lido não sai da memória da página. Ao voltar de outro módulo, a seção aparece de pronto, sem o lugar reservado.

## Global Constraints

- **Nenhum dado real:** testes só com nomes e matrículas fictícios, e a marca `de_teste` na API.
- **Os textos, exatos:** o aviso do PDF baixado, `O navegador bloqueou a aba nova. O PDF foi baixado.`
- **Nada muda de comportamento fora das quatro decisões** e do contorno do Em choque (Tarefa 2).

## Review Focus

1. **O escalante que é também gestor noutra unidade:** o âmbar segue o nível na unidade de trabalho, e não em qualquer unidade. Teste na Tarefa 1.
2. **O pop-up bloqueado nas duas tentativas** (`window.open` devolve `null` antes e depois do pedido): o PDF é baixado uma vez só, e a aba vazia não fica aberta. Teste na Tarefa 2.
3. **O PDF que falha** (erro da API): a pesquisa não é guardada, e o erro de hoje continua aparecendo. Teste na Tarefa 2.
4. **A recusa no Em choque que diz quem impede:** a linha dele ganha o contorno, e as outras não. Teste na Tarefa 2.
5. **O teste de `grade-afastados` rodado sozinho** (`-t` com o nome do 2º teste do describe da 6.175): ele passa. Conferência na Tarefa 1.

---

### Tarefa 1: o âmbar das permutas e os dois testes que dependiam de outro (API)

**Arquivos:**
- Modificar: `apps/api/src/inicio/gestao-a-vista.ts`.
  - `numerosDaUnidade` recebe `podeAprovar: boolean`, calculado em `gestaoAVista` com `temPapel(c, usuarioId, unidade, GESTAO, hoje)`.
  - A atenção das permutas passa a ser `permutas.length > 0 && podeAprovar`.
- Modificar: `apps/api/test/gestao-a-vista.test.ts`.
- Modificar: `apps/api/test/grade-afastados.test.ts`. O 2º teste do describe "o serviço num dia de afastamento não leva o contorno de choque (6.175)" insere o seu próprio par de serviços, em vez de usar o Sobreaviso do 1º.
- Modificar: `apps/api/test/escala-passado.test.ts`. Na troca com `acumularEm` num turno passado, a justificativa gravada (`tocar`) cobre a alocação da vaga e a alocação de onde o escolhido acumula.

- [ ] **Passo 1: os testes.**
  - `gestao-a-vista`:
    - com uma permuta aguardando, o escalante (nível `escalante` na unidade) recebe o número 1 com `atencao: false`;
    - o gestor recebe `atencao: true`;
    - um escalante da unidade que é gestor só noutra unidade recebe `atencao: false` (Review Focus 1).
  - `escala-passado`: as duas alocações aparecem no registro do passado.
- [ ] **Passo 2: rodar e ver falhar.** `pnpm --filter api exec vitest run test/gestao-a-vista.test.ts test/escala-passado.test.ts`. Esperado: os testes do âmbar falham. O do `escala-passado` pode passar de primeira, porque o código já inclui as duas alocações: prove-o com uma mutação (tirar uma das duas do `tocar` faz o teste falhar).
- [ ] **Passo 3: implementar** o `podeAprovar` e o par de serviços próprio do teste de `grade-afastados`.
- [ ] **Passo 4: rodar e ver passar.**
  - Rodar o mesmo comando e `pnpm --filter api exec vitest run test/grade-afastados.test.ts`.
  - Rodar também o 2º teste da 6.175 sozinho, com `-t` (Review Focus 5).
  - Depois, `pnpm --filter api test`.
  - Esperado: PASS.
- [ ] **Passo 5: commit.** `git commit -m "6.176: o âmbar das permutas só para quem aprova, e os testes que dependiam de outro"`

### Tarefa 2: o PDF com a aba bloqueada, a pesquisa guardada, a Gestão à vista guardada e o contorno do Em choque (site)

**Arquivos:**
- Modificar: `apps/web/src/api/cliente.ts`. `abrirPorGet(caminho: string): Promise<'aba' | 'baixado'>`.
  - Quando as duas chamadas de `window.open` devolvem `null`, o blob é baixado por um link com `download`.
  - O nome do arquivo vem do `Content-Disposition` da resposta. Sem ele, o nome é `documento.pdf`.
  - Quem chama `abrirPorGet` hoje continua funcionando.
- Sem mudança: `abrirDocumento` (`apps/web/src/api/visualizacao.ts:52`) já devolve o que `abrirPorGet` devolve.
- Modificar: `apps/web/src/componentes/inicio/BuscaDaInicial.tsx`. Para o documento, `lembrar()` roda depois que `abrirDocumento` resolve, e não antes. Com `'baixado'`, a tela avisa com o texto exato da decisão B.
- Modificar: `apps/web/src/api/inicio.ts`. Em `consultaGestaoAVista`, `staleTime: 60_000` e `gcTime: Infinity`.
- Modificar: `apps/web/src/componentes/escala-do-mes/ItemEmChoque.tsx`. Ganha `impede?: boolean`. Quando ligado, a linha recebe `data-impede` e o contorno `border-alerta ring-2 ring-alerta`, o mesmo das outras seções do "Trocar".
- Modificar: `apps/web/src/componentes/grade/TrocarServico.tsx`. Passa `impede={impede === c.militarId}` ao `ItemEmChoque`.
- Modificar: `apps/web/src/componentes/escala-do-mes/EscolherMilitar.tsx`. Sai o `import { Placa }` sem uso.
- Testes: `busca-da-inicial.test.tsx`, `gestao-a-vista.test.tsx`, `grade-trocar.test.tsx` e um arquivo novo, `abrir-por-get.test.ts`, para o cliente.

- [ ] **Passo 1: os testes.**
  - **Cliente:** com `window.open` devolvendo `null` duas vezes, `abrirPorGet` devolve `'baixado'`, cria um link com `download` igual ao nome do `Content-Disposition` e não abre aba nenhuma. Com a aba aberta, devolve `'aba'` (Review Focus 2).
  - **Busca:**
    - escolher um documento cujo PDF falha não guarda a pesquisa, e o erro aparece (Review Focus 3);
    - escolher um documento que abre guarda a pesquisa;
    - com `'baixado'`, aparece `O navegador bloqueou a aba nova. O PDF foi baixado.`
  - **Gestão à vista:** a consulta tem `staleTime` 60 000 e `gcTime` Infinity.
  - **"Trocar":** a recusa de um "Tirar e trocar" com `militarId` marca com `data-impede` só a linha desse militar no Em choque (Review Focus 4).
- [ ] **Passo 2: rodar e ver falhar.** `pnpm --filter web exec vitest run` com os arquivos acima. Esperado: FAIL.
- [ ] **Passo 3: implementar.**
- [ ] **Passo 4: rodar e ver passar.** `pnpm --filter web test`, depois `pnpm typecheck` e `pnpm build:vercel`. Esperado: PASS e exit 0.
- [ ] **Passo 5: commit.** `git commit -m "6.176: o PDF com a aba bloqueada, a pesquisa guardada quando abre, a Gestão à vista guardada e o contorno do Em choque"`

### Tarefa 3: os acabamentos da 6.175.1 (um comentário e dois testes da API)

São os menores da revisão final da 6.175.1 (PR #628). Nenhum muda o comportamento.

**Arquivos:**
- Modificar: `apps/api/src/escala/visualizacao-rotas.ts:167`. O comentário ainda diz "sem os afastados". Desde a 6.175.1, a rota devolve quem manteve o serviço num afastamento, com o tipo.
- Modificar: `apps/api/test/efetivo-da-corporacao.test.ts`. Hoje o teste do "dia que o afastamento não cobre" depende do afastamento que o teste anterior deixou no banco. Ele passa a inserir o próprio afastamento e a apagá-lo no `finally`.
- Modificar: `apps/api/test/instrucoes-aplicacao.test.ts`. Hoje o teste de reabrir o registro guardado roda com hoje igual ao dia da instrução. Ele passa a reabrir um registro de outro dia, para provar que o tipo é lido pelo dia da instrução, e não por hoje.

- [ ] **Passo 1: os testes.**
  - O teste do Efetivo do dia, rodado sozinho com `-t`, passa. Com a mutação que tira `f.fim >= a.data` da subconsulta do tipo, ele falha.
  - O teste das Instruções reabre o registro de um dia diferente de hoje e traz o tipo. Com a mutação que troca o dia da instrução por hoje na lista guardada, ele falha.
- [ ] **Passo 2: o comentário.** Ele passa a dizer que a rota traz quem manteve o serviço num afastamento, com o tipo (6.175.1).
- [ ] **Passo 3: rodar.** Rode os dois arquivos, cada teste novo sozinho com `-t`, e depois `pnpm --filter api test`. Esperado: PASS.
- [ ] **Passo 4: commit.** `git commit -m "6.176: os acabamentos da 6.175.1 (o comentário e dois testes que dependiam de outro)"`

## Para a VALIDAÇÃO

- **Gestão à vista com uma permuta aguardando:** com uma conta de escalante, o número aparece sem o âmbar. Com uma conta de gestor, aparece em âmbar.
- **Gestão à vista ao voltar de outro módulo:** a seção aparece de pronto, sem o lugar reservado.
- **A busca, com o bloqueador de pop-up ligado:** escolher um documento baixa o PDF e mostra o aviso.
- **A busca, com o PDF que falha:** o texto não entra nas últimas pesquisas.
- **O "Trocar" da Grade:** quando um "Tirar e trocar" é recusado e a recusa diz quem impede, a linha dessa pessoa no Em choque aparece contornada.
