# 6.174: o voluntariado decidido por serviço, e os grupos novos do "Escolher militar"

> **Para quem executa:** use superpowers:executing-plans. Cada tarefa tem o seu ciclo de teste. Rode os testes por pacote, um de cada vez. Antes de enviar a branch: `pnpm test && pnpm typecheck && pnpm build:vercel`. **Tela (Tarefas 3 a 5):** ative também a skill `frontend-design:frontend-design`. Não há mockup: siga o padrão das duas janelas de hoje.

**Objetivo:**
- A marca "Pede voluntariado" sai da escala e passa ao serviço. Ela decide:
  - os horários que cortam os blocos do dia na ficha do voluntariado;
  - se a escolha do militar confere o voluntariado.
- O "Escolher militar" (Escala do mês) passa a ter os grupos **Da unidade**, **Externos**, **Acumulando** e **Em choque**. A aba "Sem voluntariado" vira uma **chave de voluntariado**, que vale para os quatro grupos.
- O "Trocar" da Grade ganha a mesma chave e os grupos **Da unidade** e **Externos**.

**Origem:** item 174 do pool da VALIDAÇÃO. A modelagem foi aprovada pelo usuário em 11/12/2026 e enviada pela VALIDAÇÃO à PLANEJAMENTO no mesmo dia.

**Spec:** a mensagem da VALIDAÇÃO de 11/12, resumida aqui. Este plano é a referência.
1. **As duas janelas.**
   - **Da unidade:** os lotados e os do alcance da competência Escalas (6.95). Só muda o nome; a ordem continua a de hoje.
   - **Externos:** os trazidos pelo vínculo externo, só para tirar serviço. Na vaga do ordinário o grupo fica vazio (RN-32 não muda).
   - **Acumulando:** quem já está em outra vaga do mesmo turno nesta escala. É o "Acumular" de hoje com outro nome.
   - **Em choque:** como hoje.
2. **A chave de voluntariado.**
   - Marcada (é o padrão), mostra SÓ os voluntários do horário. Desmarcada, mostra SÓ os não voluntários, com o "Escalar mesmo assim" de hoje (RN-48). As duas turmas nunca aparecem juntas.
   - Vale para os quatro grupos, inclusive para os externos: o voluntariado é do militar (RN-124). Hoje o código pula o externo; isso é corrigido.
   - Só aparece na vaga de serviço que pede voluntariado.
3. **A marca no serviço: "Pede voluntariado: sim/não".**
   - Ponto de partida: PJES, Diária e Saldo com "sim"; Pronto e Expediente com "não". O Saldo passa a contar voluntariado, a pedido do usuário.
   - No banco: uma coluna nova em `servico`. Sai `escala.monta_blocos_voluntariado`, e as marcas atuais passam para os serviços dessas escalas.
   - A tela Configurações da escala › Voluntariado passa a marcar serviços.

**Branch:** `fase6-174-voluntariado-por-servico`. **Migração:** `0093_voluntariado_por_servico.sql` (a próxima livre; a PLANEJAMENTO aplica depois do deploy).

## Decisões da PLANEJAMENTO (leves, listadas para o usuário)

- **A. O padrão do serviço novo:** um gatilho no banco preenche a marca quando o `insert` não a traz. PJES e diária nascem com "sim", e o Saldo também (pelo nome, como os fixos). Os outros ordinários nascem com "não". Assim o cadastro, a planilha de importação e a carga de exemplo ficam como estão. A cópia da adaptação (6.98.7) copia a marca do original.
- **B. A migração das marcas:** o serviço começa pelo ponto de partida (A). O que começou com "sim" passa a "não" quando está em alguma escala e nenhuma delas estava marcada para montar os blocos. Um serviço que não está em escala nenhuma fica pelo ponto de partida.
- **C. Os blocos do dia:** continuam saindo só dos serviços ativos que estão em alguma escala ativa. A marca do serviço entra no lugar do tipo e da marca da escala, e a regra de pertencer a uma escala não muda.
- **D. O "Trocar" da Grade nesta entrega:** a chave e os grupos Da unidade e Externos. O Acumulando e o Em choque pedem ações novas no "Trocar" (acumular no lugar de quem sai; tirar de lá e trocar), que ele não tem hoje, e ficam para a **6.174.1**. Até lá, o "Trocar" continua com a seção "Já escalados neste dia".
- **E. A pré-escala:** nenhuma mudança. O Pronto parte sem a marca. Se o gestor marcar o Pronto, a pré-escala põe só quem marcou o voluntariado, como a RN-48 já diz.
- **F. O lote da Grade:** nenhuma mudança. Todo motivo trava a célula do lote, e o voluntariado também. Com o Saldo marcado, a célula do Adm que não marcou o horário fica travada no lote do Saldo, e ele é lançado pelo painel do dia, com "Escalar mesmo assim".

