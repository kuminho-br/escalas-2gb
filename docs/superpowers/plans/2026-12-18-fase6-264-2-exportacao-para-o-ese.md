# 6.264.2: a exportação da escala para o ESE

> **Para quem executa:** use superpowers:executing-plans e, nas telas, frontend-design:frontend-design. Sonnet high executa; Opus medium revisa (com o model explícito). Branch `fase6-264-2-exportacao-para-o-ese`, a partir da `main` **depois que a 6.264.1 estiver mesclada**, porque esta entrega usa o catálogo e as equivalências dela. Ao fim: push e resumo nas 8 partes à PLANEJAMENTO.

**Objetivo:** na Escala do mês, o escalante gera um script com as linhas da escala dentro. Ele cola o script no Console do ESE, já logado, e o script lança a escala na tela de Inclusão. O script nunca exclui nada.

**Fonte:** `docs/ideias/ese.md`, modelado pela CONCEPÇÃO com o usuário em 18/12/2026, com as decisões 5, 7, 8, 10, 11 e 12 e a seção "Para o plano". Leia o documento antes de começar.

## Decisões do usuário (no documento)

- **Onde se exporta:** por escala, na tela Escala do mês. Só a partir da prévia (prévia, publicada, retificada e remessada); o rascunho não exporta.
- **Duas exportações:** a **completa** e a **só a diferença**.
  - A diferença traz as linhas a **incluir**, que o script lança, e as linhas a **tirar**, que o script só lista: o escalante as tira à mão no ESE.
  - A diferença é calculada contra a última exportação daquela escala.
- **O que fica de fora:** tudo o que não tem equivalência, e a função marcada "só no Editar". Antes de gerar, a conferência mostra quantas linhas ficam de fora e por quê.
- **O script:** é um texto para copiar e colar, sem arquivo. Ele nunca exclui. Não guarda nem registra o `csrf_token` nem outro campo oculto do ESE.
- **Quem pode:**
  - exporta quem altera a escala (`CADASTRO` na unidade da escala);
  - vê o histórico quem vê a escala.

## Decisões da PLANEJAMENTO (pequenas, a conferir pelo usuário)

- **A exportação é da escala, do mês e da unidade.** O estado da escala é guardado por `(escala_id, mes, unidade_id)` (`escala_estado`, 6.98.4), então a exportação segue a mesma chave.
- **Os acúmulos (`alocacao_acumulo`) ficam de fora por enquanto**, contados na conferência com o motivo "acúmulo". Ainda não sabemos se o ESE aceita o mesmo militar em dois lugares do mesmo turno. É provisório.
- **A data da escala no ESE é o dia em que o turno começa** (`alocacao.data`). O 2º turno, das 20h às 08h, vai no dia em que começa. É provisório.
- **Nova exportação completa depois de uma anterior:** a tela avisa "O ESE já recebeu esta escala em <data>. A completa lança tudo de novo e pode repetir militares no ESE: prefira Só a diferença." Mesmo assim, deixa gerar.
- **A diferença supõe que o escalante tirou à mão o que a exportação anterior mandou tirar.** A tela diz isso ao lado da lista.
- **Modo ensaio ligado por padrão** no script (veja a Tarefa 3).

## Tarefa 1: banco e regras puras

**Migração `0118_exportacao_para_o_ese.sql`** (confira que a 0117 é a da 6.264.1):

- `ese_exportacao`:
  - `id uuid pk`;
  - `escala_id uuid not null references escala(id)`, `unidade_id uuid not null references unidade(id)`, `mes date not null check (extract(day from mes)=1)`;
  - `tipo text not null check (tipo in ('completa','diferenca'))`;
  - `estado_da_escala text not null`;
  - `feita_em timestamptz not null default now()`, `feita_por uuid not null references usuario(id)`;
  - `base_id uuid references ese_exportacao(id)`;
  - `incluir int not null`, `tirar int not null` (os totais, para o histórico ler sem as linhas).
