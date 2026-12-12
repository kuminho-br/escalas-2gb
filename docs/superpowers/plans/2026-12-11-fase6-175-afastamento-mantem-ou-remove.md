# 6.175: o afastamento mantém ou remove os serviços, à escolha de quem lança

> **Para quem executa:** use superpowers:executing-plans. Cada tarefa tem o seu ciclo de teste. Rode os testes por pacote, um de cada vez. Antes de enviar a branch: `pnpm test && pnpm typecheck && pnpm build:vercel`. **Tela (Tarefa 2):** ative também a skill `frontend-design:frontend-design`. Não há mockup: siga o padrão das telas de hoje.

**Objetivo:**
- Ao lançar ou estender um afastamento com serviços no período, quem lança escolhe:
  - **manter** os serviços, que é o novo;
  - **remover** os serviços, que é o que a 6.107 faz hoje;
  - ou **cancelar**.
- O serviço mantido continua na vaga e leva a marca do tipo do afastamento (por exemplo, "Curso").

**Origem:** item 175 do pool da VALIDAÇÃO, modelado com o usuário em 11/12/2026. Muda a decisão de 03/12/2026 ("lançar ou estender remove os serviços"). O exemplo do usuário: um curso que aparece no mês não deve remover o serviço em que o militar já estava, porque a falta ao serviço é justificada pelo curso.

**Spec:** a mensagem da VALIDAÇÃO de 11/12, resumida aqui. Este plano é a referência.
1. **A janela que lista os serviços do período** oferece três botões:
   - "Lançar e manter serviços";
   - "Lançar e remover serviços": o que a 6.107 faz hoje. Na prévia, a vaga abre e o escalante recebe a pendência; na publicada, a escala entra em retificação; o que já começou fica;
   - "Cancelar".
2. **O serviço mantido** continua na vaga, e a vaga conta como ocupada. Ele leva a marca do tipo do afastamento. A marca vem da sobreposição da alocação com o afastamento, sem tabela nova. O serviço lançado depois pela Grade, durante um afastamento, também ganha a marca.
3. **A importação** de afastamentos nunca remove: mantém os serviços e lista quem tem serviço no período, para o escalante decidir. **Hoje a importação do Pecúlio não traz afastamento nenhum** (só a ficha do militar grava afastamento). A regra fica escrita para quando houver importação de afastamentos, e esta entrega não tem código para ela.
4. **Escalar quem está afastado** continua só pelo painel do dia da Grade, com aviso (6.70). A Escala do mês, o Efetivo por dia e o lote da Grade continuam recusando, e o "Escolher militar" não ganha aba nova.
5. **A pré-escala** nunca escala quem está afastado.

Os pontos 4 e 5 já são assim hoje. Esta entrega não muda esse comportamento.

**Branch:** `fase6-175-afastamento-mantem-ou-remove`. Sem migração.

## Decisões da PLANEJAMENTO (leves, listadas para o usuário)

- **A. A API sem a escolha remove,** como hoje. O campo novo é opcional, e a tela sempre o manda.
- **B. Manter não avisa o escalante:** não cria pendência, não abre vaga e não põe a escala em retificação. O serviço continua como estava, e a falta é justificada pelo afastamento.
- **C. A marca na tela:**
  - **Escala do mês:** um selo com o nome do tipo na placa do ocupante, em toda tela que usa `PlacaDoOcupante`.
  - **Grade geral:** o traço do afastado, que já existe (6.70). O contorno de choque que a 6.107 punha no serviço do dia de afastamento sai, porque o serviço mantido não é um erro. O choque de horário de verdade continua com o contorno.
  - **PDF e Visualização:** não mudam.
- **D. A sobra da 6.174 vem junto (12/12):** o texto inicial da Ajuda de Turnos ainda diz que PJES e diária usam voluntariado. A Tarefa 3 troca a linha. É uma linha só e não justifica uma entrega à parte.

## Global Constraints

- Nenhum dado real: testes e fotos só com nomes e matrículas fictícios. A foto do item 175 no pool vem da produção e não vai a lugar nenhum.
- Os textos, exatos:
  - o título da lista: `Serviços no período:` (no lugar de "Estes serviços serão removidos:");
  - os botões, com serviços no período:
    - ao lançar: `Lançar e manter serviços`, `Lançar e remover serviços` e `Cancelar`;
    - ao alterar: `Salvar e manter serviços`, `Salvar e remover serviços` e `Cancelar`;
  - sem serviços no período, os botões são os de hoje: `Lançar` ou `Salvar`, e `Cancelar`;
  - o aviso depois de manter: `Afastamento lançado. 1 serviço mantido.` ou `Afastamento lançado. N serviços mantidos.` (ao alterar, `Afastamento alterado. …`);
  - o aviso depois de remover: o de hoje (`… N serviços removidos.`);
  - o selo na placa: o nome do tipo do afastamento, como está no cadastro.

## Review Focus

