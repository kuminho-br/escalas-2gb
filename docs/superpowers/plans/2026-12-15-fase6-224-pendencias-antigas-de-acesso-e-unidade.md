# 6.224: as pendências antigas de acesso, unidade e tela inicial, conferidas — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fazer a mesma conferência da 6.220 em três grupos de `docs/pendencias.md`: "Tela inicial e módulos (6.3)", "Unidade de trabalho (6.2)" e "Contas e papéis (6.1)". Entra também o item avulso "Com alocações gravadas".

**Architecture:** O método é o da 6.220, item a item:
1. Escreva um teste que reproduza a pendência.
2. Se o teste passa na main, o item sai da lista com "já não se reproduz (6.224)", e o teste fica como guarda.
3. Se o teste falha, conserte, com um commit por item.

**Tech Stack:** Hono, React, Vitest.

**Spec:** `docs/pendencias.md`, os grupos acima, e o resumo da 6.220, que é o modelo.

## Global Constraints

- **Ficam fora e continuam na lista:**
  - as marcadas "sem decisão", do grupo Contas e papéis: o último papel de administrador e o `/api/auth/change-password` com a senha provisória;
  - a "corrida teórica na regra do último gestor e na criação simultânea do usuário", que só se resolve no banco;
  - "a sessão é conferida duas vezes nas rotas de acesso", porque é desempenho de login e mexer nisso é arriscado.
- **O que for regra ou decisão volta para a PLANEJAMENTO antes de mudar.** Isso inclui "dar papel numa unidade extinta não é barrado" e "mudar a letra de um turno com militares escalados não dá 409": se reproduzirem, mande o que achou com uma recomendação.
- **Textos novos, exatamente:**
  - o vazio da Escala do mês sem seção: "Escolha uma seção no seletor do alto para ver a escala do mês.";
  - o `/sem-lotacao` de quem só tem papel em unidade extinta: "O seu nível de acesso está numa unidade que foi extinta. Peça a quem administra o sistema para ajustar." Confira antes se a tela já trata esse caso (`nivelSoEmUnidadeExtinta`); se tratar, o item só sai da lista.
- **Botões que dão 403** ("Encerrar" e "Desativar acesso" fora do alcance): o botão some para quem não pode, e a API continua recusando.
- **Formulários que fecham com erro** ("Dar papel" e "Encerrar"): ficam abertos, com o erro dentro.
- **"Crie a sua senha":** ganha o "Sair", com o mesmo componente do topo.
- Sem migração. Não tocar em `grade/` nem em `efetivo/` da API (6.219, com a DESENVOLVIMENTO 2).

## Review Focus

1. **Esconder um botão nunca tira a recusa da API.** Os testes conferem os dois lados: a tela sem o botão e a API com 403.
2. **"Trocar de unidade descarta o `?mes=` e fecha a ficha":** o mês deve continuar só quando a tela de destino aceita mês. Para a ficha, vale o que a tela faz hoje com a unidade nova (se o militar não é da unidade, a ficha fecha). Diga no resumo o que escolheu.
3. **"O papel dado ou encerrado aparece no seletor sem recarregar":** a consulta do `eu` relê depois da gravação, sem reler a cada clique.

### Task 1: Os itens

**Files:** os de cada item. **Test:** um teste por item, no arquivo da tela ou da rota. **Modify:** `docs/pendencias.md`.

- [ ] **Step 1:** Para cada item: escreva o teste, rode na main e anote se ele se reproduz.
- [ ] **Step 2:** Conserte os que se reproduzem, com um commit por item. Os de regra vão para a PLANEJAMENTO.
- [ ] **Step 3:** Atualize `docs/pendencias.md`.
- [ ] **Step 4:** Rode as telas e rotas tocadas, `acesso-rotas`, `so-consulta`, as guardas, o tsc e o `pnpm build:vercel`.
- [ ] **Step 5:** No resumo, a tabela item a item: consertado, já não se reproduzia, ou volta para decidir.

## Roteiro para a VALIDAÇÃO

Só os itens consertados. A lista vem no resumo.