- Índice em `(escala_id, mes, unidade_id, feita_em desc)`.
- `ese_exportacao_linha`:
  - `exportacao_id uuid not null references ese_exportacao(id) on delete cascade`;
  - `acao text not null check (acao in ('incluir','tirar'))`;
  - `dia date not null`;
  - `ome`, `ponto_base`, `grupo`, `lancamento`, `turno`, `categoria`, `funcao`, todas `text not null` (os textos do ESE copiados no momento);
  - `matricula text not null check (matricula ~ '^\d{7}$')`;
  - `alocacao_id uuid`, sem chave estrangeira (pode ficar órfã, como diz o documento).
- Índice em `exportacao_id`.
- Auditoria na `ese_exportacao` (`registrar_auditoria`). Na das linhas não: seriam mil linhas de auditoria por exportação.

**Regras puras**, em `pacotes/dominio/src/ese.ts`, com testes em `pacotes/dominio/test/ese.test.ts`:
- `type LinhaDoEse = { dia, ome, pontoBase, grupo, lancamento, turno, categoria, funcao, matricula }` e `chaveDaLinha(l): string` (todos os campos juntos).
- `type MotivoDeFora = 'ome' | 'ponto_base' | 'categoria' | 'turno' | 'sem_guarnicao' | 'guarnicao' | 'funcao' | 'so_no_editar' | 'acumulo'`.
- `montarLinhas(alocacoes: AlocacaoParaOEse[]): { linhas: (LinhaDoEse & { alocacaoId: string })[]; deFora: { alocacaoId: string; motivo: MotivoDeFora }[] }`.
  - `AlocacaoParaOEse` traz os textos já resolvidos ou `null`.
  - O primeiro motivo que falta, nesta ordem, decide: OME, ponto-base, categoria, turno, guarnição, lançamento, função, só no Editar.
  - A função conta como faltando também quando a marcação é de outro lançamento (a marcação antiga).
  - A matrícula perde o hífen: `123456-7` vira `1234567`.
  - As linhas saem ordenadas por dia, turno, grupo, lançamento, função e matrícula.
- `esperadoNoEse(cadeia: Exportacao[]): Set<string>`, com a cadeia vindo da mais antiga para a mais nova. A completa começa do zero com as suas `incluir`. A diferença soma as suas `incluir` e tira as suas `tirar` do que havia.
- `diferenca(esperado: Set<string>, atuais: LinhaDoEse[]): { incluir: LinhaDoEse[]; tirar: LinhaDoEse[] }`.

## Tarefa 2: a API

Os arquivos ficam em `apps/api/src/ese/` (`exportacao.ts`, `script.ts`, `rotas-da-exportacao.ts`). Registre as rotas em `rotas-do-sistema.ts`.

**A leitura das alocações** (`ese/exportacao.ts`): uma consulta só.
- Junte as alocações da escala, do mês e da unidade (`alocacao.escala_id`, `unidade_id`, `data` no mês) com `servico.ese_categoria_id`, `turno.ese_turno_id`, `guarnicao.ese_lancamento_id` (e o grupo pelo `pai_id`) e `guarnicao_funcao_ese`.
- O ponto-base vem da unidade da alocação. A OME vem da unidade mais próxima, começando pela própria, que tiver `ese_ome_id`, pelo `caminho` (ltree); sem tipo fixo (ver "Ajustes depois da 6.264.1").
- Os textos vêm de `ese_item.nome`, mais a marca `so_no_editar` e a matrícula do militar.
- Os acúmulos da escala no mês entram como `deFora` com o motivo `acumulo`.

**Rotas:**
- `GET /api/escalas/:id/mes/:mes/ese/conferencia?tipo=completa|diferenca`. Permissão: `unidadeDoMes` e `exigirPapel(CADASTRO)`.
  - O rascunho é 409: `Lance a prévia antes de exportar para o ESE.`
  - Devolve `ConferenciaDoEse`:
    - `incluir` e `tirar` (os totais);
    - `deFora: { motivo, quantidade }[]`;
    - `faltando: { cadastro: 'unidade'|'servico'|'turno'|'guarnicao'|'funcao', id, nome, campo, onde }[]`. São os cadastros que a escala usa e que estão sem equivalência; `onde` é o caminho da tela (`/servicos/<id>`, `/guarnicoes/<id>`, `/estrutura?...`);
    - `anterior: { em, por, tipo } | null`;
    - `avisoDaCompleta: string | null`.
