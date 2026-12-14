# 6.201 "Adicionar serviço" da Grade: o serviço escolhido fica ao trocar a vaga Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Na janela "Adicionar serviço" da Grade geral, o serviço que o escalante escolheu continua quando ele troca a vaga; só volta ao primeiro se a vaga nova não aceitar esse serviço.

**Architecture:** Só a tela (`LinhaDoTurno` em `apps/web/src/componentes/grade/AdicionarServico.tsx`): o `onChange` da vaga deixa de zerar o serviço. A linha que calcula o `turnoId` já cai no primeiro serviço quando a vaga nova não tem o escolhido. Sem migração, sem mudança de API.

**Tech Stack:** React, Vitest + Testing Library.

**Spec:** o defeito relatado pelo usuário em 14/12 (pela DEPURAÇÃO): escolhe JES no turno 08h–20h, escolhe a função na guarnição, e o serviço volta para Pronto; quem não percebe lança Pronto. **Decisão do usuário, opção A (14/12):** "O serviço que você escolheu continua quando a vaga muda. Só volta ao primeiro se a vaga nova não aceitar esse serviço." Muda o que o plano `2026-11-18-fase4-escala.md` (perto da linha 2657) mandava.

## Global Constraints

- Sem migração. Nomes fictícios nos testes.
- Decisão leve da PLANEJAMENTO: passar por uma vaga sem o serviço e voltar a uma com ele faz o escolhido reaparecer (a escolha fica guardada; a tela mostra sempre o nome do serviço que vale).
- A vaga que some (a 6.82.1) continua voltando ao primeiro serviço, como hoje.

## Review Focus

1. Escolher JES e depois a função na guarnição: o serviço continua JES.
2. Trocar para uma vaga que não aceita JES: o serviço passa ao primeiro da vaga nova; voltar a uma vaga que aceita JES: JES reaparece.
3. Gravar depois de trocar a vaga grava o serviço que a tela mostra.

---

### Task 1: O serviço fica

**Files:**
- Modify: `apps/web/src/componentes/grade/AdicionarServico.tsx` (o `onChange` da vaga em `LinhaDoTurno` e o comentário do componente)
- Test: `apps/web/src/__testes__/grade-painel.test.tsx` (o teste "a lista do serviço acompanha a vaga…", que afirma o comportamento antigo, muda para o novo), `apps/web/src/__testes__/adicionar-servico-vaga.test.tsx` (a vaga que some continua como está)
- Modify: `docs/decisoes.md` (a linha da decisão de 14/12; coluna "Onde está": "plano da 6.201")

- [ ] **Step 1: Testes que falham:** Review Focus 1, 2 e 3; ajustar o teste antigo para o comportamento novo.
- [ ] **Step 2:** ver falhar; **Step 3:** implementar; **Step 4:** ver passar.
- [ ] **Step 5:** commit (`6.201: o serviço escolhido fica ao trocar a vaga no Adicionar serviço`).

### Fim

- [ ] Typecheck, build:vercel e os testes afetados; a suíte completa fica com a CI.
- [ ] Revisão do Opus medium; push e o resumo à PLANEJAMENTO.

**Roteiro da VALIDAÇÃO (6.201):**
1. Grade geral › "Adicionar serviço": escolha JES no turno 08h–20h e depois a função na guarnição: o serviço continua JES; grave e confira que entrou JES.
2. Troque para uma vaga que não aceita JES: o serviço passa ao primeiro dela; volte à vaga anterior: JES reaparece.
