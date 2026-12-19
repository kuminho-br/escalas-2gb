# 6.256 — O Voluntariado sem "lançado" nem "próximo", com a chave "Só quem marcou" (item 226)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task, com frontend-design:frontend-design (é tela). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** a tela Voluntariado da Confecção deixa de ser um roteiro de lançar um militar atrás do outro. Ela passa a filtrar quem marcou voluntariado no mês.

**Architecture:**
- Site: `routes/_app/voluntariado.tsx`, `componentes/voluntariado/ListaDoVoluntariado.tsx` e `CalendarioDoVoluntariado.tsx`.
- API: a resposta de `GET /api/unidades/:u/voluntariado/:mes` já traz `dias` por militar, vindo do banco desde a 6.247. "Marcou" = `dias > 0`, e o resto do contrato não muda.
- A tabela `voluntariado_lancamento` continua como está. **Decisão da PLANEJAMENTO:** ela não é apagada nem deixa de ser gravada, porque o "Preenchido pelo militar" (`peloMilitar`) ainda sai dela. Só a tela deixa de usar o `lancado`.
- Sem migração.

**Tech Stack:** React, Vitest.

**Spec:** item 226 do pool da VALIDAÇÃO, retorno da 6.247. O usuário decidiu em 17/12, e o envio foi pedido por ele em 18/12. Os pontos:
1. A chave no alto diz "Só quem marcou voluntariado em <mês do seletor, por extenso>". Ela vem marcada por padrão.
2. "Marcou" é ter ao menos um horário marcado no mês, pelo militar ou pelo escalante. Salvar vazio não conta.
3. A busca por nome ou matrícula procura em todos, mesmo com a chave marcada.
4. Os externos seguem a mesma chave.
5. Cada linha mostra "N dias" marcados, e o "lançando" sai.
6. A tela não abre ninguém sozinha: mostra "Escolha um militar na lista" até alguém ser tocado.
7. O botão vira só "Salvar", ligado apenas com mudança, como no Meu voluntariado. Somem:
   - o "Salvar e ir para o próximo";
   - o atalho do Enter;
   - a frase "Todos os militares deste mês foram lançados.";
   - o `diaParaLancarSemMudanca`.

## Global Constraints

- **A chave** filtra a lista inteira, inclusive os grupos por seção e o bloco "De fora". Um grupo que fica sem ninguém não aparece. A chave não fica guardada: volta marcada a cada abertura.
- **Com a busca preenchida,** a chave não filtra. A lista mostra os achados de todos, com a chave ainda visível e marcada.
- **Sem ninguém que marcou** e sem busca, a lista diz "Ninguém marcou voluntariado em <mês>. Desmarque a chave para ver todos.".
- **Depois de salvar,** a linha atualiza o "N dias". Se o militar ficou com 0 dias e a chave está marcada, a linha **continua** na lista até a próxima leitura, para não sumir debaixo do dedo.
- No celular, salvar continua voltando à lista, na linha do militar (6.247).
- Sem API nova e sem migração. Uma linha em `docs/decisoes.md` (17/12, item 226, e o destino da `voluntariado_lancamento`).

## Review Focus

- **Mês sem ninguém marcado:** aparece a frase, e desmarcar a chave mostra todos.
- **A busca acha quem não marcou** com a chave marcada.
- **Um externo sem marcação** some com a chave marcada.
- **Salvar sem mudança** não é possível, porque o botão fica desligado.
- **O "Preenchido pelo militar"** continua aparecendo.

---

### Task 1

**Files:**
- Modify: os três arquivos da Architecture e `apps/web/src/lib/voluntariado.ts`, se o `naOrdemDaLista` da 6.247 ficar sem uso (tire-o)
- Test: `apps/web/src/__testes__/voluntariado-arvore-e-externos.test.tsx` e o teste da tela Voluntariado

- [ ] **Step 1: os testes que falham.**
  - Os pontos 1 a 7.
  - Os casos do Review Focus.
  - A linha que fica depois de salvar com 0 dias.
- [ ] **Step 2:** rodar, implementar, rodar. Tire os testes antigos de "Salvar e ir para o próximo", do "lançando" e do "Todos … foram lançados" e conte as trocas no resumo.
- [ ] **Step 3:** a linha em `docs/decisoes.md`. Depois, `pnpm test && pnpm typecheck && pnpm build:vercel` → verde.
- [ ] **Step 4:** commit `6.256: o Voluntariado com a chave "Só quem marcou", sem lançado nem próximo (item 226)`.
