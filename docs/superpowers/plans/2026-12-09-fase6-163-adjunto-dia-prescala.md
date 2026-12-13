# 6.163 — Adjunto de dia na pré-escala

> **Para quem executa:** use superpowers:executing-plans. Cada tarefa tem o seu ciclo de teste. Antes de abrir o PR: `pnpm test && pnpm typecheck && pnpm build:vercel`.

**Objetivo:** ao gerar a pré-escala do ordinário, o militar mais antigo do Pronto de cada dia já sai na vaga do adjunto de dia (guarnição e função). Ao escalar à mão alguém mais antigo que ele, o sistema avisa, sem travar.

**Origem:** item 163 do pool da VALIDAÇÃO, decidido pelo usuário em 09/12/2026 (urgente; regra regulamentar; fixa no código por decisão do usuário; a DOMÍNIO já sabe do acoplamento entre a pré-escala e o cadastro das Instruções). Sem mockup.

**Como funciona hoje:**
- [apps/api/src/escala/pre-escala.ts](../../../apps/api/src/escala/pre-escala.ts), `planejarPreEscala`: põe a equipe do dia nos turnos A e B do Pronto **sem guarnição e sem função** (`guarnicaoId: null, funcaoId: null`, linha ~322). Os candidatos já vêm ordenados por `porAntiguidade` ([elegibilidade.ts:350](../../../apps/api/src/escala/elegibilidade.ts)).
- A função do adjunto é cadastro das Instruções (6.88): `configDoAdjunto(c, unidadeId)` em [apps/api/src/instrucoes/cronograma.ts](../../../apps/api/src/instrucoes/cronograma.ts) devolve `funcaoAdjuntoId` (a da unidade ou a da unidade de cima mais próxima que escolheu).
- `adjuntoEscalado` em [apps/api/src/instrucoes/aplicacao.ts](../../../apps/api/src/instrucoes/aplicacao.ts) já acha o adjunto do dia pela `alocacao.funcao_id`. Depois desta entrega ele passa a achar o adjunto que a pré-escala pôs, sem mudança.
- O escalar à mão: `POST /escalas/:id/alocacoes` em [apps/api/src/escala/rotas.ts](../../../apps/api/src/escala/rotas.ts) (~linha 179). Ele devolve a escala do mês (`montarEscalaDoMes`) e o `alocacaoId`.

**Sem migração.** A regra nova é a RN-139.

## Decisões (do usuário, 09/12)

1. Ao gerar a pré-escala do ordinário, o militar **mais antigo do Pronto do dia** recebe a vaga do adjunto: a alocação do Pronto dele ganha a guarnição e a função.
2. A função vem de `configDoAdjunto` (herdada da unidade de cima).
   - **Sem função cadastrada:** a pré-escala não põe ninguém como adjunto e avisa: "Sem a função do adjunto de dia no cadastro das Instruções: ninguém foi posto nela."
   - **Mais de uma guarnição da escala com essa função na composição:** vale a primeira, na ordem em que a Escala do mês mostra as guarnições.
3. **Quem conta na antiguidade:** todos os escalados do dia, menos o expediente e os oficiais (QOC e QOA).
4. **Aviso sem travar:** ao escalar alguém no mesmo dia, em qualquer serviço menos o expediente, se ele é praça mais antiga que o adjunto, o sistema avisa "CB X é mais antigo que o adjunto de dia (SD Y)."
5. **O nome da função vem do cadastro**, nunca "adjunto" fixo. Na SB a função se chama "graduado de dia", e a frase diz então "…mais antigo que o graduado de dia (SD Y)."

## Decisões da PLANEJAMENTO (o usuário pode corrigir)

