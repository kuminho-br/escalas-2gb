# 6.174: o serviço diz se considera o voluntariado, e os grupos novos do "Escolher militar"

> **Para quem executa:** use superpowers:executing-plans. Cada tarefa tem o seu ciclo de teste. Rode os testes por pacote, um de cada vez. Antes de enviar a branch: `pnpm test && pnpm typecheck && pnpm build:vercel`. **Tela (Tarefas 3 a 5):** ative também a skill `frontend-design:frontend-design`. Não há mockup: siga o padrão das telas de hoje.

**Objetivo:**
- **No cadastro e na edição do serviço**, uma opção nova: **"Considera o voluntariado"** (sim/não). Ela decide se a escolha do militar confere o voluntariado. Hoje isso é fixo no código pelo tipo (PJES e diária, sim; ordinário, não). Daqui em diante, quem cadastra decide, e o código não fixa nada por tipo nem por nome.
- **O "Escolher militar"** (Escala do mês) passa a ter os grupos **Da unidade**, **Externos**, **Acumulando** e **Em choque**. A aba "Sem voluntariado" vira uma **chave de voluntariado**, que vale para os quatro grupos.
- **O "Trocar" da Grade** ganha a mesma chave e os grupos **Da unidade** e **Externos**. O Acumulando e o Em choque dele ficam para a 6.174.1.
- **Configurações da escala › Voluntariado** continua decidindo como a grade do voluntariado aparece para o militar: as escalas marcadas montam os blocos do dia. Os blocos passam a vir dos serviços que consideram o voluntariado, e não mais de "PJES e diária".

**Origem:** item 174 do pool da VALIDAÇÃO. O modelo foi corrigido pelo usuário com a PLANEJAMENTO em 11/12/2026.

**Spec:** o modelo do usuário em 11/12. Este plano é a referência.
1. **As duas janelas.**
   - **Da unidade:** os lotados e os do alcance da competência Escalas (6.95). Só muda o nome; a ordem continua a de hoje.
   - **Externos:** os trazidos pelo vínculo externo, só para tirar serviço. Na vaga do ordinário o grupo fica vazio (RN-32 não muda).
   - **Acumulando:** quem já está em outra vaga do mesmo turno nesta escala. É o "Acumular" de hoje com outro nome.
   - **Em choque:** como hoje.
2. **A chave de voluntariado.**
   - Marcada (é o padrão), mostra SÓ os voluntários do horário. Desmarcada, mostra SÓ os não voluntários, com o "Escalar mesmo assim" de hoje (RN-48). As duas turmas nunca aparecem juntas.
   - Vale para os quatro grupos, inclusive para os externos: o voluntariado é do militar (RN-124). Hoje o código pula o externo; isso é corrigido.
   - Só aparece na vaga de serviço que considera o voluntariado.
3. **A opção do serviço.**
   - "Considera o voluntariado: sim/não", no cadastro e na edição do serviço. Quem decide é o usuário: o Saldo, por exemplo, fica com a marca que o usuário escolher.
   - O painel de Configurações da escala › Voluntariado continua sendo o da apresentação da grade (os blocos do dia).

**Branch:** `fase6-174-voluntariado-por-servico`. **Migração:** `0094_servico_considera_voluntariado.sql` (a próxima livre, depois da 0093 da 6.173; a PLANEJAMENTO aplica depois do deploy).

## Decisões da PLANEJAMENTO (leves, listadas para o usuário)

- **A. O serviço novo** nasce com a opção desligada: quem cadastra escolhe.
  - A planilha de importação não muda (ela é o contrato, e o serviço importado nasce desligado).
  - A carga de exemplo, que é só de desenvolvimento, liga a opção no JES e nas diárias dela.
