# 6.109: permutas, segunda volta — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fechar os 14 itens do grupo L do pool da VALIDAÇÃO sobre as permutas (absorvendo a 6.101, o número SEI): regras conferidas de novo em cada passo, desfazer seguro, cancelar o pedido, o número SEI e o documento ao registrar, e os acertos de texto e de tela.

**Architecture:**
- **API (`apps/api/src/permutas/`):** as regras do par passam a ser conferidas também na autorização e no aceite; o desfazer confere o choque antes de gravar; nova rota de cancelar; as opções do pedido do militar leem sem travar linhas; o documento ganha o cabeçalho e a data certos.
- **Banco:** a migração `0076_permuta_sei_e_cancelada.sql` cria `permuta.numero_sei text` (opcional) e acrescenta `'cancelada'` ao check de `situacao`. Se o número 0076 estiver ocupado quando começar, use o próximo livre.
- **Site:** `componentes/permutas/`, `TrocarServico.tsx`, `routes/_app/grade.tsx`, `routes/_app/minha-escala.tsx` e `EnderecoDaUnidade.tsx`.

**Tech Stack:** Hono + Postgres (PGlite nos testes), React + TanStack Query, zod em `pacotes/contratos`, Vitest, a biblioteca `docx` do documento.

**Spec:** itens 49, 50, 52, 53, 60, 61, 62, 63, 65, 69, 73, 74, 75 e 121 do pool da VALIDAÇÃO (grupo L), decisões do usuário de 2 e 3/12/2026 em `docs/decisoes.md`; linhas 6.101 e 6.109 do roadmap; plano das permutas `2026-11-28-…` (6.85 a 6.87) para o contexto.

## Global Constraints

**Os itens e o texto exato:**
- **49, desfazer:** pode desfazer, a não ser que gere choque ou outra proibição. Ao desfazer, cada militar volta à mesma função de antes. Se não for possível (a vaga dele foi ocupada, o choque, outra proibição), o sistema avisa antes de cancelar: o painel da permuta confere ao abrir o "Desfazer" e mostra a frase da recusa no lugar do botão de confirmar. A frase segue `fraseDaRecusa` com o verbo "desfazer": "{nome} não pode voltar ao serviço: {motivo}.".
- **121, número SEI (a 6.101):** campo opcional "Número SEI do documento" no registro da permuta (gestor e auxiliar) e no painel da permuta, editável depois. O botão de exportar o documento (.docx) aparece ao registrar a permuta (desde "aguardando aprovação"), e não mais só depois de aprovar.
- **50 e 62:** a autorização (gestor) e o aceite (colega) conferem de novo os parâmetros `PERMUTA_SERVICOS_DIFERENTES` e `PERMUTA_FUNCOES_DIFERENTES` (hoje só em `regrasDoPar`, no registro) e as regras de alocação, e recusam com a frase de hoje ("Esta unidade não permite permuta entre serviços diferentes." / "… entre funções diferentes.").
- **60:** o serviço que já passou (data antes de hoje) não aparece em "Pedir permuta": nem o meu, nem o do colega. Se precisar, o gestor registra pela Grade.
- **61:** quem pediu ganha "Cancelar pedido" enquanto a permuta não for autorizada (aguardando aceite ou aguardando aprovação). A permuta fica `cancelada`, os dois serviços ficam livres, e "Minhas permutas" mostra "Cancelada por você" (e, para o colega, "Cancelada por quem pediu").
- **52:** no painel do dia, "Trocar os serviços" no lugar de "Permuta" e de "Fazer a permuta" (`TrocarServico.tsx`, linhas 106 e 115). A troca do painel do dia não é permuta (decisão de 28/11).
- **53:** na tela estreita, a Grade fica `inert` enquanto o painel da permuta está aberto, como já fica com o painel do dia (`routes/_app/grade.tsx`, linha 350).
- **63:** para o militar que pede, os avisos sobre CNH e voluntariado do colega viram só "Há uma observação neste serviço; o gestor vai conferir.". O gestor continua vendo o detalhe.
- **65:** a recusa diz quem recusou: "Recusada pelo gestor: {motivo}", no lugar de "Motivo da recusa: {motivo}" (`MinhasPermutas.tsx`, linha 93). A recusa do colega continua com a frase fixa de hoje.
- **69 (técnico):** as opções do pedido do militar não travam linhas no banco: a conferência usada nas opções carrega as alocações sem `for update` (`carregar(..., false)`), e só o registro, o aceite e a autorização travam.
- **73:** o cabeçalho do documento leva só as duas últimas unidades da cadeia, sem as unidades cujo tipo está marcado para não aparecer na lotação (como a DivOp) (`texto-do-documento.ts`, `unidadesDoCabecalho`; a marca da 0060, `aparece_na_lotacao`).
- **74:** o documento escreve "1º de dezembro de 2026" no dia 1 (`documento.ts`, `dataPorExtenso`); os outros dias seguem como hoje.
- **75:** a frase fica "Usando o endereço da unidade de cima ({sigla})." (`EnderecoDaUnidade.tsx`, linha 95).

