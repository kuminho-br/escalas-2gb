# 6.212 Acabamentos dos temas e das ocorrências Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task, and frontend-design:frontend-design for the screen tasks. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Os menores das revisões da 6.208.1 (a tela inicial clara), da 6.210.2 (as telas do serviço das ocorrências) e da 6.210.4 (a Tabela, o Espelho e os Incêndios) que não dependem de decisão do usuário.

**Architecture:** Site e duas leituras da API das ocorrências. Sem migração.

**Tech Stack:** React, Hono, Vitest.

**Spec:** os resumos da DESENVOLVIMENTO (6.208.1) e da DESENVOLVIMENTO 2 (6.210.2 e 6.210.4) de 15/12; o mockup aprovado dos temas (`docs/telas/refatoracao/temas/`) e das ocorrências (`docs/telas/refatoracao/ocorrencias/`).

## Global Constraints

- Sem migração. Nomes fictícios nos testes.
- **Base:** a 6.208.1 (#712) e a 6.210.2 (#713) mescladas; a 6.210.4 (o PR abre depois da 6.210.2) também, se a Task 3 mexer nos arquivos dela. A PLANEJAMENTO avisa.
- Não mexer em `cota-do-servico.ts`, `cotas.ts` nem nas contas de cota (a 6.211, urgente, com a DESENVOLVIMENTO), nem no endereço e no mapa das ocorrências (a 6.210.3).
- Regras: só as das ocorrências (`docs/negocio/regras/ocorrencias.md`). Cores só por token (o teste tema-escuro).
- Memória apertada: os testes afetados e os guardas; a suíte completa fica com a CI.

## Review Focus

1. A tela inicial clara: o painel de avisos fica translúcido sobre a foto, como na prancha aprovada; o texto continua legível (contraste de pelo menos 4,5).
2. Configurações › Imagens dos módulos: a pré-visualização segue o tema da conta (no Claro, os cartões claros).
3. "Assumir o despacho" pede confirmação: `"Assumir o despacho até as 08h?"` / `"Você passa a registrar e empenhar ocorrências do grupamento até o fim deste serviço."` / "Cancelar" e "Assumir".
4. A faixa do Histórico diz a regra certa: `"Quem despacha corrige a finalizada até as 08h seguintes à finalização; depois, só quem tem nível de acesso ou a competência Ocorrências."`.
5. "Reabrir" e "Voltou ao serviço" com a mesma trava de toque duplo dos horários; a API recusa baixar uma guarnição empenhada (hoje só a tela impede), com `"A guarnição está empenhada. Marque Chegou no zero antes de baixar."`; a API recusa dia futuro na Tabela, no Espelho e nos Incêndios (400, `"Esse dia ainda não começou."`).

---

### Task 1: Os temas (Review Focus 1 e 2)
**Files:** Modify: o painel de avisos da tela inicial (`apps/web/src/componentes/inicio/`) e o CSS da inicial clara; a pré-visualização em `componentes/configuracoes/` (Imagens dos módulos); Test: `tela-inicial-clara.test.tsx`, o teste das Imagens dos módulos
- [ ] Testes que falham; ver falhar; implementar pelo mockup; ver passar; commit (`6.212: o painel translúcido na inicial clara e a pré-visualização no tema`).

### Task 2: As ocorrências na tela (Review Focus 3 e 4, e a trava do 5)
**Files:** Modify: `componentes/ocorrencias/` (o "Assumir o despacho", a faixa do Histórico, os botões "Reabrir" e "Voltou ao serviço"); Test: `ocorrencias-despachante.test.tsx`, `ocorrencias-consultas.test.tsx`, `ocorrencias-chefe.test.tsx`
- [ ] Testes que falham; ver falhar; implementar; ver passar; commit (`6.212: o Assumir o despacho com confirmação, a faixa do Histórico e a trava de toque duplo`).

### Task 3: As ocorrências na API (o resto do Review Focus 5)
**Files:** Modify: `apps/api/src/ocorrencias/` (a baixa de guarnição empenhada; o dia futuro nas consultas); `docs/negocio/regras/ocorrencias.md`; Test: `ocorrencias-ciclo.test.ts`, `ocorrencias-consultas.test.ts`
- [ ] Testes que falham; ver falhar; implementar; ver passar; commit (`6.212: a API recusa baixar a empenhada e o dia futuro`).

### Fim
- [ ] Typecheck, build:vercel, os testes afetados, os guardas e as varreduras; a suíte completa fica com a CI.
- [ ] Revisão do Opus medium; push e o resumo à PLANEJAMENTO.

**Roteiro da VALIDAÇÃO (6.212):**
1. Tema Claro: o painel de avisos da tela inicial translúcido sobre a foto, legível.
2. Configurações › Imagens dos módulos, no Claro: a pré-visualização clara.
3. Ocorrências: "Assumir o despacho" pede confirmação; a faixa do Histórico com a regra das 08h.
4. Tentar baixar uma guarnição empenhada: recusado com a frase.