- **A. Turnos A e B, o mesmo militar.** O adjunto é "de dia" (24 h): ele recebe a vaga nos dois turnos do Pronto da equipe do dia. Se a guarnição não cobre um dos turnos (pela faixa da escala), ele recebe a vaga só no turno coberto.
- **B. Nunca mexe no que o escalante lançou.** Se a função do adjunto já tem ocupante naquele dia e turno (titular ou por acúmulo), a pré-escala não põe outro. Com a vaga livre, concorrem os que ela põe agora e os que ela mesma já tinha posto no turno (`origem = 'pre_escala'`, sem guarnição e sem função): vai o mais antigo que cabe, e se ele já estava no turno a alocação dele recebe a guarnição e a função. Quem foi lançado à mão (`origem = 'manual'`) não é movido; se é mais antigo, o aviso da decisão 4 aparece na prévia, comparado com o adjunto de cada turno ("CB X, já escalado, é mais antigo que o graduado de dia (SD Y)"). Assim, remover o adjunto e gerar de novo, ou gerar de novo um mês gerado antes desta entrega, põe o adjunto. (Corrigida em 10/12: a primeira redação não mexia nem em quem a pré-escala tinha posto, e a vaga ficava vazia sem aviso.)
- **E. As linhas da prévia.** Se ainda assim a vaga fica vazia (ninguém cabe ou ninguém do Pronto no turno): "Em N dias a vaga do graduado de dia ficou vazia." Se nenhuma guarnição da escala tem a função: "Nenhuma guarnição desta escala tem a função graduado de dia: ninguém foi posto nela.", uma vez, sem a linha anterior. (10/12)
- **C. Requisitos da vaga.** Se o mais antigo não cumpre um requisito da vaga do adjunto (a CNH, por exemplo), vai o próximo por antiguidade. Vale a mesma conferência de "Adicionar serviço", `vagaTemLugar`, em [alocacoes.ts:76](../../../apps/api/src/escala/alocacoes.ts).
- **D. A comparação do aviso** usa a mesma ordem da pré-escala: `compararAntiguidade` do domínio, em `pacotes/dominio/src/guarnicao.ts:402`, que é o que está por trás de `porAntiguidade`. Não criar outro critério.

## Review Focus

1. Dia sem ninguém do Pronto (a equipe sem militares): o dia passa sem erro e sem adjunto, e a pré-escala não repete o aviso dia a dia.
2. Gerar a pré-escala duas vezes: a segunda não põe um segundo adjunto e não move o primeiro. É a decisão B; "gerar de novo só completa lacunas".
3. Adjunto removido pelo escalante: o militar removido não volta, e a vaga vai ao próximo por antiguidade (a remoção é do militar, não da vaga). Testar pelo caminho real: gerar, remover o adjunto, gerar de novo (decisão B).
4. Oficial (QOC ou QOA) escalado no dia não dispara o aviso, e o expediente também não.
5. Afastado no dia: não é escalado e não conta como "mais antigo". A elegibilidade já o tira; só confirmar com teste.

---

### Task 1: RN-139 e a frase do aviso

**Arquivos:**
- Modificar: `docs/negocio/regras/servicos-e-guarnicoes.md`
  - nova linha RN-139, no formato da tabela;
  - na RN-103, "regras próprias por vaga (graduado de dia…)" passa a apontar a RN-139 para o graduado de dia. O chefe da guarnição continua pendente.
- Modificar: `docs/pendencias.md`. Na linha "Regras próprias por vaga", o graduado de dia sai (ficou feito na 6.163) e o chefe fica.
- Modificar: `pacotes/contratos`. Pôr as frases como funções exportadas, junto das outras mensagens da escala:
  - `avisoMaisAntigoQueOAdjunto(militar: string, funcao: string, adjunto: string): string` devolve `` `${militar} é mais antigo que o ${funcao.toLowerCase()} (${adjunto}).` ``;
  - `SEM_FUNCAO_DO_ADJUNTO`, com o texto da decisão 2.

- [ ] **Step 1:** teste da frase em `pacotes/contratos`: `avisoMaisAntigoQueOAdjunto('CB Lima', 'Graduado de dia', 'SD Rocha')` devolve `'CB Lima é mais antigo que o graduado de dia (SD Rocha).'`.
- [ ] **Step 2:** rodar o teste e ver falhar; implementar; rodar e ver passar.
- [ ] **Step 3:** os textos da RN-139 e das pendências.
- [ ] **Step 4:** commit `6.163: RN-139 e as frases do adjunto de dia`.

### Task 2: a pré-escala põe o adjunto

**Arquivos:**
- Modificar: `apps/api/src/escala/pre-escala.ts`, em `planejarPreEscala`.
- Teste: o arquivo de teste da pré-escala em `apps/api/test/`. Achar o atual com `grep -l planejarPreEscala apps/api/test`.

**Interfaces:**
- Consome:
  - `configDoAdjunto(c, unidadeId)`;
  - `vagaTemLugar(...)`;
  - as guarnições da escala que cobrem a faixa do turno no dia, com a composição vigente. Usar a mesma fonte das vagas da Escala do mês: achar em `montarEscalaDoMes` e reaproveitar a consulta, sem duplicar.
- Produz:
  - em `novas`, a alocação do adjunto com `guarnicaoId` e `funcaoId` preenchidos;
  - em `previa`, o campo novo `adjuntos: number`, no contrato `PreviaDaPreEscala`;
  - em `previa.avisos`, as frases das decisões 2 e B.

