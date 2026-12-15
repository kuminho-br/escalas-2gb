# 6.211 A cota reconhece o serviço fixo pelo nome (o JES da 2ª SB) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Nas contas de cota, os serviços fixos (Pronto, Saldo, JES, Expediente) de mesmo nome que a unidade enxerga (a própria e as de cima) contam como o mesmo serviço: a cota cadastrada no JES de uma unidade de cima vale para o JES que a escala da unidade usa, e a contagem soma os dois. URGENTE: o piloto da 2ª SB está parado (o JES de janeiro não se lança).

**Architecture:** Hoje toda comparação de cota passa por `servico_em_vigor(servico, unidade, mês)`, que só segue a adaptação (`adapta_id`). Entra uma **chave da cota**: para um serviço fixo cuja dona está na cadeia da unidade (a própria ou uma de cima), a chave é o nome do fixo; para qualquer outro serviço, a chave é o `servico_em_vigor`, como hoje. Um ajudante SQL em TypeScript (um trecho de SQL, sem função nova no banco) e um em TypeScript para os conjuntos de ids. Todos os pontos que comparam a cota com o serviço passam a usar a chave. **Sem migração.**

**Tech Stack:** Hono, Postgres (PGlite nos testes), Vitest.

**Spec:** o defeito relatado pelo usuário em 15/12, pela DEPURAÇÃO, com a causa confirmada por consulta de leitura ao banco real e reproduzida em banco em memória (`C:\Users\delln\AppData\Local\Temp\claude\s\695416101532\scratchpad\repro-jes-herdado.mjs`). Há quatro serviços JES, todos `fixo` e sem `adapta_id`: CBMPE, DInter/1, 1ª SB e 6ª SB. A escala Ordinário da 2ª SB é de CBMPE e aponta para o JES de CBMPE; as telas Turnos e Cotas da 2ª SB mostram o JES da DInter/1, e a cota fica presa a ele. **Decisão do usuário, opção A (15/12):** nas contas de cota, o sistema reconhece os serviços fixos pelo nome dentro da unidade; um JES de cima e um de baixo contam como o mesmo, e a cota e a contagem valem para todos. A RN-111 já diz que o sistema reconhece o serviço fixo pelo nome.

## Global Constraints

- Sem migração. Nomes fictícios nos testes.
- A equivalência é **só** entre os fixos de mesmo nome (comparação sem caixa e sem espaços nas pontas) cujas donas estão na **cadeia da unidade da cota** (ela e as de cima, pelo `caminho`). O JES da 1ª SB nunca conta para a 2ª SB. A 1ª SB e a 6ª SB, que têm o JES próprio com a cota nele, não mudam de comportamento.
- Os serviços que não são fixos seguem exatamente a regra de hoje (`servico_em_vigor`, a adaptação).
- As cotas já cadastradas continuam valendo como estão. Cota nova: uma só por unidade, mês e chave (o `cotaIgual` passa a juntar pela chave; o JES de cima e o próprio não podem ter duas cotas no mesmo mês).
- As telas Turnos e Cotas continuam oferecendo os serviços como hoje (decisão leve da PLANEJAMENTO: com a equivalência, a oferta não precisa mudar).
- Regras: só a RN-35, a RN-114 e a RN-143 (`docs/negocio/regras/cotas-voluntariado-permutas.md`). Nenhuma entrega aberta mexe nelas.
- Memória apertada: os testes afetados; a suíte completa fica com a CI.

## Review Focus

1. O caso do usuário: na 2ª SB, a cota de janeiro no JES da DInter/1; a escala Ordinário de CBMPE com o JES de CBMPE; o painel do dia da Grade e o "Escolher militar" oferecem o JES; escalar conta na cota; o "restam" desconta.
2. A 1ª SB, com o JES próprio e a cota nele: nada muda (os mesmos números de antes, um teste que trava isso).
3. A cota de uma unidade nunca vale para outra fora da cadeia: a cota da 1ª SB no JES da 1ª SB não aparece para a 2ª SB, e a da 2ª SB não aparece para a 1ª.
4. Na 2ª SB, tentar cadastrar uma segunda cota de JES em janeiro (no JES de CBMPE, com uma já no da DInter/1): recusada com a frase de hoje da cota repetida.
5. A sobra (6.178, 6.200): a sobra de dezembro no JES da DInter/1 passa para janeiro e vale para o JES de CBMPE; o "usada pelo seguinte" conta as escaladas no JES de CBMPE.

---

### Task 1: A chave da cota

**Files:**
- Create: `apps/api/src/cadastros/chave-da-cota.ts`
- Test: `apps/api/test/chave-da-cota.test.ts`

