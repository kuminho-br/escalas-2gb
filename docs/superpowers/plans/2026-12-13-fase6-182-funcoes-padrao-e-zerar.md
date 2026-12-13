# 6.182: as funções padrão do Pronto e o "Zerar escala"

> **Para quem executa:** use superpowers:executing-plans. Cada tarefa tem o seu ciclo de teste. Rode os testes por pacote, um de cada vez, e, antes de enviar a branch, `pnpm test && pnpm typecheck && pnpm build:vercel`.
> - **Telas (Tarefas 4 a 6):** ative também a skill `frontend-design:frontend-design`.
> - **Mockup aprovado (quase gabarito):** `docs/telas/refatoracao/escala-do-mes/funcoes-padrao.html`, com o `.css` e o `.js`. Abra no navegador: as peças respondem (abrir e fechar as equipes, trocar, salvar, descartar e zerar). Siga com fidelidade máxima e liste os desvios.

**Objetivo:** cada militar do Pronto ganha, por escala e mês, uma guarnição e uma função padrão. A pré-escala passa a pôr cada um na função padrão nos turnos A e B, em vez de deixar todos sem função. Ao lado de "Gerar pré-escala" entra "Zerar escala", para recomeçar o mês antes de ele começar.

**Origem:** item 196 do pool da VALIDAÇÃO, modelado com o usuário. O design da DESIGN foi aprovado por ele em 13/12/2026, **com urgência, como a próxima entrega**. A decisão está na linha de 13/12 "Funções padrão do Pronto e Zerar escala" em `docs/decisoes.md`. Os nomes do mockup são fictícios.

**Como está hoje** (`apps/api/src/escala/pre-escala.ts`):
- a pré-escala põe a equipe do dia nos turnos A e B do Pronto sem guarnição e sem função;
- só o mais antigo vai para a vaga do adjunto de dia (6.163, `vagasDoAdjunto`, linha 318);
- ela nunca move o que já está escalado, e quem foi removido não volta (`remocao`, linhas 216-224);
- toda alocação dela leva `origem = 'pre_escala'`. O expediente vai com `escala_id` nulo (`planejarExpediente`, linha 401).

**Branch:** `fase6-182-funcoes-padrao-e-zerar`. **Migração:** `0098_funcao_padrao.sql`. Se a main já tiver uma 0098, use o próximo número livre e avise a PLANEJAMENTO.

## O que o usuário decidiu (U) e o que ele aprovou junto com o desenho (P)

1. **O padrão (U/P):**
   - é por escala, unidade, mês e militar, com a guarnição e a função;
   - vale para os dois turnos do Pronto, A e B;
   - "Sem padrão" é a ausência de linha: o militar entra no turno sem função, como hoje;
   - só existe nas escalas com pré-escala (`distribuicao = 'pre_escala'`), nunca na dos oficiais.
2. **A cópia do mês anterior (U, 13/12):** acontece ao abrir e ao gerar.
   - Num mês sem padrões gravados, a janela abre com os do mês anterior e o aviso "Copiado de dezembro". Só grava em "Salvar padrões".
   - A pré-escala de um mês sem padrões gravados usa os do mês anterior.
   - Sem mês anterior, tudo começa "Sem padrão", fora a sugestão do adjunto, e a pré-escala funciona como hoje.
3. **A sugestão do adjunto (U, 13/12: só o dia 1):** em cada equipe, o mais antigo que não está afastado no dia 1 vem com o padrão do adjunto de dia e o selo "Sugestão: o mais antigo". O selo some quando a linha é trocada.
   - Na cópia, a sugestão é refeita: o padrão de adjunto copiado sai, e a sugestão do mês novo entra.
   - Quem tinha o adjunto copiado e está afastado no dia 1 fica "Sem padrão".
   - A função do adjunto e a guarnição dela são as de hoje (6.163): `configDoAdjunto` e a primeira guarnição da faixa que tem essa função.