- `POST /api/escalas/:id/mes/:mes/ese/exportacoes` com `{ tipo, ensaio: boolean }`. Mesma permissão.
  - Grava a exportação e as linhas numa transação. Use a mesma trava compartilhada do estado (`estadoParaAlterar`), para não exportar no meio de uma publicação.
  - Devolve `{ id, script, incluir, tirar: LinhaDoEse[] }`.
  - **Não grava nada se não houver linha a incluir nem a tirar.** Nesse caso é 409: `Nada mudou desde a última exportação.`
  - É uma gravação de verdade (cria o histórico): fica fora da `SO_LE_OU_CONTA`.
- `GET /api/escalas/:id/mes/:mes/ese/exportacoes`: o histórico, para quem lê a escala (`exigirLeituraDaEscala`). Cada item traz `{ id, tipo, em, por, estadoDaEscala, incluir, tirar }`.
- `GET /api/ese/exportacoes/:id`: as linhas de uma exportação e o script de novo (para copiar outra vez). Permissão: `CADASTRO` na unidade da exportação. Gera o mesmo script, a partir das linhas gravadas.
- Contratos em `pacotes/contratos/src/ese.ts`: `ConferenciaDoEse`, `ExportacaoDoEse`, `ItemDoHistoricoDoEse`, `LinhaDoEse`.
- Varredura de "só consulta" (`apps/api/test/so-consulta.test.ts`): o histórico entra na lista de leituras; a conferência e o `GET /api/ese/exportacoes/:id` são de quem altera.

**Testes da API**, em `apps/api/test/ese-exportacao.test.ts` (PGlite, fictícios, `de_teste`):
- Rascunho: a conferência e o POST dão 409.
- Prévia com tudo marcado: a completa traz uma linha por alocação, com a matrícula sem hífen e os textos do catálogo.
- Cada motivo de fora é contado: serviço sem categoria, turno sem turno do ESE, guarnição sem lançamento, função sem marca, função "só no Editar", seção sem ponto-base, acúmulo.
- `faltando` lista o serviço sem categoria com o caminho `/servicos/<id>`.
- **Diferença:**
  - exporte a completa;
  - tire um militar e escale outro;
  - a diferença dá 1 a incluir e 1 a tirar;
  - exporte de novo sem mudar nada: 409 "Nada mudou".
- **A cadeia:** completa → diferença → diferença. A terceira compara com o esperado depois das duas.
- A linha gravada guarda o texto do catálogo: renomear o item depois não muda a linha antiga, e a próxima diferença passa a ter o item a tirar com o nome velho e a incluir com o novo.
- O escalante de outra seção recebe 403; quem só consulta vê o histórico e recebe 403 no POST.

## Tarefa 3: o script do Console (`apps/api/src/ese/script.ts`)

`gerarScript(linhas: LinhaDoEse[], opcoes: { ensaio: boolean; geradoEm: string; escala: string }): string` devolve um texto JavaScript que se basta: uma IIFE, sem bibliotecas, com as linhas em `JSON.stringify` dentro.

**Tudo o que depende da tela do ESE é provisório.** Ainda não conhecemos o DOM da Inclusão (Scriptcase). Deixe cada trecho assim marcado com `// PROVISÓRIO (tela do ESE)` e junte todos num objeto `TELA` no começo do script: os rótulos procurados, o texto dos botões, como achar a tabela da confirmação. Assim, no primeiro uso real com o usuário, o ajuste muda só esse objeto.

**O comportamento:**
- **Blocos:** as linhas se agrupam por OME, Ponto Base, Grupo, Lançamento, Turno e dia. Cada bloco lista os militares com a matrícula, a categoria e a função.
- **As listas** se acham **pelo rótulo visível** (o texto do `label` ou da célula ao lado) e a opção **pelo texto**: sem acento, sem espaço sobrando, em maiúsculas, com comparação exata. **Nunca por id fixo.**
  - Depois de escolher, o script dispara `change` e espera a próxima lista da cascata ter a opção esperada, com espera de até 10 s.
  - Se não aparecer: `console.error('Bloco 3 de 42 (05/01, 1º TURNO, INCÊNDIO › UNIDADE TÁTICA DE INCÊNDIO): a lista "Função Operacional" não tem "CHEFE DE GRUPO".')` e para.
