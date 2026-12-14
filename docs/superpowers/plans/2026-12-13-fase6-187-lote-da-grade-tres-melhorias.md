# 6.187 O lote da Grade: ignorar o voluntariado, remover por serviço e a função escolhida antes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task, and frontend-design:frontend-design for the screen tasks. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Três melhorias no lote da Grade (item 198 do pool da VALIDAÇÃO, aprovadas pelo usuário em 13/12, sem mockup: a faixa do lote já existe e só ganha opções).

**Architecture:** O mapa do lote (`GET /escalas/:id/mes/:mes/lote`) passa a dizer, por célula, o motivo que sobra sem o voluntariado e aceita uma vaga (guarnição e função) para avaliar o mês nela; devolve também a lista das vagas do serviço. No site, a faixa ganha a chave "Ignorar voluntariado" e as vagas por função; o Remover passa a ter "Todos" como padrão e o clique vai no quadradinho do serviço. Sem migração.

**Tech Stack:** Hono, zod (`pacotes/contratos`), React, Vitest + Testing Library.

**Spec:** item 198 do pool da VALIDAÇÃO (a nota de `itens/198`; o texto veio à PLANEJAMENTO em 13/12). (U) é decisão do usuário; (P) é proposta da VALIDAÇÃO aprovada por ele. Código de hoje: `apps/web/src/componentes/grade/lote/` (`FaixaDoLote.tsx`, `useLoteDaGrade.ts`, `MenuDeVagas.tsx`, `lote.ts`), `apps/web/src/componentes/grade/CelulaDaGrade.tsx`, `apps/api/src/escala/lote.ts`, `apps/api/src/escala/elegibilidade.ts` (`SEM_VOLUNTARIADO`, o último motivo do turno, RN-48).

## Global Constraints

- Sem migração. Regra só do sistema novo: testes na API e no site, sem `casos:gravar`.
- "Ignorar voluntariado" destrava **só** a célula cujo motivo é `SEM_VOLUNTARIADO` (P); não ignora "Não é voluntário PJES" (RN-04), o choque, a CNH, o afastamento nem a cota (P). O `POST /escalas/:id/alocacoes` já aceita quem não marcou (RN-48): a API não muda nisso.
- Os textos: `"Ignorar voluntariado"`; `"Serviço: Todos"`; `"Vaga: {Função}, {Guarnição}"` (ex.: `"Vaga: Motorista, ABT"`); motivos `"{Função}, {Guarnição} já preenchido"` e `"pede CNH {categoria}"`.
- `apps/api/src/escala/rotas.ts` é tocado também pela 6.182.1: mexer só na rota do lote e mesclar depois dela.

## Review Focus

1. A célula travada por `SEM_VOLUNTARIADO` num serviço com a cota esgotada: com a chave ligada, continua travada, agora com a frase da cota.
2. A vaga de função com máximo 2 e uma pessoa nela no dia: não está "já preenchido"; com duas, está (o máximo da 6.134; a função sem limite nunca fica preenchida).
3. "Todos" no Remover numa célula com dois serviços: o clique num quadradinho tira só aquele; o outro fica aceso e se tira com outro clique.
4. Trocar o serviço com uma vaga de função escolhida: a Vaga volta a "sem função" e o mapa é pedido de novo sem a vaga.
5. A chave e a vaga juntas: a vaga cheia continua travada com a chave ligada.

---

### Task 1: O mapa do lote com a vaga, o motivo sem o voluntariado e as vagas do serviço

**Files:**
- Modify: `pacotes/contratos/src/escala-do-mes.ts:297-300` (`CelulaDoLote`, `MapaDoLote`)
- Modify: `apps/api/src/escala/lote.ts` (`mapaDoLote`)
- Modify: `apps/api/src/escala/rotas.ts` (a rota `GET /escalas/:id/mes/:mes/lote`: `guarnicaoId` e `funcaoId` opcionais na query, os dois ou nenhum)
- Test: o teste do mapa do lote em `apps/api/test/` (procurar por `mapaDoLote` ou `/lote?turnoId`)