## Global Constraints

- Nenhum dado real: testes e fotos só com nomes e matrículas fictícios. A foto do item 174 no pool tem dados de produção e não vai a lugar nenhum.
- A marca só se muda com o nível de acesso de gestão na unidade dona do serviço e sem a trava do voluntariado, como a marca da escala hoje (`GESTAO`, `exigirSemTrava(..., 'voluntariado')`). O serviço que desce de cima (`herdadoDe`) é só leitura.
- O escalante nunca é bloqueado pelo voluntariado: `SEM_VOLUNTARIADO` continua sendo o único motivo que a API deixa passar (`alocacoes.ts:120` e `:159`, e as permutas).
- Os textos da tela, exatos:
  - a chave: `Marcaram o voluntariado neste horário`;
  - com a chave desmarcada, a linha embaixo dela: `Quem não marcou o voluntariado neste horário. Dá para escalar mesmo assim, combinando com o militar.`;
  - as abas do "Escolher militar": `Da unidade`, `Externos`, `Acumulando`, `Em choque`;
  - os botões com a chave desmarcada: `Escalar mesmo assim` e `Acumular mesmo assim`;
  - a caixa da tela Voluntariado: `Pede voluntariado`.

## Review Focus

1. **O Saldo marcado (o padrão), com o Adm que não marcou o horário:** no "Escolher militar", ele aparece só com a chave desmarcada, e "Escalar mesmo assim" grava. A API não recusa. Teste na Tarefa 2.
2. **A faixa mista (Pronto sem a marca e Saldo com ela):** o militar do Pronto que não marcou o horário aparece com a chave MARCADA. Ele é apto no Pronto, que não pede voluntariado. Teste na Tarefa 2.
3. **O externo numa vaga de PJES:** sem marcar o horário, aparece em Externos com a chave desmarcada; marcando, aparece com ela marcada. Numa vaga do ordinário, não aparece em grupo nenhum. Teste na Tarefa 2.
4. **O serviço que desce de cima:** a seção vê a marca e não muda (a caixa fica desligada). A rota chamada por quem só tem gestão na seção responde 403. Testes nas Tarefas 1 e 5.
5. **Desmarcar um serviço vale na hora:**
   - os horários dele saem dos blocos do dia;
   - a vaga dele deixa de mostrar a chave;
   - ninguém fica "sem voluntariado" nele.
   Teste na Tarefa 2.

---

### Tarefa 1: a marca no serviço (banco, contrato, rota e blocos)

**Arquivos:**
- Criar: `apps/api/banco/migracoes/0093_voluntariado_por_servico.sql`, `apps/api/test/migracao-0093.test.ts`
- Modificar:
  - contratos: `pacotes/contratos/src/servicos.ts` e `pacotes/contratos/src/escalas.ts`;
  - API: `apps/api/src/cadastros/servicos.ts`, `apps/api/src/cadastros/escalas.ts` (sai a rota `/escalas/:id/blocos-do-voluntariado` e a coluna nos `select`), `apps/api/src/cadastros/adaptacao.ts:35-36` e `apps/api/src/voluntariado/leitura.ts:25-37`;
  - testes: `apps/api/test/migracao-0019.test.ts` (migrar até `0093`, e não até `9999`), `apps/api/test/escalas.test.ts` (sai o teste da marca da escala), os testes de serviços e de voluntariado;
  - regras: `docs/negocio/regras/cotas-voluntariado-permutas.md` (RN-107 e a RN-141 nova).

**Interfaces:**
- Produz:
  - no banco, a coluna `servico.pede_voluntariado boolean not null`;
  - nos contratos: `Servico.pedeVoluntariado: boolean`; `MarcaDeVoluntariado = z.object({ pedeVoluntariado: z.boolean() })`; `LinhaEscala` e `Escala` sem `montaBlocosVoluntariado`; sai `MarcaDeBlocos`;
  - na API, a rota `PATCH /api/servicos/:id/voluntariado`, que recebe `MarcaDeVoluntariado` e devolve o `Servico`.