- **B. A migração** mantém o que acontece hoje: os serviços do tipo PJES e diária começam ligados, e os ordinários (Pronto, Saldo, Expediente e os outros) começam desligados. É uma conversão dos dados, feita uma vez. Depois, o usuário muda serviço por serviço. A escolha do militar não muda no dia em que a entrega entra.
- **C. Os blocos do dia** vêm dos serviços ativos com a opção ligada, nas escalas ativas marcadas no painel. Antes vinham dos serviços de PJES e diária dessas escalas. Com a migração B, os blocos ficam iguais no dia em que a entrega entra.
- **D. O "Trocar" da Grade nesta entrega:** a chave e os grupos Da unidade e Externos. O Acumulando e o Em choque pedem ações novas no "Trocar" e são a **6.174.1**. Até lá, o "Trocar" continua com a seção "Já escalados neste dia".
- **E. A pré-escala:** nenhuma mudança. O Pronto começa desligado. Se o usuário ligar a opção no Pronto, a pré-escala põe só quem marcou o voluntariado, como a RN-48 já diz.
- **F. O lote da Grade:** nenhuma mudança. Todo motivo trava a célula do lote, e o voluntariado também. Num serviço com a opção ligada, a célula de quem não marcou o horário fica travada no lote, e ele é lançado pelo painel do dia, com "Escalar mesmo assim".

## Global Constraints

- **Nenhum dado real:** testes e fotos só com nomes e matrículas fictícios. A foto do item 174 no pool tem dados de produção e não vai a lugar nenhum.
- **Quem muda a opção:** é a mesma regra de editar o serviço (o nível de acesso `CADASTRO` e a trava `'servicos'`). O serviço que desce de cima (`herdadoDe`) é só leitura, como a ficha dele hoje.
- **O escalante nunca é bloqueado pelo voluntariado:** `SEM_VOLUNTARIADO` continua sendo o único motivo que a API deixa passar (`alocacoes.ts:120` e `:159`, e as permutas).
- **Nenhuma regra de "voluntariado" pelo tipo ou pelo nome do serviço no código.** Fica a do atributo "voluntário PJES" (RN-46), que é outra regra.
- **Os textos da tela, exatos:**
  - a opção do serviço: `Considera o voluntariado`;
  - a ajuda da opção: `Ligada: na escolha do militar, quem não marcou o horário no voluntariado fica à parte, e os horários deste serviço cortam os blocos do dia nas escalas marcadas. Desligada: o voluntariado não conta.`;
  - a chave: `Marcaram o voluntariado neste horário`;
  - com a chave desmarcada, a linha embaixo dela: `Quem não marcou o voluntariado neste horário. Dá para escalar mesmo assim, combinando com o militar.`;
  - as abas do "Escolher militar": `Da unidade`, `Externos`, `Acumulando`, `Em choque`;
  - os botões com a chave desmarcada: `Escalar mesmo assim` e `Acumular mesmo assim`.

## Review Focus

1. **Um ordinário com a opção ligada pelo usuário** (o Saldo, por exemplo), com o Adm que não marcou o horário: no "Escolher militar", ele aparece só com a chave desmarcada, e "Escalar mesmo assim" grava. A API não recusa. Teste na Tarefa 2.
2. **A faixa mista** (o Pronto desligado e o Saldo ligado): o militar do Pronto que não marcou o horário aparece com a chave MARCADA. Ele é apto no Pronto, que não considera o voluntariado. Teste na Tarefa 2.
3. **O externo numa vaga de PJES:**
   - sem marcar o horário, aparece em Externos com a chave desmarcada;
   - marcando, aparece com ela marcada;
   - numa vaga do ordinário, não aparece em grupo nenhum.
   Teste na Tarefa 2.
4. **Editar o serviço sem mandar o campo** (tela antiga, planilha de importação): a opção não muda. Teste na Tarefa 1.
5. **Desligar a opção vale na hora:**
   - os horários do serviço saem dos blocos do dia;
   - a vaga dele deixa de mostrar a chave;
   - ninguém fica "sem voluntariado" nele.
   Teste na Tarefa 2.

