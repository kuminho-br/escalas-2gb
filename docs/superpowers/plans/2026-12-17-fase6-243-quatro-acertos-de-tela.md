# 6.243 — Quatro acertos de tela (itens 217, 219, 220 e 221 da VALIDAÇÃO)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task, com frontend-design:frontend-design (é tela). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** os quatro acertos que o usuário decidiu na VALIDAÇÃO em 17/12: o serviço sempre na placa do Escolher militar, o selo "Em evidência" sem a data, e, no celular, a régua das horas e o aviso de salvo do Meu voluntariado sempre à vista.

**Architecture:** só o site. Quatro tarefas independentes, uma por item. Sem API, sem migração, sem RN.

**Tech Stack:** React, Tailwind, Vitest.

**Spec:** itens 217, 219, 220 e 221 do pool da VALIDAÇÃO, mandados pela VALIDAÇÃO em 17/12 por ordem do usuário. O texto está transcrito em cada tarefa.

## Global Constraints

- Sem cor nova e sem texto novo além dos escritos aqui.
- No computador, o 220 e o 221 não mudam nada.
- Base: a origin/main **depois** da 6.240 (ela mexe em `CalendarioDoVoluntariado.tsx`).

## Review Focus

- **217, chave desmarcada:** o militar de outra equipe fica só com o JES (a 6.234) e aparece com "JES" fixo, se a faixa tem mais de um serviço.
- **217, faixa de um serviço só:** a placa fica como hoje, sem marca fixa.
- **220, as duas telas:** a régua para abaixo do cabeçalho no Meu voluntariado e também no Voluntariado da Confecção (`routes/_app/voluntariado.tsx`), que usa o mesmo componente.
- **221, nova mudança depois de salvar:** o aviso de salvo sai da barra e volta "Alterações não salvas".
- **219, a data de fim:** a evidência continua acabando na data, e a data continua em Configurações › Módulos em evidência.

---

### Task 1 (217): O serviço sempre na placa do Escolher militar

Decidido: "o serviço fica sempre na placa. Com um só possível, aparece fixo (ex.: 'JES'), sem troca; com mais de um, continua a caixa. Vale em Da unidade e Externos, com a chave marcada ou desmarcada; a marca fixa só aparece quando a faixa tem mais de um serviço (numa faixa de um serviço, a placa fica como hoje); mesmo formato e lugar da caixa, sem cor nova."

**Files:**
- Modify: `apps/web/src/componentes/escala-do-mes/EscolherMilitar.tsx` (`itemDe`, ~linha 146)
- Test: `apps/web/src/__testes__/escolher-militar-grupos.test.tsx` (ou o teste do Escolher militar mais próximo)

- [ ] **Step 1: os testes que falham.**
  - `faixa de dois serviços, militar com um só: o nome do serviço aparece fixo`: um elemento com o texto `JES`, no lugar da caixa, sem `combobox`.
  - `faixa de dois serviços, militar com os dois: continua a caixa`.
  - `faixa de um serviço: nem caixa nem marca`.
  - os dois primeiros valem também em Externos e com a chave desmarcada.
- [ ] **Step 2: rodar e ver falhar.**
- [ ] **Step 3: implementar.** "A faixa tem mais de um serviço" é contado assim: os serviços distintos (por `nome`, ou pelo serviço do turno) somados de todos os `servicos` dos candidatos da lista aberta, Da unidade e Externos juntos. Se a resposta dos candidatos já traz os turnos da faixa, use-os. A marca fixa é um `span` com a mesma largura (`w-28`), a borda e a altura da `Selecao`, com o texto do serviço e `aria-label` `Serviço de <nome>: <serviço>`.
- [ ] **Step 4: rodar e ver passar.**
- [ ] **Step 5: commit:** `6.243: o serviço sempre na placa do Escolher militar (item 217)`.

### Task 2 (219): O selo "Em evidência" sem a data