4. **A pré-escala com o padrão (U/P):**
   - cada militar da equipe do dia entra na guarnição e na função padrão, nos dois turnos. **Ordem:** primeiro o adjunto, depois os outros, do mais antigo ao mais moderno;
   - quando o padrão não cabe, ele entra no turno sem função, e a prévia avisa. Nada bloqueia a gravação. Os motivos:
     - a guarnição não existe na faixa do turno: sem função só nesse turno;
     - a guarnição está inativa no dia, pela meta do dia (`metaDoDia`): sem função nesse dia;
     - a vaga está cheia: a composição chegou ao máximo, contando quem já está e quem a pré-escala acabou de pôr, ou alguém já ocupa a vaga;
     - a CNH não serve;
   - o que já está escalado nunca é movido. Gerar de novo põe na vaga padrão quem a pré-escala já tinha posto sem função (`origem = 'pre_escala'` sem guarnição), se agora couber;
   - **o adjunto padrão indisponível no dia ou no turno** (afastado, já escalado em outro lugar): só nesses dias, o próximo mais antigo da mesma equipe, disponível e com a CNH da vaga, vai para o adjunto, e a prévia avisa. A vaga padrão de quem assumiu fica sem ele nesses dias.
5. **As listas da janela (U):**
   - a guarnição: só as do Pronto nesta escala. A que só existe numa das faixas diz qual: `Salvamento (ABSA), só turno A`;
   - a função: só as da guarnição escolhida;
   - desligadas, com o motivo no texto da opção: `Motorista (pede CNH D)` e `Chefe (cheia, 1 de 1)`. O "cheia" conta os militares da mesma equipe com aquele padrão contra o máximo da composição;
   - trocar a guarnição limpa a função. Guarnição sem função conta como sem padrão.
6. **Zerar escala (U/P):**
   - **o que sai:** as alocações com `origem = 'pre_escala'` da escala, da unidade e do mês, inclusive as que já estão numa função, mais o expediente que a pré-escala desta escala lançou;
   - **as remoções do mês** dos serviços do Pronto e do expediente da escala são apagadas: na próxima pré-escala, quem foi removido volta;
   - **o que fica:** o que foi lançado à mão;
   - **as condições:** só em rascunho e antes de o mês começar (hoje, em Recife, antes do dia 1). Não há "Desfazer";
   - **quem pode:** o mesmo nível de "Gerar pré-escala" (`CADASTRO`). O mesmo vale para editar os padrões.
7. **O desenho (U):**
   - **a janela:** fica por cima da Escala do mês, com o fundo escurecido, modal como "Gerar pré-escala", mais larga (até cerca de 940 px). No celular ocupa a tela;
   - **as equipes:** são painéis que abrem e fecham, na ordem do ciclo, e dentro de cada uma os militares vêm do mais antigo ao mais moderno;
     - os painéis vêm fechados. Abre sozinho o da equipe que tem alguém sem padrão ou um aviso de CNH, com o motivo no cabeçalho (`2 sem padrão`, `1 aviso de CNH`);
     - o cabeçalho sempre diz `N militares, M com função padrão`;
   - **salvar:** tudo de uma vez, pela barra do pé. Fechar com mudanças pergunta antes.

## Decisões da PLANEJAMENTO (leves, listadas para o usuário)

- **A. A tabela:**

  ```
  funcao_padrao (
    escala_id, unidade_id, mes date, militar_id,
    guarnicao_id, funcao_id,
    primary key (escala_id, unidade_id, mes, militar_id)
  )
  ```

  - `mes` é o primeiro dia do mês. As FKs apagam em cascata com a escala e com o militar, e a guarnição e a função usam `on delete cascade` também.
  - A unidade entra na chave porque a escala desce para as unidades (6.98.5), como em `escala_estado`.
  - Fica auditada, como as outras do mês.
- **B. A equipe do militar no mês:** a do dia 1, pelo rastreio. Se ele só entra no Pronto depois, vale a do primeiro dia em que entra. Se ele muda de equipe no mês, o padrão é dele, e não da equipe: a pré-escala o põe no padrão nos dias da equipe nova.
- **C. Salvar grava o mês inteiro:**
  - o `PUT` recebe a lista completa e substitui as linhas do mês, numa transação;
  - salvar um mês "copiado" grava a cópia;
  - os padrões que não cabem (a guarnição ou a função que não é mais da escala) são recusados com 400 por militar, porque a janela não os deixa escolher.
