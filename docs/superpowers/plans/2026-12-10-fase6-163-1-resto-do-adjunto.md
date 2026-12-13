# 6.163.1: o resto do adjunto de dia

> **Para quem executa:** use superpowers:executing-plans. Cada tarefa tem o seu ciclo de teste. Antes de enviar a branch: `pnpm test && pnpm typecheck && pnpm build:vercel`.

**Objetivo:** fechar o que a revisão da 6.163 deixou para depois:
- o aviso "mais antigo que o graduado de dia" vai menos vezes ao banco;
- ele também sai quando se lança um serviço sem escala pelo painel da Grade;
- o lote da Grade ganha o teste do site.

**Origem:** a revisão final da 6.163 (#570), registrada no roadmap em 10/12. A regra é a RN-139 e não muda.

**Branch:** `fase6-163-1-resto-do-adjunto`. Sem migração.

**Fora desta entrega:** o tom de atenção do aviso de resposta (borda âmbar), que a DESIGN pode rever. Só entra se o usuário pedir à DESIGN.

**Como funciona hoje:**
- `avisoDoAdjunto(c, unidadeId, data, militarId, servicoId)` em [apps/api/src/escala/adjunto-do-dia.ts](../../../apps/api/src/escala/adjunto-do-dia.ts) faz umas 9 idas ao banco a cada lançamento:
  - o turno (na rota) e o serviço;
  - `adjuntoEscalado`, que chama `configDoAdjunto` (a cadeia e o `instrucao_config`) e depois busca o adjunto;
  - os dois militares;
  - `configDoAdjunto` de novo, para o nome da função, e o nome da função.
- Só `POST /escalas/:id/alocacoes` ([rotas.ts:199](../../../apps/api/src/escala/rotas.ts)) chama o aviso. O `POST /unidades/:u/alocacoes-sem-escala` (6.106, o painel da Grade) devolve só `{ alocacaoId }`.
- No site, o aviso entra no aviso de resposta com `atencao` (`ProvedorDeResposta`). Isso já acontece na Escala do mês, no Efetivo por dia e na Grade (o painel do dia e o lote: `escalarNoLote` em `apps/web/src/api/escala-do-mes.ts:217`).

## Review Focus

1. **O mesmo aviso, com menos consultas:** cada caso do teste `aviso-do-adjunto` da 6.163 continua com a mesma resposta.
2. **Serviço sem escala que é o Expediente:** o expediente tirado volta por esta rota. Não avisa, como no lançamento com escala.
3. **Lote com o aviso em mais de um militar:** cada aviso aparece, e nenhum apaga o "Desfazer" do lote.

---

### Task 1: menos idas ao banco

**Arquivos:**
- Modificar: `apps/api/src/escala/adjunto-do-dia.ts` e a chamada em `apps/api/src/escala/rotas.ts`.
- Modificar: `apps/api/src/instrucoes/aplicacao.ts`. `adjuntoEscalado` aceita o `funcaoId` já lido (parâmetro opcional; sem ele, lê como hoje). As outras chamadas não mudam.
- Teste: um novo em `apps/api/test/aviso-do-adjunto.test.ts`, que conta as consultas.

**Interfaces:**
- `avisoDoAdjunto(c, unidadeId, data, militarId, turnoId)`: o 5º parâmetro passa a ser o **turno**, e o nome do serviço vem numa consulta só (`turno join servico`).
- `adjuntoEscalado(c, unidadeId, data, funcaoId?)`.

- [ ] **Step 1: o teste falhando.** Embrulhar a `Consulta` num contador de `query` e chamar `avisoDoAdjunto` no caso que devolve a frase: no máximo **5** consultas.
  - Hoje dá umas 9.
  - Com 5: o turno e o serviço; a cadeia e a config do adjunto; o adjunto com o nome da função (`join funcao`); os dois militares.
- [ ] **Step 2:** rodar e ver falhar.
- [ ] **Step 3: implementar.**
  - `configDoAdjunto` uma vez só.
  - O nome da função vem junto da busca do adjunto.
  - A rota passa o `turnoId` e não busca mais o `servico_id`.
- [ ] **Step 4:** a suíte `aviso-do-adjunto` inteira passa sem mudar as respostas (Review Focus 1).
- [ ] **Step 5:** commit `6.163.1: o aviso do adjunto com menos consultas`.

### Task 2: o aviso no serviço sem escala

**Arquivos:**
- `apps/api/src/escala/rotas.ts`: `POST /unidades/:u/alocacoes-sem-escala` devolve `{ alocacaoId, aviso? }`, com o mesmo `avisoDoAdjunto` (pelo `turnoId` do corpo), depois de gravar.
- `pacotes/contratos`: a resposta dessa rota ganha `aviso?: string`.
- `apps/web/src/api/escala-do-mes.ts:90`: devolve o `aviso`. O painel do dia da Grade o mostra no aviso de resposta com `atencao`, como já faz quando escala numa vaga.
- Testes:
  - API, em `aviso-do-adjunto.test.ts`: lançar sem escala um CB num dia em que um SD é o graduado de dia traz o `aviso`; lançar o Expediente não traz (Review Focus 2);
  - site, em `grade-painel.test.tsx`: a resposta com `aviso` mostra a frase com `data-tom="atencao"`.

- [ ] **Step 1:** os testes falhando.
- [ ] **Step 2:** implementar; ver passar.
- [ ] **Step 3:** commit `6.163.1: o aviso do adjunto também no serviço sem escala`.

### Task 3: o teste do lote

**Arquivos:**
- Teste: `apps/web/src/__testes__/lote.test.tsx`.

- [ ] **Step 1:** o teste (Review Focus 3).
  - O lote escala dois militares. A resposta do primeiro traz `aviso`, a do segundo não.
  - A frase do primeiro aparece com `data-tom="atencao"`, e o "Desfazer" do lote continua na tela.
  - Se o teste falhar por defeito do código, consertar no `escalarNoLote` ou na tela do lote, e não no teste.
- [ ] **Step 2:** ver passar.
- [ ] **Step 3:** commit `6.163.1: o teste do aviso no lote`.

---

**Para a VALIDAÇÃO:**
- No painel do dia da Grade, lançar um serviço sem escala para um CB, num dia em que um SD é o graduado de dia: o aviso aparece.
- No lote, o aviso aparece e o "Desfazer" continua.