Decidido: "o selo diz só 'Em evidência', com o foguinho na frente e a placa vermelha, como hoje. A data continua valendo para encerrar a evidência e continua na lista de Configurações › Módulos em evidência."

**Files:**
- Modify: `apps/web/src/componentes/inicio/SeloDeEvidencia.tsx` (sem a prop `ate`) e quem o chama (`grep -rn "SeloDeEvidencia" apps/web/src`)
- Test: os testes que afirmam "Em evidência até" (`grep -rln "Em evidência até" apps/web/src/__testes__`)

- [ ] **Step 1:** trocar as expectativas para `Em evidência`, sem data, e acrescentar uma que garante a ausência de "até".
- [ ] **Step 2: rodar e ver falhar.**
- [ ] **Step 3: implementar.** `ModulosEmEvidencia.tsx` não muda.
- [ ] **Step 4: rodar e ver passar.**
- [ ] **Step 5: commit:** `6.243: o selo diz só "Em evidência" (item 219)`.

### Task 3 (220): A régua das horas para abaixo do cabeçalho no celular

Decidido (A): "a régua para logo abaixo do cabeçalho e fica sempre à vista. O componente também é o da tela Voluntariado da Confecção: o acerto vale para as duas."

**Files:**
- Modify: `apps/web/src/componentes/voluntariado/CalendarioDoVoluntariado.tsx` (~linha 257, `sticky top-0 z-10`)
- Test: o teste do calendário do voluntariado no celular (`grep -rln "CalendarioDoVoluntariado\|meu-voluntariado" apps/web/src/__testes__`)

- [ ] **Step 1: o teste que falha.** A régua tem `top-[calc(var(--faixa)+3.5rem)]` no celular. Os 3,5 rem são o `h-14` do cabeçalho (`componentes/Topo.tsx:79`, `sticky top-[var(--faixa)]`). A régua também fica acima das células (`z` maior que o delas) e abaixo do cabeçalho (`z-40`).
- [ ] **Step 2: rodar e ver falhar.**
- [ ] **Step 3: implementar.** Se o calendário rolar dentro de um contêiner próprio, e não na página, diga no resumo e use o topo do contêiner. Se o cabeçalho expõe a altura numa variável, use a variável no lugar do 3,5 rem.
- [ ] **Step 4: rodar e ver passar.**
- [ ] **Step 5: commit:** `6.243: a régua das horas para abaixo do cabeçalho no celular (item 220)`.

### Task 4 (221): O aviso de salvo na barra de baixo, no celular

Decidido (A): "no celular, a frase de salvo aparece na própria barra de baixo, no lugar de 'Alterações não salvas', até a próxima mudança. No computador, fica como está."

**Files:**
- Modify: `apps/web/src/routes/_app/meu-voluntariado.tsx` (o `salvo`, ~linha 100) e `CalendarioDoVoluntariado.tsx` (a barra `data-barra-de-salvar`, ~linha 493)
- Test: o teste do Meu voluntariado no celular

**Interfaces:**
- `CalendarioDoVoluntariado` ganha a prop opcional `avisoDeSalvo?: string | null`. No celular, com `mudados.length === 0`, a barra mostra a prop com `role="status"`. A tela passa o `salvo` a ela (`DoProprio` e `DeOutro` repassam).

- [ ] **Step 1: os testes que falham.**
  - `celular: depois de salvar, a frase aparece dentro de [data-barra-de-salvar]`, e não depois do calendário.
  - `celular: mudar um dia tira a frase e volta "Alterações não salvas: 1 dia"`.
  - `computador: a frase continua depois do calendário, como hoje`.
- [ ] **Step 2: rodar e ver falhar.**
- [ ] **Step 3: implementar.** No celular, o `<p role="status">` de depois do calendário não aparece (a frase está na barra). Um só `role="status"` com a frase por vez.
- [ ] **Step 4: rodar e ver passar.** Depois `pnpm test && pnpm typecheck && pnpm build:vercel` → verde.
- [ ] **Step 5: commit:** `6.243: o aviso de salvo na barra de baixo no celular (item 221)`.
