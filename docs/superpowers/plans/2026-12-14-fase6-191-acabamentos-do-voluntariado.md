# 6.191 Acabamentos do voluntariado sem coleta e da pipeline de 13 e 14/12 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task, and frontend-design:frontend-design for the screen task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Os menores que as revisões deixaram para depois: no voluntariado sem coleta (6.186 e 6.186.1), na prévia das funções padrão (6.182.1) e no registro das alterações (o teste instável de 13/12).

**Architecture:** Uma migração pequena (0104): o gatilho do voluntariado pega a mesma trava do militar e do mês que a gravação usa, e o registro das alterações passa a carimbar a hora de cada linha (`clock_timestamp()`), para duas linhas da mesma transação saírem na ordem em que foram gravadas. O resto é API e tela.

**Tech Stack:** Hono, Postgres (PGlite nos testes), React, Vitest.

**Spec:** os resumos da DESENVOLVIMENTO 2 (6.186, 6.182.1) e da DESENVOLVIMENTO (6.186.1) de 13 e 14/12; a falha da CI de 13/12 em `apps/api/test/visualizacao-leitura.test.ts:217` (duas linhas do registro com a mesma hora, a ordem trocada). Regras: RN-39, RN-122, RN-146 (`docs/negocio/regras/cotas-voluntariado-permutas.md`).

## Global Constraints

- Migração **0104** (`0104_acabamentos_do_voluntariado.sql`). Nenhuma outra entrega aberta tem migração (a 6.189 não tem).
- Não mexer em `TrocarServico.tsx`, `EscolherMilitar.tsx`, `Acompanhamento.tsx` nem `Composicao.tsx` (são da 6.189).
- Nomes fictícios nos testes. Memória apertada: só os testes afetados, o typecheck e o build; a suíte completa fica com a CI.

## Review Focus

1. Duas linhas do registro gravadas na mesma transação (o "Tirou" e o "Pôs" da mesma mudança): saem sempre do mais novo para o mais velho, na ordem da gravação.
2. Gravar o voluntariado enquanto a prévia é lançada: a marca nunca fica por baixo de um serviço que não considera o voluntariado (a trava faz um esperar o outro).
3. O "Outro horário" num dia com um serviço: as horas que batem com o serviço não se escolhem.
4. O PATCH do voluntariado de outro militar com a situação que não permite escala: recusado com a frase de hoje, como no próprio.

---

### Task 1: A migração 0104 (a trava no gatilho e a hora de cada linha do registro)

**Files:**
- Create: `apps/api/banco/migracoes/0104_acabamentos_do_voluntariado.sql`
- Test: `apps/api/test/migracao-0104.test.ts`; rodar também `apps/api/test/visualizacao-leitura.test.ts` e os testes do voluntariado pela prévia

- [ ] **Step 1: Testes que falham:** duas linhas de `registro_de_alteracao` gravadas na mesma transação têm `em` diferentes, na ordem da gravação (Review Focus 1); o gatilho do voluntariado (o da alocação e o da prévia) chama `pg_advisory_xact_lock(hashtext('voluntariado:' || militar_id || ':' || aaaa-mm))`, a mesma chave de `travarMes` (`apps/api/src/voluntariado/lancamento.ts`), antes de cortar (conferir pelo texto da função no catálogo, como o teste da trava da 6.182.1 fez).
- [ ] **Step 2:** ver falhar; **Step 3:** escrever a migração (`alter table registro_de_alteracao alter column em set default clock_timestamp()` e as duas funções do gatilho refeitas com a trava); **Step 4:** ver passar, e o `visualizacao-leitura.test.ts` passar 20 vezes seguidas (`--repeat` ou um laço).
- [ ] **Step 5:** commit (`6.191: a trava no gatilho do voluntariado e a hora de cada linha do registro (migração 0104)`).

### Task 2: A API do voluntariado

**Files:**
- Modify: `apps/api/src/voluntariado/rotas.ts` (o `PATCH /militares/:id/voluntariado/:mes`)
- Test: `apps/api/test/voluntariado-sem-coleta.test.ts`

