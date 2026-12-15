# 6.206 Acertos pequenos das revisões de 14/12 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Os menores que as revisões de 14/12 deixaram para depois e que não dependem de decisão do usuário (ordem dele de 14/12: "pode fazer pequenos ajustes que não dependam de decisão minha").

**Architecture:** Lote da Grade, prévia da pré-escala, ordenação das unidades, um ajuste de acessibilidade e textos das regras. Sem migração.

**Tech Stack:** Hono, React, Vitest.

**Spec:** os resumos das entregas 6.187, 6.195, 6.197, 6.202 e 6.203 (14/12), nas partes "Menores adiados".

## Global Constraints

- Sem migração. Nomes fictícios nos testes.
- Não mexer em `apps/api/src/instrucoes/`, na tela do registro da instrução, no quiz, em `lib/modulos.ts`, na Gestão à vista nem em `apps/api/src/laboratorio/` (a 6.204 e a 6.205, em curso).
- Regras: só a RN-22 (uma frase do lote) e a RN-142 (o texto). Ninguém mais mexe nelas agora.
- Memória apertada: os testes afetados; a suíte completa fica com a CI.

## Review Focus

1. Lote da Grade, Remover: a célula do turno que já começou aparece travada antes do clique, com a mesma dica do Escalar ("Turno que já começou: use o painel do dia."), e não chama o servidor (menor 1 da 6.203).
2. Lote numa escala remessada: o turno futuro aparece travado com o motivo que o servidor daria, e não livre (menor 2 da 6.203).
3. Lote com duas unidades: a lista "Vaga" diz a unidade quando o mesmo rótulo aparece nas duas ("Vaga: Motorista, ABT (1ª SB)") (menor da 6.187).
4. A prévia da pré-escala: os avisos da reserva e do titular afastado que dizem o mesmo dia em turnos diferentes levam a letra do turno ("Dia 18, turno A: …"), para não parecerem repetidos (menor da 6.197).
5. A ordem das unidades (Cotas das unidades de baixo, 6.202, e onde mais se ordena pela sigla): "1ª SB" antes de "10ª SB", pela ordem natural dos números (menor da 6.202). Usar `localeCompare(…, 'pt-BR', { numeric: true })` num ajudante só.

---

### Task 1: O lote (Review Focus 1, 2 e 3)

**Files:**
- Modify: `apps/api/src/escala/lote.ts`, `apps/web/src/componentes/grade/lote/useLoteDaGrade.ts`, `FaixaDoLote.tsx`
- Modify: `docs/negocio/regras/carga-expediente-choques.md` (uma frase no fim da RN-22)
- Test: os testes do lote na API e no site

- [ ] **Step 1: Testes que falham:** Review Focus 1, 2 e 3.
- [ ] **Step 2:** ver falhar; **Step 3:** implementar; **Step 4:** ver passar.
- [ ] **Step 5:** commit (`6.206: o lote trava o turno começado no Remover e na escala remessada, e diz a unidade da vaga`).

### Task 2: A prévia, a ordem das unidades, o tablist e os textos (Review Focus 4 e 5)

**Files:**
- Modify: `apps/api/src/escala/pre-escala.ts` (a letra do turno nos avisos da reserva e do titular afastado)
- Create ou Modify: o ajudante de ordem por sigla (procurar `localeCompare` sobre `sigla` em `apps/api/src/cadastros/cotas.ts` e nas leituras de unidades; centralizar)
- Modify: `apps/web/src/componentes/` (`PainelComMenu.tsx`: o `<p>` do título dentro do tablist vira `<span className="block">`, menor da 6.195)
- Modify: `docs/negocio/regras/` (a RN-142 diz "de serviço agora", como a 6.203 pôs na tela) e o comentário em `pacotes/contratos/src/inicio.ts`
- Test: `pre-escala-funcoes-padrao.test.ts`, o teste das cotas de baixo, o das Configurações

- [ ] **Step 1: Testes que falham:** Review Focus 4 e 5; o tablist sem `<p>`.
- [ ] **Step 2:** ver falhar; **Step 3:** implementar; **Step 4:** ver passar.
- [ ] **Step 5:** commit (`6.206: a letra do turno na prévia, a ordem natural das unidades e o título do menu`).

### Fim

- [ ] Typecheck, build:vercel e os testes afetados; a suíte completa fica com a CI.
- [ ] Revisão do Opus medium; push e o resumo à PLANEJAMENTO.

**Roteiro da VALIDAÇÃO (6.206):**
1. Lote, Remover: o turno que já começou aparece travado antes do clique.
2. Lote numa escala com duas unidades: a Vaga diz a unidade quando o rótulo se repete.
3. Prévia da pré-escala com reserva em dois turnos do mesmo dia: cada aviso diz o turno.
4. Tela Cotas da unidade de cima: as unidades de baixo em ordem natural (1ª, 2ª, …, 10ª).
