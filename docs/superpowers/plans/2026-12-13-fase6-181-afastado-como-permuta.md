# 6.181: o afastado que manteve o serviço, como uma permuta

> **Para quem executa:** use superpowers:executing-plans. Cada tarefa tem o seu ciclo de teste. Rode os testes por pacote, um de cada vez. Antes de enviar a branch: `pnpm test && pnpm typecheck && pnpm build:vercel`.
> - **Telas (Tarefas 3 e 5):** ative também a skill `frontend-design:frontend-design`.
> - **Mockup aprovado:** `docs/telas/refatoracao/visualizacao/afastado-que-manteve.html`, com o `.css` e o `.js` do lado. Abra no navegador: cada peça troca entre "Como está hoje" e "Proposta". O mockup é quase gabarito: siga à risca e liste os desvios no resumo.

**Objetivo:** em três lugares — o PDF do Efetivo do dia, a tela do Efetivo do dia da Visualização e as Instruções — o militar que manteve o serviço num afastamento sai da função, como numa permuta.
- A função aparece "(vago)".
- Embaixo dela vem a linha de quem saiu: a seta vermelha para baixo e "saiu NOME (Motivo)".
- A função conta como vaga, e o militar deixa de contar como de serviço.

**Origem:** item 190 do pool da VALIDAÇÃO. O design da DESIGN foi aprovado pelo usuário em 13/12/2026, que pediu implementação **com prioridade**.
- A decisão está na linha de 13/12 em `docs/decisoes.md` e na prancha 4 da Visualização no Manual de Identidade Visual.
- Muda a 6.175.1 (`2026-12-12-fase6-175-1-afastado-que-manteve-aparece.md`). Hoje o militar fica na função com o tipo entre parênteses, `3º Sgt MEDEIROS (Curso)`, e a função não conta como vaga.
- A foto do PDF de produção tem dados reais e não está no repositório. Os nomes do mockup são fictícios.

**O que o usuário decidiu (13/12):**
1. **Onde muda:** só nos três lugares acima. **Ficam como estão:**
   - o Efetivo por dia da Confecção, onde o militar fica na função com o selo do tipo;
   - a Grade e o painel do dia, que mostram "Afastado";
   - a Escala do mês da Visualização, com o nome e o tipo entre parênteses da 6.175.1;
   - o PDF da Escala do mês.
2. **O desenho, em duas linhas:**
   - **a linha de cima** tem a função e "(vago)" em itálico cinza (na tela, no tom da vaga), sem graduação, sem matrícula e sem serviço;
   - **a linha de baixo** é a de quem saiu. A graduação fica na coluna dela, em cinza. Depois vêm a seta vermelha para baixo (`#B3261E`, a cor de alerta), "saiu", o nome de guerra riscado e o motivo entre parênteses. A matrícula fica em cinza, na coluna dela;
   - **o motivo** é o nome do tipo do afastamento como está no cadastro, por exemplo "Curso";
   - **as cores:** o nome no cinza de quem saiu na permuta, com o risco em vinho (1,5 px no mockup); o motivo em cinza, sem risco;
   - **no PDF,** a linha de cima fica sem o fio de baixo, como a do "entrou por permuta";
   - **no celular,** a matrícula some, como hoje, e a linha de quem saiu fica inteira.
3. **A contagem:** a função conta como vaga, na falta da guarnição e no resumo do dia ("vagas abertas"), e o militar deixa de contar como de serviço. Isso muda a decisão de 11/12 (item 175, RN-142) só nesses três lugares.
4. **A vaga comum continua "vaga",** sem a linha de baixo. "(vago)" só aparece quando alguém saiu por afastamento.
5. **Nas Instruções,** quem saiu não conta nos militares, nos presentes nem nos ausentes. Isso desfaz a decisão B da 6.175.1.
   - Ele deixa a lista de presença e a lista do adjunto de dia.
   - Ele aparece no fim da lista de presença, num quadro tracejado, sem caixa de marcar. Em cima vêm "(vago)", a guarnição e a função ("Resgate · Chefe"). Embaixo vêm a seta vermelha e "saiu 3º Sgt NOME (Curso)", com o nome riscado em vinho.
