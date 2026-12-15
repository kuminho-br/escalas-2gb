# 6.207 O mês lembrado, os dias da cota com Salvar e o calendário do voluntariado mais limpo Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task, and frontend-design:frontend-design for every screen task (o usuário pediu a skill no item 203). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Três itens decididos pelo usuário no pool da VALIDAÇÃO (enviados em 14/12): 71, 87 e 203.

**Architecture:** Só o site. Sem migração, sem mudança de API.

**Tech Stack:** React, Vitest + Testing Library.

**Spec:** itens 71, 87 e 203 do pool da VALIDAÇÃO; (U) é do usuário, (P) é proposta da VALIDAÇÃO aceita junto. As imagens do 203 estão em `itens/203` do pool; uma traz um nome real e **não** vai para o repositório. Sem mockup: são mudanças pequenas e decididas.

## Global Constraints

- Sem migração. Nomes fictícios nos testes.
- Não mexer em `apps/api/src/instrucoes/`, no quiz, em `lib/modulos.ts`, na Gestão à vista, em `apps/api/src/laboratorio/` (6.204 e 6.205) nem no lote da Grade e em `pre-escala.ts` (6.206).
- Regras: nenhuma muda (só a tela); se a RN do voluntariado descrever os serviços embaixo do dia, ajuste a frase.
- Memória apertada: os testes afetados; a suíte completa fica com a CI.

## Review Focus

1. As telas Cotas, Voluntariado (da Confecção) e Oficiais abrem no último mês visto, como a Escala do mês; a Minha escala continua no mês atual (71).
2. Dias da cota: mexer nas metas não grava; "Salvar" grava, "Cancelar" desfaz; fechar com mudança pergunta se descarta (87).
3. O "+" de um dia desliga quando a soma das metas chega ao total da cota, com a dica `"A soma das metas chegou à cota do mês."`; o máximo do dia continua subindo junto com a meta (87).
4. O calendário do voluntariado: sem o texto dos serviços embaixo de cada dia; a faixa na cor do serviço continua; no alto, uma legenda com os serviços do mês (o quadradinho na cor e o nome); a dica ao passar o mouse diz o serviço e o horário; sem o fundo vinho atrás de "hoje" (o fio vinho do alto do cartão fica) (203).
5. No celular: tocar no bloco ocupado continua dizendo o serviço e o horário, no recado âmbar de hoje (203).

---

### Task 1: O mês lembrado (71)

**Files:**
- Modify: `apps/web/src/lib/mes-de-trabalho.ts` e as rotas `cotas`, `voluntariado` e a dos Oficiais (procurar como a Escala do mês usa o mês lembrado e repetir)
- Test: os testes dessas três telas e o da Minha escala

- [ ] **Step 1: Testes que falham:** Review Focus 1.
- [ ] **Step 2:** ver falhar; **Step 3:** implementar; **Step 4:** ver passar.
- [ ] **Step 5:** commit (`6.207: Cotas, Voluntariado e Oficiais lembram o mês`).

### Task 2: Os dias da cota com Salvar e Cancelar (87)

**Files:**
- Modify: `apps/web/src/componentes/cotas/CalendarioDaCota.tsx`
- Test: o teste do calendário da cota

- [ ] **Step 1: Testes que falham:** Review Focus 2 e 3.
- [ ] **Step 2:** ver falhar; **Step 3:** implementar; **Step 4:** ver passar.
- [ ] **Step 5:** commit (`6.207: os dias da cota com Salvar e Cancelar, e o + até a cota`).

### Task 3: O calendário do voluntariado mais limpo (203)

**Files:**
- Modify: `apps/web/src/componentes/voluntariado/CalendarioDoVoluntariado.tsx`
- Test: `voluntariado-travas.test.tsx`, `meu-voluntariado.test.tsx`

- [ ] **Step 1: Testes que falham:** Review Focus 4 e 5.
- [ ] **Step 2:** ver falhar; **Step 3:** implementar com a skill de design front-end; **Step 4:** ver passar.
- [ ] **Step 5:** commit (`6.207: o calendário do voluntariado sem o texto dos serviços, com a legenda`).

### Fim

- [ ] Typecheck, build:vercel e os testes afetados; a suíte completa fica com a CI.
- [ ] Fotografar o calendário do voluntariado no computador e no celular (dados fictícios).
- [ ] Revisão do Opus medium; push e o resumo à PLANEJAMENTO.

**Roteiro da VALIDAÇÃO (6.207):**
1. Veja novembro na tela Cotas, vá a outra tela e volte: abre em novembro. O mesmo no Voluntariado e nos Oficiais. A Minha escala abre no mês atual.
2. Dias da cota: mude as metas e feche sem salvar: pergunta se descarta. "Salvar" grava. O "+" para quando a soma chega à cota.
3. Meu voluntariado: os dias sem o texto dos serviços; a legenda no alto; o mouse no bloco mostra o serviço e o horário; "hoje" sem o fundo vinho.
4. No celular: tocar no bloco ocupado mostra o serviço e o horário.