1. **Estender um afastamento escolhendo manter:** os serviços dos dias que o período ganhou ficam, e nenhuma pendência é criada para o escalante. Teste na Tarefa 1.
2. **Manter numa escala publicada:** a escala não entra em retificação, e o estado não muda. Teste na Tarefa 1.
3. **A marca só no dia coberto:** o ocupante de um dia fora do afastamento não leva o selo; o do dia coberto, sim. Isso vale também para o serviço lançado depois pelo painel do dia. Teste na Tarefa 1.
4. **A conferência dos serviços falhou ou ainda corre:** os botões de gravar ficam desligados, como hoje. Teste na Tarefa 2.
5. **Na Grade:** o serviço num dia de afastamento perde o contorno de choque. Um choque de horário de verdade no mesmo dia continua com o contorno. Teste na Tarefa 1.

---

### Tarefa 1: manter ou remover na API, a marca do ocupante e o contorno da Grade

**Arquivos:**
- Modificar:
  - contratos: `pacotes/contratos/src/militares.ts` (`NovoAfastamento` e `EdicaoAfastamento`) e `pacotes/contratos/src/escala-do-mes.ts` (`OcupanteDaVaga`);
  - API: `apps/api/src/cadastros/militares.ts:766-826` (o `POST /militares/:id/afastamentos` e o `PATCH /afastamentos/:id`), `apps/api/src/escala/leitura.ts` (os ocupantes do mês) e `apps/api/src/grade/grade.ts:318-319` (sai a marcação do afastamento como choque);
  - regras: `docs/negocio/regras/` (a RN-142, nova, no arquivo das regras do sistema e da interface) e o verbete "Afastamento" de `docs/negocio/glossario.md`.
- Testes: os testes de afastamento na API, os da leitura da escala do mês e os da Grade.

**Interfaces:**
- Produz:
  - `NovoAfastamento.servicos` e `EdicaoAfastamento.servicos`: `z.enum(['manter', 'remover']).optional()`. Sem o campo, vale `remover` (decisão A);
  - `OcupanteDaVaga.afastamento?: string`: o nome do tipo do afastamento que cobre o dia da alocação; sem afastamento, o campo nem vai.

- [ ] **Passo 1: escrever os testes que falham** (com militares fictícios).
  - **O `POST`:**
    - com `servicos: 'manter'` e dois serviços no período, as duas alocações continuam e a resposta traz `removidos: []`;
    - com `'remover'`, ou sem o campo, o comportamento de hoje (a 6.107).
  - **Review Focus 1:** o `PATCH` que estende o fim com `servicos: 'manter'` mantém os serviços dos dias novos e não cria pendência para quem escala.
  - **Review Focus 2:** numa escala publicada, manter deixa o estado do mês como estava, sem retificação.
  - **Review Focus 3**, na leitura da escala do mês:
    - o ocupante do dia coberto traz `afastamento: '<tipo>'`;
    - o do dia de fora, não;
    - o serviço lançado pelo painel do dia num dia de afastamento também traz.
  - **Review Focus 5**, na Grade:
    - a linha com serviço num dia de afastamento não tem esse dia em `choques`;
    - com um choque de horário de verdade no mesmo dia, o dia está em `choques`.

- [ ] **Passo 2: rodar e ver falhar.**
  Comando: `pnpm --filter api exec vitest run` com os arquivos acima. Esperado: FAIL.

- [ ] **Passo 3: implementar.**
  - **Nas duas rotas,** `removerServicosDoAfastamento` só roda quando `servicos !== 'manter'`.
  - **Na leitura do mês,** os afastamentos dos militares das alocações são lidos numa consulta só: `afastamento` com `tipo_afastamento`, no intervalo do mês. A marca entra na montagem de cada ocupante, pelo `data` da alocação.
  - **Na Grade,** saem as duas linhas da 6.107 que põem o dia de afastamento em `marcados`.

- [ ] **Passo 4: as regras.**
  - **RN-142, nova:** "Ao lançar ou estender um afastamento com serviços no período, quem lança escolhe manter ou remover os serviços. O serviço mantido continua na vaga, que conta como ocupada, e leva a marca do tipo do afastamento; manter não cria pendência nem põe a escala em retificação. Remover faz o que a 6.107 faz (na prévia, a vaga abre com a pendência; na publicada, a escala entra em retificação; o que já começou fica). A importação que trouxer afastamentos nunca remove: mantém os serviços e lista quem tem serviço no período. Escalar quem está afastado só pelo painel do dia da Grade, com aviso; a Escala do mês, o Efetivo por dia e o lote recusam; a pré-escala nunca escala." Colunas: `Confirmada | Funciona (6.175) | Suporte`.
  - **O glossário, verbete "Afastamento":** "Lançar ou estender pergunta se os serviços do período ficam ('Lançar e manter serviços') ou saem ('Lançar e remover serviços'); o que fica leva a marca do tipo (RN-142)."

- [ ] **Passo 5: rodar e ver passar.**
  Comando: `pnpm --filter contratos test`, depois `pnpm --filter api test`. Esperado: PASS.

- [ ] **Passo 6: commit.**
  `git commit -m "6.175: o afastamento mantém ou remove os serviços, e o mantido leva a marca"`