- **D. Quem afasta, para a sugestão e para o "afastado no mês" da janela,** são os afastamentos que cobrem o dia 1 (para a sugestão) e os que tocam o mês (para a linha do militar). A linha mostra o tipo em minúsculas e as datas, por exemplo `férias de 1 a 15/1`. Com mais de um, separa com `; `.
- **E. O "Zerar escala" não apaga serviço de uma permuta vigente.** A alocação que está num `permuta_item` vigente fica e conta em "ficam". Em rascunho e antes do mês isso é raro, mas o `permuta_item` perderia a alocação sem aviso (`on delete set null`).
- **F. O "ficam" da confirmação** conta o que é da escala e do mês e não tem `origem = 'pre_escala'`.
  - O texto separa assim: `X de PJES` (serviço `pjes`), `Y diárias` (serviço `diaria`) e `Z trocas` (o resto lançado à mão), como no mockup. A parte com zero sai do texto.
  - Sem nada que fique, o quadro cinza não aparece.
- **G. "Nada para zerar"** quando o mês não tem nenhuma alocação `pre_escala` da escala e da unidade.
- **H. A Escala do mês ganha o que os botões precisam:** `EscalaDoMes.preEscala: { gerados: number; zerar: { pode: true } | { pode: false; motivo: string } }`, calculado na leitura (`montarEscalaDoMes`). Só vem nas escalas com pré-escala.
- **I. O link "Funções padrão" da prévia** fecha a prévia e abre a janela, como no mockup. Depois de salvar, a prévia não abre sozinha de novo.
- **J. Sem padrões no mês nem no anterior:** a pré-escala faz o que faz hoje, inclusive a regra do adjunto da 6.163. Basta um padrão gravado ou copiado para valer a regra nova.

## Global Constraints

- Nenhum dado real: testes só com nomes e matrículas fictícios, e a marca `de_teste` na API.
- **A CNH:** use a hierarquia do domínio (`pacotes/dominio/src/cnh.ts`: `cnhParaEscala`, `motivoDaCnh`), nunca uma tabela nova.
- **Os textos, exatos** (do mockup). Neles, `<mês>` é o mês em minúsculas, sem o ano (`janeiro`), e `<mês anterior>` é o do mês anterior.
  - **Os botões na barra:** `Funções padrão` (secundário) e `Zerar escala` (contorno vermelho), antes de `Gerar pré-escala`. Quem só consulta não os vê, e eles não aparecem na escala dos oficiais.
  - **Os motivos do "Zerar" desligado,** numa linha abaixo da barra:
    - `Só dá para zerar antes de o mês começar.`
    - `Só dá para zerar em rascunho. Esta escala já tem prévia.`
    - `Nada para zerar: a pré-escala ainda não foi gerada neste mês.`
  - **A janela:**
    - o título: `Funções padrão`;
    - a descrição: `<Escala>, <mês> de <aaaa>. A pré-escala põe cada militar nesta guarnição e nesta função nos turnos A e B do Pronto.`;
    - o aviso do alto: `Copiado de <mês anterior>. O que você mudar aqui vale só para <mês> e para esta escala.`. No primeiro mês: `Primeiro mês com funções padrão. Todos começam sem padrão, fora o adjunto de dia sugerido em cada equipe.`.
  - **O cabeçalho da equipe:**
    - `<n> militares, <m> com função padrão`;
    - os motivos: `1 sem padrão`, `<n> sem padrão`, `1 aviso de CNH` e `<n> avisos de CNH`.
  - **A linha do militar:**
    - o posto e o nome; embaixo, a matrícula, `CNH D` ou `sem CNH`, e o afastamento em âmbar;
    - o selo `Sugestão: o mais antigo`;
    - `Escolha a função, ou ele fica sem padrão.`;
    - `Pede CNH <X>; no cadastro ele tem <Y>. Entra sem função até você trocar.` (sem CNH: `no cadastro ele não tem CNH`).
  - **As listas:**
    - a guarnição: `Sem padrão`, depois `<nome> (<sigla>)`, e `, só turno <A|B>` quando for o caso;
    - a função: `Sem função` (desligada, sem guarnição), `Escolha a função`, `<função>`, `<função> (pede CNH <X>)` e `<função> (cheia, <n> de <máx>)`.
    - Os rótulos para leitor de tela: `Guarnição padrão de <posto> <nome>` e `Função padrão de <posto> <nome>`.
  - **A barra do pé:**
    - a conta: `Nenhuma mudança`, `1 mudança sem salvar` e `<n> mudanças sem salvar`;
    - os botões `Descartar` e `Salvar padrões`, os dois desligados sem mudança;
    - depois de salvar: o aviso `Padrões de <mês> salvos.`, e a janela fecha;
    - ao fechar com mudanças: `Sair sem salvar? As <n> mudanças se perdem.` (com uma: `A mudança se perde.`), com `Continuar editando` e `Sair sem salvar`.
  - **A prévia de "Gerar pré-escala":**
    - `Entram <n> serviços no turno do Pronto e <m> no expediente.`. A palavra muda de "militares" para "serviços";
    - `Na função padrão: <a>. Sem função: <b>, <c> deles de quem está sem padrão.`, com o link `Funções padrão`;
    - o quadro âmbar `Entram sem função, por estes motivos`, um item por motivo, com a contagem dos serviços:
      - `<Guarnição> não tem o turno <X>.`
      - `<Guarnição> está inativ<o|a> nos dias <d>.`
      - `Vaga já ocupada.`
      - `Sem a CNH.`
      
      O detalhe segue os exemplos do mockup.
    - embaixo, `Adjunto trocado`, com um item por trecho de dias: `Dias <d> a <d>: o <posto> <nome>, adjunto padrão da <equipe>, está afastado (<tipo>). O adjunto é o <posto> <nome>.`
  - **A confirmação de zerar:**
    - o título: `Zerar a escala de <mês>?`;
    - o texto: `<n> serviços gerados pela pré-escala saem, inclusive os que já estão numa função. As <r> remoções do mês são esquecidas: na próxima pré-escala, quem foi removido volta.`. Sem remoções, a segunda frase sai;
    - o quadro cinza: `Ficam os <k> serviços lançados à mão: <partes>.`;
    - os botões `Cancelar` e `Zerar escala`, este vermelho cheio;
    - depois de zerar: `Escala de <mês> zerada: <n> serviços saíram.`.
