# 6.276 — O serviço em rascunho aparece no voluntariado, só para consulta

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Na tela, ative também frontend-design:frontend-design.

**Goal:** no calendário do voluntariado (Confecção › Voluntariado e Meu voluntariado), o serviço em que o militar está escalado numa escala ainda em **rascunho** aparece desenhado, marcado como "em rascunho". Ele não ocupa o horário, não trava e não apaga a marca: a RN-146 continua valendo só a partir da prévia.

**Architecture:** a API devolve os serviços em rascunho numa **lista separada** (`servicosEmRascunho`) ao lado de `servicos`. Toda conta de ocupar, travar, limpar, copiar, mesclar e somar horas continua lendo só `servicos`, então o rascunho não entra nela por construção. A função que a trava ao gravar usa (`servicosDoMilitarNoMes`, chamada por `recusaPeloServico` em `lancamento.ts`) não muda. A lista nova sai de uma função irmã, que só a leitura chama. O gatilho da 0102 (o apagamento na prévia) está no banco e não muda. **Sem migração.**

**Tech Stack:** Hono + Postgres (`apps/api`), contratos TS (`pacotes/contratos`), React + Tailwind (`apps/web`), Vitest.

**Origem:** decisão do usuário de 18/12/2026, enviada pela SAC: "só aparece, sem efeito"; o militar também vê, no Meu voluntariado.

## Global Constraints

- **Branch:** `fase6-276-rascunho-no-voluntariado`, a partir da origin/main. Começa **depois** de a 6.265 estar mesclada.
- **Não tocar** em `apps/api/src/escala/elegibilidade.ts`, `apps/api/src/grade/*`, `apps/api/src/cadastros/servicos.ts` nem `pacotes/dominio/src/regras.ts`, que são da 6.265.
- **Não tocar** em `apps/api/src/voluntariado/lancamento.ts` nem nas migrações: a garantia do servidor é por teste, não por código novo ali.
- Sem migração. Se aparecer uma necessidade de migração, use a **0122**: a 0119 é da 6.265, a 0120 da 6.273 e a 0121 da 6.272.
- Os textos da tela são exatos:
  - na dica: `Em rascunho: ainda pode mudar. <rótulo>` (ex.: `Em rascunho: ainda pode mudar. Pronto 08h–08h`);
  - na legenda de baixo: `Em rascunho (ainda pode mudar)`.
- Nomes fictícios nos testes. Não aplicar nada no banco real.
- Na barra diagonal: o listrado em 135° é a marcação do escalante (6.262, `LISTRADO`), e **o rascunho não usa listrado diagonal**.

## As 6 perguntas da SAC, decididas

1. **De qualquer unidade?** Sim, como o serviço de hoje (`servicosDoMilitarNoMes` já vale em qualquer unidade). O precedente é a Grade, que mostra o serviço em rascunho de outra unidade com a marca "em rascunho" (glossário, Rascunho).
2. **Marca e legenda.** O bloco ganha embaixo um **fio tracejado** de 2 px na cor do serviço, com o fundo do bloco como está (branco, ou vinho onde há marca). Na legenda de cima ("Serviços do mês"), o serviço só em rascunho entra uma vez, sem repetir o mesmo nome e cor de um serviço que vale. A legenda de baixo ganha uma amostra: o fio tracejado com `Em rascunho (ainda pode mudar)`.
3. **A meia-noite.** O que passa da meia-noite é recortado como hoje, com uma parte em cada dia, pelo mesmo recorte de `servicosDoMilitarNoMes`.
4. **Releitura.** É a de sempre: o calendário relê ao abrir, ao voltar à aba e depois de salvar. Como o rascunho não muda o que se pode marcar, ver um rascunho um pouco velho não causa recusa nem perda de marca, e não entra aviso novo entre abas. O rascunho fica fora de `doServidorAgora`, para uma mudança só no rascunho não refazer o que a pessoa tem por salvar.
5. **Tráfego e índice.** A leitura é de um militar por vez (o calendário aberto), com uns 30 serviços a mais no pior mês. O filtro `militar_id` + `data` usa o índice único `(militar_id, data, servico_id, turno_id)` da 0004, então não precisa de índice novo. A lista do Voluntariado do mês (`VoluntariadoDoMes`) não muda. É uma consulta a mais por calendário aberto, e a BACK-END acompanha.
6. **O texto.** `Em rascunho: ainda pode mudar.` é curto e sem jargão. No celular, só para ver, o toque no bloco mostra a mesma frase no recado.

