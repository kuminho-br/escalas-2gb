# 6.210.2 Registro de ocorrências: as telas do serviço Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task, and frontend-design:frontend-design for every screen task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** As telas do serviço do registro de ocorrências, pelo mockup da DESIGN (prancha 1): a tela do despachante, o celular do chefe da guarnição, os formulários, as guarnições do dia e a vista de quem está de serviço e não despacha. O mapa vem na 6.210.3; a fila sem sinal numa etapa própria.

**Architecture:** Um módulo novo no site (`apps/web/src/routes/_app/ocorrencias*.tsx` e `apps/web/src/componentes/ocorrencias/`), sobre a API da 6.210.1. A tela relê `GET /ocorrencias/servico` a cada 10 segundos enquanto está aberta e visível (consulta periódica, como o quiz e a enquete), e na hora depois de cada ação. A carta "Ocorrências" na tela inicial para quem vê ou despacha (`lib/modulos.ts`).

**Tech Stack:** React, TanStack Router e Query, Tailwind, Vitest + Testing Library.

**Spec:** o mockup, **quase gabarito**: `docs/telas/refatoracao/ocorrencias/` (index.html, ocorrencias.css, ocorrencias.js), branch `docs-manual-visualizacao`, commit 7c73cfd; publicado no Manual (artefato GNMQKUXn463nYqDLErXE6X, prancha "Registro de ocorrências: o serviço"). A modelagem: `docs/ideias/ocorrencias.md`. A decisão do usuário de 14/12: o chefe abre direto na ocorrência em que está empenhado e pode navegar pelas outras.

## Global Constraints