- **As regras mudam direto no texto,** sem "Adendo":
  - a regra da pré-escala e uma RN nova para as funções padrão e o zerar, na RN-144 (o contador vai para a RN-145);
  - o glossário ganha "Função padrão".
- Depois da migração, regenere o DER e acrescente a tabela na spec do esquema (`mes.md`).

## Review Focus

1. **O zerar não leva o que é à mão:** PJES, diárias, o que foi escalado com Escolher militar (`manual`) e a alocação de permuta vigente ficam. Os acúmulos das alocações que saem vão junto, em cascata.
2. **A vaga cheia na pré-escala** conta o que a própria pré-escala acabou de pôr no mesmo dia e turno, e não só o que já estava no banco. O mais moderno é quem fica sem função.
3. **O mês copiado:** a pré-escala de um mês sem padrões gravados usa os do mês anterior, com a sugestão do adjunto refeita. A sugestão nunca é a de quem está afastado no dia 1.
4. **O padrão que não cabe mais** (CNH perdida, guarnição tirada da escala) não quebra a janela nem a pré-escala. Aparece como aviso e entra sem função.
5. **"Antes de o mês começar"** é pelo dia de Recife. No último dia do mês anterior ainda dá para zerar o mês seguinte; no dia 1, não.

---

### Tarefa 1: a tabela e os padrões do mês (API)

**Arquivos:**
- Criar: `apps/api/banco/migracoes/0098_funcao_padrao.sql`, com a guarda de "só se não existe" (o padrão da 0097) e sem prefixo de esquema.
- Criar: `apps/api/src/escala/funcoes-padrao.ts`, com:
  - `padroesDoMes(c, escalaId, unidadeId, mes): Promise<PadroesDoMes>`, que devolve os gravados, ou os copiados do mês anterior com a sugestão refeita, ou só as sugestões;
  - `gravarPadroes(c, usuarioId, escalaId, unidadeId, mes, padroes)`.