6. **A permuta e o afastado no mesmo PDF:** a permuta continua com as duas setas em vinho e "entrou por permuta", e o afastado usa a seta vermelha para baixo.

**Branch:** `fase6-181-afastado-como-permuta`. Sem migração.

## Decisões da PLANEJAMENTO (leves, listadas para o usuário)

- **A. O que a decisão 5 estende:** quem saiu por afastamento não está de serviço em nada do que a decisão B da 6.175.1 tinha posto:
  - a lista de presença;
  - as opções do adjunto e a conferência do adjunto ao enviar;
  - quem pode registrar a instrução;
  - o item "Registrar a instrução" do menu;
  - "de serviço hoje" da Gestão à vista;
  - entrar na sala do quiz e contar como jogador.
  
  A pré-marcação do adjunto e o aviso da 6.163 já o pulavam e continuam assim. O painel da instrução (quem lê) não muda: é sobre quem está lotado, e não sobre quem está de serviço.
- **B. A guarnição e o mínimo:** o militar que saiu não preenche o mínimo da função. Se a função fica abaixo do mínimo, a guarnição deixa de estar ativada, como com qualquer vaga.
  - **No PDF (decisão do usuário de 13/12, pela DESIGN):** a guarnição que fica abaixo do mínimo **continua no PDF** quando uma das vagas dela é de quem saiu por afastamento. Ela sai com todas as linhas, inclusive as vagas comuns, mesmo nas escalas cujo documento mostra só os dias com escalados (`dias_doc = 'com_escalados'`). O motivo é que a linha "(vago)" existe para mostrar no papel por que falta gente: se a guarnição some, a informação some junto. As outras guarnições incompletas, sem ninguém que saiu por afastamento, continuam saindo do PDF como hoje (`documentos/efetivo-do-dia.ts:62`).
- **C. A ordem dentro da função:** primeiro os militares de serviço, pela antiguidade; depois as linhas "(vago)" de quem saiu, pela antiguidade de quem saiu; por último as vagas comuns que faltam para o mínimo. Cada "(vago)" ocupa o lugar de uma vaga comum: a vaga não conta duas vezes.
- **D. Quem saiu por afastamento e entrou por permuta:** a linha de quem saiu mostra o afastamento, e a linha da permuta não aparece. O caso é raro e o afastamento é o que vale no dia.
- **E. A tela do Efetivo do dia passa a mostrar a permuta também.** Hoje a tela ignora o campo `saiu`, e só o PDF desenha a permuta. O mockup aprovado mostra, nos dois desenhos, "entrou por permuta" ao lado do nome e a linha de quem saiu com as setas em vinho. A peça é a mesma da linha do afastado, e a tela passa a seguir o mockup.
- **F. Os registros já enviados nas Instruções:** a regra vale na leitura.
  - Ao reabrir um registro guardado, quem saiu por afastamento no dia da instrução vai para o quadro tracejado e não volta à lista.
  - Se o registro for enviado de novo, ele sai do registro.
  - Isso só pesa nos registros feitos entre 12/12 e esta entrega.
- **G. O "(vago)" das Instruções sem guarnição:** sem guarnição e função no horário (ele está sem posto), o quadro mostra só a linha de quem saiu.

## Global Constraints

- Nenhum dado real: testes só com nomes e matrículas fictícios, e a marca `de_teste` na API.
- **Os textos, exatos:**
  - a linha de cima: `(vago)`;
  - a linha de baixo: `saiu`, um espaço, o nome de guerra (riscado) e, depois de um espaço, `(<tipo>)`, por exemplo `saiu MEDEIROS (Curso)`. Nas Instruções o posto vem antes do nome: `saiu 3º Sgt MEDEIROS (Curso)`;
  - o quadro das Instruções, em cima: `(vago)`, e, ao lado, `<guarnição> · <função>`, no mesmo formato que a lista de presença usa hoje embaixo do nome;
  - para leitor de tela, no quadro das Instruções: `aria-label="<função> do <guarnição> vago: saiu <posto> <nome>, <tipo>"`, como no mockup. Na tela do Efetivo do dia, um texto só para leitor de tela antes do nome riscado: `Saiu por afastamento:`.