- **A conferência antes de gravar:** na tela "Confirmar Inclusão", o script lê a lista mostrada e compara com o bloco (matrícula, categoria e função). Só clica em confirmar se bater exatamente. Se não bater, mostra num `console.table` o que sobra e o que falta, e para.
- **Nunca exclui:** a única função que clica (`clicar(el)`) recusa um elemento cujo texto ou `value` tenha `excluir`, `apagar`, `remover` ou `deletar`, e para com um erro.
- **Campos ocultos:** o script não lê, não copia e não mostra nenhum `input[type=hidden]`, nem o `csrf_token`. O formulário do ESE manda esses campos sozinho. O texto do script não contém `csrf` nem `hidden`; há um teste para isso.
- **Modo ensaio** (`const ENSAIO = true`, ligado por padrão; a tela deixa desligar): preenche o primeiro bloco, chega à "Confirmar Inclusão", confere e para **sem confirmar**, com `console.info('Ensaio: o bloco 1 foi preenchido e conferido. Nada foi gravado. Gere de novo sem o ensaio para lançar.')`.
- **Retomar:** `const COMECAR_NO_BLOCO = 1` fica no alto do script. Cada bloco confirmado escreve `ese-2gb:<id da exportação>:ultimo-bloco` no `sessionStorage` (só o número). Ao rodar de novo, o script pergunta pelo Console (`console.info`) e continua do bloco seguinte.
  - É provisório: se a confirmação recarregar a página, o script para, e o escalante cola de novo.
- **Mensagens claras em português no Console:** o começo (`Escala X, gerado em Y: 42 blocos, 980 militares`), cada bloco (`Bloco 3 de 42…`), o fim (`Pronto: 42 blocos lançados.`) e cada parada, com o número do bloco para retomar.

**Testes do script**, em `apps/api/test/ese-script.test.ts`, com jsdom (ou `happy-dom`, o que o projeto já usar) e uma página falsa da Inclusão em `apps/api/test/fixtures/ese-inclusao.html`: rótulos, listas em cascata, uma tabela de confirmação e botões. Use só nomes e matrículas fictícias.
- Com ensaio: o primeiro bloco é preenchido e o botão de confirmar não é clicado.
- Sem ensaio: dois blocos são confirmados, e o `sessionStorage` guarda o último.
- A opção que falta na cascata para o script com a mensagem do bloco.
- A confirmação que não bate não clica, e o script mostra a diferença.
- Um botão "Excluir" no caminho nunca é clicado.
- O texto gerado não contém `csrf` nem `hidden`.
- 1.000 linhas geram um script com menos de 300 KB.

## Tarefa 4: a tela

**A barra da Escala do mês** (`apps/web/src/routes/_app/escala-do-mes.tsx`, perto de "Funções padrão" e "Zerar escala"):
- Entra o botão "Exportar para o ESE".
- No rascunho, fica desligado, com o motivo numa linha abaixo (no padrão do Zerar): `Lance a prévia antes de exportar para o ESE.`
- Quem só consulta não vê o botão, mas vê o link "Exportações para o ESE" (o histórico), quando houver alguma.

**O painel** `apps/web/src/componentes/escala-do-mes/ExportarParaOEse.tsx` (Dialog, como o `GerarPreEscala`):
1. **Escolha:** "Só a diferença" (o padrão quando já houve exportação) ou "Completa" (o padrão na primeira), mais a caixa "Modo ensaio: preencher o primeiro bloco e parar antes de gravar", marcada.
2. **Conferência**, que lê a `conferencia`:
   - "Vão ao ESE: N militares em M blocos" (na diferença: "Incluir: N · Tirar à mão: K");
   - "Ficam de fora: X", aberto por motivo em texto simples (por exemplo "12 sem função do ESE na guarnição");
   - a lista do que falta marcar, com o link para cada cadastro;
   - o aviso da completa, quando houver.