### Tarefa 2: os três botões e o selo na placa

**Arquivos:**
- Modificar: `apps/web/src/componentes/militares/Afastamentos.tsx` (os botões e o aviso), `apps/web/src/componentes/militares/ServicosQueSaem.tsx` (o título), `apps/web/src/componentes/Placa.tsx` (a prop nova) e `apps/web/src/componentes/escala-do-mes/CardDaGuarnicao.tsx` (`PlacaDoOcupante` passa a marca).
- Testes: os da ficha do militar (afastamentos) e os da placa e do cartão da Escala do mês.

**Interfaces:**
- Usa: `NovoAfastamento.servicos`, `EdicaoAfastamento.servicos` e `OcupanteDaVaga.afastamento` (Tarefa 1).
- Produz: `Placa` ganha `afastamento?: string`.

- [ ] **Passo 1: escrever os testes que falham.**
  - **Com serviços no período, ao lançar:**
    - o título é `Serviços no período:`;
    - os botões são os três da Global Constraints;
    - `Lançar e manter serviços` manda `servicos: 'manter'` e avisa `Afastamento lançado. 2 serviços mantidos.`;
    - `Lançar e remover serviços` manda `'remover'` e avisa como hoje.
  - **Ao alterar:** os botões são `Salvar e …`.
  - **Sem serviços no período:** `Lançar` e `Cancelar`, como hoje.
  - **Review Focus 4:** conferindo, ou com a conferência que falhou, os dois botões de gravar ficam desligados.
  - **O selo:** a placa de um ocupante com `afastamento: 'Curso'` mostra o selo `Curso`, e o nome acessível da placa o inclui. Sem o campo, nada muda.

- [ ] **Passo 2: rodar e ver falhar.**
  Comando: `pnpm --filter web exec vitest run` com os arquivos acima. Esperado: FAIL.

- [ ] **Passo 3: implementar.**
  - Os dois botões de gravar usam o `travar` de hoje, cada um com a sua escolha.
  - O selo usa o tom de pendência que a placa já usa para avisos (`text-pendencia` sobre `bg-pendencia-fundo`). Ele fica na linha da patente, como o selo do serviço, e desce como ele no cartão estreito.

- [ ] **Passo 4: rodar e ver passar.**
  Comando: `pnpm --filter web test`. Depois, `pnpm typecheck` e `pnpm build:vercel`. Esperado: PASS e exit 0.

- [ ] **Passo 5: conferir à vista** a ficha com os três botões e um cartão da Escala do mês com o selo, em 1440 e 390 px, só com dados fictícios.

- [ ] **Passo 6: commit.**
  `git commit -m "6.175: lançar e manter, lançar e remover, e o selo do afastamento na placa"`

### Tarefa 3: a sobra da 6.174, o texto inicial da Ajuda de Turnos

A 6.174 pôs no serviço a opção "Considera o voluntariado". O texto inicial da Ajuda de Turnos ainda diz que o voluntariado vem do tipo. A unidade que nunca editou esse texto vê o inicial; a que editou continua com o dela, e esta tarefa não mexe no banco.

**Arquivos:** `apps/api/src/ajuda/textos-iniciais.ts:95`; teste em `apps/api/test/ajuda-textos-iniciais.test.ts`.

- [ ] **Passo 1: o teste.** A chave `turnos` do texto inicial contém `O voluntariado vale no serviço com a opção "Considera o voluntariado" ligada, na ficha dele.` e não contém mais `cota e voluntariado`.
- [ ] **Passo 2: rodar e ver falhar.** `pnpm --filter api exec vitest run test/ajuda-textos-iniciais.test.ts`. Esperado: FAIL.
- [ ] **Passo 3: trocar a linha.** Ela passa a ser exatamente esta:
  `- PJES e diária usam cota; o ordinário (como o Pronto) não usa. O voluntariado vale no serviço com a opção "Considera o voluntariado" ligada, na ficha dele.`
- [ ] **Passo 4: rodar e ver passar.** O mesmo comando, e depois `pnpm --filter api test`. Esperado: PASS.
- [ ] **Passo 5: commit.** `git commit -m "6.175: o texto inicial da Ajuda de Turnos com a opção de voluntariado do serviço"`

## Para a VALIDAÇÃO

- **A ficha de um militar com serviços no mês:** lançar um afastamento (por exemplo, Curso) que cubra dois serviços. Aparecem `Serviços no período:` e os três botões.
- **"Lançar e manter serviços":** os serviços ficam na Escala do mês, com o selo `Curso` na placa, e a escala publicada não entra em retificação.
- **"Lançar e remover serviços":** como hoje (a vaga abre, ou a escala entra em retificação).
- **Estender o afastamento escolhendo manter:** os serviços dos dias novos ficam.
- **Na Grade:** o serviço no dia de afastamento não tem mais o contorno vermelho; o traço do afastado continua.
- **A pré-escala e o lote** continuam sem pôr quem está afastado.
- **A Ajuda de Turnos** (numa unidade que nunca editou o texto): a linha do voluntariado fala da opção do serviço.