## Review Focus

1. Um serviço em rascunho que **não** considera o voluntariado, sobre um horário marcado. Esperado: a marca fica, o bloco continua clicável no mês editável, e salvar outro dia do mês não é recusado.
2. Um serviço em rascunho que considera o voluntariado. Esperado: sem cadeado; dá para pôr e tirar a marca; o servidor aceita.
3. A mesma alocação, quando a escala lança a prévia. Esperado: sai de `servicosEmRascunho` e entra em `servicos`, nunca nas duas listas na mesma resposta.
4. Um bloco com um serviço que vale e outro em rascunho no mesmo horário. Esperado: vale o desenho do serviço que vale (cinza ou cadeado), sem o fio tracejado por cima, e a dica fala do que vale.
5. "Limpar", "Copiar do mês anterior", "Todos os sábados e domingos", "Marcar as folgas" e o rodapé das horas com um rascunho no mês. Esperado: tudo se comporta como se o rascunho não existisse.

---

### Task 1: A API devolve os serviços em rascunho à parte

**Files:**
- Modify: `apps/api/src/voluntariado/leitura.ts`. Recortar e ordenar ficam numa função interna; `servicosDoMilitarNoMes` continua igual; entra `servicosEmRascunhoNoMes`; `voluntariadoDoMilitar` preenche o campo novo.
- Modify: `pacotes/contratos/src/voluntariado.ts`, com o campo `servicosEmRascunho` em `VoluntariadoDoMilitar` e os comentários de `ServicoNoVoluntariado`.
- Test: `apps/api/test/voluntariado-sem-coleta.test.ts`.

**Interfaces:**
- Produces:
  - `servicosEmRascunhoNoMes(c: Consulta, militarId: string, mes: string): Promise<ServicoNoVoluntariado[]>`. São as alocações do militar no mês (o dia anterior entra, como hoje) com `escala_id is not null` e **sem** linha em `escala_estado` para a escala, a unidade e o mês da alocação, com o mesmo recorte de meia-noite, a mesma ordem e o mesmo `rotulo`.
  - `VoluntariadoDoMilitar.servicosEmRascunho: ServicoNoVoluntariado[]`, que também chega a `MeuVoluntariado`, porque o tipo herda.
- `servicosDoMilitarNoMes` mantém a assinatura e o resultado. O comentário dela passa a dizer: "o que ocupa e trava; o rascunho vem à parte, só para ver, em `servicosEmRascunhoNoMes`".

- [ ] **Step 1: Escrever os testes que falham.** Em `voluntariado-sem-coleta.test.ts`, com uma escala em rascunho (sem linha em `escala_estado`) e o militar escalado nela:
  - `servicosEmRascunhoNoMes` traz o serviço, com o mesmo `rotulo` e o recorte de meia-noite. Num turno de 20:00 a 08:00 no dia 10, o resultado é `['<d10> 20:00-24:00 <S> 20h–08h', '<d11> 00:00-08:00 <S> até 08h']`.
  - `servicosDoMilitarNoMes` não traz o serviço (o teste antigo da linha 78, reforçado).
  - Ao lançar a prévia (linha em `escala_estado`), o serviço sai de `servicosEmRascunhoNoMes` e entra em `servicosDoMilitarNoMes`.
  - O mesmo vale quando o rascunho é de **outra unidade** que não a do militar.
  - Na rota `GET /api/militares/:id/voluntariado?mes=` (e na do Meu voluntariado), a resposta tem `servicosEmRascunho` com o serviço e `servicos` sem ele.