**Interfaces:**
- `CelulaDoLote` ganha `motivoSemVoluntariado?: string | null`: presente só quando `motivo === SEM_VOLUNTARIADO`; é o motivo que a célula teria sem o voluntariado (a frase da cota do dia, ou `null` = livre).
- `MapaDoLote` ganha `vagas: { guarnicaoId: string; funcaoId: string; rotulo: string }[]`: uma por função de cada guarnição do serviço do turno no mês, na ordem das guarnições e da composição; `rotulo` = `"{Função}, {Guarnição}"`. As guarnições do serviço são as que o painel do dia usa para as opções (procurar onde `opcoes` monta `guarnicao` e `funcao`).
- `mapaDoLote(c, escalaId, mes, turnoId, unidadeId, opcoes: { semLeiturasDoMes?: boolean; vaga?: { guarnicaoId: string; funcaoId: string } })`: com a vaga, passa `guarnicaoId` e `funcaoId` ao `avaliarFaixa` (a CNH exigida já vem dele) e, por dia, trava com `"{rotulo} já preenchido"` quando a vaga tem, no dia e no turno, tantas alocações quanto o máximo da função (sem limite: nunca). No lote, `'Sem a CNH exigida'` vira `"pede CNH {exigida}"`; `'Fora do quadro de motoristas'` fica.

- [ ] **Step 1: Testes que falham:** a célula com `SEM_VOLUNTARIADO` traz `motivoSemVoluntariado: null`; com a cota esgotada, traz a frase da cota (Review Focus 1); a célula com choque não traz o campo; `vagas` com os rótulos; com `guarnicaoId`/`funcaoId`, o militar sem a CNH trava com `"pede CNH D"`; a vaga cheia trava com `"Motorista, ABT já preenchido"` e a de máximo 2 com uma pessoa não (Review Focus 2); só um dos dois na query → 400.
- [ ] **Step 2:** ver falhar (`pnpm --filter api exec vitest run <o arquivo>`); **Step 3:** implementar; **Step 4:** ver passar.
- [ ] **Step 5:** commit (`6.187: o mapa do lote com a vaga, o motivo sem o voluntariado e as vagas do serviço`).

### Task 2: A chave "Ignorar voluntariado" e a vaga por função (Escalar)

**Files:**
- Modify: `apps/web/src/componentes/grade/lote/FaixaDoLote.tsx`, `useLoteDaGrade.ts`, `lote.ts`
- Modify: o cliente do mapa do lote em `apps/web/src/api/escala-do-mes.ts` (a vaga na query)
- Test: o teste do lote em `apps/web/src/__testes__/` (procurar por `FaixaDoLote` ou `Vaga: escolher a cada clique`)

**Interfaces:**
- `Configuracao` ganha `ignorarVoluntariado: boolean` (desligada ao abrir e ao trocar de modo) e `vaga: 'sem' | 'cada' | \`${guarnicaoId}|${funcaoId}\``.
- `estadoDaCelula` no Escalar: com a chave ligada e `motivoSemVoluntariado` presente, o motivo da célula é `motivoSemVoluntariado`.
- A lista Vaga: "Vaga: sem função", "Vaga: escolher a cada clique" e depois uma opção por item de `mapa.vagas` (`"Vaga: Motorista, ABT"`). Escolhida uma vaga de função, o mapa é pedido com ela e cada clique livre grava direto naquela vaga (sem o menu). Trocar o serviço ou o turno volta a Vaga para "sem função" (P).
- Quem entra com a chave ligada fica "sem voluntariado", como no painel do dia: a Grade já marca pela elegibilidade; conferir que o quadradinho novo aparece com a mesma marca, sem código novo se já aparecer.