- Rotas em `apps/api/src/escala/rotas.ts`, com o mesmo guarda e a mesma resolução de unidade da pré-escala (linhas 76-81), e 409 se a escala não é de pré-escala:
  - `GET /escalas/:id/mes/:mes/funcoes-padrao?unidade=`;
  - `PUT` no mesmo caminho.
- Contratos: `pacotes/contratos/src/funcoes-padrao.ts`. Tipos:

  ```ts
  PadroesDoMes = {
    mes; origem: 'gravado' | 'copiado' | 'primeiro'; copiadoDe: string | null;
    guarnicoes: { guarnicaoId; nome; sigla: string | null; turnos: ('A' | 'B')[];
                  funcoes: { funcaoId; funcao; maximo: number | null; cnhExigida: string | null }[] }[];
    equipes: { equipeId; nome; militares: {
      militarId; posto; nomeGuerra; matricula; cnh: string[]; afastamento: string | null;
      padrao: { guarnicaoId; funcaoId } | null; sugestao: boolean; avisoCnh: string | null }[] }[]
  }
  NovosPadroes = { padroes: { militarId; guarnicaoId; funcaoId }[] }
  ```

  Os militares vêm na ordem da antiguidade (`compararAntiguidade`), e as equipes na ordem do ciclo (`equipesDoCiclo`).
- Testes: `apps/api/test/funcoes-padrao.test.ts`.

- [ ] **Passo 1: os testes que falham.**
  - `sem padrões no mês nem no anterior: origem primeiro, todos sem padrão, fora a sugestão do adjunto de cada equipe`;
  - `a sugestão pula quem está afastado no dia 1`;
  - `mês sem padrões gravados copia o anterior, com copiadoDe e a sugestão refeita; quem tinha o adjunto e está afastado no dia 1 fica sem padrão`;
  - `o PUT grava o mês inteiro e o GET devolve origem gravado, sem sugestão`;
  - `o PUT recusa a guarnição que não é do Pronto da escala e a função que não é da guarnição` (400 por militar);
  - `o avisoCnh vem quando o padrão pede uma CNH que o militar não tem`;
  - `quem só consulta recebe 403; a escala dos oficiais recebe 409`;
  - `a guarnição que só existe numa faixa traz só aquele turno`.
- [ ] **Passo 2:** rode e veja falhar. Implemente. Rode e veja passar.
- [ ] **Passo 3: mutações.** Prove que os testes pegam cada uma e desfaça:
  - a sugestão sem olhar o afastamento;
  - a cópia sem refazer a sugestão;
  - o PUT que acrescenta em vez de substituir.
- [ ] **Passo 4:** regenere o DER, atualize a spec do esquema e faça o commit.
  `git commit -m "6.182: as funções padrão do mês (migração 0098), com a cópia do mês anterior e a sugestão do adjunto"`

### Tarefa 2: a pré-escala com as funções padrão (API)

**Arquivos:**
- `apps/api/src/escala/pre-escala.ts`, em `planejarPreEscala`:
  - lê `padroesDoMes` (Tarefa 1);
  - com padrões (gravados ou copiados), põe cada militar na vaga padrão por dia e turno, na ordem do adjunto primeiro e depois por antiguidade, com as quatro conferências (a faixa, a meta do dia, a vaga cheia contando o que acabou de planejar, e a CNH);
  - o adjunto indisponível passa para o próximo mais antigo da mesma equipe, só nesses dias;
  - sem padrões, faz o de hoje (decisão J);
  - as alocações `pre_escala` sem guarnição que agora cabem viram atualização, no padrão de `AtualizacaoDoAdjunto`.
- Use os helpers que já existem:
  - `guarnicoesPorFaixa` (`escala/leitura.ts:51`);
  - `metaDoDia` (`efetivo/meta.ts:47`);
  - `ocupantesDaFuncao` e `cabeMaisUm` (`escala/alocacoes.ts:59`);
  - `motivoDaCnh` (`dominio`).
- `pacotes/contratos/src/pre-escala.ts`, `PreviaDaPreEscala` ganha:
  - `naFuncaoPadrao: number`;
  - `semFuncao: { total: number; semPadrao: number }`;
  - `naoCouberam: { motivo: 'sem_o_turno' | 'inativa_no_dia' | 'vaga_ocupada' | 'cnh'; texto: string; servicos: number }[]`;
  - `adjuntoTrocado: string[]`.