3. **"Gerar o script"** faz o POST e mostra:
   - o script num `textarea` só de leitura, com o botão "Copiar o script" (`navigator.clipboard.writeText`; se falhar, seleciona o texto);
   - os passos, curtos: abrir a tela de Inclusão do ESE; F12; Console; na primeira vez, digitar "permitir colar"; colar; Enter;
   - a tabela "Tirar à mão no ESE" com as linhas `tirar` (dia, turno, guarnição, função e matrícula) e o lembrete: "A próxima diferença conta que estas linhas foram tiradas."
4. **Aba "Histórico"**: data, quem, tipo, estado da escala, incluídos e tirados. Quem altera a escala tem "Copiar o script de novo" em cada linha.

- A cliente fica em `apps/web/src/api/ese.ts` (a mesma da 6.264.1). A conferência é GET.
- Nenhuma leitura nova usa POST, então a `SO_LE_OU_CONTA` de `apps/web/src/api/cliente.ts` não muda. O POST da exportação é uma gravação e emite o aviso entre abas normalmente.

**Testes do site**, em `apps/web/src/__testes__/ese-exportacao.test.tsx`:
- No rascunho, o botão fica desligado com o motivo; na prévia, liga.
- A conferência mostra os totais, o que fica de fora por motivo e o link do que falta.
- "Gerar o script" mostra o texto, e "Copiar o script" chama o clipboard.
- A diferença mostra a tabela "Tirar à mão no ESE".
- Quem só consulta não vê o botão e vê o histórico.

## Documentação (no mesmo PR)

- A RN seguinte à da 6.264.1 (confira em `docs/negocio/regras/LEIAME.md`; deve ser a RN-173): a exportação para o ESE, o que fica de fora, a diferença contra a última exportação e o script que nunca exclui.
- Uma linha em `docs/decisoes.md` (com as 3 colunas, de 18/12/2026), com os provisórios: os acúmulos de fora, a data do turno da noite e o modo ensaio por padrão.
- Um passo a passo curto para o escalante, em `docs/telas/exportar-para-o-ese.md`, sem dado real.

## Antes de enviar

`pnpm test && pnpm typecheck && pnpm build:vercel`. **Não aplique a migração no banco real**: quem aplica é a PLANEJAMENTO, depois do deploy.

## Para a revisão (Opus)

- **A cadeia da diferença:** completa → diferença → completa → diferença tem que dar o esperado certo. A completa recomeça do zero.
- O POST da exportação, rodado duas vezes ao mesmo tempo, não grava duas exportações sobre a mesma base que se contradizem. Trave por `(escala, mês, unidade)` na transação.
- O script não clica em nada fora da função `clicar`, e a `clicar` não deixa passar texto de exclusão (com acento e sem acento).
- O script não lê campo oculto, nem por `form.elements`, nem por `FormData`.
- A leitura das alocações é uma consulta só, sem N+1 por alocação (o tráfego do banco importa: veja a 6.263).
- O mês com mil alocações gera a conferência em menos de 1 s no PGlite.

## Ajustes depois da 6.264.1 (PR #787, mesclada em 18/12)

- **OME e Ponto-base sem tipo fixo.** Na 6.264.1 caiu a restrição por tipo da unidade (o teste `nada-preso-ao-tipo` proíbe comparar o tipo da unidade com um valor fixo). A exportação usa:
  - o **Ponto-base** marcado na própria unidade da escala;
  - a **OME** marcada na unidade de cima mais próxima que tiver uma, começando pela própria unidade.

  Sem um dos dois, nada da escala vai, e a conferência diz o que falta e onde marcar. Onde este plano diz "a OME do GB", vale esta regra. Teste: OME marcada só no GB, escala da 1ª SB, as linhas levam a OME do GB; OME também na própria seção, vale a da seção.
- **PUT das funções do ESE da guarnição** (`/api/guarnicoes/:id/funcoes-ese`): passa a mudar só as funções que vierem no corpo (uma por vez, no site), sem trocar a lista inteira. Assim duas pessoas na mesma guarnição não apagam a marca uma da outra. Para tirar a marca de uma função, o corpo traz essa função com `eseFuncaoId: null`. Teste: duas gravações seguidas de funções diferentes, vindas de "abas" diferentes, mantêm as duas.
- A marca antiga (de outro lançamento) conta como faltando na conferência, como já diz o plano.