- [ ] **Passo 1: escrever os testes que falham.**
  - `migracao-0093.test.ts`, no padrão de `migracao-0019.test.ts` (`migrarAte('0093')`, os dados, depois `migrarAte('9999')`):
    - JES, uma diária e o Saldo, numa escala marcada: `pede_voluntariado = true`;
    - Pronto e Expediente: `false`;
    - um JES só numa escala desmarcada: `false`;
    - um JES numa escala marcada e noutra desmarcada: `true`;
    - uma diária em escala nenhuma: `true`;
    - a coluna `escala.monta_blocos_voluntariado` não existe mais;
    - um `insert into servico` sem a coluna: `tipo 'diaria'` dá `true`, `nome 'Saldo'` dá `true` e outro ordinário dá `false`;
    - com `pede_voluntariado: false` no `insert`, a diária fica `false`;
    - `update servico set pede_voluntariado = null` é recusado (código `23502`).
  - Na API:
    - `PATCH /api/servicos/:id/voluntariado` `{ pedeVoluntariado: false }` pelo gestor responde 200, `pedeVoluntariado: false`, e o `GET /api/unidades/:u/servicos` passa a dizer o mesmo;
    - o escalante sem gestão leva 403;
    - com a trava do voluntariado, a resposta é a de trava de hoje;
    - num serviço da unidade de cima, quem só tem gestão na seção leva 403 (Review Focus 4);
    - a rota antiga `PATCH /api/escalas/:id/blocos-do-voluntariado` responde 404.
  - Nos blocos (`blocosDaSecao`):
    - um serviço do tipo ordinário com a marca, numa escala ativa, corta o dia nos horários dele;
    - uma diária com a marca tirada não corta;
    - um serviço marcado que só está numa escala inativa não corta (decisão C).
  - Na adaptação, o serviço copiado traz a marca do original, inclusive `false`.

- [ ] **Passo 2: rodar e ver falhar.**
  Comando: `pnpm --filter api exec vitest run test/migracao-0093.test.ts` e os arquivos tocados. Esperado: FAIL, porque a coluna e a rota não existem.

- [ ] **Passo 3: a migração 0093.**
  Na ordem:
  1. `alter table servico add column pede_voluntariado boolean`.
  2. O ponto de partida (decisão A): `tipo in ('pjes','diaria') or lower(btrim(nome)) = 'saldo'`.
  3. A decisão B: passa a `false` o serviço que começou com `true`, está em alguma linha de `escala_servico` e não está em nenhuma escala com `monta_blocos_voluntariado`.
  4. `set not null`.
  5. A função e o gatilho `before insert` que preenchem a marca quando ela vem nula, pela mesma regra do passo 2. A constraint `not null` é conferida depois do gatilho.
  6. `alter table escala drop column monta_blocos_voluntariado`.

  A migração precisa rodar duas vezes sem erro: `if not exists`, `create or replace` e `drop trigger if exists`, como nas outras.

- [ ] **Passo 4: o contrato, a rota e os blocos.**
  - O contrato e a rota estão nas Interfaces.
  - A rota segue o padrão de `/escalas/:id/blocos-do-voluntariado`: `unidadeDoRegistro(dep.banco, 'servico', id)`, `GESTAO` e a trava `'voluntariado'`. Depois ela some.
  - `carregarServicos` lê a coluna.
  - `adaptacao.ts` copia `pede_voluntariado`.
  - Em `blocosDaSecao`, `s.tipo in ('pjes','diaria')` vira `s.pede_voluntariado`, e `and e.monta_blocos_voluntariado` sai. O resto da consulta fica.
  - Tirar `montaBlocosVoluntariado` dos tipos quebra as fixtures dos testes do site (cerca de 25 arquivos). É mecânico: tire o par `montaBlocosVoluntariado: true|false` das fixtures. Nas fixtures de `Servico`, ponha `pedeVoluntariado` pela regra do passo 2.

- [ ] **Passo 5: as regras.**
  - **RN-107:** "Os blocos do dia, na tela do voluntariado, vêm dos horários dos turnos dos serviços ativos marcados com 'Pede voluntariado' (RN-141) que estão em alguma escala ativa." O resto do texto (o "Outro horário") fica.
  - **RN-141, nova:** "Cada serviço diz se pede voluntariado (sim/não), em Configurações da escala › Voluntariado; só o gestor muda. A marca decide os horários que cortam os blocos do dia (RN-107) e se a escolha do militar confere o voluntariado (RN-48). Ponto de partida: PJES, Diária e Saldo pedem; Pronto e Expediente não. O serviço novo nasce pela mesma regra." Colunas: `Confirmada | Funciona (6.174) | Ambas`.

