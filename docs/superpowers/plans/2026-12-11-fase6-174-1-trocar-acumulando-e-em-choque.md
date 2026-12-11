# 6.174.1: o "Trocar" da Grade com o Acumulando e o Em choque

> **Para quem executa:** use superpowers:executing-plans. Cada tarefa tem o seu ciclo de teste. Rode os testes por pacote, um de cada vez. Antes de enviar a branch: `pnpm test && pnpm typecheck && pnpm build:vercel`. **Tela (Tarefa 2):** ative também a skill `frontend-design:frontend-design`. Não há mockup: siga o "Escolher militar" da 6.174.

**Objetivo:** o "Trocar" da Grade (aba "Por outro militar") completa a divisão da 6.174 com dois grupos, cada um com a sua ação:
- **Acumulando:** quem já está em outra vaga do mesmo turno nesta escala. Escolhê-lo tira quem está na vaga e faz o escolhido acumular a vaga.
- **Em choque:** quem tem outro serviço no horário, ou o expediente. Escolhê-lo tira quem está na vaga, tira o escolhido de lá e o põe aqui, quando quem pede tem poder para isso.

**Origem:** a decisão D do plano da 6.174 (`2026-12-11-fase6-174-voluntariado-por-servico.md`). O usuário pediu as duas entregas da 6.174 como prioridade em 11/12.

**Depende da 6.174** (a chave de voluntariado e os campos `voluntario`, `externo` e `consideraVoluntariado`). Não começa antes de ela estar na main.

**Branch:** `fase6-174-1-trocar-acumulando-e-em-choque`. Sem migração.

## Global Constraints

- **Uma transação:** as duas trocas novas são uma transação só. Ou tudo acontece, ou nada. Usam as funções de hoje:
  - `remover` (`apps/api/src/escala/alocacoes.ts:181`);
  - `acumular` (`:281`);
  - `escalarResolvendo` (`:429`).
  O "Trocar" não tem "Desfazer", nem passa a ter.
- **O turno passado:** pede a justificativa como as outras trocas (`comPassado` na rota `/alocacoes/:id/trocar`).
- **A chave de voluntariado da 6.174** vale também para os dois grupos novos. Com ela desmarcada, a confirmação mostra "Não marcou voluntariado neste horário.", como na troca por um militar livre.
- **Os textos, exatos:**
  - as seções: `Acumulando` e `Em choque`;
  - a confirmação do acúmulo: `Trocar <atual> por <escolhido>, que acumula esta vaga com <vaga de hoje>?`;
  - o botão do acúmulo: `Trocar`;
  - a confirmação do choque com outro serviço: `<escolhido> está em <serviço>, <dd/mm> das <hora> às <hora>. Tirar de lá e pôr no lugar de <atual>?`;
  - a confirmação do choque com o expediente: `<escolhido> está de expediente em <dd/mm>. Tirar do expediente e pôr no lugar de <atual>?`;
  - o botão do choque: `Tirar e trocar`.

## Review Focus

1. **A vaga sem guarnição** (o turno sem função): o grupo Acumulando vem vazio. A troca `acumularEm` nessa vaga é recusada com a frase de hoje do `acumular`. Teste na Tarefa 1.
2. **O choque numa escala de fora do poder de quem pede:** a placa aparece sem o botão (`podeResolver: false`). A API, chamada assim mesmo, responde 403 com `MSG_SEM_PODER_LA`, e nada muda (quem estava na vaga continua). Teste na Tarefa 1.
3. **O Adm de expediente numa vaga de Saldo:** "Tirar e trocar" tira do expediente e põe na vaga. Teste na Tarefa 1.
4. **A corrida:** a alocação de quem acumularia já não existe. A resposta é 404 "Alocação não encontrada.", e quem estava na vaga continua. Teste na Tarefa 1.
5. **O turno passado sem justificativa:** a mesma resposta das outras trocas, sem mexer em nada. Teste na Tarefa 1.

---

### Tarefa 1: as duas trocas novas na API

**Arquivos:**
- Modificar:
  - contrato: `pacotes/contratos/src/escala-do-mes.ts` (a `Troca`, por volta da linha 235);
  - API: `apps/api/src/escala/trocar.ts` (`opcoesDeTroca` e `trocar`) e `apps/api/src/escala/rotas.ts:469-496` (a rota `/alocacoes/:id/trocar`).
- Testes: o arquivo de testes da troca na API (o que já cobre `/alocacoes/:id/trocar`).

**Interfaces:**
- Produz, em `Troca`, duas formas novas:
  - `z.object({ acumularEm: Id, justificativa: Justificativa })`;
  - `z.object({ militarId: Id, turnoId: Id, resolverChoque: ResolverChoque, justificativa: Justificativa })`.

  **A forma com `resolverChoque` entra ANTES de `{ militarId, turnoId, justificativa }` na `z.union`.** O zod tenta na ordem, e o objeto mais curto aceitaria o corpo jogando fora o `resolverChoque`.
- `trocar(tx, alocacaoId, troca, usuarioId, hoje: string)`: o `hoje` novo vai para o `escalarResolvendo`.
- `opcoesDeTroca` passa a devolver `livres.acumular` e `livres.emChoque`, da `avaliarCandidatos`, sem o próprio militar da alocação. O `fora` deixa de somar os em choque (sai `paraFora(todos.emChoque)`).

