# 6.272: Minha ficha, o militar pede a atualização do Voluntário PJES (item 210)

> **Para quem executa:** use superpowers:executing-plans e, nas telas, frontend-design:frontend-design. Os passos têm caixas (`- [ ]`). O Sonnet (alto) executa e o Opus (médio) revisa.

**Objetivo:**
- Uma seção nova, "Voluntariado", no "Editar › Pedir atualização" da Minha ficha. Nela o militar informa só "sim" ou "não" para o Voluntário PJES, para entrar ou para sair.
- A SP aprova em "Atualizações pedidas" (ou na ficha do militar). Ao aprovar, ela preenche o número do processo.
- O aprovado vale na hora e já sai "Conferido" por quem aprovou.

**Arquitetura:**
- A seção `voluntariado` entra na lista de seções do pedido (6.116), com um campo só: `voluntarioPjes`.
- A aprovação desse campo leva, junto, o número do processo.
- A gravação passa pela edição da ficha (`aplicarEdicaoDaFicha`), que desmarca o Conferido. Logo depois, na mesma transação, o Conferido é marcado com quem aprovou e quando.
- **Migração 0121**, só para alargar dois `check`.

**Pilha:** Hono e Postgres, `contratos` (zod), React e vitest.

**Origem:**
- Pool da validação, item 210 (decisão do usuário de 19/12).
- O código foi conferido em `origin/main` (ffd7b6b):
  - `pacotes/contratos/src/pedido-da-ficha.ts`: `SECOES_DO_PEDIDO`, `CAMPOS_DA_SECAO`, `NOME_DO_CAMPO` e `AprovacaoDeCampoDoPedido`;
  - na API:
    - `apps/api/src/pedidos-da-ficha/campos.ts` (`valoresDaFicha`, `conferirCampo`);
    - `pedidos.ts` (`podeDecidirDe`);
    - `rotas.ts:97-147` (`decidir`);
    - `apps/api/src/cadastros/edicao-da-ficha.ts:61-80`: mudar a caixa ou o processo desmarca o Conferido;
    - `apps/api/src/cadastros/militares.ts:627`, a rota do Conferido;
  - migrações 0080 e 0081;
  - no site:
    - `apps/web/src/componentes/minha-ficha/ConsultaDaFicha.tsx:49-66`: o "Voluntário PJES" está na Situação funcional, com o cadeado;
    - `Editores.tsx`, `FolhaDaFicha.tsx:84`, `apps/web/src/lib/pedido-da-ficha.ts`;
    - `apps/web/src/componentes/peculio/PedidoNaFila.tsx` e `apps/web/src/componentes/ficha-do-militar/PedidoNoCampo.tsx`.

## Decisões

- **Contrato:**
  - `SECOES_DO_PEDIDO` ganha `'voluntariado'`, com `NOME_DA_SECAO.voluntariado = 'Voluntariado'`;
  - `CAMPOS_DA_SECAO.voluntariado = ['voluntarioPjes']`;
  - `NOME_DO_CAMPO.voluntarioPjes = 'Voluntário PJES'`;
  - o comentário do topo deixa de dizer que o voluntariado PJES nunca entra no pedido.
  - A seção vem liberada por padrão: `SECOES_LIBERADAS_POR_PADRAO` segue igual a `SECOES_DO_PEDIDO`.
- **Valor:** é um `boolean`, que `valoresDaFicha` lê de `militar.voluntario_pjes`. O `conferirCampo` já aceita, porque o `EdicaoMilitar` tem `voluntarioPjes`.
- **Quem decide:** só o Pecúlio. O `podeDecidirDe` já faz isso para as seções que não são `habilitacoes`; o teste confirma.
- **Aprovação:** `AprovacaoDeCampoDoPedido` ganha `processo: ProcessoDoVoluntariado.nullable().optional()`. Na rota `decidir`, quando `linha.campo === 'voluntarioPjes'`:
  - **Valor `true`:** o `processo` é obrigatório. Sem ele, a resposta é 400, com `{ erro: 'Escreva o número do processo.', campos: { processo: 'Escreva o número do processo.' } }`. A edição fica `{ voluntarioPjes: true, voluntarioPjesProcesso: processo }`.
  - **Valor `false`:** a edição é `{ voluntarioPjes: false }`. O processo fica como está (PROVISÓRIO; a SP limpa na ficha, se quiser).
  - **Depois de `aplicarEdicaoDaFicha`,** na mesma transação: `update militar set voluntario_pjes_conferido = true, voluntario_pjes_conferido_por = $usuario, voluntario_pjes_conferido_em = now()`.
  - **A recusa** não muda nada.
- **Pedido sem mudança:** pedir o mesmo valor que a ficha já tem cai no `MSG_SEM_MUDANCA` que já existe.
- **Minha ficha:** um cartão novo, "Voluntariado", depois da Situação funcional.
  - Ele traz "Voluntário PJES: Sim/Não" e o `BotaoEditar` do padrão das outras seções, no modo "Pedir atualização".
  - O editor (`EditorDoVoluntariado` em `Editores.tsx`) é uma escolha Sim/Não com o rótulo "Sou voluntário PJES" e a nota "A SP confere e preenche o número do processo."
  - A linha sai da Situação funcional da `ConsultaDaFicha`. A `FolhaDaFicha` (o PDF ou a folha) continua mostrando a linha onde está.
  - O campo pendente mostra o pedido como os outros: `PedidoNoCampo` / `lib/pedido-da-ficha.ts`, com o formato "Sim/Não", igual ao do `motorista`.
