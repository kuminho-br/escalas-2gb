# 6.314: acessibilidade pelo teclado (catálogos, dar função e a Grade pelas setas) — plano

> **Para quem executa:** use superpowers:executing-plans, tarefa por tarefa. Os passos usam caixas (`- [ ]`). Sonnet high executa; Opus medium revisa (só leitura). Telas: ative a skill de design front-end.

**Objetivo:** três telas passam a funcionar bem pelo teclado e com leitor de tela:
- as listas de catálogo das Configurações não perdem o foco ao desativar;
- dar função pelo teclado diz se a vaga serve antes de soltar e devolve o foco;
- a Grade se navega pelas setas, como numa planilha.

**Origem:** itens 37, 43 e 72 do pool da VALIDAÇÃO, decididos pelo usuário em 27/12/2026. O item 98, o leitor de tela no modo lote, sai resolvido pelo 72.

**Base:** a `main` de hoje. **Sem migração.** Só o site.

---

### Tarefa 1: o foco nas listas de catálogo (item 37)

**Arquivos:** a lista de catálogo das Configurações (`ListaDoCatalogo`, `apps/web/src/routes/_app/configuracoes.tsx:173-185`, ou o componente dela); teste em `apps/web/src/__testes__/configuracoes.test.tsx`.

**Regra:** depois de desativar um item com "Mostrar os desativados" desmarcada:
- o foco vai para o item seguinte da lista;
- se era o último, vai para o anterior;
- se a lista ficou vazia, vai para a caixa "Mostrar os desativados".

Com a caixa marcada, o item continua na lista, e o foco fica no botão dele (agora "Reativar"). Vale para todas as listas de catálogo das Configurações.

- [ ] Testes `desativarLevaAoSeguinte`, `desativarOUltimoLevaAoAnterior`, `listaVaziaLevaACaixa` e `comDesativadosOFocoFica`, vistos falhar. A mudança. **Commit** `6.314: o foco não se perde ao desativar um item do catálogo`.

### Tarefa 2: dar função pelo teclado (item 43)

**Arquivos:** `apps/web/src/componentes/dar-funcao/DarFuncao.tsx` (o mesmo componente do Efetivo por dia e da Escala do mês: `CardDaGuarnicao` e `DiaDaEscala`) e `apps/web/src/lib/dar-funcao.ts`; testes nos de `dar-funcao` que existem, ou em `apps/web/src/__testes__/dar-funcao-teclado.test.tsx`, novo.

**Regras:**
1. **Com o militar pego** (Enter ou Espaço na placa), o Tab anda só pelas vagas, as que servem e as que não servem. Cada vaga diz o que acontece, no nome acessível dela, com os textos exatos:
   - vaga livre e que serve: `Soltar aqui: <função>, <guarnição>`;
   - vaga ocupada e que serve: `Trocar com <posto nome>: <função>, <guarnição>`;
   - vaga que não serve: `Não cabe: <motivo>` (o motivo é o que a vaga já guarda; ex.: `pede CNH D`).
2. **Enter solta**; numa vaga que não serve, sai o recado de hoje, na área lida pelo leitor. **Esc cancela.** Shift+Tab anda para trás. O Tab sai das vagas só ao soltar ou ao cancelar.
3. **O foco depois:**
   - ao soltar, ele fica na placa do militar, já na vaga nova;
   - se foi troca, fica na placa de quem foi pego;
   - se cancelou, volta à placa de onde ele saiu.

   Se a tela recarregar a lista depois de gravar, o foco vai para a placa nova quando ela aparecer, sem pular para o topo.
4. Nada muda para o mouse nem para o arrastar.

- [ ] Testes `tabSoAndaPelasVagas`, `vagaDizOQueAcontece` (os três textos), `enterSolta`, `escCancelaEVolta`, `focoNaPlacaDepoisDeSoltar` e `focoNaPlacaDePegoNaTroca`, vistos falhar, nas duas telas. A mudança. **Commit** `6.314: dar função pelo teclado diz se a vaga serve e devolve o foco`.

### Tarefa 3: a Grade pelas setas (itens 72 e 98)