- [ ] **Passo 6: rodar e ver passar.**
  Comando: `pnpm --filter contratos test`, `pnpm --filter api test` e `pnpm --filter web test`, um de cada vez. Esperado: PASS.

- [ ] **Passo 7: commit.**
  `git commit -m "6.174: a marca de voluntariado passa ao serviço"`

### Tarefa 2: quem pode ocupar a vaga, com a marca do serviço e os grupos novos

**Arquivos:**
- Modificar:
  - API: `apps/api/src/escala/elegibilidade.ts` (`TurnoDaFaixa`, `avaliarFaixa`, `Avaliado` e `avaliarCandidatos`), `apps/api/src/escala/sem-escala.ts`, `apps/api/src/escala/trocar.ts:104-117`;
  - contrato: `pacotes/contratos/src/escala-do-mes.ts:166-229`;
  - testes: `apps/api/test/escala-candidatos.test.ts`, mais os testes que montam `Candidatos` (`semVoluntariado` sai);
  - regras: RN-48, RN-106 e RN-124.

**Interfaces:**
- Usa: `servico.pede_voluntariado` (Tarefa 1).
- Produz:
  - `TurnoDaFaixa.pedeVoluntariado: boolean`;
  - `Avaliado.voluntario: boolean`: verdadeiro quando nenhum turno da faixa pede voluntariado ou quando o militar cobre a faixa (`turnoCoberto`, com a flexibilidade);
  - `Candidato.externo?: true`, só em quem vem pelo vínculo externo;
  - `Candidato.voluntario?: false`, só em quem não marcou o horário;
  - os itens de `Candidatos.acumular` ganham `voluntario?: false`;
  - `Candidatos.pedeVoluntariado?: true`: algum serviço da faixa pede voluntariado;
  - sai `Candidatos.semVoluntariado`.

- [ ] **Passo 1: escrever os testes que falham** (em `escala-candidatos.test.ts`, com militares fictícios e a disponibilidade lançada à mão).
  - Review Focus 1: vaga do Saldo (marcado), com um militar do Adm sem disponibilidade no horário:
    - a resposta tem `pedeVoluntariado: true`;
    - ele está em `aptos` com `voluntario: false`;
    - `POST` de escalar com ele responde 201.
  - Review Focus 2: faixa com Pronto (sem a marca) e Saldo (com a marca), com um militar do Pronto sem disponibilidade: está em `aptos` SEM o campo `voluntario`, com `servicos` só do Pronto.
  - Review Focus 3, numa vaga de JES:
    - o externo sem disponibilidade está em `aptos` com `externo: true` e `voluntario: false`;
    - com a disponibilidade, sem `voluntario`;
    - numa vaga do Pronto, ele fica fora com `MSG_EXTERNO_SO_EM_OPERACOES`.
  - Review Focus 5: o mesmo JES com a marca tirada pela rota da Tarefa 1 faz a resposta vir sem `pedeVoluntariado`, e ninguém traz `voluntario: false`.
  - Em choque: quem choca numa vaga de JES e não marcou o horário vem em `emChoque` com `voluntario: false`.
  - Acumulando: quem já está noutra vaga do turno e não marcou o horário vem em `acumular` com `voluntario: false`.
  - `fora` não conta mais "Não marcou voluntariado neste horário": quem não marcou está em `aptos`.

- [ ] **Passo 2: rodar e ver falhar.**
  Comando: `pnpm --filter api exec vitest run test/escala-candidatos.test.ts`. Esperado: FAIL.