- [ ] **Step 2: Rodar e ver falhar.** `pnpm --filter api exec vitest run test/voluntariado-sem-coleta.test.ts`. Esperado: FAIL, `servicosEmRascunhoNoMes` não existe.
- [ ] **Step 3: Implementar.**
  - Uma função interna `servicosNoMes(c, militarId, mes, rascunho: boolean)` com o SQL de hoje. Muda só a cláusula final:
    - `rascunho = false`: `(a.escala_id is null or exists (...))`, como hoje;
    - `rascunho = true`: `(a.escala_id is not null and not exists (...))`.
  - As duas exportadas chamam a interna.
  - Em `voluntariadoDoMilitar`, `servicosEmRascunho: await servicosEmRascunhoNoMes(c, militarId, mes)`.
  - Em contratos, o campo novo com o comentário "os serviços de escalas ainda em rascunho (6.276): só se desenham, marcados; não ocupam, não travam e não apagam marca (RN-146)". O comentário de `ServicoNoVoluntariado` deixa de dizer "o rascunho não aparece".
- [ ] **Step 4: Rodar e ver passar.** O mesmo comando: PASS.
- [ ] **Step 5: Commit.** `git commit -m "6.276: a leitura do voluntariado traz à parte os serviços de escala em rascunho"`.

### Task 2: O servidor continua sem enxergar o rascunho (testes de guarda)

**Files:**
- Test: `apps/api/test/voluntariado-sem-coleta.test.ts`, ou o arquivo de teste da gravação do voluntariado onde já estão os testes de `recusaPeloServico` e do gatilho da 0102 (procure por `recusaPeloServico` e `voluntariado_apagado`).
- Nenhum código de produção muda nesta task.

- [ ] **Step 1: Escrever os testes**, todos com o militar escalado numa escala em **rascunho**:
  1. Num serviço que **não** considera o voluntariado: o `PATCH` que **põe** uma marca no horário dele é aceito (200), sem a frase "Este horário não se marca".
  2. Num serviço que **considera**: o `PATCH` que **tira** a marca que estava no horário é aceito (200), sem a frase "a marca fica enquanto o serviço existir".
  3. O gatilho da 0102: com a marca no horário, escalar o militar no rascunho num serviço que não considera **não** apaga a marca, e não entra linha `voluntariado_apagado` em `registro_de_alteracao`.
  4. O mesmo cenário depois de **lançar a prévia**: a marca é apagada e o registro entra. Isso mostra que a RN-146 continua valendo a partir da prévia.
- [ ] **Step 2: Rodar.** O comando da Task 1, no arquivo escolhido. Esperado: PASS desde já, porque nada mudou no servidor. Se algum falhar, pare: a Task 1 vazou o rascunho para a gravação.
- [ ] **Step 3: Conferir por mutação, sem commitar a mutação.** Troque, por um instante, `recusaPeloServico` para chamar `servicosEmRascunhoNoMes` junto: os testes 1 e 2 devem falhar. Desfaça.
- [ ] **Step 4: Commit.** `git commit -m "6.276: testes de guarda: o rascunho não trava, não ocupa e não apaga marca no servidor"`.

### Task 3: O calendário desenha o rascunho, só para ver

**Files:**
- Modify: `apps/web/src/componentes/voluntariado/CalendarioDoVoluntariado.tsx`.
- Modify: `apps/web/src/lib/voluntariado.ts`, só se a função pura nova ficar lá (recomendado).
- Test: `apps/web/src/__testes__/voluntariado-travas.test.tsx` e `apps/web/src/__testes__/voluntariado-travas-regras.test.tsx`.

**Interfaces:**
- Consumes: `VoluntariadoDoMilitar.servicosEmRascunho` (Task 1).
- Produces:
  - `rascunhosDoBloco(rascunhos: ServicoNoVoluntariado[], servicos: ServicoNoVoluntariado[], dia: string, bloco: Faixa): ServicoNoVoluntariado[]`, em `lib/voluntariado.ts`. São os serviços em rascunho que tocam o bloco, e uma lista vazia quando algum serviço que vale toca o mesmo bloco (Review Focus 4).
  - `TEXTO_DO_RASCUNHO = 'Em rascunho: ainda pode mudar.'`.