- **As cores:**
  - a seta: na tela, `text-alerta` (`--color-alerta: #B3261E`); no PDF, uma cor nova `alerta: '#B3261E'` em `C`, em `folha.ts`;
  - o nome riscado: cinza (`#666` no PDF, `text-apagado` na tela), com o risco em vinho (`#8E1B1B`, `--color-vinho`) de 1,5 px;
  - o motivo: cinza, sem risco (`#555` no PDF).
- **O ícone:** a seta para baixo do mockup, com o traço `M12 4v15` e a ponta `m6 13 6 6 6-6` num quadro de 24 × 24, com traço de 2,4. Na tela, `ArrowDown` do lucide serve se ficar igual. No PDF, desenhe com `path`, como `iconeDeTroca` (`folha.ts:560-563`).
- Um helper só monta o texto `(<tipo>)` do motivo. Use `nomeComAfastamento` de `contratos` ou um irmão dele, e não a string na mão.
- As regras mudam direto no texto, sem "Adendo". A decisão já tem linha em `docs/decisoes.md` (13/12, item 190), que vem no PR do plano.

## Review Focus

1. **A contagem no resumo da tela:** "militares de serviço" não conta quem saiu, "vagas abertas" conta o "(vago)", e o "(vago)" não conta duas vezes com a vaga comum da mesma função.
2. **A função com mais de uma pessoa:** com o mínimo 1, se um sai e o outro fica, a guarnição continua ativada, e o "(vago)" aparece e conta como vaga aberta.
3. **O PDF na quebra de página:** a linha "(vago)" e a linha de quem saiu ficam juntas, como o par da permuta (`unidadesDe`, `folha.ts:141-152`).
4. **O dia fora do afastamento:** o mesmo militar, num dia que o afastamento não cobre, aparece na função normalmente. Nas Instruções vale o dia da instrução, e no turno que vira o dia, o dia D.
5. **O quiz e o "de serviço hoje":** quem saiu por afastamento não entra na sala (403, a frase de hoje), não conta como jogador e não conta em "de serviço hoje".

---

### Tarefa 1: o Efetivo do dia abre a vaga de quem saiu (API e contrato)

**Arquivos:**
- `pacotes/contratos/src/visualizacao.ts:52-54`, `LinhaDaFuncaoNaCorporacao`:
  - a vaga ganha `saiuPorAfastamento?: { posto: string; nomeGuerra: string; matricula: string; afastamento: string }`;
  - a linha ocupada perde `afastamento?`, porque nunca mais vem com ele.
- `apps/api/src/escala/efetivo-da-corporacao.ts:146-156`. Em cada função, separe `presentes` (sem `afastamento`) e `sairam` (com `afastamento`) e monte as linhas na ordem da decisão C. A vaga comum é `for (i = presentes + sairam; i < minimo; i++)`, e `ativada` fica falsa se `presentes < minimo`. A detecção (`ocupacoesDoDia`, linhas 43-44) não muda.
- Teste: `apps/api/test/efetivo-da-corporacao.test.ts`, no describe da 6.175.1 (linha 177).
  - O teste da linha 181 inverte: a guarnição fica sem ativar, e a função vem `{ vaga: true, saiuPorAfastamento: { …, afastamento: 'Férias' } }`.
  - Os das linhas 199 e 212 continuam e passam a conferir `saiuPorAfastamento`.

- [ ] **Passo 1: os testes que falham.**
  - `quem manteve o serviço num afastamento abre a vaga da função, com quem saiu (6.181)`.
  - `a função com mínimo 1 e duas pessoas: uma sai, a guarnição continua ativada e o "(vago)" vem depois de quem ficou` (Review Focus 2).
  - `o "(vago)" ocupa o lugar da vaga comum`: numa função com mínimo 2, uma pessoa de serviço e uma que saiu, vêm 2 linhas: a de serviço e o "(vago)". Nenhuma vaga comum é acrescentada.
  - `quem saiu e entrou por permuta mostra só o afastamento` (decisão D).
