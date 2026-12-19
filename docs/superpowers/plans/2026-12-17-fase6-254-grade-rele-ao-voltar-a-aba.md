# 6.254 — A Grade relê ao voltar à aba

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** com a Grade aberta, quando a pessoa volta à aba do sistema e a Grade foi lida há mais de 60 s, ela é lida de novo. Assim aparece o que outro escalante lançou.

**Architecture:** só o site. A consulta da Grade do mês (`consultaGrade`, em `apps/web/src/api/`) passa a ter `refetchOnWindowFocus: true` só para ela, com o `staleTime: 60_000` que ela já tem. O padrão do site continua `refetchOnWindowFocus: false` (6.213), e nenhuma outra consulta muda.

**Spec:** a decisão do usuário de 17/12, sobre a 6.251, opção B: "Reler ao voltar à aba". A Grade relê ao voltar para a aba do sistema, se já passou 1 minuto, e isso custa uma leitura inteira por volta.

## Global Constraints

- Só a Grade do mês da tela. O painel do dia, a busca, o lote e o Painel do mês não mudam.
- Antes de 60 s, voltar à aba não pede nada.
- A leitura ao voltar obedece ao mesmo controle de geração da 6.251. Uma troca de linhas em curso não pode ser sobrescrita por uma leitura velha, e o contrário também não.
- Sem API e sem migração. A linha de `docs/decisoes.md` da 6.251 ganha a frase: "com a Grade aberta, ao voltar à aba depois de 1 minuto, ela é lida de novo".

## Review Focus

- **Trocar de aba e voltar em 10 s:** nada é pedido.
- **Voltar depois de 2 min:** um pedido da Grade inteira.
- **A Grade guardada, sem estar na tela:** voltar à aba não pede nada por ela.
- **Um lançamento em curso ao voltar:** o resultado final fica certo (o teste da geração da 6.251).

---

### Task 1

**Files:**
- Modify: a `consultaGrade` (`grep -rn "consultaGrade" apps/web/src/api`)
- Test: `apps/web/src/__testes__/grade-rele-so-a-linha.test.tsx`

- [ ] **Step 1:** os quatro testes do Review Focus, com relógio falso e o evento de foco da janela (o `focusManager` do TanStack).
- [ ] **Step 2:** rodar e ver falhar. Implementar. Rodar e ver passar.
- [ ] **Step 3:** a frase em `docs/decisoes.md`. Depois `pnpm test && pnpm typecheck && pnpm build:vercel` → verde.
- [ ] **Step 4:** commit `6.254: a Grade relê ao voltar à aba, depois de 1 minuto`.