---

### Tarefa 1: a opção no serviço (banco, contrato, API e blocos)

**Arquivos:**
- Criar: `apps/api/banco/migracoes/0094_servico_considera_voluntariado.sql`, `apps/api/test/migracao-0094.test.ts`
- Modificar:
  - contrato: `pacotes/contratos/src/servicos.ts`;
  - API: `apps/api/src/cadastros/servicos.ts` (o `insert` do `POST`, o `update` do `PATCH` e `carregarServicos`), `apps/api/src/cadastros/adaptacao.ts:35-36`, `apps/api/src/voluntariado/leitura.ts:21-37` e `apps/api/src/carga/exemplo.ts`;
  - testes: os de serviços, de voluntariado e de adaptação;
  - regras: `docs/negocio/regras/cotas-voluntariado-permutas.md` (RN-107 e a RN-141 nova).

**Interfaces:**
- Produz:
  - no banco, `servico.considera_voluntariado boolean not null default false`;
  - `DadosServico.consideraVoluntariado: z.boolean().optional()`: sem o campo, no cadastro novo é desligada e na edição não muda, como `tiraDoExpediente`;
  - `Servico.consideraVoluntariado: boolean`.

- [ ] **Passo 1: escrever os testes que falham.**
  - **`migracao-0094.test.ts`**, no padrão de `migracao-0019.test.ts` (`migrarAte('0094')`, os dados, depois `migrarAte('9999')`):
    - o JES e uma diária que já existiam ficam com `considera_voluntariado = true`;
    - o Pronto, o Saldo e o Expediente ficam com `false`;
    - um serviço inserido depois, sem a coluna, nasce `false`, mesmo sendo diária.
  - **Na API:**
    - `POST /api/unidades/:u/servicos` com `consideraVoluntariado: true` responde 201 com a opção ligada; sem o campo, desligada;
    - Review Focus 4: o `PATCH /api/servicos/:id` com `consideraVoluntariado: false` desliga; sem o campo, não muda;
    - o serviço que desce de cima continua só leitura para a seção (a recusa de hoje).
  - **Nos blocos (`blocosDaSecao`):**
    - um ordinário com a opção ligada, numa escala ativa marcada no painel, corta o dia nos horários dele;
    - uma diária com a opção desligada não corta;
    - um serviço ligado numa escala desmarcada no painel não corta (decisão C).
  - **Na adaptação:** o serviço copiado traz a opção do original.

- [ ] **Passo 2: rodar e ver falhar.**
  Comando: `pnpm --filter api exec vitest run test/migracao-0094.test.ts` e os arquivos tocados. Esperado: FAIL.

- [ ] **Passo 3: a migração 0094.**
  - Um bloco `do $$` que só age se a coluna ainda não existe:
    - `alter table servico add column considera_voluntariado boolean not null default false`;
    - `update servico set considera_voluntariado = true where tipo in ('pjes','diaria')` (decisão B).
  - Rodar de novo não mexe em nada. Assim, uma segunda execução não religa o que o usuário desligou.
  - O comentário no alto diz que a conversão pelo tipo é só desta vez.

- [ ] **Passo 4: a API e os blocos.**
  - O `POST` e o `PATCH` gravam a opção com `coalesce`, como `tira_do_expediente`.
  - `carregarServicos` lê a coluna, e `adaptacao.ts` a copia.
  - Em `blocosDaSecao`, `s.tipo in ('pjes','diaria')` vira `s.considera_voluntariado`. A marca da escala (`e.monta_blocos_voluntariado`) fica.
  - Na carga de exemplo, o JES e as diárias ficam com a opção ligada.
  - As fixtures de `Servico` nos testes do site ganham `consideraVoluntariado`, com `true` no JES e nas diárias e `false` nos outros.