- [ ] **Passo 2:** rode e veja falhar.
- [ ] **Passo 3:** implemente.
- [ ] **Passo 4:** rode `pnpm --filter contratos test` e `pnpm --filter api test efetivo-da-corporacao`. O `typecheck` aponta quem ainda lê `afastamento` na linha ocupada: o PDF (Tarefa 2) e a tela (Tarefa 3). Ajuste o mínimo para compilar e siga.
- [ ] **Passo 5: mutações.** Prove que os testes pegam cada uma e desfaça:
  - contar quem saiu no mínimo;
  - a vaga comum sem descontar quem saiu;
  - o "(vago)" antes de quem ficou.
- [ ] **Passo 6:** commit.
  `git commit -m "6.181: no Efetivo do dia, quem manteve o serviço num afastamento abre a vaga da função"`

### Tarefa 2: o PDF do Efetivo do dia

**Arquivos:**
- `apps/api/src/documentos/folha.ts`:
  - `LinhaDaGuarnicao` (linhas 20-22): a vaga ganha `saiuPorAfastamento?: { posto: string; nome: string; matricula: string; motivo: string }`;
  - `C` (linhas 51-60) ganha `alerta: '#B3261E'`;
  - `medirGuarnicao` (linhas 477-524): a vaga com `saiuPorAfastamento` vira duas linhas;
  - `unidadesDe` (141-152) mantém as duas juntas;
  - um ícone novo, `iconeDeSaida`, ao lado de `iconeDeTroca`.
- `apps/api/src/documentos/textos.ts`: `vago: '(vago)'`.
- `apps/api/src/documentos/efetivo-do-dia.ts:26-38`: `paraAFolha` leva `saiuPorAfastamento` e deixa de usar `nomeComAfastamento` no nome.
- `apps/api/src/documentos/efetivo-do-dia.ts:62`: o filtro passa a manter a guarnição que tem alguma linha com `saiuPorAfastamento`, além das ativadas e das escalas com todos os dias (decisão B).
- Testes:
  - `apps/api/test/documentos-efetivo-do-dia.test.ts:11-32`: o describe da 6.175.1 vira `paraAFolha: quem saiu por afastamento`;
  - `apps/api/test/documentos-folha.test.ts`, ao lado dos testes do par da permuta (linhas 191, 218 e 336).

**O desenho, linha por linha:**
- **A de cima:** a função na coluna dela e `TEXTOS.vago` na coluna do nome, no estilo da vaga (`E.vaga`, itálico) com a cor `#8A8A8A` do mockup. Sem graduação, matrícula e serviço, e com `fio: false`.
- **A de baixo:** a altura de `TURNO.linhaDoSaiu` e `padCima: 0`, como o "saiu" da permuta.
  - a graduação na coluna dela, em `E.saiu`;
  - na coluna do nome, o ícone vermelho, `TEXTOS.saiu`, o nome no cinza `C.t666` com o risco em `C.vinho` de 1,5 px, e o motivo `(<tipo>)` em `C.t555`, sem risco;
  - a matrícula na coluna dela, em `E.saiu`;
  - o fio de baixo, como no fim do par da permuta.

- [ ] **Passo 1: os testes que falham.**
  - em `documentos-efetivo-do-dia.test.ts`: `paraAFolha leva quem saiu por afastamento na vaga, com o motivo`, que espera a vaga com `saiuPorAfastamento: { posto, nome, matricula, motivo: 'Curso' }`;
  - em `documentos-folha.test.ts`, no padrão dos testes do par da permuta:
    - `o "(vago)" e a linha de quem saiu ficam juntos na quebra de página`;
    - `a linha "(vago)" não tem fio, e a de quem saiu tem`;
    - `o texto da folha traz "(vago)", "saiu", o nome e "(Curso)"`;
  - no teste do documento do dia (`documentoDoDia`), numa escala com `dias_doc = 'com_escalados'`:
    - `a guarnição abaixo do mínimo por quem saiu por afastamento continua no PDF, com todas as linhas, inclusive as vagas comuns`;
    - `a guarnição incompleta sem ninguém que saiu continua fora do PDF`.
