# 6.227: as últimas pendências antigas (rastreio, 4.7 e fase 5), conferidas: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fazer a mesma conferência da 6.220, da 6.224 e da 6.225 nestes grupos de `docs/pendencias.md`:
- "Rastreio por dia (6.5)";
- "Da entrega 4.7";
- "Da fase 5, entrega 1";
- "Da fase 5, entregas 2 e 3";
- "Da fase 5, entrega 4";
- "Validação das entregas 3.3 e 4".

**Architecture:** O método é o das entregas anteriores, item a item:
1. Escreva um teste que reproduza a pendência.
2. Se o teste passa na main, o item sai da lista com "já não se reproduz (6.227)", e o teste fica como guarda.
3. Se o teste falha, conserte, com um commit por item.

**Tech Stack:** Hono, React, Vitest.

**Spec:** os grupos acima de `docs/pendencias.md` e os resumos da 6.224 e da 6.225, que servem de modelo.

## Global Constraints

- **Ficam fora e continuam na lista:**
  - "Escala dos oficiais (P1.3)": a tela dos oficiais será refeita inteira na 6.82, por decisão do usuário de 13/12;
  - "Regras próprias por vaga" ("o chefe é o mais antigo da guarnição"): é regra nova e não se mexe aqui;
  - a "pergunta aberta" sobre "a faixa do serviço fica mais grossa".
- **Voltam para a PLANEJAMENTO, com a sua recomendação, se reproduzirem.** São regra ou decisão:
  - "siglas de unidade não são únicas" (a importação pela raiz);
  - "sem um usuário com papel no 2º GB, só o administrador cadastra…";
  - "militar sem período, importado pelo Pecúlio, não ganha rastreio nem aviso";
  - "antiguidade repetida não é conferida nessa importação";
  - "aniversariantes incluem inativos";
  - "a lista do módulo não tem paginação".
- **Decisões pequenas da PLANEJAMENTO, já tomadas:**
  - o contador diz "Falta 1" no singular, e "Faltam N" a partir de 2;
  - "Sem a CNH exigida" vira "Fora do quadro de motoristas" para quem tem a CNH e está fora do quadro;
  - "Use o mês do período aberto ou um mês depois." passa a dizer os meses: "Use o mês do período aberto (<mês>) ou o seguinte (<mês>).";
  - "Sair" sem resposta: "Não deu para sair agora. Tente de novo.".
- **"O 400 do contrato vem antes do 403":** a permissão passa a vir antes do formato, como nas rotas novas. Quem não pode recebe 403 sem o corpo ser lido.
- **E-mail com tab ou quebra de linha:** passa a dar 400 "E-mail inválido.", e nunca 500.
- Sem migração. Não tocar em `apps/api/src/importacao/` nem em `pacotes/dominio/`, que são da 6.226, com a DESENVOLVIMENTO 2. Se um item cair lá (a importação de MILITARES, do Pecúlio), mande o que achou e ele vai para a 6.226.

## Review Focus

1. **A permissão antes do formato:** quem pode e manda o corpo errado continua recebendo 400 com os campos.
2. **"Falta 1" / "Faltam 2":** todos os lugares do contador, com o singular e o plural.
3. **A cor do serviço:** a legenda e as cotas passam a usar a mesma cor ajustada das células, nos dois temas.

### Task 1: os itens

**Files:** os de cada item. **Test:** um teste por item. **Modify:** `docs/pendencias.md`.

- [ ] **Step 1:** Para cada item: escreva o teste, rode na main e anote se ele reproduz.
- [ ] **Step 2:** Conserte os que reproduzem, um commit por item. Os de regra voltam para a PLANEJAMENTO.
- [ ] **Step 3:** Atualize `docs/pendencias.md`.
- [ ] **Step 4:** Rode as telas e as rotas tocadas, `acesso-rotas`, `so-consulta`, as guardas, o tsc e o `pnpm build:vercel`.
- [ ] **Step 5:** No resumo, a tabela item a item.

## Roteiro para a VALIDAÇÃO

Só os itens consertados, pela lista do resumo.