- [ ] **Passo 5: as regras.**
  - **RN-107:** "Os blocos do dia, na tela do voluntariado, vêm dos horários dos turnos dos serviços ativos que consideram o voluntariado (RN-141), nas escalas marcadas para montar os blocos." O resto do texto fica.
  - **RN-141, nova:** "Cada serviço diz, no cadastro, se considera o voluntariado (sim/não). A opção decide se a escolha do militar confere o voluntariado (RN-48) e se os horários do serviço entram nos blocos do dia das escalas marcadas (RN-107). Quem cadastra decide; o serviço novo nasce sem a opção. Na mudança (6.174), os serviços de PJES e de diária começaram com a opção, que era a regra fixa de antes." Colunas: `Confirmada | Funciona (6.174) | Ambas`.

- [ ] **Passo 6: rodar e ver passar.**
  Comando: `pnpm --filter contratos test`, `pnpm --filter api test` e `pnpm --filter web test`, um de cada vez. Esperado: PASS.

- [ ] **Passo 7: commit.**
  `git commit -m "6.174: o serviço diz se considera o voluntariado"`

### Tarefa 2: quem pode ocupar a vaga, pela opção do serviço, com os grupos novos

**Arquivos:**
- Modificar:
  - API: `apps/api/src/escala/elegibilidade.ts` (`TurnoDaFaixa`, `avaliarFaixa`, `Avaliado` e `avaliarCandidatos`), `apps/api/src/escala/sem-escala.ts` e `apps/api/src/escala/trocar.ts:104-117`;
  - contrato: `pacotes/contratos/src/escala-do-mes.ts:166-229`;
  - testes: `apps/api/test/escala-candidatos.test.ts`, mais os testes que montam `Candidatos` (`semVoluntariado` sai);
  - regras: RN-48, RN-106 e RN-124.

**Interfaces:**
- Usa: `servico.considera_voluntariado` (Tarefa 1).
- Produz:
  - `TurnoDaFaixa.consideraVoluntariado: boolean`;
  - `Avaliado.voluntario: boolean`: verdadeiro quando nenhum turno da faixa considera o voluntariado ou quando o militar cobre a faixa (`turnoCoberto`, com a flexibilidade);
  - `Candidato.externo?: true`, só em quem vem pelo vínculo externo;
  - `Candidato.voluntario?: false`, só em quem não marcou o horário;
  - os itens de `Candidatos.acumular` ganham `voluntario?: false`;
  - `Candidatos.consideraVoluntariado?: true`: algum serviço da faixa considera o voluntariado;
  - sai `Candidatos.semVoluntariado`.

- [ ] **Passo 1: escrever os testes que falham** (em `escala-candidatos.test.ts`, com militares fictícios e a disponibilidade lançada à mão).
  - **Review Focus 1:** o Saldo com a opção ligada (pela rota da Tarefa 1), e um militar do Adm sem disponibilidade no horário:
    - a resposta tem `consideraVoluntariado: true`;
    - ele está em `aptos` com `voluntario: false`;
    - o `POST` de escalar com ele responde 201.
  - **Review Focus 2:** uma faixa com o Pronto (desligado) e o Saldo (ligado), e um militar do Pronto sem disponibilidade. Ele está em `aptos` SEM o campo `voluntario`, com `servicos` só do Pronto.
  - **Review Focus 3**, numa vaga de JES (ligado):
    - o externo sem disponibilidade está em `aptos` com `externo: true` e `voluntario: false`;
    - com a disponibilidade, ele vem sem `voluntario`;
    - numa vaga do Pronto, ele fica fora com `MSG_EXTERNO_SO_EM_OPERACOES`.
  - **Review Focus 5:** o mesmo JES, desligado pelo `PATCH` do serviço: a resposta vem sem `consideraVoluntariado`, e ninguém traz `voluntario: false`.
  - **Em choque:** quem choca numa vaga de JES e não marcou o horário vem em `emChoque` com `voluntario: false`.
  - **Acumulando:** quem já está noutra vaga do turno e não marcou o horário vem em `acumular` com `voluntario: false`.
  - **O `fora`:** não conta mais "Não marcou voluntariado neste horário", porque quem não marcou está em `aptos`.