**Interfaces:**
- `chaveDaCotaSql(servico: string, unidade: string, mes: string): string`: o trecho SQL da chave (os três argumentos são expressões SQL, como `c.servico_id`, `$1`, `$3::date`): `case when s.fixo and dona.caminho @> u.caminho then 'fixo:' || lower(btrim(s.nome)) else servico_em_vigor(…)::text end`, com as junções a `servico`, à unidade dona do serviço e à unidade da cota escritas dentro do trecho (uma subconsulta escalar), para caber em qualquer `where` e `select` de hoje.
- `servicosEquivalentes(c, unidadeId, servicoId, mes): Promise<string[]>`: os ids que têm a mesma chave para a unidade no mês (o próprio em vigor e, se for fixo, os fixos de mesmo nome das unidades da cadeia, cada um em vigor); para contar alocações (`alocacao.servico_id = any($ids)`).

- [ ] **Step 1: Testes que falham:** a mesma chave para o JES de CBMPE e o da DInter/1 vistos da 2ª SB; chaves diferentes para o JES da 1ª SB visto da 2ª SB (fora da cadeia); um PJES não fixo segue o `servico_em_vigor` (a adaptação); `servicosEquivalentes` da 2ª SB para o JES traz os dois de cima e não o da 1ª SB.
- [ ] **Step 2:** ver falhar; **Step 3:** implementar; **Step 4:** ver passar.
- [ ] **Step 5:** commit (`6.211: a chave da cota reconhece o serviço fixo pelo nome na cadeia da unidade`).

### Task 2: As contas usam a chave

**Files:**
- Modify (cada `servico_em_vigor(a) = servico_em_vigor(b)` de comparação de cota vira a chave, e cada contagem por `servico_id = any(ids)` passa pelos equivalentes):
  - `apps/api/src/cadastros/cota-do-servico.ts` (`lerContaDasCotas`, `cotaRecebida`, `contaDoServico`, `escaladosDosServicos`, `sobrasDoMesAnterior`, o "usada pelo seguinte");
  - `apps/api/src/cadastros/cotas.ts` (`cotasDoMes`, `cotaIgual` e as linhas 109, 311–332);
  - `apps/api/src/cadastros/exportar-cotas.ts`, `apps/api/src/escala/leitura.ts:216`, `apps/api/src/importacao/cotas.ts`, `apps/api/src/painel-do-mes/painel.ts:67`;
  - `apps/api/src/escala/lote.ts`, `apps/api/src/grade/dia.ts` (`cotaAceitaNoDia`), `apps/api/src/efetivo/efetivo-do-dia.ts` (`cotasRestantes`), `apps/api/src/oficiais/rotas.ts` (o "JES restam").
- Conferir: qualquer outro ponto que compare serviço fixo por id (procurar `servico_em_vigor` e `servico_id = any`); listar no resumo o que foi mudado e o que ficou (o que não é conta de cota não muda).
- Test: `apps/api/test/cota-sobra.test.ts`, os testes das cotas, do lote, do painel do dia, do Efetivo do dia e dos oficiais

- [ ] **Step 1: Testes que falham:** Review Focus 1 a 5, com o cenário do usuário montado em banco de teste (as quatro unidades, os quatro JES, a escala de CBMPE).
- [ ] **Step 2:** ver falhar; **Step 3:** implementar; **Step 4:** ver passar, e os testes de cota de hoje sem mudança de número.
- [ ] **Step 5:** commit (`6.211: as contas de cota usam a chave, e o JES de cima vale para a escala de baixo`).

### Task 3: As regras

**Files:**
- Modify: `docs/negocio/regras/cotas-voluntariado-permutas.md` (RN-35, RN-114, RN-143: nas contas de cota, o serviço fixo é reconhecido pelo nome entre os da unidade e das de cima), `docs/decisoes.md` (a linha de 15/12 da opção A)

- [ ] **Step 1:** escrever; **Step 2:** commit (`6.211: as regras da cota com o serviço fixo pelo nome`).

### Fim

- [ ] Typecheck, build:vercel, os testes afetados e os guardas que varrem o código; a suíte completa fica com a CI.
- [ ] Revisão do Opus medium, com foco no Review Focus 2 e 3 (nada muda para quem já funcionava; nada vaza entre unidades fora da cadeia); push e o resumo à PLANEJAMENTO.

**Roteiro da VALIDAÇÃO (6.211):**
1. Na 2ª SB, com a cota de JES de janeiro cadastrada: o painel do dia da Grade e o "Escolher militar" da Escala do mês oferecem o JES; escale alguém; o "restam" da cota desconta.
2. Na 1ª SB e na 6ª SB: o JES e a cota funcionam como antes.
3. Na 2ª SB, tentar cadastrar uma segunda cota de JES para janeiro: recusada.