- **Fila e ficha do militar:** no "Aprovar" do campo `voluntarioPjes` com valor `true`, aparece antes um campo "Número do processo", até 60 caracteres, já preenchido com o processo atual da ficha, se houver. Aprovar envia o `processo`. Com valor `false`, o Aprovar é direto.
  - A resposta 400 marca o campo, no padrão das outras recusas de campo.
- **Configuração das seções editáveis** (6.116): a seção nova aparece sozinha, porque a tela lista `SECOES_DO_PEDIDO`. Confira e ajuste o teste da tela.
- **Migração 0121 (`0121_pedido_do_voluntariado.sql`):** é idempotente e sem prefixo de esquema.
  - Ela refaz o `check` de `pedido_campo.secao` e o de `secao_editavel.secao`, incluindo `'voluntariado'`.
  - Cada um é `alter table ... drop constraint if exists <nome>; alter table ... add constraint <nome> check (secao in (...))`.
  - O nome real das restrições se confere no catálogo: o padrão é `pedido_campo_secao_check` e `secao_editavel_secao_check`. Se o nome não for esse, o teste `migrar-espelho` mostra.
  - A 0119 é de outra entrega, em paralelo. Não mexa nela.
- **Docs:**
  - a RN-135 ganha a frase "O próprio militar pede a atualização do voluntário PJES na Minha ficha; a SP aprova e preenche o número do processo (6.272).";
  - a RN-46 continua: só a SP grava;
  - `docs/decisoes.md` ganha uma linha: "19/12, item 210: o Voluntário PJES entra no Pedir atualização (seção Voluntariado), só sim/não; a SP preenche o processo ao aprovar; aprovado sai Conferido";
  - a ficha da tela Minha ficha, em `docs/telas/`;
  - **sem RN nova.**
  - Depois da 0121, o DER é da PLANEJAMENTO.

## Restrições globais

- Não há rota nova. Se surgir uma, ela entra nas varreduras `isolamento-entre-unidades` e `so-consulta` (`registros-alheios.ts`).
- Os testes usam nomes fictícios e não tocam o banco real. Não aplique a migração no banco real.

## O que a revisão deve olhar

- O militar pede "Não" (sair) estando "Sim". Aprovado, a ficha fica "Não" e Conferido. O processo fica como estava.
- A aprovação de "Sim" sem processo dá 400 e o campo continua pendente. A ficha não muda.
- Quem só decide as Habilitações (a seção, pelas Escalas) não pode aprovar o voluntariado: 403.
- A unidade que desligou a seção Voluntariado na configuração não tem o botão Editar no cartão, e a API recusa (`MSG_SECAO_NAO_EDITAVEL`).
- Aprovar recalcula o Conferido mesmo quando a SP já tinha conferido antes: por e em passam a ser os da aprovação.

---

### Tarefa 1: a migração e o contrato

**Arquivos:**
- Criar: `apps/api/banco/migracoes/0121_pedido_do_voluntariado.sql`.
- Alterar: `pacotes/contratos/src/pedido-da-ficha.ts`.
- Teste: o teste da migração no espelho e o `checagem-do-schema`, se houver lista de `check`.

- [ ] Escreva a migração e o contrato (seção, campo, nome e `processo` na aprovação).
- [ ] Rode `pnpm --filter api test migrar-espelho checagem-do-schema` e `pnpm typecheck`. Corrija os `Record<SecaoDoPedido, …>` que o compilador apontar: `podeDecidir` em `pedidoNaFicha` e as telas.
- [ ] Faça o commit.

### Tarefa 2: pedir e aprovar (API)

**Arquivos:**
- Alterar: `apps/api/src/pedidos-da-ficha/campos.ts` (`valoresDaFicha` com `voluntarioPjes`) e `apps/api/src/pedidos-da-ficha/rotas.ts` (`decidir`).
- Teste: o teste dos pedidos da ficha em `apps/api/test/` (procure `pedidos-da-ficha`).

- [ ] Escreva os testes:
  - `o militar pede para entrar no voluntariado`;
  - `a SP aprova com o processo: a ficha fica Sim, com o processo e Conferido por ela`;
  - `aprovar Sim sem processo é 400 e o campo segue pendente`;
  - `o militar pede para sair: aprovado fica Não e Conferido, processo igual`;
  - `quem só decide as Habilitações não aprova o voluntariado` (403);
  - `seção desligada na unidade recusa o pedido`;
  - `pedir o mesmo valor é MSG_SEM_MUDANCA`.
- [ ] Rode os testes e veja que falham.
- [ ] Implemente, seguindo as decisões acima.
- [ ] Rode os testes e veja que passam. Faça o commit.

### Tarefa 3: as telas (Minha ficha, fila e ficha do militar)

**Arquivos:**
- Alterar: `ConsultaDaFicha.tsx`, `Editores.tsx` (`EditorDoVoluntariado`), `apps/web/src/lib/pedido-da-ficha.ts`, `PedidoNaFila.tsx`, `PedidoNoCampo.tsx` e `apps/web/src/api/pedidos-da-ficha.ts` (o `processo` na aprovação).
- Teste: `apps/web/src/__testes__/minha-ficha.test.tsx` e o teste da fila do Pecúlio.

- [ ] Escreva os testes:
  - `o cartão Voluntariado tem Editar e pede Sim/Não`;
  - `o pedido pendente aparece no cartão`;
  - `na fila, aprovar Sim pede o número do processo, preenchido com o atual`;
  - `aprovar Não não pede processo`;
  - `a Situação funcional não tem mais a linha Voluntário PJES`.
- [ ] Implemente no padrão dos outros editores e da fila. A escolha Sim/Não tem pelo menos 44 px no celular.
- [ ] Rode `pnpm test && pnpm typecheck && pnpm build:vercel`.
- [ ] Faça o commit com as docs: RN-135, `docs/decisoes.md` e a ficha da tela.