- **Base:** o contrato da 6.210.1 (a PLANEJAMENTO manda o hash); o rebase na main depois que a 6.210.1 mesclar. Sem migração.
- Fidelidade máxima ao mockup; listar os desvios. Decisões do usuário de 15/12 (o mockup aprovado como está, commit 95b9945): as três colunas por estado com a SB como filtro; o detalhe que começa pelas guarnições e pelo andamento; a guarnição empenhada em cartão escuro, sem vermelho nem amarelo; o toque no horário grava na hora, com "Desfazer"; o hospital só aparece no trilho quando a guarnição foi para lá.
- As cores dos estados são as que o sistema já tem: alerta (#B3261E), pendência (#8A5A00 no texto, #C98A12 na faixa) e aprovado (#24693F), sempre com ícone e nome juntos.
- A guarnição continua "empenhada" depois que a ocorrência é finalizada, até o "chegou no zero" (conferido com a modelagem: só volta a Disponível com ele); no celular do chefe, a ocorrência finalizada segue aberta só para os horários.
- No celular do chefe, o próximo horário é um botão único de 76 px, preso embaixo, com "Desfazer" e "Ajustar hora" depois do toque.
- O despachante no celular está desenhado (prancha 1, figura "O despachante no celular", commit 4740fb3): as três colunas viram abas com a contagem, o detalhe e os formulários ocupam a tela toda, e "Nova ocorrência" fica presa embaixo. O menu do módulo segue a prancha 2 (o serviço: Ocorrências, Guarnições do dia, Mapa; os números e as listas entram com a 6.210.4 e a 6.210.1).
- Não mexer em `apps/api/` além do que a tela precisar ler e não houver (pedir à PLANEJAMENTO antes).
- Nomes fictícios nos testes. Memória apertada: os testes afetados; a suíte completa fica com a CI.

## Review Focus

1. Quem está de serviço e não despacha vê sem os botões de mudar, com "Assumir o despacho"; ao assumir, os botões aparecem.
2. O chefe da guarnição empenhada abre direto na ocorrência dela; o toque no próximo horário grava a hora; "Desfazer" tira o último toque; "Ajustar hora" muda a hora gravada.
3. Finalizar: Atendida pede a classificação completa (com "Outro"); incêndio em vegetação pede a área; Anulada pede só o porquê.
4. Empenhar: primeiro as guarnições da SB da ocorrência; na guarnição que está voltando, "Desviar para cá".
5. As guarnições do dia: disponível, empenhada (com a ocorrência e a fase) e indisponível (sem ninguém escalado ou baixada, com o motivo), com o telefone funcional; a tela muda sozinha quando outra pessoa grava (a releitura de 10 s).

---

### Task 1: A tela do despachante e as guarnições do dia
**Files:** Create: `apps/web/src/routes/_app/ocorrencias.tsx`, `apps/web/src/componentes/ocorrencias/` (`ColunasPorEstado`, `DetalheDaOcorrencia`, `TrilhoDosHorarios`, `LinhaDoTempo`, `GuarnicoesDoDia`); Modify: `apps/web/src/lib/modulos.ts` (a carta), `apps/web/src/api/ocorrencias.ts`; Test: `apps/web/src/__testes__/ocorrencias-despachante.test.tsx`
- [ ] **Step 1:** testes do Review Focus 1, 4 e 5. **Step 2:** ver falhar. **Step 3:** implementar pelo mockup. **Step 4:** ver passar. **Step 5:** commit (`6.210.2: a tela do despachante e as guarnições do dia`).

### Task 2: Os formulários
**Files:** Create: `componentes/ocorrencias/` (`NovaOcorrencia`, `EscolherClassificacao`, `Andamento`, `Finalizar`, `Empenhar`, `BaixarGuarnicao`), em janela no computador e tela cheia no celular; Test: `ocorrencias-formularios.test.tsx`
- [ ] **Step 1:** testes do Review Focus 3 e 4; a nova ocorrência só com natureza e cidade obrigatórias. **Step 2:** ver falhar. **Step 3:** implementar. **Step 4:** ver passar. **Step 5:** commit (`6.210.2: os formulários das ocorrências`).

### Task 3: O celular do chefe da guarnição
**Files:** Create: `componentes/ocorrencias/CelularDoChefe.tsx` (as três abas: a ocorrência dele, todas só leitura, a guarnição); Test: `ocorrencias-chefe.test.tsx`
- [ ] **Step 1:** testes do Review Focus 2; depois de "Saiu do local", "Chegou no zero" é o botão grande e "Chegou ao hospital" o menor; a aba da guarnição com "Baixar" e "Voltou ao serviço". **Step 2:** ver falhar. **Step 3:** implementar. **Step 4:** ver passar. **Step 5:** commit (`6.210.2: o celular do chefe da guarnição`).

### Fim
- [ ] A ajuda inicial do módulo (o "?"), curta.
- [ ] Typecheck, build:vercel e os testes afetados; a suíte completa fica com a CI.
- [ ] Fotografar as telas no computador e no celular (dados fictícios) e comparar com o mockup; listar os desvios.
- [ ] Revisão do Opus medium; push e o resumo à PLANEJAMENTO.

**Roteiro da VALIDAÇÃO (6.210.1 e 6.210.2, no Laboratório primeiro):**
1. Cadastros: importe uma taxonomia de teste e os municípios; marque a área de atendimento de duas SBs; ponha a marca "despacha ocorrências" numa função e escale alguém nela.
2. Como despachante: registre uma ocorrência só com natureza e cidade; empenhe uma guarnição da SB; registre um andamento.
3. No celular do chefe dessa guarnição: a ocorrência abre direto; toque nos horários, "Desfazer" um, ajuste a hora de outro.
4. Finalize como Atendida (pede a classificação completa) e como Anulada (pede só o porquê).
5. Guarnições do dia: a empenhada só volta a Disponível com "Chegou no zero"; baixe uma guarnição com motivo e volte.
6. Como alguém de serviço que não despacha: vê sem os botões; "Assumir o despacho" libera.
7. Quem não tem nível, competência, nem está de serviço: não vê nada.