- A gravação (`rotas.ts:106-150`) grava a guarnição e a função das linhas planejadas e as atualizações, na mesma transação e com a mesma trava de hoje.
- Testes:
  - `apps/api/test/pre-escala-funcoes-padrao.test.ts`, novo;
  - os de `pre-escala*.test.ts` continuam verdes sem padrões (decisão J).

- [ ] **Passo 1: os testes que falham.**
  - `cada militar da equipe do dia entra na guarnição e na função padrão nos turnos A e B`;
  - `a guarnição sem o turno B: sem função só no B, com o aviso sem_o_turno`;
  - `a guarnição inativa no dia pela meta: sem função nesse dia`;
  - `a vaga cheia conta o que a pré-escala acabou de pôr: o mais moderno fica sem função` (Review Focus 2);
  - `a vaga já ocupada à mão: sem função, com o aviso vaga_ocupada`;
  - `sem a CNH: sem função, com o aviso cnh` (Review Focus 4);
  - `o adjunto padrão afastado nos dias 18 a 22: o próximo mais antigo da equipe vai para o adjunto só nesses dias, e a prévia avisa`;
  - `mês sem padrões gravados usa os do mês anterior` (Review Focus 3);
  - `gerar de novo põe na vaga padrão quem a pré-escala tinha deixado sem função, e não move quem já está numa vaga`;
  - `a prévia conta naFuncaoPadrao e semFuncao com semPadrao`.
- [ ] **Passo 2:** rode e veja falhar. Implemente. Rode e veja passar, inclusive os testes antigos da pré-escala.
- [ ] **Passo 3: mutações.** Prove que os testes pegam cada uma e desfaça:
  - a vaga cheia sem contar o planejado;
  - o adjunto trocado o mês inteiro;
  - a ordem por antiguidade invertida;
  - ignorar a meta do dia.
- [ ] **Passo 4:** commit.
  `git commit -m "6.182: a pré-escala põe cada um na função padrão, e avisa quem entra sem função"`

### Tarefa 3: o Zerar escala (API)

**Arquivos:**
- `apps/api/src/escala/zerar.ts`, com:
  - `previaDoZerar(c, escalaId, unidadeId, mes): Promise<PreviaDoZerar>`;
  - `zerar(c, usuarioId, escalaId, unidadeId, mes): Promise<{ sairam: number }>`.
- `PreviaDoZerar` (em `pacotes/contratos/src/funcoes-padrao.ts`): `{ pode: boolean; motivo: string | null; saem: number; remocoes: number; ficam: { total; pjes; diarias; trocas } }`.
- Rotas, com o guarda da pré-escala:
  - `GET /escalas/:id/mes/:mes/zerar?unidade=`;
  - `POST` no mesmo caminho, que faz tudo numa transação, com a trava `pg_advisory_xact_lock` da pré-escala e o estado lido com `estadoParaAlterar`. Fora das condições, responde 409 com o motivo.
- O que sai e o que fica, pelas decisões 6, E e F. O expediente é o que a pré-escala desta escala lança: o mesmo serviço de `planejarExpediente`, `origem = 'pre_escala'`, `escala_id` nulo, mesma unidade e mês.
- `montarEscalaDoMes` (`escala/leitura.ts`) devolve `preEscala` (decisão H), e `EscalaDoMes` no contrato ganha o campo.
- Teste: `apps/api/test/zerar-escala.test.ts`.

- [ ] **Passo 1: os testes que falham.**
  - `zerar apaga as alocações pre_escala do mês, inclusive as que estão numa função, e o expediente da pré-escala, com os acúmulos`;
  - `zerar apaga as remoções do mês dos serviços da escala e do expediente`;
  - `ficam o PJES, a diária, o manual e a alocação de permuta vigente` (Review Focus 1);
  - `a prévia conta o que sai, as remoções e o que fica por tipo`;
  - `fora do rascunho: 409 com "Só dá para zerar em rascunho. Esta escala já tem prévia."`;
  - `no dia 1 do mês: 409 com "Só dá para zerar antes de o mês começar."; no último dia do mês anterior, passa` (Review Focus 5);
  - `sem nada da pré-escala: 409 com "Nada para zerar: a pré-escala ainda não foi gerada neste mês."`;
  - `a Escala do mês traz preEscala com gerados e o motivo`;
  - `quem só consulta: 403`.