- [ ] **Passo 2:** rode e veja falhar. Implemente. Rode e veja passar.
- [ ] **Passo 3: confira o PDF.** Gere um PDF com dados fictícios: o Resgate com o Chefe afastado por Curso e o Resgatista entrando por permuta, como no mockup. Compare com a peça "O PDF do Efetivo do dia" da prancha e liste os desvios no resumo.
- [ ] **Passo 4:** commit.
  `git commit -m "6.181: o PDF do Efetivo do dia mostra a função vaga e quem saiu por afastamento"`

### Tarefa 3: a tela do Efetivo do dia (skill frontend-design)

**Arquivos:**
- `apps/web/src/componentes/visualizacao/CartaoDaGuarnicaoDoDia.tsx`:
  - a vaga com `saiuPorAfastamento` mostra a função e `(vago)` no tom da vaga (`text-pendencia`), em itálico de peso médio, sem o tracejado da vaga comum;
  - logo abaixo vem a linha de quem saiu, nas mesmas colunas (`COLUNAS`), menor e em cinza: o vazio da função, a graduação, depois a seta vermelha, "saiu", o nome riscado em vinho e o motivo, e a matrícula, que some no celular (`max-md:hidden`);
  - a linha ocupada com `saiu` (a permuta) ganha "entrou por permuta" ao lado do nome e a linha de quem saiu com as setas em vinho (decisão E), na mesma peça;
  - sai o `(afastamento)` da 6.175.1 (linhas 32-38).
- `apps/web/src/routes/_app/efetivo-da-corporacao.tsx:33-41`: `contas()` já conta as vagas pelas linhas `vaga` e os militares pelas outras. Confira com o teste e não mude se passar.
- Testes: `apps/web/src/__testes__/efetivo-da-corporacao.test.tsx`. O teste da linha 83 (6.175.1, Review Focus 5) vira o do "(vago)". O helper `gente` (linhas 15-16) ganha o caso de quem saiu.

**O desenho, do mockup** (`afastado-que-manteve.css`, `.vz-lug.vago` e `.vz-lug-saiu`):
- a linha de quem saiu tem 13 px de corpo e 18 px de linha, em `text-apagado`, com a graduação na fonte condensada de peso médio e o nome na condensada semibold;
- a seta tem 14 px;
- a matrícula tem 12 px, com números tabulares.

- [ ] **Passo 1: os testes que falham.**
  - `quem saiu por afastamento: a função mostra "(vago)" e a linha de baixo traz a graduação, "saiu", o nome riscado e o motivo`;
  - `o resumo conta o "(vago)" como vaga aberta e não conta quem saiu nos militares de serviço` (Review Focus 1);
  - `a permuta mostra "entrou por permuta" e a linha de quem saiu`;
  - `no celular, a matrícula da linha de quem saiu some`, conferindo a classe, como os testes de hoje fazem.
- [ ] **Passo 2:** rode e veja falhar. Implemente. Rode e veja passar.
- [ ] **Passo 3: confira no navegador** com a API de mentira e dados fictícios, a 1440 px e a 390 px, contra a peça "A tela do Efetivo do dia" da prancha. Liste os desvios.
- [ ] **Passo 4:** commit.
  `git commit -m "6.181: a tela do Efetivo do dia mostra a função vaga, quem saiu por afastamento e a permuta"`

### Tarefa 4: nas Instruções, quem saiu por afastamento não está de serviço (API)

**Arquivos:**
- `apps/api/src/instrucoes/aplicacao.ts`:
  - `deServicoNoHorario` (linhas 33-40) e `deServicoNoDia` (linhas 60-65) voltam a filtrar com `SEM_AFASTADO` (linha 19), pelo dia da instrução. No turno que vira o dia, vale o dia D, como hoje;
  - uma função nova, `sairamPorAfastamento(c, unidadeId, dia, horario): Promise<SaiuPorAfastamento[]>`, devolve quem cobre o horário e está afastado no dia, com o tipo, a guarnição e a função;
  - `lerAplicacao` (linhas 118-147) devolve `sairamPorAfastamento`. Na lista guardada, quem saiu por afastamento no dia vai para essa lista e não volta à lista de presença (decisão F).