- [ ] **Passo 3: implementar.**
  - **Os turnos:** os dois construtores de `TurnoDaFaixa` (a consulta de `avaliarFaixa` e `turnosSemEscala`) leem `pede_voluntariado`.
  - **O voluntariado do militar:** em `avaliarFaixa`, ele é calculado uma vez por militar, antes dos retornos antecipados. Assim o "já escalado" também o tem, para o Acumulando.
  - **A regra por turno:** `turno.tipo !== 'ordinario' && !externo && …` vira `turno.pedeVoluntariado && !voluntario`. Sai o comentário "o externo não marca voluntariado".
  - **Os grupos, em `avaliarCandidatos`:**
    - `aptos` junta, numa ordem só (a de hoje), quem tem turno livre (`servicos` dos turnos livres) e quem só tem turno "sem voluntariado" (`servicos` desses turnos, `voluntario: false`);
    - `externo: true` vai em quem tem `origem === 'externo'`;
    - em `emChoque`, `voluntario: false` vai quando todos os turnos em choque são de serviço que pede voluntariado e o militar não cobre a faixa;
    - em `acumular`, `voluntario: false` vai quando a faixa pede e o militar não cobre;
    - `fora` não conta quem está em `aptos`.
  - **O "Trocar":** `opcoesDeTroca` passa `pedeVoluntariado` adiante e perde `semVoluntariado`.

- [ ] **Passo 4: as regras.**
  - **RN-48:** "…a lista mostra esses militares com a chave de voluntariado desmarcada (RN-141)…" no lugar de "num grupo à parte ('Mostrar')".
  - **RN-106:** "a única pré-escala é a do Pronto, que parte sem a marca de voluntariado (RN-141)".
  - **RN-124:** acrescentar "o externo também é conferido na escolha (6.174)".

- [ ] **Passo 5: rodar e ver passar.**
  Comando: `pnpm --filter contratos test`, depois `pnpm --filter api test`. Esperado: PASS, inclusive grade-dia, permutas e lote, que seguem o motivo e não mudam.

- [ ] **Passo 6: commit.**
  `git commit -m "6.174: o voluntariado pela marca do serviço, o externo conferido, os grupos novos"`

### Tarefa 3: o "Escolher militar" com os quatro grupos e a chave

**Arquivos:**
- Modificar: `apps/web/src/componentes/escala-do-mes/EscolherMilitar.tsx`.
- Testes: `apps/web/src/__testes__/escolher-militar-alcance.test.tsx` e um arquivo novo, `apps/web/src/__testes__/escolher-militar-grupos.test.tsx`.

**Interfaces:**
- Usa: `Candidatos.pedeVoluntariado`, `Candidato.externo`, `Candidato.voluntario` e `acumular[].voluntario` (Tarefa 2).

- [ ] **Passo 1: escrever os testes que falham.**
  - As abas são `Da unidade`, `Externos`, `Acumulando` e `Em choque`, cada uma com a contagem, e abre em `Da unidade`. Não existe aba `Sem voluntariado`.
  - Com `pedeVoluntariado`, a chave `Marcaram o voluntariado neste horário` aparece marcada, e só os candidatos sem `voluntario: false` aparecem.
  - Desmarcada:
    - aparece a linha da Global Constraints;
    - só os `voluntario: false` aparecem, nos quatro grupos;
    - os botões dizem `Escalar mesmo assim` e `Acumular mesmo assim`.
  - Sem `pedeVoluntariado`, a chave não aparece e todos aparecem.
  - O externo vai para `Externos`, e não para `Da unidade`.
  - A busca vale para todos os grupos e respeita a chave.

- [ ] **Passo 2: rodar e ver falhar.**
  Comando: `pnpm --filter web exec vitest run src/__testes__/escolher-militar-grupos.test.tsx`. Esperado: FAIL.

- [ ] **Passo 3: implementar.**
  - O estado `soVoluntarios`, que abre `true`.
  - A chave é a `Checkbox` com o rótulo, acima das abas, e só aparece com `pedeVoluntariado`.
  - A ordem e a placa de cada linha ficam como hoje.
  - A aba sem ninguém diz o que diz hoje.

- [ ] **Passo 4: rodar e ver passar.**
  Comando: `pnpm --filter web test`. Esperado: PASS.

- [ ] **Passo 5: commit.**
  `git commit -m "6.174: o Escolher militar com Da unidade, Externos, Acumulando, Em choque e a chave"`

### Tarefa 4: o "Trocar" da Grade com a chave e os grupos Da unidade e Externos

**Arquivos:**
- Modificar: `apps/web/src/componentes/grade/TrocarServico.tsx`.
- Testes: os do "Trocar" (`grade-painel.test.tsx` e os que montam `OpcoesDeTroca`).

- [ ] **Passo 1: escrever os testes que falham.**
  - Na aba "Por outro militar", a seção "Sem voluntariado neste horário" não existe mais.
  - Com `pedeVoluntariado`, a chave aparece marcada, e a lista `Da unidade` mostra os voluntários.
  - Desmarcada:
    - a lista mostra só os `voluntario: false`;
    - escolher um deles leva à confirmação com "Não marcou voluntariado neste horário.", como hoje.
  - O externo aparece na seção `Externos`, que só aparece quando tem alguém.
  - "Já escalados neste dia" e "Por outra função" não mudam.

