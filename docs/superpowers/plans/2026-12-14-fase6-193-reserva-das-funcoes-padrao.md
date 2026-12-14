# 6.193 Funções padrão: a reserva Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task, and frontend-design:frontend-design for the screen task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Na janela "Funções padrão", cada titular pode ter uma reserva da mesma equipe; nos dias em que o titular está afastado, a pré-escala põe a reserva na vaga dele (item 200, parte 3).

**Architecture:** Uma coluna nova no `funcao_padrao` (migração 0106) e um passo a mais na pré-escala, antes das principais dos outros: o titular afastado no dia cede a vaga à reserva, que sai da própria vaga. Começa **depois** da 6.192 mesclada (os mesmos arquivos).

**Tech Stack:** Hono, Postgres (PGlite nos testes), zod, React, Vitest.

**Spec:** item 200 do pool da VALIDAÇÃO, modelado com o usuário em 14/12; decisão do usuário de 14/12: **a reserva sai da própria vaga** (e não acumula as duas), e a vaga que ela deixou fica descoberta, com aviso. Sem mockup (decisão de 14/12). O plano da 6.192: `2026-12-14-fase6-192-acumulo-e-vagas-descobertas.md`.

## Global Constraints

- Migração **0106** (`0106_funcao_padrao_reserva.sql`).
- (P) A reserva é da mesma equipe do titular, escolhida na linha dele; sem reserva da reserva: a reserva também afastada deixa a vaga vazia, com aviso.
- (P) O adjunto de dia continua pela antiguidade (RN-139): a reserva não vale para a vaga do adjunto.
- Textos: a lista `"Reserva"` na linha (opção vazia `"Sem reserva"`); os avisos da prévia: `"Dias {dias}: {reserva} cobriu {Função}, {Guarnição} de {titular}, afastado; a vaga {Função}, {Guarnição} de {reserva} ficou sem ninguém."` e `"Dias {dias}: {titular} e a reserva {reserva} afastados; {Função}, {Guarnição} ficou sem ninguém."` (os dias no formato da prévia, "Dias 18 e 19", "Dias 3 a 5 e 9").
- Nomes fictícios nos testes. Memória apertada: os testes afetados; a suíte completa fica com a CI.

## Review Focus

1. A reserva que tem acúmulos (6.192): ao cobrir o titular, ela leva a vaga do titular como principal e os acúmulos do titular, e não os dela? Decisão leve: leva só a principal do titular; os acúmulos do titular e os dela ficam vazios no dia, com o aviso de vaga sem ninguém.
2. Duas pessoas com a mesma reserva, as duas afastadas no mesmo dia: a reserva cobre a mais antiga; a outra vaga fica vazia, com aviso.
3. A reserva que é o adjunto de dia nesse dia: continua adjunto; a vaga do titular fica vazia, com aviso.
4. Trocar a equipe do titular ou da reserva no mês seguinte: a reserva que não é mais da mesma equipe não é copiada (e a janela avisa "sem padrão" como hoje).

---

### Task 1: A coluna, o contrato e a gravação

**Files:**
- Create: `apps/api/banco/migracoes/0106_funcao_padrao_reserva.sql` (`reserva_militar_id uuid references militar (id) on delete set null`, `check (reserva_militar_id is distinct from militar_id)`)
- Modify: `pacotes/contratos/src/funcoes-padrao.ts` (`PadraoDoMilitar.reservaId: string | null`; `NovosPadroes.padroes[i].reservaId: Id.nullable().default(null)`)
- Modify: `apps/api/src/escala/funcoes-padrao.ts` (ler, gravar e copiar; recusar a reserva fora da equipe do titular no mês com `"A reserva precisa ser da mesma equipe."`)
- Test: `apps/api/test/funcoes-padrao.test.ts`, `apps/api/test/migracao-0106.test.ts`

- [ ] **Step 1: Testes que falham:** gravar e ler a reserva; recusar a de outra equipe e a própria pessoa; a cópia do mês seguinte (Review Focus 4).
- [ ] **Step 2:** ver falhar; **Step 3:** implementar; **Step 4:** ver passar.
- [ ] **Step 5:** commit (`6.193: a reserva das funções padrão (migração 0106)`).

### Task 2: A pré-escala com a reserva

**Files:**
- Modify: `apps/api/src/escala/pre-escala.ts`
- Modify: `docs/negocio/regras/` (RN-144)
- Test: o teste da pré-escala com funções padrão

**Interfaces:** em cada dia e turno, antes das principais: para cada titular afastado no dia (o mesmo afastamento que a pré-escala já respeita) com reserva não afastada, que não é o adjunto do dia, a reserva entra na vaga do titular como principal e **sai** da própria; a vaga dela fica vazia e entra no aviso. Os demais seguem como na 6.192. Os avisos nas frases do topo, juntando os dias.

- [ ] **Step 1: Testes que falham:** a reserva cobre o titular afastado e a vaga dela fica vazia, com o aviso; os dois afastados; Review Focus 1, 2 e 3.
- [ ] **Step 2:** ver falhar; **Step 3:** implementar e atualizar a RN-144; **Step 4:** ver passar.
- [ ] **Step 5:** commit (`6.193: a pré-escala põe a reserva na vaga do titular afastado`).

### Task 3: A lista "Reserva" na janela

**Files:**
- Modify: `apps/web/src/componentes/escala-do-mes/FuncoesPadrao.tsx`
- Test: o teste da janela Funções padrão

**Interfaces:** na linha do titular, depois da principal e antes do "+", a lista "Reserva" com "Sem reserva" e os militares da mesma equipe (sem o próprio), em ordem de antiguidade; ligada só com a principal escolhida. No celular, numa linha própria. O quadro "Faltam" da 6.192 não muda por causa da reserva (ela só vale nos dias de afastamento).

- [ ] **Step 1: Testes que falham:** a lista só com a mesma equipe; desligada sem a principal; salvar manda `reservaId`.
- [ ] **Step 2:** ver falhar; **Step 3:** implementar; **Step 4:** ver passar.
- [ ] **Step 5:** commit (`6.193: a lista Reserva na janela Funções padrão`).

### Fim

- [ ] Typecheck, build:vercel e os testes afetados; a suíte completa fica com a CI. DER regenerado.
- [ ] Revisão do Opus medium; push e o resumo à PLANEJAMENTO.

**Roteiro da VALIDAÇÃO (6.193):**
1. Funções padrão: escolha a reserva de um titular (só aparecem os da mesma equipe); salve e reabra.
2. Lance um afastamento do titular em dois dias seguidos e gere a pré-escala: nesses dias a reserva está na vaga do titular, e a prévia diz "Dias {x} e {y}: {reserva} cobriu … de {titular}, afastado; a vaga … de {reserva} ficou sem ninguém."
3. Com a reserva também afastada: a vaga fica vazia, com o aviso.
