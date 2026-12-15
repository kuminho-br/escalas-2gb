# 6.189 Acertos do Trocar, do Escolher militar, da enquete e da ordem das funções (itens 176, 191 e 193) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task, and frontend-design:frontend-design for the screen tasks. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Três acertos pequenos decididos pelo usuário no pool da VALIDAÇÃO (enviados em 14/12): a janela "Trocar" com a busca e os grupos recolhíveis (e o "Escolher militar" com os mesmos grupos); a lista de grupos da enquete da maior participação para a menor; as setas para mudar a ordem das funções na composição da guarnição.

**Architecture:** Só o site. A composição já grava a ordem recebida (`PUT /guarnicoes/:id/versoes/:mes`, `gravarVersao` regrava na ordem da lista): mudar a ordem na tela basta. Sem migração.

**Tech Stack:** React, Vitest + Testing Library.

**Spec:** itens 176, 191 e 193 do pool da VALIDAÇÃO (as notas em `itens/<número>`; as imagens trazem nomes reais e **não** vão para o repositório). A ordem de antiguidade do 176 já foi resolvida pela 6.180.

## Global Constraints

- Sem migração. Nomes fictícios nos testes.
- Textos: a busca `"Buscar por nome ou matrícula"` (a mesma da "Escolher militar"); os grupos "Da unidade", "Externos", "Acumulando", "Em choque" e "Já escalados neste dia"; as setas com nome acessível `"Subir {função}"` e `"Descer {função}"`.
- `TrocarServico.tsx` e a Grade: a 6.187 mexe no lote da Grade (`componentes/grade/lote/` e `CelulaDaGrade.tsx`); esta entrega não toca nesses arquivos.

## Review Focus

1. A busca do "Trocar" com um grupo recolhido: o grupo que tem alguém com o nome buscado mostra quantos acharam, mesmo fechado (o cabeçalho com a contagem), e abrir mostra só eles.
2. A busca e as abas "Por outro militar" e as outras do "Trocar": a busca só existe em "Por outro militar".
3. A enquete com dois grupos na mesma porcentagem: a ordem entre eles é pelo nome (pt-BR), e não pula a cada atualização.
4. A primeira função não tem "Subir" ativo e a última não tem "Descer"; a ordem nova vale depois de salvar e reabrir a guarnição.
5. O "Escolher militar" sem abas: a chave de voluntariado e a busca continuam valendo para todos os grupos.

---

### Task 1: O "Trocar" com a busca e os grupos recolhíveis; o "Escolher militar" com os mesmos grupos (176)

**Files:**
- Create: `apps/web/src/componentes/GrupoRecolhivel.tsx` (o cabeçalho com o nome e a contagem, que abre e fecha; `aria-expanded`)
- Modify: `apps/web/src/componentes/grade/TrocarServico.tsx` (a busca na aba "Por outro militar"; os cinco grupos recolhíveis; ao abrir, só "Já escalados neste dia" vem fechado)
- Modify: `apps/web/src/componentes/escala-do-mes/EscolherMilitar.tsx:105-120` (as quatro abas viram os mesmos grupos recolhíveis, todos abertos ao abrir)
- Test: os testes do "Trocar" e do "Escolher militar" em `apps/web/src/__testes__/`

**Interfaces:**
- `GrupoRecolhivel({ titulo, quantos, abertoAoAbrir, children })`: o cabeçalho é um botão `"{titulo} ({quantos})"`; o grupo vazio diz `"Ninguém neste grupo."` (com busca, `"Ninguém com esse nome neste grupo."`), como as abas dizem hoje.
- A busca filtra por nome de guerra e matrícula com `normalizarBusca` (`@/lib/texto`), como a "Escolher militar".
- Decisão leve da PLANEJAMENTO: "a Escolher militar ganha os mesmos grupos recolhíveis" troca as abas pelos grupos (as abas e os grupos juntos seriam dois jeitos de esconder a mesma lista).

- [ ] **Step 1: Testes que falham:** o "Trocar" › "Por outro militar" tem a busca; as outras abas não (Review Focus 2); os cinco grupos com contagem, só "Já escalados neste dia" fechado ao abrir; buscar com um grupo fechado atualiza a contagem dele (Review Focus 1); o "Escolher militar" mostra os quatro grupos abertos, sem abas, com a busca e a chave valendo em todos (Review Focus 5).
- [ ] **Step 2:** ver falhar; **Step 3:** implementar; **Step 4:** ver passar.
- [ ] **Step 5:** commit (`6.189: o Trocar com a busca e os grupos recolhíveis, e o Escolher militar com os mesmos grupos`).

### Task 2: A enquete da maior participação para a menor (191)

**Files:**
- Modify: `apps/web/src/componentes/enquete/Acompanhamento.tsx:98-110` (`of-grupos`)
- Test: o teste do acompanhamento da enquete

**Interfaces:** os grupos em ordem de `votaram / total` decrescente (o grupo com `total` 0 conta como 0); no empate, pelo nome (`localeCompare` pt-BR). A ordem só da lista de barras; o `Faltam` e o `Votos` seguem com a ordem de hoje.

- [ ] **Step 1: Teste que falha:** três grupos (2 de 10, 5 de 5, 3 de 6) saem 5 de 5, 3 de 6, 2 de 10; dois empatados saem pelo nome (Review Focus 3).
- [ ] **Step 2:** ver falhar; **Step 3:** implementar; **Step 4:** ver passar.
- [ ] **Step 5:** commit (`6.189: os grupos da enquete da maior participação para a menor`).

### Task 3: As setas da ordem das funções (193)

**Files:**
- Modify: `apps/web/src/componentes/guarnicoes/Composicao.tsx` (ao lado do "Remover", "Subir" e "Descer" em cada linha, no computador e no celular)
- Test: o teste da composição/guarnição

**Interfaces:** `mover(chave, -1 | 1)` troca a linha com a vizinha na lista que vai para o `aoMudar`; a gravação é a de hoje (a ordem da lista). Setas, e não arrastar (a proposta da VALIDAÇÃO; arrastar não tem teclado nem toque fácil).

- [ ] **Step 1: Testes que falham:** "Descer Chefe de linha" põe o Chefe depois da função de baixo; a primeira sem "Subir" ativo e a última sem "Descer" (Review Focus 4); salvar manda a composição na ordem nova.
- [ ] **Step 2:** ver falhar; **Step 3:** implementar; **Step 4:** ver passar.
- [ ] **Step 5:** commit (`6.189: subir e descer as funções na composição da guarnição`).

### Fim

- [ ] `pnpm test && pnpm typecheck && pnpm build:vercel` (um pacote por vez).
- [ ] Fotografar o "Trocar" e o "Escolher militar" (computador e celular) e a composição com as setas.
- [ ] Revisão do Opus medium; push e o resumo à PLANEJAMENTO.

**Roteiro da VALIDAÇÃO (6.189):**
1. Grade › "Trocar" › "Por outro militar": a busca "Buscar por nome ou matrícula"; os grupos se recolhem; ao abrir, só "Já escalados neste dia" vem fechado.
2. "Escolher militar": os mesmos grupos recolhíveis, no lugar das abas; a busca e a chave de voluntariado valem para todos.
3. Enquete › acompanhamento: as barras das unidades da maior porcentagem de votantes para a menor.
4. Guarnição › composição: "Subir" e "Descer" em cada função; ponha o Chefe de linha antes do Auxiliar de linha, salve e reabra: a ordem ficou.