- [ ] **Passo 2: rodar e ver falhar.**
  Comando: os arquivos acima. Esperado: FAIL.

- [ ] **Passo 3: implementar.**
  - A seção "Da unidade" sempre aparece, com o texto de hoje quando está vazia. A seção "Externos" só aparece quando tem alguém.
  - `escolha.semVoluntariado` passa a ser `c.voluntario === false`.
  - Sai o filtro de `fora` pelo motivo do voluntariado: a API não o conta mais.

- [ ] **Passo 4: rodar e ver passar.**
  Comando: `pnpm --filter web test`. Esperado: PASS.

- [ ] **Passo 5: commit.**
  `git commit -m "6.174: o Trocar da Grade com a chave de voluntariado e os externos à parte"`

### Tarefa 5: Configurações da escala › Voluntariado marca serviços

**Arquivos:**
- Modificar: `apps/web/src/routes/_app/configuracoes-da-escala.tsx:111-163`, `apps/web/src/api/servicos.ts` (o `marcarVoluntariadoDoServico` novo) e `apps/web/src/api/escalas.ts` (sai `marcarBlocosDoVoluntariado`).
- Testes: `apps/web/src/__testes__/configuracoes.test.tsx` (o teste da marca da escala, por volta da linha 447, vira o do serviço).

**Interfaces:**
- Usa: `consultaServicos(unidadeId)`, `Servico.pedeVoluntariado` e a rota `PATCH /api/servicos/:id/voluntariado` (Tarefa 1).
- Produz: `marcarVoluntariadoDoServico(id: string, pedeVoluntariado: boolean): Promise<Servico>`.

- [ ] **Passo 1: escrever os testes que falham.**
  - A aba lista os serviços ativos que a unidade vê, em ordem de nome, cada um com a caixa `Pede voluntariado` (`aria-label`: `"<nome>: pede voluntariado"`).
  - Mudar a caixa chama a rota e a lista se atualiza.
  - Serviço com `herdadoDe` tem a caixa desligada (Review Focus 4).
  - Sem gestão, todas as caixas ficam desligadas, com "Só o gestor ou o administrador muda.".
  - Sem serviço ativo, aparece "Nenhum serviço ativo nesta seção.".

- [ ] **Passo 2: rodar e ver falhar.** Esperado: FAIL.

- [ ] **Passo 3: implementar.**
  - `ServicosDoVoluntariado` entra no lugar de `BlocosDoVoluntariado`, no mesmo molde: `useTrava`, o erro embaixo e `MarcasDoCadastro`.
  - O texto do alto: `Os serviços marcados pedem voluntariado: os horários deles cortam os blocos do dia na ficha do voluntariado, e o “Escolher militar” confere quem marcou o horário. A flexibilidade do voluntariado fica em “Regras do processo”.`. Sem gestão, acrescenta ` Só o gestor ou o administrador muda.`.
  - Ao mudar, invalida as consultas `['servicos']`, `['voluntariado']` e `['voluntariado-militar']`, e as dos candidatos.

- [ ] **Passo 4: rodar e ver passar.**
  Comando: `pnpm --filter web test`. Depois, `pnpm typecheck` e `pnpm build:vercel`. Esperado: PASS e exit 0.

- [ ] **Passo 5: commit.**
  `git commit -m "6.174: a tela do voluntariado marca os serviços"`

## Para a VALIDAÇÃO (o roteiro sai com a entrega)

- **Configurações da escala › Voluntariado:** os serviços com a caixa. O ponto de partida é JES, as diárias e o Saldo marcados, e Pronto e Expediente não.
- **"Escolher militar" numa vaga de JES:** os quatro grupos e a chave. Com a chave desmarcada, "Escalar mesmo assim".
- **O Saldo:** o Adm que não marcou o horário aparece só com a chave desmarcada.
- **O externo numa vaga de JES:** aparece em Externos, com ou sem a chave conforme marcou o voluntariado.
- **Desmarcar o JES:** a ficha do voluntariado perde os cortes dele, e a vaga dele perde a chave.
- **O lote do Saldo na Grade:** a célula de quem não marcou o horário fica travada (decisão F).