**O que muda e o que não muda na tela:**
- `const rascunhos = dados.servicosEmRascunho ?? []`. Esta variável **nunca** vai para:
  - `situacaoDoBloco`, `servicosDoBloco`, `faixasSoNosServicos`, `mesclarComOServidor`, `semOsBlocosCinzas`;
  - `livresNoDia`, `recadoDe`, `avisarBloco`, `conflito` e `servicos` do `OutroHorario`;
  - o filtro das folgas e `doServidorAgora`.
- **Legenda de cima:** junta `servicos` e `rascunhos` por `servico|cor`, sem repetir.
- **No bloco** em que `rascunhosDoBloco(...)` não está vazio, que só pode estar em `marcado` ou `livre`:
  - um elemento `aria-hidden` com `data-rascunho`, posto na base do bloco: `absolute inset-x-0 bottom-0 border-b-2 border-dashed`, com `borderColor` igual à cor do serviço (`estiloDaMarca(cor).backgroundColor`). Fica por cima da pintura (`tinta`) e por baixo do cadeado;
  - a dica (`title`) e o nome acessível ganham, com `juntarDica`, `Em rascunho: ainda pode mudar. <rótulos>`, com os rótulos unidos por " e ", como hoje;
  - no mês **editável**, o bloco continua o botão de marcar, sem mudança de comportamento;
  - **só para ver**, sem marca do escalante, o bloco que hoje é um `div role="img"` vira um botão. O toque chama `avisarRascunho(d, k, texto)`, que segue o padrão de `avisarMarca`: `setRecadoDeMarca(true)`, o recado `Em rascunho: ainda pode mudar. <rótulos>.` e o piscar. Com marca do escalante, o recado junta as duas frases.
- **Legenda de baixo:** depois de "Marcado pelo escalante", entra a amostra `h-3.5 w-5.5 rounded-xs bg-superficie border-b-2 border-dashed` com `borderColor` igual à cor de um serviço do mês (o mesmo `amostraDe`), e o texto `Em rascunho (ainda pode mudar)`. Ela só aparece quando há algum rascunho no mês.
- O que fica igual:
  - o tracejado não muda o fundo do bloco, não aparece nos blocos `ocupado` e `travado` e não muda o contorno do dia (`algum`);
  - o tracejado é diferente do listrado diagonal (`LISTRADO`), que é do escalante.

- [ ] **Step 1: Escrever os testes que falham.**
  - **`voluntariado-travas-regras.test.tsx`**, puros:
    - `rascunhosDoBloco` devolve o rascunho que toca o bloco;
    - devolve vazio quando um serviço que vale toca o mesmo bloco;
    - devolve a parte certa no dia seguinte ao de um rascunho que passa da meia-noite.
  - **`voluntariado-travas.test.tsx`**, com `servicosEmRascunho` com um serviço que **não** considera o voluntariado no bloco 08h–20h do dia 5, num mês editável:
    1. O bloco tem `[data-rascunho]`, e o `title` contém `Em rascunho: ainda pode mudar. Pronto 08h–08h`.
    2. O bloco não tem `aria-disabled`; o clique **marca** (`aria-pressed` passa a `true`), sem recado de "não se marca".
    3. Num rascunho que **considera** o voluntariado, sobre uma marca: não há `[data-cadeado]`, e o clique **desmarca**.
    4. "Limpar" apaga também a marca do dia 5, e o rodapé das horas conta o bloco do dia 5 quando marcado.
    5. "Todos os sábados e domingos", com o rascunho num sábado: o sábado é marcado.
    6. Com o mesmo horário também em `servicos` (um que vale), o bloco é `ocupado` e não tem `[data-rascunho]`.
    7. A legenda de cima mostra o nome do serviço uma vez só. A de baixo mostra `Em rascunho (ainda pode mudar)` com rascunho no mês e não mostra sem ele.
    8. Só para ver (`soLeitura`): o bloco é um botão, e o clique mostra o recado `Em rascunho: ainda pode mudar. Pronto 08h–08h.`.
    9. O Meu voluntariado (o próprio militar), com o mesmo cenário do item 1, mostra a marca e a dica.
