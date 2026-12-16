# 6.225: as pendências antigas das telas de escala e da sessão, conferidas — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fazer a mesma conferência da 6.220 e da 6.224 nos grupos de `docs/pendencias.md` abaixo:
- "Revisão final da revisão 3";
- "Da entrega 4.3";
- "Da entrega 4.4";
- "Da entrega 4.5";
- "Da entrega 4.6".

**Architecture:** O método vale para cada item:
1. Escreva um teste que reproduza o problema descrito.
2. Se o teste passa na main, o item sai da lista com "já não se reproduz (6.225)", e o teste fica como guarda.
3. Se o teste falha, conserte, com um commit por item.

**Tech Stack:** Hono, React, Vitest.

**Spec:** os grupos acima de `docs/pendencias.md` e os resumos da 6.220 e da 6.224, que servem de modelo.

## Global Constraints

- **Ficam fora e continuam na lista:**
  - "a migração 0012 conta papéis encerrados…": só se corrige por SQL no banco real;
  - as conferências visuais "da sandbox" (rolagem e largura nos tamanhos de tela): não se testam aqui.
- **O que for regra ou decisão volta para a PLANEJAMENTO antes de mudar,** com uma recomendação. "Está lotado na X vale também para lotação só marcada para o futuro" é o primeiro candidato.
- **Textos novos, exatamente:**
  - **erro genérico da confirmação da importação,** quando repetir não resolve: "Não deu para confirmar a importação. Confira a planilha e envie de novo; se o erro continuar, avise quem administra o sistema.";
  - **"Desfazer" quando a escala mudou:** "A escala mudou desde então: não dá para desfazer. Confira a vaga e ajuste à mão.";
  - **recusa da troca:** depois da frase de hoje, "Escolha outro militar ou outro horário.";
  - **"Mês já passou",** com a linha: "A linha da <escala ou chave> é de um mês que já passou.";
  - **aviso 503 de migração:** sem comando de terminal e sem citar o banco de teste. Para quem não está logado, sem os nomes dos arquivos. A frase: "O sistema está sendo atualizado. Tente de novo em alguns minutos.".
- **Nomes acessíveis:** os botões "Escalar" levam o nome do militar ("Escalar 3º Sgt FULANO").
- Sem migração. Não tocar nos arquivos da 6.226 (DESENVOLVIMENTO 2), que são `apps/api/src/importacao/` e `pacotes/dominio/`. A mensagem do erro genérico da confirmação fica no site. Se ela estiver na API, combine com a PLANEJAMENTO.

## Review Focus

1. **Os 401 e o "Sair":** o aviso "Sair do site?" do navegador não aparece numa sessão que terminou. A importação com a sessão terminada leva para a tela de entrar.
2. **"408 e 429 também não tentam de novo":** decida pelo que a consulta já faz com os 5xx. Repita só o que é seguro (a leitura), nunca a gravação.
3. **O teste com '1/2031'** passa a não depender da data de hoje.

### Task 1: os itens

**Files:** os de cada item. **Test:** um teste por item, no arquivo da tela ou da rota. **Modify:** `docs/pendencias.md`.

- [ ] **Step 1:** Para cada item, escreva o teste, rode na main e anote se ele reproduz.
- [ ] **Step 2:** Conserte os que reproduzem, um commit por item. Os de regra voltam para a PLANEJAMENTO.
- [ ] **Step 3:** Atualize `docs/pendencias.md`.
- [ ] **Step 4:** Rode as telas e rotas tocadas, as guardas, o tsc e o `pnpm build:vercel`.
- [ ] **Step 5:** No resumo, a tabela item a item.

## Roteiro para a VALIDAÇÃO

Só os itens consertados, pela lista do resumo.