- [ ] **Passo 2:** rode e veja falhar. Implemente. Rode e veja passar.
- [ ] **Passo 3: mutações.** Prove que os testes pegam cada uma e desfaça:
  - apagar também o `manual`;
  - não apagar as remoções;
  - o dia 1 contando como "antes";
  - apagar a alocação de permuta vigente.
- [ ] **Passo 4:** commit.
  `git commit -m "6.182: o Zerar escala, só em rascunho e antes de o mês começar"`

### Tarefa 4: a janela das funções padrão (site, skill frontend-design)

**Arquivos:**
- Criar: `apps/web/src/componentes/escala-do-mes/FuncoesPadrao.tsx`:
  - a janela modal (`@/componentes/ui/dialog`, como `GerarPreEscala.tsx`), mais larga, até cerca de 940 px; no celular, a tela inteira;
  - o aviso do alto;
  - as equipes em painéis que abrem e fecham (botões com `aria-expanded`), na ordem da API, fechados, com a abertura sozinha da decisão 7;
  - a linha de cada militar com duas listas nativas (`Selecao`) e as opções desligadas com o motivo no texto;
  - a linha mudada e não salva amarelada;
  - a barra do pé e a pergunta ao fechar (X ou Esc) com mudanças.
- `apps/web/src/api/escala-do-mes.ts`: `consultaFuncoesPadrao` e `gravarFuncoesPadrao`.
- Testes: `apps/web/src/__testes__/funcoes-padrao.test.tsx`.

O desenho vem do mockup: `funcoes-padrao.css`, nas classes `fp-jan*`, `fp-equipe`, `fp-mil`, `fp-quem`, `fp-fn`, `fp-barra`, `fp-selo`, `fp-falta`, `fp-copia` e `fp-cel`. Use os tokens do site (`estilo.css`), e não as cores do mockup, quando houver o equivalente.

- [ ] **Passo 1: os testes que falham.**
  - `as equipes vêm fechadas, e abre sozinha a que tem alguém sem padrão ou aviso de CNH, com o motivo no cabeçalho`;
  - `o cabeçalho diz N militares, M com função padrão`;
  - `a função fica desligada sem guarnição; trocar a guarnição limpa a função`;
  - `as opções sem CNH e cheias vêm desligadas com o motivo no texto`;
  - `a conta das mudanças, Descartar volta ao salvo e Salvar padrões manda a lista completa, fecha e avisa "Padrões de janeiro salvos."`;
  - `fechar com mudanças pergunta; Continuar editando mantém, Sair sem salvar fecha`;
  - `o selo de sugestão some quando a linha é trocada`;
  - `o aviso "Copiado de dezembro…" e o do primeiro mês`.
- [ ] **Passo 2:** rode e veja falhar. Implemente. Rode e veja passar.
- [ ] **Passo 3: confira no navegador,** com a API de mentira e dados fictícios, a 1440 px e a 390 px, contra a peça "A janela das funções padrão". Liste os desvios.
- [ ] **Passo 4:** commit.
  `git commit -m "6.182: a janela das funções padrão"`

### Tarefa 5: a barra, o Zerar e a prévia da pré-escala (site, skill frontend-design)

**Arquivos:**
- `apps/web/src/routes/_app/escala-do-mes.tsx`, na barra (linhas 149-177):
  - `Funções padrão` e `Zerar escala` entram antes de `Gerar pré-escala`, só com `!soConsulta` e nas escalas de pré-escala (`daPreEscala`, linha 68);
  - o motivo do zerar desligado vai numa linha abaixo da barra, vindo de `EscalaDoMes.preEscala`.
- Criar: `apps/web/src/componentes/escala-do-mes/ZerarEscala.tsx`:
  - o botão de contorno vermelho;
  - a confirmação (um alertdialog) com a prévia da Tarefa 3;
  - o aviso depois de zerar.
- `apps/web/src/componentes/escala-do-mes/GerarPreEscala.tsx`:
  - a descrição passa a dizer "cada um na sua função padrão";
  - a conta de serviços na função padrão, com o link `Funções padrão`, que fecha a prévia e abre a janela;
  - o quadro âmbar dos motivos e o "Adjunto trocado".
