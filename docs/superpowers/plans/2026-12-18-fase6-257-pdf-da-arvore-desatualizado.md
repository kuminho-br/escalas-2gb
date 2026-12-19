# 6.257 — O PDF de várias unidades fica "Desatualizado" pela árvore inteira

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** o PDF do Efetivo do dia gerado com várias unidades (6.255) ganha a marca "Desatualizado: a escala mudou depois" quando qualquer unidade abaixo da de cima muda depois da geração.

**Architecture:** só a API, em `apps/api/src/documentos/historico.ts`.
- Hoje a conferência do "desatualizado" olha só a unidade do registro.
- Para o registro de várias unidades, ela passa a olhar a subárvore da unidade de cima (`caminho <@`).
- O registro de várias unidades é reconhecido pelo título "Efetivo do dia · SIGLA (N unidades)" que a 6.255 grava. Se houver um campo melhor no próprio registro, use-o e diga no resumo.

**Spec:** decisão do usuário de 18/12, sobre a 6.255: "Olhar a árvore inteira".
- Qualquer mudança em qualquer unidade abaixo marca o PDF como desatualizado.
- Às vezes marca sem precisar, mas nunca deixa um PDF velho passar como novo.
- Sem mudança no banco.

## Global Constraints

- Sem migração. O PDF de uma unidade só continua com a regra de hoje.
- A conferência continua numa consulta só por lista de PDFs, sem consulta por registro. Meça com `noPedido` a lista "PDFs gerados" antes e depois.

## Review Focus

- **Uma seção de baixo muda depois:** o PDF de várias unidades fica desatualizado.
- **Uma unidade de outro ramo muda:** não marca.
- **O PDF de uma unidade só:** igual a hoje.

---

### Task 1

**Files:**
- Modify: `apps/api/src/documentos/historico.ts`
- Test: `apps/api/test/efetivo-do-dia-arvore.test.ts` (ou o teste do histórico)

- [ ] **Step 1:** os testes do Review Focus, mais o teto de consultas da lista.
- [ ] **Step 2:** rodar, implementar, rodar.
- [ ] **Step 3:** a linha em `docs/decisoes.md` (18/12). Depois, `pnpm test && pnpm typecheck && pnpm build:vercel` → verde.
- [ ] **Step 4:** commit `6.257: o PDF de várias unidades fica desatualizado pela árvore inteira`.
