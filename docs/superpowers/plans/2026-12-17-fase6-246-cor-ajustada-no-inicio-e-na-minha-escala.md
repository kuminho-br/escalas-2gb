# 6.246 — A cor ajustada nos Próximos serviços e na Minha escala

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task, com frontend-design:frontend-design. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** terminar o que a 6.240 começou. Os dois lugares que ficaram com a cor salva do serviço passam a mostrar a cor ajustada para leitura, como o resto do sistema:
- o fio dos Próximos serviços da tela inicial;
- a Minha escala.

**Architecture:** só o site. Usa `estiloDaMarca(cor)` e `corLegivel(cor)` de `apps/web/src/lib/cores.ts`, da 6.240. A cor do cadastro não muda.

**Tech Stack:** React, Vitest.

**Spec:** a parte 5 e o item 8 do resumo da 6.240 (DESENVOLVIMENTO, 17/12). A PLANEJAMENTO decidiu fazer, para ficar tudo igual.

## Global Constraints

- Sem migração e sem API.
- Onde há texto sobre a cor, o par é `corLegivel(cor)` (fundo e texto). Onde é só fio, faixa ou quadradinho, use `estiloDaMarca(cor)` ou `corLegivel(cor).fundo`, como a 6.240.
- Fora: o cadastro de serviços (`ServicosDaEscala`, `routes/_app/servicos`). Lá a cor mostrada é a que a pessoa escolhe.
- Não toque nos arquivos da 6.244.2 (DESENVOLVIMENTO 2):
  - `lib/modulos.ts`, `laboratorio/*`, `api/cliente.ts`;
  - `componentes/inicio/TelaInicial.tsx` e `lib/cartas-da-inicial.ts`;
  - as rotas das Instruções, do Quiz e das Ocorrências.

  `ProximosServicos.tsx` pode mudar.

## Review Focus

- **Tema escuro na tela inicial:** o fio ajustado continua visível no fundo escuro, e a borda fina (anel) aparece onde a cor some.
- **Cor clara:** na Minha escala, o texto sobre uma cor amarelo-clara fica escuro e legível.

---

### Task 1: Os dois lugares

**Files:**
- Modify: `apps/web/src/componentes/inicio/ProximosServicos.tsx` (~linha 132, o fio)
- Modify: `apps/web/src/componentes/minha-escala/*`, onde a variável `--cor` recebe a cor salva (`grep -rn "\-\-cor" apps/web/src/componentes/minha-escala`)
- Test: `apps/web/src/__testes__/cor-ajustada-nas-telas.test.tsx`, com os dois casos novos no molde dos que já existem

- [ ] **Step 1: os testes que falham.** Com o serviço `#2F8F5B`, que vira `#2A8152`:
  - o fio dos Próximos serviços tem a cor ajustada;
  - a Minha escala tem `--cor` igual à ajustada;
  - com `#FFE680`, que volta igual, nada muda.
- [ ] **Step 2: rodar e ver falhar.**
- [ ] **Step 3: implementar.**
- [ ] **Step 4: rodar e ver passar.** Acerte os testes antigos que afirmavam a cor salva e conte cada troca no resumo.
- [ ] **Step 5:** `pnpm test && pnpm typecheck && pnpm build:vercel` → verde.
- [ ] **Step 6: commit:** `6.246: a cor ajustada nos Próximos serviços e na Minha escala`.