**Dados:** nenhum dado pessoal real; matrículas de teste no padrão de cada arquivo, nunca `990xxx-x`.

## Review Focus

1. **Desfazer com a vaga de antes ocupada por um terceiro:** recusa com a frase, e nada muda. O teste fica na Task 2.
2. **Parâmetro desligado entre o registro e a autorização:** a autorização recusa com a frase do parâmetro, e a permuta continua aguardando. O teste fica na Task 1.
3. **Cancelar um pedido que o gestor acabou de autorizar** (duas abas): recusa com "Esta permuta já foi decidida."; nada muda. O teste fica na Task 3.
4. **O dia 1 em outros meses e o dia 10** no documento: "1º de janeiro de 2027" e "10 de dezembro de 2026". O teste fica na Task 4.
5. **Duas pessoas pedindo opções ao mesmo tempo** sobre o mesmo serviço: nenhuma espera a outra (sem `for update`). O teste confere que a consulta das opções não usa `for update`. Task 3.

---

### Task 1: As regras conferidas de novo na autorização e no aceite (50, 62)

**Files:** Modify `apps/api/src/permutas/permutas.ts`. Test `apps/api/test/permutas.test.ts` (e `minhas-permutas.test.ts` para o aceite).

**Interfaces:** Produces `conferirParametros(tx: Consulta, a: Aloc, b: Aloc): Promise<{ funcoesDiferem: boolean }>`, extraída de `regrasDoPar` e chamada por `regrasDoPar`, `autorizar` e `aceitar`.

- [ ] **Step 1:** Testes que falham: registrar com `PERMUTA_SERVICOS_DIFERENTES` ligado, desligar, autorizar → 409 com "Esta unidade não permite permuta entre serviços diferentes." e situação ainda `aguardando_aprovacao`. O mesmo com funções diferentes. O mesmo no aceite do colega.
- [ ] **Step 2:** Rode e confira que falham. Run: `pnpm --filter api test -- permutas minhas-permutas`.
- [ ] **Step 3:** Implemente.
- [ ] **Step 4:** Rode de novo. Expected: PASS.
- [ ] **Step 5:** Commit. `git commit -am "6.109: a autorização e o aceite conferem de novo os parâmetros"`

### Task 2: Desfazer seguro (49)

**Files:** Modify `apps/api/src/permutas/permutas.ts`, `apps/api/src/permutas/rotas.ts`, `pacotes/contratos/src/permutas.ts`, `apps/web/src/componentes/permutas/PainelDaPermuta.tsx`. Test `apps/api/test/permutas.test.ts`, `apps/web/src/__testes__/permutas-grade.test.tsx`.

**Interfaces:** Produces `POST /permutas/:id/desfazer/conferir` → `{ pode: boolean; motivo: string | null }`, e `desfazer` passa a rodar a mesma conferência antes de gravar.

- [ ] **Step 1:** Testes que falham:
  - Depois da autorização, um terceiro é escalado no horário do militar original (choque): `conferir` devolve `pode: false` com a frase; `desfazer` recusa e nada muda.
  - Sem problema: `pode: true`, e o desfazer devolve cada militar à função de antes.
  - No site, ao abrir "Desfazer" com `pode: false`, o painel mostra a frase e não mostra o botão de confirmar.
- [ ] **Step 2:** Rode e confira que falham.
- [ ] **Step 3:** Implemente: a conferência troca os donos de volta num savepoint (`semGravar`) e roda `motivoDeFora` para cada militar original na vaga original, com `ignorarAlocacoes` = as duas.
- [ ] **Step 4:** Rode de novo. Expected: PASS.
- [ ] **Step 5:** Commit. `git commit -am "6.109: desfazer a permuta confere o choque antes"`

### Task 3: Cancelar o pedido, o passado fora das opções e as opções sem trava (61, 60, 69)

**Files:** Create `apps/api/banco/migracoes/0076_permuta_sei_e_cancelada.sql`. Modify `permutas.ts`, `rotas.ts`, contratos, `MinhasPermutas.tsx`, `routes/_app/minha-escala.tsx`. Test `apps/api/test/minhas-permutas.test.ts`, `apps/web/src/__testes__/minhas-permutas.test.tsx`.