- `pacotes/contratos/src/instrucoes.ts:90-93`:
  - `AplicacaoDoDia` ganha `sairamPorAfastamento: Array<{ militarId: string; posto: string; nomeGuerra: string; afastamento: string; guarnicao: string | null; funcao: string | null }>`;
  - `afastamento?` sai de `PessoaDeServico` e de `ItemDaPresenca`.
- Não mudam, porque já passam por `deServicoNoDia` e `deServicoNoHorario`:
  - `podeRegistrar` (99-103);
  - `gravarAplicacao` (157-159), para o adjunto e para quem está na lista;
  - `/minhas-instrucoes` (`instrucoes/rotas.ts:179`);
  - `inicio/gestao-a-vista.ts:47`;
  - `quiz/sessao.ts:75` e `:247`;
  - `quiz/acesso.ts:26`.
  
  Confira cada um com um teste.
- Testes (os da 6.175.1 que invertem):
  - `apps/api/test/instrucoes-aplicacao.test.ts`, onde LIMA, afastado por Curso:
    - sai das contagens das linhas 77, 127 e 161;
    - o teste da linha 91 vira `…sai da lista de presença e vem em sairamPorAfastamento, com a guarnição e a função`;
    - as linhas 99 e 174 seguem o mesmo caminho;
    - as linhas 135-141 tiram LIMA de `deServicoNoDia`;
    - as linhas 366-371 dão `deServicoHoje: false`;
    - o teste da linha 251 continua verde.
  - `apps/api/test/quiz-sessao.test.ts`: FERIAS deixa de entrar na sala (linhas 79-80) e de contar como jogador (linhas 135-136, `jogadores: 6`).
  - `apps/api/test/gestao-a-vista.test.ts:121` inverte: não conta em "de serviço hoje".

- [ ] **Passo 1: os testes que falham,** os que invertem acima, mais estes:
  - `quem saiu por afastamento não pode ser o adjunto ao enviar`, com a frase `MSG_ADJUNTO_DE_SERVICO` de hoje;
  - `o registro guardado com quem saiu: ao reabrir, ele vem em sairamPorAfastamento`.
- [ ] **Passo 2:** rode e veja falhar. Implemente. Rode e veja passar.
- [ ] **Passo 3: mutações.** Prove que os testes pegam cada uma e desfaça:
  - sem `SEM_AFASTADO` em `deServicoNoHorario`;
  - o afastamento pelo dia de hoje, e não pelo dia da instrução;
  - a lista guardada sem a regra.
- [ ] **Passo 4:** commit.
  `git commit -m "6.181: nas Instruções, quem saiu por afastamento não está de serviço"`

### Tarefa 5: o quadro tracejado na lista de presença (skill frontend-design)

**Arquivos:**
- `apps/web/src/componentes/instrucoes/RegistrarInstrucao.tsx`:
  - o fim da lista de presença (linhas 146-158) ganha um `<li>` por pessoa de `sairamPorAfastamento`, sem caixa de marcar;
  - os números (linhas 65-67, 85, 92, 138 e 139) não contam essas pessoas. Eles já não contam, porque elas não estão em `d.lista`: confira com o teste;
  - as opções do adjunto (linhas 128-131) perdem o `nomeComAfastamento`.
- Testes: `apps/web/src/__testes__/instrucoes.test.tsx`. O teste da linha 163 (6.175.1) vira o do quadro.

**O desenho, do mockup** (`.vz-af-saiu`):
- o quadro tem a borda tracejada de 1 px em `border-encaixe`, o fundo `bg-passa` e um respiro de 6 px em cima, 10 px dos lados e 8 px embaixo;
- em cima vêm "(vago)", em itálico semibold, e `<guarnição> · <função>`, os dois em `text-pendencia`, com 13 px de corpo;
- embaixo vêm a seta vermelha de 14 px e "saiu <posto> <nome> (<tipo>)" em `text-apagado`, com o nome na condensada semibold de 15 px, riscado em vinho.