- [ ] **Passo 2: rodar e ver falhar.**
  Comando: `pnpm --filter api exec vitest run test/escala-candidatos.test.ts`. Esperado: FAIL.

- [ ] **Passo 3: implementar.**
  - **Os turnos:** os dois construtores de `TurnoDaFaixa` (a consulta de `avaliarFaixa` e `turnosSemEscala`) leem `considera_voluntariado`.
  - **O voluntariado do militar:** em `avaliarFaixa`, ele é calculado uma vez por militar, antes dos retornos antecipados. Assim o "já escalado" também o tem, para o Acumulando.
  - **A regra por turno:** `turno.tipo !== 'ordinario' && !externo && …` vira `turno.consideraVoluntariado && !voluntario`. Sai o comentário "o externo não marca voluntariado".
  - **Os grupos, em `avaliarCandidatos`:**
    - `aptos` junta, numa ordem só (a de hoje), quem tem turno livre (`servicos` dos turnos livres) e quem só tem turno "sem voluntariado" (`servicos` desses turnos, `voluntario: false`);
    - `externo: true` vai em quem tem `origem === 'externo'`;
    - em `emChoque`, `voluntario: false` vai quando todos os turnos em choque são de serviço que considera o voluntariado e o militar não cobre a faixa;
    - em `acumular`, `voluntario: false` vai quando a faixa considera o voluntariado e o militar não cobre;
    - `fora` não conta quem está em `aptos`.
  - **O "Trocar":** `opcoesDeTroca` passa `consideraVoluntariado` adiante e perde `semVoluntariado`.

- [ ] **Passo 4: as regras.**
  - **RN-48:** "…a lista mostra esses militares com a chave de voluntariado desmarcada, nos serviços que consideram o voluntariado (RN-141)…", no lugar de "num grupo à parte ('Mostrar')".
  - **RN-106:** "a única pré-escala é a do Pronto, que começa sem a opção de voluntariado (RN-141)".
  - **RN-124:** acrescentar "o externo também é conferido na escolha (6.174)".

- [ ] **Passo 5: rodar e ver passar.**
  Comando: `pnpm --filter contratos test`, depois `pnpm --filter api test`. Esperado: PASS, inclusive grade-dia, permutas e lote, que seguem o motivo e não mudam.

- [ ] **Passo 6: commit.**
  `git commit -m "6.174: o voluntariado pela opção do serviço, o externo conferido, os grupos novos"`

### Tarefa 3: o "Escolher militar" com os quatro grupos e a chave

**Arquivos:**
- Modificar: `apps/web/src/componentes/escala-do-mes/EscolherMilitar.tsx`.
- Testes: `apps/web/src/__testes__/escolher-militar-alcance.test.tsx` e um arquivo novo, `apps/web/src/__testes__/escolher-militar-grupos.test.tsx`.

**Interfaces:**
- Usa: `Candidatos.consideraVoluntariado`, `Candidato.externo`, `Candidato.voluntario` e `acumular[].voluntario` (Tarefa 2).

- [ ] **Passo 1: escrever os testes que falham.**
  - As abas são `Da unidade`, `Externos`, `Acumulando` e `Em choque`, cada uma com a contagem, e abre em `Da unidade`. Não existe aba `Sem voluntariado`.
  - Com `consideraVoluntariado`, a chave `Marcaram o voluntariado neste horário` aparece marcada, e só os candidatos sem `voluntario: false` aparecem.
  - Desmarcada:
    - aparece a linha da Global Constraints;
    - só os `voluntario: false` aparecem, nos quatro grupos;
    - os botões dizem `Escalar mesmo assim` e `Acumular mesmo assim`.
  - Sem `consideraVoluntariado`, a chave não aparece e todos aparecem.
  - O externo vai para `Externos`, e não para `Da unidade`.
  - A busca vale para todos os grupos e respeita a chave.