**Interfaces:** Produces `POST /minhas-permutas/:id/cancelar` (só quem pediu, só antes de autorizada) e a situação `'cancelada'` no contrato.

- [ ] **Step 1:** Testes que falham:
  - Quem pediu cancela em `aguardando_aceite` e em `aguardando_aprovacao`: situação `cancelada`, itens não vigentes. O colega e um terceiro recebem 403. Depois de autorizada: 409 "Esta permuta já foi decidida.".
  - "Minhas permutas" mostra "Cancelar pedido" para quem pediu e "Cancelada por você" / "Cancelada por quem pediu" depois.
  - `opcoesDoPedido` com o meu serviço no passado: recusa com "Este serviço já passou. Peça ao gestor, que registra pela Grade."; os serviços passados do colega não aparecem; a tela "Pedir permuta" não oferece os meus serviços passados.
  - As opções não usam `for update`.
- [ ] **Step 2:** Rode e confira que falham.
- [ ] **Step 3:** Implemente (a migração cria `numero_sei` e o `'cancelada'` no check, usada também na Task 4).
- [ ] **Step 4:** Rode de novo. Expected: PASS.
- [ ] **Step 5:** Commit. `git commit -am "6.109: cancelar o pedido, o passado fora das opções e as opções sem trava"`

### Task 4: O número SEI e o documento (121, 73, 74)

**Files:** Modify `permutas.ts`, `rotas.ts`, `documento.ts`, `texto-do-documento.ts`, contratos, o formulário de registro e `PainelDaPermuta.tsx`. Test `apps/api/test/permutas-documento.test.ts` (ou o teste do documento que já existe), `apps/web/src/__testes__/permutas-grade.test.tsx`.

- [ ] **Step 1:** Testes que falham:
  - Registrar com `numeroSei: "12345.000123/2026-01"` grava; o PATCH muda; vazio vira null. O número aparece no documento, se houver.
  - O botão "Exportar documento" aparece no painel em `aguardando_aprovacao` e em `autorizada`.
  - O cabeçalho com a cadeia CBMPE › 2º GB › DivOp › 1ª SB e a DivOp marcada para não aparecer na lotação sai "2º GB · 1ª SB".
  - `dataPorExtenso('2026-12-01')` = "1º de dezembro de 2026"; `('2026-12-10')` = "10 de dezembro de 2026".
- [ ] **Step 2:** Rode e confira que falham.
- [ ] **Step 3:** Implemente.
- [ ] **Step 4:** Rode de novo. Expected: PASS.
- [ ] **Step 5:** Commit. `git commit -am "6.109: o número SEI e o documento desde o registro"`

### Task 5: Os textos e a tela (52, 53, 63, 65, 75)

**Files:** Modify `TrocarServico.tsx`, `routes/_app/grade.tsx`, `MinhasPermutas.tsx`, a tela "Pedir permuta" (os avisos para o militar), `EnderecoDaUnidade.tsx`. Test os testes web de cada tela (`grade-trocar`, `grade-celular`, `minhas-permutas`, `estrutura`).

- [ ] **Step 1:** Testes que falham, com os textos exatos das Global Constraints (52, 63, 65, 75) e a Grade com o atributo `inert` quando o painel da permuta está aberto em 390 px (53).
- [ ] **Step 2:** Rode e confira que falham.
- [ ] **Step 3:** Implemente. Para o 63, a API continua mandando os avisos; o site do militar mostra a frase única quando há algum aviso.
- [ ] **Step 4:** Rode de novo. Expected: PASS.
- [ ] **Step 5:** Commit. `git commit -am "6.109: os textos das permutas e a Grade travada com o painel no celular"`

### Task 6: Verificação e revisão

- [ ] **Step 1:** `pnpm test && pnpm typecheck && pnpm build:vercel`. Expected: saída 0.
- [ ] **Step 2:** No site local, com dados fictícios: pedir, cancelar, pedir de novo, aceitar, autorizar, exportar, desfazer (com e sem choque), em 1440 e 390 px.
- [ ] **Step 3:** Revisão final no Opus medium; corrija os críticos e importantes, cada um com um teste.
- [ ] **Step 4:** Envie a branch `fase6-109-permutas-segunda-volta` à PLANEJAMENTO, com o resumo e as escolhas. Não aplique a migração no banco real.

## Fora desta entrega

- A busca de quem troca e o comparativo (fase 9, ideia `linha-do-tempo-e-permutas.md`).