- [ ] **Step 1: os testes falhando.** Cada um com militares fictícios, cada um com a marca `de_teste`:
  - a equipe do dia com SD Rocha (mais moderno) e CB Lima (mais antigo) e a função "Graduado de dia" no `instrucao_config` da unidade de cima: CB Lima sai nos turnos A e B com a guarnição e a função; SD Rocha sai sem vaga;
  - sem `instrucao_config`: ninguém recebe vaga, e `previa.avisos` contém `SEM_FUNCAO_DO_ADJUNTO` **uma vez**;
  - duas guarnições com a função: vale a primeira na ordem da Escala do mês;
  - a vaga já ocupada à mão no dia 3: no dia 3 ninguém mais recebe a função;
  - gerar duas vezes: a segunda não cria alocação de adjunto;
  - o mais antigo sem a CNH que a vaga exige: vai o próximo.
- [ ] **Step 2:** rodar e ver falhar.
- [ ] **Step 3: implementar.** Depois de `candidatos.sort(porAntiguidade)`, achar a vaga do adjunto para aquele dia e turno. Se ela está livre, o primeiro candidato que cabe nela (`vagaTemLugar`) recebe `guarnicaoId` e `funcaoId`; o resto continua como hoje. Buscar `configDoAdjunto` e as guarnições **uma vez por mês, não por dia**: o laço já consulta o banco por dia e turno.
- [ ] **Step 4:** rodar e ver passar; `pnpm --filter api test` inteiro.
- [ ] **Step 5:** commit `6.163: a pré-escala põe o mais antigo na vaga do adjunto de dia`.

### Task 3: o aviso ao escalar à mão

**Arquivos:**
- Criar: `apps/api/src/escala/adjunto-do-dia.ts`, com
  `avisoDoAdjunto(c: Consulta, unidadeId: string, data: string, militarId: string): Promise<string | null>`:
  - acha o adjunto do dia com `adjuntoEscalado` (instruções);
  - nulo se não há adjunto, se o militar é o próprio adjunto, se é oficial, ou se o serviço que acabou de entrar é o expediente;
  - senão, compara com `compararAntiguidade` e devolve a frase da Task 1, com o nome da função cadastrada.
- Modificar: `apps/api/src/escala/rotas.ts`, `POST /escalas/:id/alocacoes`. A resposta 201 ganha `aviso?: string` nos dois caminhos (com e sem `resolverChoque`). No contrato da resposta, o campo é opcional.
- Modificar: o site, onde esta rota é chamada (Escala do mês, Grade, Efetivo por dia; achar com `grep -rn "/alocacoes'" apps/web/src`). Mostrar o `aviso` no aviso de resposta do sistema já usado nessas telas (o do N2), no tom de atenção, sem bloquear.

- [ ] **Step 1: os testes falhando.**
  - API: escalar CB Lima num PJES no dia em que SD Rocha é o graduado de dia; a resposta traz `aviso: 'CB Lima é mais antigo que o graduado de dia (SD Rocha).'`.
  - Escalar um SD mais moderno: sem `aviso`.
  - Escalar um oficial: sem `aviso`.
  - Escalar no expediente: sem `aviso`.
  - Dia sem adjunto: sem `aviso`.
- [ ] **Step 2:** rodar e ver falhar; implementar; ver passar.
- [ ] **Step 3:** teste do site, em `apps/web/__testes__`: a resposta com `aviso` mostra o texto na tela.
- [ ] **Step 4:** commit `6.163: aviso de militar mais antigo que o adjunto de dia`.

### Task 4: a prévia mostra o adjunto

**Arquivos:**
- Modificar: a janela da prévia da pré-escala no site. Achar com `grep -rn "entramNoExpediente" apps/web/src`.

- [ ] **Step 1:** teste: com `adjuntos: 30`, a prévia mostra "30 dias com o graduado de dia" (o nome da função vem na prévia: acrescentar `funcaoDoAdjunto: string | null` ao contrato). Com `adjuntos: 0` e sem função, a linha não aparece; o aviso já está em `avisos`.
- [ ] **Step 2:** rodar e ver falhar; implementar; ver passar.
- [ ] **Step 3:** commit `6.163: a prévia mostra os dias com o adjunto de dia`.

---

**Para a VALIDAÇÃO (o roteiro vem depois do deploy):**
1. Com "Graduado de dia" escolhido nas Instruções, gerar a pré-escala de um mês sem Pronto e conferir, em cada dia, o mais antigo da equipe na vaga.
2. Escalar à mão um militar mais antigo num PJES e ver o aviso.
3. Gerar de novo e ver que nada muda.
4. Numa unidade sem a função cadastrada, ver o aviso da prévia.