- Testes:
  - `apps/web/src/__testes__/zerar-escala.test.tsx`, novo;
  - os novos casos em `pre-escala.test.tsx`;
  - `so-consulta.test.tsx`: os botões novos não aparecem para quem só consulta.

- [ ] **Passo 1: os testes que falham.**
  - `os botões aparecem antes de Gerar pré-escala e não aparecem para quem só consulta nem na escala dos oficiais`;
  - `o Zerar desligado mostra o motivo abaixo da barra`;
  - `a confirmação mostra o que sai, as remoções e o que fica, e Zerar escala chama a API e avisa`;
  - `a prévia mostra a conta na função padrão, os motivos e o adjunto trocado; o link abre a janela`.
- [ ] **Passo 2:** rode e veja falhar. Implemente. Rode e veja passar.
- [ ] **Passo 3: confira no navegador,** a 1440 px e a 390 px, contra as peças "Os botões", "A prévia da pré-escala" e "Zerar escala". Liste os desvios.
- [ ] **Passo 4:** commit.
  `git commit -m "6.182: os botões Funções padrão e Zerar escala, e a prévia da pré-escala com a função padrão"`

### Tarefa 6: as regras, o glossário e a Ajuda

- A RN-144 nova, em `docs/negocio/regras/` (no arquivo da pré-escala e da escala do mês), com as decisões 1 a 6. O contador do LEIAME das regras vai para a RN-145.
- A regra da pré-escala de hoje passa a citar a função padrão.
- O glossário ganha "Função padrão".
- O texto da Ajuda `pre-escala` (`apps/web/src/lib/textos-iniciais.ts:159`) ganha uma frase sobre as funções padrão.
- [ ] Commit: `git commit -m "6.182: a RN-144, o glossário e a Ajuda da pré-escala"`

## Para a VALIDAÇÃO (roteiro, 10 minutos; só militares fictícios, no Laboratório ou numa seção de teste, num mês futuro em rascunho)

1. **Os botões:** na Escala do mês do Ordinário, `Funções padrão` e `Zerar escala` aparecem antes de `Gerar pré-escala`. Com uma conta que só consulta, eles não aparecem. Na escala dos oficiais, também não.
2. **O primeiro mês:**
   - abra `Funções padrão`. As equipes vêm fechadas, e cada uma abre sozinha, com `<n> sem padrão`;
   - o mais antigo de cada equipe, se não estiver afastado no dia 1, vem como adjunto de dia, com o selo `Sugestão: o mais antigo`.
3. **As listas:**
   - escolha uma guarnição e uma função; trocar a guarnição limpa a função;
   - um Motorista que pede uma CNH que o militar não tem aparece desligado, com `(pede CNH D)`;
   - uma função de vaga única já dada a outro da equipe aparece `(cheia, 1 de 1)`.
4. **Salvar:**
   - a barra conta as mudanças. `Descartar` volta ao que estava;
   - feche com mudanças: aparece `Sair sem salvar?`;
   - `Salvar padrões` fecha e avisa `Padrões de <mês> salvos.`.
5. **A pré-escala:**
   - gere a pré-escala. A prévia diz quantos entram na função padrão e lista os que entram sem função, por motivo;
   - grave. Cada um está na sua guarnição e função nos turnos A e B.
6. **O adjunto afastado:** com o adjunto padrão afastado alguns dias, a prévia mostra `Adjunto trocado`, e nesses dias o próximo mais antigo da equipe é o adjunto.
7. **O mês seguinte:** abra `Funções padrão` no mês seguinte. Aparece `Copiado de <mês>`.
8. **Zerar:**
   - `Zerar escala` mostra quantos serviços saem, as remoções e o que fica (PJES, diárias e o que foi lançado à mão);
   - confirme: aparece `Escala de <mês> zerada: <n> serviços saíram.`, e o que foi lançado à mão continua lá.
9. **O Zerar desligado:**
   - num mês com prévia lançada, o botão fica desligado com `Só dá para zerar em rascunho. Esta escala já tem prévia.`;
   - no mês atual, com `Só dá para zerar antes de o mês começar.`.