- [ ] **Passo 2: rodar e ver falhar.**
  Comando: `pnpm --filter web exec vitest run src/__testes__/escolher-militar-grupos.test.tsx`. Esperado: FAIL.

- [ ] **Passo 3: implementar.**
  - O estado `soVoluntarios`, que abre `true`.
  - A chave é a `Checkbox` com o rótulo, acima das abas, e só aparece com `consideraVoluntariado`.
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
  - Com `consideraVoluntariado`, a chave aparece marcada, e a lista `Da unidade` mostra os voluntários.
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

### Tarefa 5: a opção no cadastro e na ficha do serviço, e o texto do painel

**Arquivos:**
- Modificar:
  - `apps/web/src/routes/_app/servicos.tsx` (a janela `NovoServicoDialogo`);
  - `apps/web/src/routes/_app/servicos/$id.tsx` (a ficha, junto de "Pode tirar o militar do ADM do expediente");
  - `apps/web/src/routes/_app/configuracoes-da-escala.tsx:131-134` (o texto do painel dos blocos).
- Testes: os de serviços no site e `apps/web/src/__testes__/configuracoes.test.tsx` (o texto).

**Interfaces:**
- Usa: `DadosServico.consideraVoluntariado` e `Servico.consideraVoluntariado` (Tarefa 1).

- [ ] **Passo 1: escrever os testes que falham.**
  - **Na janela "Novo serviço":**
    - a caixa `Considera o voluntariado` abre desmarcada, para qualquer tipo;
    - marcada, o pedido leva `consideraVoluntariado: true`.
  - **Na ficha:**
    - a caixa mostra a opção salva, com a ajuda exata da Global Constraints;
    - mudar a caixa e salvar manda o campo;
    - no serviço que desce de cima, a ficha continua só leitura.
  - **O painel de Configurações da escala › Voluntariado:** o texto diz `Os blocos do dia no voluntariado vêm dos horários dos serviços que consideram o voluntariado, nas escalas marcadas aqui. Tire a marca de uma escala para os horários dela deixarem de cortar o dia.`, e o resto do texto de hoje fica.

- [ ] **Passo 2: rodar e ver falhar.** Esperado: FAIL.

- [ ] **Passo 3: implementar.**
  - Na ficha, a caixa segue o molde de "Pode tirar o militar do ADM do expediente": `Checkbox`, o `label` e a ajuda com `aria-describedby`.
  - Na janela "Novo serviço", a caixa vai depois do tipo.

- [ ] **Passo 4: rodar e ver passar.**
  Comando: `pnpm --filter web test`. Depois, `pnpm typecheck` e `pnpm build:vercel`. Esperado: PASS e exit 0.

- [ ] **Passo 5: commit.**
  `git commit -m "6.174: a opção de voluntariado no cadastro e na ficha do serviço"`

## Para a VALIDAÇÃO (o roteiro sai com a entrega)

- **A ficha do serviço:** a opção "Considera o voluntariado". JES e diárias começam ligados; Pronto, Saldo e Expediente, desligados. A janela "Novo serviço" abre com ela desmarcada.
- **"Escolher militar" numa vaga de JES:** os quatro grupos e a chave. Com a chave desmarcada, "Escalar mesmo assim".
- **Ligar a opção no Saldo:** o Adm que não marcou o horário aparece só com a chave desmarcada. Desligar de novo faz a chave sumir.
- **O externo numa vaga de JES:** aparece em Externos, com ou sem a chave conforme marcou o voluntariado.
- **Configurações da escala › Voluntariado:** o painel das escalas continua, com o texto novo, e a ficha do voluntariado corta o dia pelos serviços ligados.
- **O lote da Grade, num serviço ligado:** a célula de quem não marcou o horário fica travada (decisão F).