- [ ] **Step 1: Testes que falham:** a chave aparece só no Escalar, desligada; ligada, a célula `SEM_VOLUNTARIADO` fica livre e o clique grava; a de choque continua travada; as opções de vaga por função depois das duas de hoje; escolher "Vaga: Motorista, ABT" pede o mapa com a vaga e o clique grava com `guarnicaoId` e `funcaoId`; a célula "já preenchido" e a "pede CNH D" travadas com a dica; trocar o serviço volta a "sem função" (Review Focus 4); a vaga cheia com a chave ligada continua travada (Review Focus 5).
- [ ] **Step 2:** ver falhar; **Step 3:** implementar; **Step 4:** ver passar.
- [ ] **Step 5:** commit (`6.187: a chave Ignorar voluntariado e a vaga por função no Escalar`).

### Task 3: O Remover com "Todos" e o clique no quadradinho

**Files:**
- Modify: `apps/web/src/componentes/grade/lote/FaixaDoLote.tsx` (saem a caixa "Qualquer serviço" e `AVISO_DO_QUALQUER`), `useLoteDaGrade.ts` (saem o menu `saida` e as plaquinhas "Os dois"/"Todos" de `plaquinhasDoRemover`), `MenuDeVagas.tsx` (só se ficar sem uso no Remover; o Escalar continua usando)
- Modify: `apps/web/src/componentes/grade/CelulaDaGrade.tsx` (o clique no quadradinho aceso)
- Test: o teste do lote e o da célula da Grade

**Interfaces:**
- No Remover, a lista Serviço começa com `"Serviço: Todos"` (valor `'todos'`), que é a padrão (U); com "Todos", o campo Turno some (P) e todos os quadradinhos da célula acendem.
- Com um serviço escolhido, acendem só os quadradinhos daquele serviço e turno; os outros ficam apagados e sem efeito (P).
- `aoClicarNoBloco(linha, data, alocacaoId)`: o clique no quadradinho aceso tira só aquela alocação (U). Se a célula tem um só quadradinho aceso, o clique em qualquer parte da célula também o tira (P). Sem menu "qual sai?" e sem "Os dois" (U).
- O histórico e o "Desfazer" continuam iguais (um item por alocação tirada).

- [ ] **Step 1: Testes que falham:** o Remover abre com "Serviço: Todos" e sem Turno; não há mais a caixa "Qualquer serviço"; célula com dois serviços: o clique no quadradinho do PJES tira só o PJES (Review Focus 3); célula com um só aceso: o clique fora do quadradinho tira; com o serviço "Pronto" escolhido, o quadradinho do PJES fica apagado e o clique nele não faz nada.
- [ ] **Step 2:** ver falhar; **Step 3:** implementar; **Step 4:** ver passar.
- [ ] **Step 5:** commit (`6.187: o Remover com Todos e o clique no quadradinho do serviço`).

### Fim

- [ ] Regras: em `docs/negocio/regras/` (onde o lote da Grade está descrito, 6.84 e 6.146), a chave, as vagas por função e o Remover por quadradinho; coluna "Funciona": 6.187.
- [ ] `pnpm test && pnpm typecheck && pnpm build:vercel` (um pacote por vez).
- [ ] Fotografar a faixa do lote no Escalar (com a chave e uma vaga de função) e no Remover com "Todos", no computador e no celular.
- [ ] Revisão do Opus medium; push e o resumo à PLANEJAMENTO.

**Roteiro da VALIDAÇÃO (6.187):**
1. Escalar em lote num PJES: quem não marcou voluntariado aparece travado; ligar "Ignorar voluntariado" destrava só esses; quem tem choque, CNH, afastamento ou não é voluntário PJES continua travado.
2. Escolher "Vaga: Motorista, ABT": cada clique põe o militar nessa vaga; o dia em que ela já está preenchida e quem não tem a CNH ficam travados, com o motivo na dica.
3. Trocar o serviço: a Vaga volta para "sem função".
4. Remover: abre em "Serviço: Todos", sem o Turno; clicar no quadradinho de um serviço tira só ele; com um só serviço na célula, clicar em qualquer parte dela o tira.
5. Remover com um serviço escolhido: só os quadradinhos dele acendem.