**Arquivos:** `apps/web/src/componentes/grade/TabelaDaGrade.tsx` e o que monta as células, o cabeçalho dos dias e a coluna dos militares; um gancho novo, `apps/web/src/lib/usar-grade-pelo-teclado.ts` ou parecido, para guardar a célula ativa e as teclas; testes em `apps/web/src/__testes__/grade-teclado.test.tsx`, novo.

**Regras (padrão "grid" da WAI-ARIA, com `tabindex` móvel):**
1. **A Grade é uma parada só do Tab.**
   - Ao entrar, o foco vai para a última célula visitada. Na primeira vez, vai para o dia de hoje do primeiro militar; se hoje não está no mês, para o dia 1.
   - O próximo Tab sai da Grade.
   - Os 31 botões dos dias, os militares e as células deixam de ser paradas próprias do Tab.
2. **As teclas:**
   - ← → ↑ ↓ andam uma célula, incluindo a linha dos dias (a primeira linha) e a coluna dos militares (a primeira coluna). A tela rola até a célula ficar à vista. As setas deixam de rolar a tabela sozinhas;
   - Home e End vão ao primeiro e ao último dia da linha. Ctrl+Home e Ctrl+End vão à primeira e à última célula. PgUp e PgDn andam uma tela de militares, ou seja, as linhas que cabem à vista;
   - Enter faz o mesmo que o clique: na célula, abre o painel do dia; no dia, marca o dia; no militar, abre a ficha; no modo lote, marca ou desmarca a célula. Espaço faz o mesmo que o Enter;
   - Esc fecha o painel ou a ficha e devolve o foco à célula de onde saiu.
3. **O que se vê e o que se ouve:**
   - a célula ativa tem contorno forte, com os tokens de foco do sistema de estilo, e não só cor;
   - o leitor lê o militar, o dia e o que há na célula: o serviço e o turno, ou "livre", ou "afastado: <tipo>";
   - no modo lote, a célula diz também "acesa" ou "apagada" (item 98);
   - a linha dos dias lê "dia <n>, <dia da semana>", e marcado ou não.
4. **O que não muda:** com o Resumo do dia aberto, ← → continuam trocando de dia. Com o painel do dia aberto, as teclas são as do painel, e a Grade não reage até ele fechar. O filtro, a busca e o mês continuam como paradas do Tab, fora da Grade. O mouse não muda.
5. **Desempenho:** a Grade tem centenas de células. A célula ativa é estado da Grade, e mudar de célula não pode remontar a tabela inteira. Use refs e foco direto, ou memo por linha. O teste de desempenho que a Grade já tiver continua passando.

- [ ] Testes, vistos falhar:
  - `umaParadaSoDoTab`;
  - `entraNoDiaDeHoje` e `voltaAUltimaVisitada`;
  - `setasAndam`, inclusive para a linha dos dias e a coluna dos militares;
  - `homeEndCtrl`;
  - `pgUpPgDn`;
  - `enterAbreOPainel`, `enterMarcaODia` e `enterAbreAFicha`;
  - `escVoltaACelula`;
  - `loteLeAcesaApagada`;
  - `resumoDoDiaGuardaAsSetas`.
- [ ] A mudança.
- [ ] Passam `grade*` e `grade-lote*`. **Commit** `6.314: a Grade se navega pelas setas, como uma planilha`.

---

## Foco da revisão

- O leitor de tela não lê a Grade inteira ao entrar: `role="grid"`, com `aria-rowcount` e `aria-colcount`, e o nome da Grade curto.
- Com a busca filtrando militares, a célula ativa que sumiu passa para a mais próxima que ficou, e o foco não vai para o `body`.
- Ao trocar de mês, a célula ativa vai para o mesmo militar, no dia 1 ou no dia de hoje.
- No celular, sem teclado, nada muda.
- Dar função: uma vaga que passa a servir ou a não servir enquanto o militar está pego (outra pessoa gravou) mostra o texto certo quando recebe o foco.

Antes de enviar: `pnpm test && pnpm typecheck && pnpm build:vercel` (por arquivo, se a suíte travar).