**Interfaces:** o `PATCH` do voluntariado de outro militar (e o do próprio pelo `/militares/:id`) confere a situação do militar no mês como o `PATCH /eu` confere: quem não pode ser escalado recebe 409 com a mesma frase (`mensagemSemEscala`). A lotação **não** é conferida: o voluntariado é do militar, sem unidade (modelagem de 13/12).

- [ ] **Step 1: Testes que falham:** o escalante grava o de um militar desativado → 409 com a frase; o de um militar de outra seção, ativo, que a unidade alcança → 200 (Review Focus 4).
- [ ] **Step 2:** ver falhar; **Step 3:** implementar; **Step 4:** ver passar.
- [ ] **Step 5:** commit (`6.191: o voluntariado de outro confere a situação no mês`).

### Task 3: As telas do voluntariado

**Files:**
- Modify: `apps/web/src/componentes/voluntariado/OutroHorario.tsx`, `CalendarioDoVoluntariado.tsx` (e `lib/voluntariado.ts`, se a conta estiver lá)
- Test: `apps/web/src/__testes__/voluntariado-travas.test.tsx`, `voluntariado.test.tsx`

**Interfaces e textos:**
- "Outro horário": as horas que batem com um serviço do dia ficam desligadas nos campos (Review Focus 3); o servidor continua recusando.
- O rodapé ("Alterações não salvas: N dias") e a conta das horas não contam a marca antiga que ficou por baixo de um bloco cinza.
- Na Confecção, quando o militar lançado é o próprio escalante, os recados dizem "Você já está escalado: …", como no Meu voluntariado.
- O dia todo ocupado não oferece "marcar o dia inteiro": o botão do dia diz `"Dia {n}: ocupado"` e não marca.
- No celular, a linha dos serviços do dia alinhada com a barra (os 4 px do resumo da 6.186.1).

- [ ] **Step 1: Testes que falham:** um para cada item acima.
- [ ] **Step 2:** ver falhar; **Step 3:** implementar; **Step 4:** ver passar.
- [ ] **Step 5:** commit (`6.191: os acabamentos das telas do voluntariado`).

### Task 4: Os textos da prévia e os documentos que ainda falam da coleta

**Files:**
- Modify: `apps/api/src/escala/pre-escala.ts` (perto da linha 169, o trecho de dias: dois dias seguidos saem "18 e 19", e não "18 a 19"; a vaga recusada sem ocupante, perto da linha 440, não diz "já tem a vaga ocupada")
- Modify: `docs/negocio/glossario.md` e `docs/negocio/processo-do-mes.md` (onde falam da coleta do voluntariado: o texto passa ao de hoje, sem coleta, com a janela de edição e a prévia)
- Test: o teste da prévia da pré-escala

- [ ] **Step 1: Testes que falham:** "Dias 18 e 19"; "Dias 3 a 5 e 9" continua; a vaga de máximo 0 com a frase certa (conferir qual ela já usa no painel do dia e repetir).
- [ ] **Step 2:** ver falhar; **Step 3:** implementar e reescrever os dois trechos dos documentos; **Step 4:** ver passar.
- [ ] **Step 5:** commit (`6.191: os textos da prévia e os documentos sem a coleta`).

### Fim

- [ ] Typecheck e build:vercel; os testes afetados. A suíte completa fica com a CI.
- [ ] Revisão do Opus medium; push e o resumo à PLANEJAMENTO.

**Roteiro da VALIDAÇÃO (6.191):**
1. Abra o "Outro horário" num dia em que você está escalado: as horas do serviço não se escolhem.
2. Num dia inteiro ocupado, o dia não oferece "marcar o dia inteiro".
3. Na Confecção, lançando o seu próprio voluntariado, os recados dizem "Você já está escalado".
4. Gerar a pré-escala com o adjunto trocado em dois dias seguidos: "Dias 18 e 19".
