# 6.203 Acertos de tela do pool de 14/12 (itens 93, 101, 170, 171, 183 e 186) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task, and frontend-design:frontend-design for the screen tasks. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Seis acertos pequenos decididos pelo usuário no pool da VALIDAÇÃO (enviados em 14/12).

**Architecture:** Site e duas leituras da API (a Gestão à vista e o mapa do lote). Sem migração.

**Tech Stack:** React, Hono, Vitest.

**Spec:** itens 93, 101, 170, 171, 183 e 186 do pool da VALIDAÇÃO (o texto do 183 e do 186 está na página do pool).

## Global Constraints

- Sem migração. Nomes fictícios nos testes.
- Regras que esta entrega muda: a do lote da Grade (o turno que já começou; **fora** da RN-22 de `carga-expediente-choques.md`: se a regra do lote só existir na RN-22, acrescente uma frase no fim dela e avise no resumo) e a da Gestão à vista (RN-145). Nenhuma outra.
- Não mexer em `cotas.ts`, `cotas.tsx`, `exportar-cotas.ts`, `efetivo-do-dia.ts`, `efetivo-da-corporacao.ts`, `adjunto-do-dia.ts` nem `instrucoes/aplicacao.ts` (a 6.202, com a DESENVOLVIMENTO).
- Memória apertada: os testes afetados; a suíte completa fica com a CI.

## Review Focus

1. Lote da Grade: a célula de um turno que já começou aparece travada antes do clique, com a dica "Turno que já começou: use o painel do dia." (93).
2. A Visualização, escala aberta (`DiaCompacto.tsx`): quem entrou por permuta tem a marca "permuta", em cinza, depois do nome; "Sem escalado" só onde falta gente de fato: a função opcional (mínimo 0) vazia some; com "só os escalados no documento", nenhum "Sem escalado" (171).
3. "Ver no mapa" da tela inicial: a unidade do militar sem posição destaca como "A sua unidade" a primeira unidade de cima que tem posição (170).
4. A edição de um texto de ajuda (o "?"): o aviso "Todos podem ler este texto. Não ponha dados confidenciais." (101). A leitura continua aberta a qualquer conta.
5. Gestão à vista: o número "De serviço agora" conta quem está com o turno em andamento na hora em que a tela abre, sem rascunho; o Expediente só no horário dele (183). E a chave das Preferências diz "Sons curtos e vibração ao usar o sistema." (186).

---

### Task 1: O lote e a Visualização (93 e 171)

**Files:**
- Modify: `apps/api/src/escala/lote.ts` (a célula do turno que já começou trava com a frase; hoje só o clique recusa), `apps/web/src/componentes/visualizacao/DiaCompacto.tsx`
- Test: o teste do mapa do lote, `escala-aberta-compacta.test.tsx`

- [ ] **Step 1: Testes que falham:** Review Focus 1 e 2.
- [ ] **Step 2:** ver falhar; **Step 3:** implementar; **Step 4:** ver passar.
- [ ] **Step 5:** commit (`6.203: o turno começado no lote e a escala aberta com a permuta e sem vagas opcionais`).

### Task 2: O mapa, a ajuda, a Gestão à vista e a chave do som (170, 101, 183 e 186)

**Files:**
- Modify: `apps/web/src/componentes/inicio/MapaDasUnidades.tsx`; o editor do texto de ajuda (procurar a edição do "?"); `apps/api/src/inicio/gestao-a-vista.ts` (o número e a legenda "De serviço agora"); o texto da chave "Som e vibração" nas Preferências
- Test: os testes do mapa, da ajuda, da Gestão à vista (API e tela) e `encaixe-ao-arrastar.test.tsx` (a chave)

**Interfaces:** "De serviço agora": as alocações de escalas em prévia ou publicadas (sem rascunho) cujo turno contém a hora de agora (Recife); o Expediente só entre o início e o fim dele.

- [ ] **Step 1: Testes que falham:** Review Focus 3, 4 e 5.
- [ ] **Step 2:** ver falhar; **Step 3:** implementar; **Step 4:** ver passar.
- [ ] **Step 5:** commit (`6.203: o mapa, a ajuda, a Gestão à vista e o texto da chave do som`).

### Fim

- [ ] Typecheck, build:vercel e os testes afetados; a suíte completa fica com a CI.
- [ ] Revisão do Opus medium; push e o resumo à PLANEJAMENTO.

**Roteiro da VALIDAÇÃO (6.203):**
1. Lote da Grade: o turno que já começou aparece travado, com a dica.
2. Visualização, escala aberta: a marca "permuta" depois do nome de quem entrou por permuta; nenhuma função opcional vazia como "Sem escalado".
3. Tela inicial › "Ver no mapa", com um militar de unidade sem posição: a unidade de cima aparece como "A sua unidade".
4. Editar um texto de ajuda: o aviso "Todos podem ler este texto. Não ponha dados confidenciais."
5. Gestão à vista: "De serviço agora" muda com a hora do dia; o Expediente só conta no horário dele.
6. Preferências: "Sons curtos e vibração ao usar o sistema."