- [ ] **Passo 1: os testes que falham.**
  - `quem saiu por afastamento aparece no fim da lista, num quadro sem caixa de marcar, com "(vago)", a guarnição e a função e a linha "saiu"`;
  - `o quadro não conta nos militares, nos presentes nem nos ausentes`;
  - `quem saiu não está nas opções do adjunto`.
- [ ] **Passo 2:** rode e veja falhar. Implemente. Rode e veja passar.
- [ ] **Passo 3: confira no navegador,** a 1440 px e a 390 px, contra a peça "As Instruções" da prancha. Liste os desvios.
- [ ] **Passo 4:** commit.
  `git commit -m "6.181: nas Instruções, quem saiu por afastamento aparece no fim da lista, num quadro, sem contar"`

### Tarefa 6: as regras

**Arquivos:** `docs/negocio/regras/sistema-e-interface.md`:
- **RN-142,** onde hoje diz "O serviço mantido continua na vaga, que conta como ocupada, e leva a marca do tipo do afastamento (o tipo aparece para todos…)": passa a dizer "O serviço mantido continua na vaga e leva a marca do tipo do afastamento, para todos os níveis de acesso. Na Escala do mês, o tipo aparece entre parênteses ao lado do nome, e a vaga conta como ocupada. No PDF e na tela do Efetivo do dia e nas Instruções, a função aparece "(vago)", com a linha "saiu NOME (Tipo)" embaixo, e conta como vaga; nas Instruções, quem saiu não está de serviço (decisão do usuário de 13/12/2026, item 190). A Grade da Visualização mostra só "Afastado"."
- **RN-133,** na exceção de 12/12 (item 178): acrescente no fim "No Efetivo do dia e nas Instruções, o tipo vai na linha de quem saiu (item 190)."
- **Glossário** (`docs/negocio/glossario.md`): se houver verbete do serviço mantido ou da vaga, ajuste. Se não houver, nada muda.

- [ ] **Passo 1:** faça as mudanças.
- [ ] **Passo 2:** commit.
  `git commit -m "6.181: a RN-142 e a RN-133 com o afastado que saiu da função"`

## Para a VALIDAÇÃO (roteiro, 6 minutos; só militares fictícios, no Laboratório ou numa seção de teste)

Prepare a guarnição com um Chefe (mínimo 1) e mais duas funções. Lance um afastamento do tipo Curso para o Chefe no dia de hoje e escolha "Lançar e manter serviços". Ponha um outro militar entrando por permuta numa das outras funções.

1. **O PDF do Efetivo do dia:**
   - o Chefe aparece "(vago)" e, embaixo, a seta vermelha para baixo e "saiu", com o nome riscado e "(Curso)";
   - a graduação e a matrícula de quem saiu aparecem em cinza;
   - a permuta continua com as duas setas em vinho e "entrou por permuta".
2. **A tela do Efetivo do dia, na Visualização:**
   - o cartão mostra o mesmo, e o resumo do alto conta 1 vaga aberta e um militar a menos de serviço;
   - no celular, a matrícula da linha de quem saiu some.
3. **A vaga comum:** uma função sem ninguém continua "vaga", sem a linha de baixo.
4. **As Instruções:**
   - em Registrar a instrução, o Chefe não está na lista de presença nem nas opções do adjunto;
   - no fim da lista aparece o quadro tracejado com "(vago)", a guarnição e a função, e "saiu 3º Sgt NOME (Curso)";
   - os números de militares, presentes e ausentes não o contam.
5. **O resto continua igual:**
   - o Efetivo por dia da Confecção mostra o militar na função com o selo do tipo;
   - a Escala do mês da Visualização mostra o nome com "(Curso)";
   - a Grade mostra "Afastado".
6. **O quiz:** com o militar afastado, ele não entra na sala do quiz.