- [ ] **Step 2: Rodar e ver falhar.** `pnpm --filter web exec vitest run src/__testes__/voluntariado-travas.test.tsx src/__testes__/voluntariado-travas-regras.test.tsx`. Esperado: FAIL.
- [ ] **Step 3: Implementar** como descrito acima, com a skill frontend-design para o fio e a amostra. O tracejado deve ser visível no tema escuro, e o contraste do fio contra o fundo vem da cor do serviço já ajustada (`estiloDaMarca`).
- [ ] **Step 4: Rodar e ver passar.** O mesmo comando, mais os testes que já existem do voluntariado: `pnpm --filter web exec vitest run src/__testes__ -t voluntariado`. Esperado: PASS.
- [ ] **Step 5: Conferir na tela**, com o site local e dados fictícios: um mês com um rascunho num dia marcado, no computador e a 390 px; no tema claro e no escuro.
- [ ] **Step 6: Commit.** `git commit -m "6.276: o calendário do voluntariado desenha o serviço em rascunho (fio tracejado), sem ocupar nem travar"`.

### Task 4: As regras e a decisão

**Files:**
- `docs/negocio/regras/cotas-voluntariado-permutas.md` (RN-146)
- `docs/negocio/regras/estados-e-visualizacao.md` (RN-118; conferir RN-121 e RN-133)
- `docs/negocio/glossario.md` (Rascunho)
- `docs/decisoes.md`

- [ ] **Step 1: RN-146.**
  - Troque "(o rascunho não ocupa nem apaga)" por "(o rascunho não ocupa nem apaga: aparece no calendário do voluntariado só para consulta, com um fio tracejado e a dica "Em rascunho: ainda pode mudar.", 6.276)".
  - Na coluna "No sistema novo", acrescente "; o rascunho à vista na 6.276".
- [ ] **Step 2: RN-118.**
  - Depois de "**Rascunho**: só quem monta vê (pelas camadas de visão, RN-133)", acrescente: "; exceção: no calendário do voluntariado, o serviço em rascunho do militar aparece, só para consulta e marcado, para ele (Meu voluntariado) e para quem abre o voluntariado dele (6.276, decisão de 18/12/2026)".
  - Confira que a RN-121 (Minha escala) não diz o contrário: a Minha escala continua sem o rascunho, e não muda. Confira também que a RN-133 (camadas de visão) não precisa de exceção, porque ela trata da escala e não do calendário do voluntariado. Se precisar, uma frase basta.
- [ ] **Step 3: Glossário.** No verbete Rascunho, acrescente: "No calendário do voluntariado, o serviço em rascunho aparece com um fio tracejado, só para consulta (6.276)."
- [ ] **Step 4: decisoes.md.** Uma linha no fim da tabela, com três colunas:
  - Data: `18/12/2026`.
  - Decisão: "O serviço em rascunho aparece no calendário do voluntariado (Confecção e Meu voluntariado), só para consulta: um fio tracejado na cor do serviço e a dica "Em rascunho: ainda pode mudar."; não ocupa, não trava e não apaga marca, e a RN-146 vale a partir da prévia como antes (6.276, pedido do usuário pela SAC)".
  - Onde está: "RN-146, RN-118 e o glossário (Rascunho)".
- [ ] **Step 5: Commit.** `git commit -m "6.276: RN-146, RN-118, glossário e decisão do rascunho no voluntariado"`.

### Task 5: Verificação final

- [ ] **Step 1:** `pnpm test && pnpm typecheck && pnpm build:vercel`, com saída 0. Se a suíte inteira da API não subir localmente, rode por arquivo os de voluntariado e as guardas (`acesso-rotas`, `so-consulta`, `isolamento-entre-unidades`, `nada-preso-ao-tipo`) e diga isso no resumo. Não entra rota nova, então `registros-alheios.ts` não muda.
- [ ] **Step 2:** revisão final pelo Opus medium, só leitura, com foco no Review Focus.
- [ ] **Step 3:** push e o resumo nas 8 partes à PLANEJAMENTO. Na parte 8, o roteiro de validação:
  - escale um militar fictício numa escala em rascunho, abra o voluntariado dele e veja o fio tracejado e a dica;
  - marque e desmarque o horário: funciona;
  - lance a prévia: o bloco fica cinza, ou com cadeado, e a marca do serviço que não considera o voluntariado é apagada;
  - abra o Meu voluntariado com a conta do militar e veja o mesmo.
