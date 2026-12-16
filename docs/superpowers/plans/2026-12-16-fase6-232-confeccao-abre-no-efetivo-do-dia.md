# 6.232: a Confecção abre no Efetivo do dia (plano de implementação)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fazer o Efetivo do dia virar a tela inicial da Confecção de escalas e o primeiro item do menu dela. Hoje a Confecção abre na Grade geral, que carrega o mês inteiro de todos os militares. A Grade geral continua igual e só abre quando a pessoa a escolher. Este é o item 212 da VALIDAÇÃO, decidido pelo usuário em 16/12 para economizar tráfego do banco.

**Architecture:** Em `apps/web/src/lib/modulos.ts`, no módulo `escalas`:
- a `rota` passa de `/grade` para `/efetivo-por-dia`;
- o item "Efetivo do dia" sobe para o primeiro lugar do bloco;
- "Grade geral" desce para o segundo.

O atalho do módulo na tela inicial e o botão de entrar seguem a `rota`. Os links diretos para a Grade (o Painel do mês e outros) ficam como estão.

**Tech Stack:** React, Vitest.

**Spec:** o item 212 do pool da VALIDAÇÃO, com a decisão do usuário de 16/12 e as propostas (a) a (d) da VALIDAÇÃO, aceitas:
- (a) a Grade geral fica em 2º lugar no mesmo bloco;
- (b) o Efetivo do dia abre no dia de hoje;
- (c) o atalho e o botão de entrar levam ao Efetivo do dia, e os links diretos ficam;
- (d) vale também para quem só consulta.

## Global Constraints

- Sem migração e sem mudar a API.
- **Procure o que ainda trata a Grade como a entrada da Confecção:** redirecionamentos, títulos de aba, a evidência do módulo na inicial, `moduloDoEndereco` e testes que esperam `/grade`. Cada um passa a esperar `/efetivo-por-dia`, a não ser que seja de fato um link para a Grade.
- **Sem dia no endereço,** o Efetivo do dia abre no dia de hoje. Confira se já é assim; se for, nada muda.
- **Quem só consulta** abre o Efetivo do dia em modo só consulta, como já abre.
- **Medição:** o efeito aparece em Configurações › Tráfego do banco, na rota da Grade (`/api/.../grade...`). Se o Efetivo do dia também pesar, isso fica para outra entrega.

## Review Focus

1. **O atalho da Confecção na tela inicial** e o botão de entrar levam ao Efetivo do dia, no dia de hoje.
2. **O menu da Confecção** começa com "Efetivo do dia" e tem "Grade geral" em segundo.
3. **Os links diretos para a Grade continuam levando à Grade:** o Painel do mês, "Ver na Grade" e as permutas pela missão.
4. **Quem só consulta entra na Confecção** pelo Efetivo do dia, sem os botões de alterar.

### Task 1: a rota e o menu

**Files:**
- Modify: `apps/web/src/lib/modulos.ts` e o que mais tratar a Grade como entrada.
- Test: `modulos.test.ts(x)`, `inicio*`, `mosaico-da-inicial`, `acessos-da-inicial` e os testes do menu da Confecção.

- [ ] **Step 1:** Escreva os testes dos 4 pontos do Review Focus. Esperado: FAIL nos 2 primeiros.
- [ ] **Step 2:** Implemente.
- [ ] **Step 3:** Rode os testes acima, `so-consulta`, `grade*`, `efetivo-por-dia` e as guardas, depois o tsc e o `pnpm build:vercel`. Esperado: PASS.
- [ ] **Step 4:** Atualize a RN do menu da Confecção, se existir (procure "Grade geral" nas regras), e acrescente uma linha em `docs/decisoes.md`: "16/12/2026 | A Confecção de escalas abre no Efetivo do dia, e a Grade geral fica em 2º lugar no menu (item 212, decisão do usuário, pela VALIDAÇÃO; menos tráfego do banco) | Entrega 6.232".
- [ ] **Step 5:** Commit: `6.232: a Confecção abre no Efetivo do dia`.

## Roteiro para a VALIDAÇÃO

1. Na tela inicial, toque na Confecção de escalas: abre o Efetivo do dia, no dia de hoje.
2. O menu começa com "Efetivo do dia" e tem "Grade geral" em segundo.
3. Os links do Painel do mês para a Grade continuam abrindo a Grade.
4. Entre como uma conta só de consulta: o Efetivo do dia abre sem os botões de alterar.
