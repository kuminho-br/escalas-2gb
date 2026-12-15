# 6.210.4 Registro de ocorrências: a Tabela e o Histórico, o Espelho do Mapa e os Incêndios florestais Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task, and frontend-design:frontend-design for every screen task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** As telas de depois do serviço: a Tabela (o dia em andamento) e o Histórico (um dia anterior), o Espelho do Mapa com o "Exportar planilha" e o relatório de Incêndios florestais.

**Architecture:** Consultas sobre as tabelas da 6.210.1, sem tabela nova (o documento da ideia, "Consultas, sem tabela"). Rotas novas em `apps/api/src/ocorrencias/consultas.ts`, com o "quem vê" de sempre; a exportação do Espelho em planilha, como as outras exportações. Sem migração.

**Tech Stack:** Hono, React, Vitest.

**Spec:** o mockup da prancha 2, **quase gabarito**: `docs/telas/refatoracao/ocorrencias/gestao.html` (com gestao.css e gestao.js), branch `docs-manual-visualizacao`, commit 4740fb3; publicado no Manual (prancha "Registro de ocorrências: depois do serviço"). A modelagem: `docs/ideias/ocorrencias.md` (decisões 16, 21 e 22; as escolhas da CONCEPÇÃO a confirmar).

## Global Constraints

- **Base:** a 6.210.1 e a 6.210.2 mescladas. Sem migração.
- **O Espelho como foi desenhado** (decisão do usuário de 15/12): natureza nas linhas, SBs nas colunas com 1º e 2º turno, as linhas próprias dos motivos embaixo, os totais. O layout fica numa constante só, com um teste.
- As duas escolhas da CONCEPÇÃO ainda a confirmar (Prevenção e Atividade comunitária como naturezas; Destaque como motivo; o seletor de data e o "Exportar" no Espelho) seguem como estão no documento e no mockup.
- Decisões do usuário de 15/12 (o mockup aprovado como está): Tabela e Histórico numa tela só; o Histórico sem a miniatura do mapa; o clique no número do Espelho lista as ocorrências somadas; a faixa "Em paralelo com o AppSheet" com os dias seguidos sem diferença (só a faixa, sem a tela da conferência).
- O "quem vê" (decisão 4) vale também no Espelho e na exportação; o estado das vítimas não sai na planilha do Espelho.
- Memória apertada: os testes afetados; a suíte completa fica com a CI.

## Review Focus

1. Tabela e Histórico: o dia em andamento é "Tabela"; um dia anterior vira "Histórico", com a faixa de quem ainda pode corrigir (até as 08h, quem despacha; depois, só nível ou competência); a anulada riscada e em cinza.
2. O Espelho conta só as finalizadas que contam: a Atendida pela natureza; Sem atuação, Cancelada, Trote e Destaque na linha própria; a Anulada em lugar nenhum; cada uma no dia de serviço e no turno do acionamento.
3. O número do Espelho lista as ocorrências somadas; o dia em andamento avisa que os números mudam.
4. Incêndios florestais: só os finalizados com subgrupo que pede área; o tempo de atuação de "chegou ao local" a "saiu do local" (a primeira chegada e a última saída das guarnições); a área como foi informada.
5. Quem não vê as ocorrências não vê o Espelho nem exporta.

---

### Task 1: As consultas na API
**Files:** Create: `apps/api/src/ocorrencias/consultas.ts` (a Tabela/Histórico com filtros, o Espelho, os Incêndios), a exportação do Espelho; Modify: `apps/api/src/ocorrencias/rotas.ts`, as varreduras de rota; Test: `apps/api/test/ocorrencias-consultas.test.ts`
- [ ] Testes do Review Focus 2, 4 e 5; ver falhar; implementar (o layout do Espelho numa constante); ver passar; commit (`6.210.4: a Tabela, o Espelho e os Incêndios na API`).

### Task 2: As telas
**Files:** Create: `componentes/ocorrencias/` (`TabelaEHistorico`, `EspelhoDoMapa`, `IncendiosFlorestais`); Modify: o menu do módulo (os números); Test: `ocorrencias-consultas.test.tsx`
- [ ] Testes do Review Focus 1 e 3; ver falhar; implementar pelo mockup; ver passar; commit (`6.210.4: as telas de depois do serviço`).

### Fim
- [ ] Regras em `docs/negocio/regras/ocorrencias.md` (o Espelho e o relatório).
- [ ] Typecheck, build:vercel e os testes afetados; a suíte completa fica com a CI.
- [ ] Fotografar as telas (computador e celular, dados fictícios) e comparar com o mockup.
- [ ] Revisão do Opus medium; push e o resumo à PLANEJAMENTO.

**Roteiro da VALIDAÇÃO (6.210.4):**
1. Tabela: as ocorrências do dia; troque para ontem: vira Histórico, com a faixa de quem ainda corrige.
2. Espelho do Mapa: a Atendida conta na natureza, a Cancelada na linha própria, a Anulada não conta; clique num número: aparecem as ocorrências somadas; "Exportar planilha".
3. Incêndios florestais: o incêndio em vegetação finalizado como Atendida, com a área e o tempo de atuação.
