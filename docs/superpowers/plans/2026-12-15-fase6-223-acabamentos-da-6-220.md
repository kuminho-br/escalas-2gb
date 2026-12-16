# 6.223: os acabamentos da 6.220 e da 6.220.1 — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fechar os três menores dos resumos da 6.220 e da 6.220.1 (DESENVOLVIMENTO, 15/12). Nenhum deles depende de decisão.

**Architecture:** São três ajustes pequenos, cada um com o seu teste. Não há modelo novo, migração nem mudança de API.

**Tech Stack:** React, Vitest.

## Global Constraints

- Sem migração, sem mudar a API nem as regras.
- Os textos que o leitor de tela ouve são exatamente os escritos aqui.

## Review Focus

1. **"Posição N":** o leitor de tela ouve "Posição 1", sem "imagem". O número continua visível do mesmo jeito.
2. **"Nova unidade" aberta antes de a lista de tipos chegar:** quando a lista chega, o tipo inicial é preenchido, e o "Criar unidade" acende.
3. **Serviço herdado:** os campos de letra, início e fim dos turnos ficam só para leitura. Não ligam a pendência "Alterações não salvas" e não ficam presos ao sair.

### Task 1: Os três ajustes

**Files:**
- **"Posição N":** `OrdemDeEscalacao` e `EditorDaMeta`. Sai o `role="img"`. O número ganha `aria-hidden="true"`, ao lado de um `<span class="sr-only">Posição N</span>`.
- **Tipo inicial:** `AcoesDaEstrutura.tsx:67`. O tipo inicial é recalculado quando a lista de tipos chega, enquanto a pessoa ainda não tiver escolhido nenhum.
- **Turnos do serviço herdado:** `Turnos.tsx`. Os campos ficam `readOnly`, ou mostrados como texto, como o resto do serviço herdado já é mostrado (siga o padrão da tela), sem registrar pendência.
- **Test:** `ordem-de-escalacao.test.tsx`, `configuracoes.test.tsx`, `estrutura.test.tsx` e `servicos.test.tsx`. Os testes que procuravam `role="img"` passam a procurar o texto.

- [ ] **Step 1:** Escreva os testes dos 3 pontos do Review Focus. Rode e confira que falham.
- [ ] **Step 2:** Implemente.
- [ ] **Step 3:** Rode os testes acima, `pendentes` e `guarda-de-estilo`. Esperado: PASS. Depois rode o tsc.
- [ ] **Step 4:** Commit: `6.223: Posição N sem imagem, o tipo da nova unidade quando a lista chega e os turnos do serviço herdado só para leitura`.

## Roteiro para a VALIDAÇÃO

1. Com o leitor de tela, a ordem de escalação diz "Posição 1", e não "imagem".
2. No cadastro de um serviço herdado, os turnos não se editam e o aviso de alterações não aparece.