- [ ] **Passo 1: escrever os testes que falham.**
  - **`GET /alocacoes/:id/trocas`:**
    - numa vaga de guarnição com alguém noutra vaga do mesmo turno: `livres.acumular` traz essa pessoa, com a vaga de hoje;
    - com alguém de serviço noutra escala no horário: `livres.emChoque` traz essa pessoa, com o choque;
    - nenhum dos dois entra no `fora`.
  - **A troca `acumularEm`, pelo `POST /alocacoes/:id/trocar`:**
    - quem estava na vaga sai, com a marca de remoção, como na troca por um livre;
    - a alocação escolhida ganha a linha em `alocacao_acumulo` com a guarnição e a função da vaga;
    - a resposta traz as escalas mexidas.
  - **Review Focus 1:** a vaga sem guarnição devolve 409 com a frase de `acumular`, e nada muda.
  - **A troca com `resolverChoque: { alocacaoId }`:**
    - quem estava sai;
    - o escolhido sai do serviço de lá (remoção devolvível) e entra aqui no turno escolhido.
  - **Review Focus 2:** com o serviço de lá numa escala de uma unidade acima de quem pede, 403 com `MSG_SEM_PODER_LA`, e nada muda.
  - **Review Focus 3:** com `resolverChoque: { expediente: true }` numa vaga de Saldo, o Adm sai do expediente lançado e entra.
  - **Review Focus 4:** `acumularEm` com um id que não existe devolve 404 "Alocação não encontrada.", e nada muda.
  - **Review Focus 5:** num turno passado sem justificativa, as duas trocas novas têm a mesma resposta das outras.

- [ ] **Passo 2: rodar e ver falhar.**
  Comando: `pnpm --filter api exec vitest run <arquivo da troca>`. Esperado: FAIL.

- [ ] **Passo 3: implementar.**
  - **Em `trocar`:**
    - a trava `for update` inclui o `acumularEm`, como já faz com o `comAlocacaoId`;
    - `acumularEm`: `remover(tx, a.id, usuarioId)`, depois `acumular(tx, troca.acumularEm, { guarnicaoId: a.guarnicao_id, funcaoId: a.funcao_id, justificativa })`;
    - `resolverChoque`: confere se o turno é da faixa (como na troca por um livre), depois `remover(tx, a.id, usuarioId)` e `escalarResolvendo(tx, a.escala_id, { militarId, data: a.data, turnoId, guarnicaoId: a.guarnicao_id, funcaoId: a.funcao_id }, troca.resolverChoque, usuarioId, hoje, a.unidade_id)`.
  - **Na rota:**
    - `tocar` inclui a alocação de `acumularEm`;
    - no choque, inclui o turno escolhido e a alocação de lá (quando há `alocacaoId`);
    - passa `hojeRecife()` ao `trocar`;
    - a `Proibida` vira 403 com a frase, como na rota de escalar.

- [ ] **Passo 4: rodar e ver passar.**
  Comando: `pnpm --filter contratos test`, depois `pnpm --filter api test`. Esperado: PASS.

- [ ] **Passo 5: commit.**
  `git commit -m "6.174.1: o Trocar acumula no lugar de quem sai e tira de lá quem está em choque"`

### Tarefa 2: as seções Acumulando e Em choque no "Trocar"

**Arquivos:**
- Criar: `apps/web/src/componentes/escala-do-mes/ItemEmChoque.tsx`. O `ItemEmChoque` de hoje sai de `EscolherMilitar.tsx` para cá, com uma prop `rotuloDoBotao?: string`, e o "Escolher militar" passa a importá-lo sem mudar nada na tela.
- Modificar: `apps/web/src/componentes/grade/TrocarServico.tsx`.
- Testes: os do "Trocar" (`grade-painel.test.tsx` e os que montam `OpcoesDeTroca`).

**Interfaces:**
- Usa: as formas novas da `Troca` (Tarefa 1) e a chave da 6.174.

- [ ] **Passo 1: escrever os testes que falham.**
  - **As seções:** na aba "Por outro militar", `Acumulando` e `Em choque` aparecem depois de `Da unidade` e `Externos`, cada uma só quando tem alguém, e respeitam a chave de voluntariado.
  - **O acúmulo:**
    - escolher alguém do Acumulando leva à confirmação com a frase exata da Global Constraints;
    - "Trocar" manda `{ acumularEm }`.
  - **O choque:**
    - no Em choque, a placa mostra a frase do choque (a mesma do "Escolher militar");
    - com `podeResolver`, o botão leva à confirmação com a frase exata, e "Tirar e trocar" manda `{ militarId, turnoId, resolverChoque }`;
    - sem `podeResolver`, não há botão.
  - **A chave desmarcada:** na confirmação, a linha "Não marcou voluntariado neste horário.".
  - **A recusa:** o erro aparece na confirmação, como nas trocas de hoje.

- [ ] **Passo 2: rodar e ver falhar.** Esperado: FAIL.

- [ ] **Passo 3: implementar.**
  - O tipo `Escolha` ganha `{ tipo: 'acumular'; item: Candidatos['acumular'][number] }` e `{ tipo: 'choque'; c: CandidatoEmChoque; s: CandidatoEmChoque['servicos'][number] }`.
  - O resto do fluxo (a confirmação, o erro e o "Voltar") é o de hoje.

- [ ] **Passo 4: rodar e ver passar.**
  Comando: `pnpm --filter web test`. Depois, `pnpm typecheck` e `pnpm build:vercel`. Esperado: PASS e exit 0.

- [ ] **Passo 5: commit.**
  `git commit -m "6.174.1: o Trocar da Grade com o Acumulando e o Em choque"`

## Para a VALIDAÇÃO

No painel do dia da Grade, "Trocar" › "Por outro militar":
- **Acumulando:** escolher quem já está noutra vaga do turno e conferir que ele acumula esta vaga e que quem estava saiu.
- **Em choque:** escolher quem tem outro serviço no horário e conferir que ele sai de lá e entra aqui.
- **O choque com o expediente:** numa vaga de Saldo, com um Adm de expediente.
- **Sem poder:** com o serviço de lá numa unidade de cima, a placa aparece sem o botão.
