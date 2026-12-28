import { artigoDaSigla, mesPorExtenso, type GradeDoMes, type GrupoDaGrade, type LinhaDaGrade, type MarcasDeNota } from 'contratos';
import { ChevronDown, ChevronRight, IdCard } from 'lucide-react';
import { Fragment, useCallback, useEffect, useRef, type ReactNode, type RefObject } from 'react';
import { afastadoNoMesTodo, afastamentoDoDia } from '@/lib/afastamento-na-grade';
import { hoje, somarDias } from '@/lib/meses';
import { NOME_JORNADA } from '@/lib/militares';
import type { FiltroDaLegenda } from '@/lib/resumo-do-dia';
import { CABECALHO_PRESO, COLUNA_PRESA_ESQUERDA, useSombraDaRolagem } from '@/lib/tabela-com-rolagem';
import { usarGradePeloTeclado, type PosicaoNaGrade } from '@/lib/usar-grade-pelo-teclado';
import { cn } from '@/lib/utils';
import { CotaDeSaldo } from '@/componentes/CotaDeSaldo';
import { dicaDaNota, FAIXA_DE_NOTA } from '@/componentes/militares/MarcaDeNota';
import { useEspiadaDasNotas } from './EspiadaDasNotas';
import { MarcaDeMotorista, marcaDeMotorista } from '@/componentes/grade/MarcaDeMotorista';
import { dicaDoRisco, situacaoDaBarraPjes } from '@/lib/barra-do-pjes';
import { BarraComparativa } from './BarraComparativa';
import type { EscolhaNaTabela } from '@/componentes/permutas/escolha-da-permuta';
import type { ModoDaTabela } from '@/componentes/permutas/ModoPermutas';
import type { LoteNaTabela } from './lote/lote';
import { CelulaDaGrade, SEM_LIGACAO, type LigacaoDoChoque } from './CelulaDaGrade';

const SIGLA_DO_DIA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const NOME_DO_DIA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];

/** Os maiores números das colunas, em toda a grade (a barra de cada militar compara com eles, mesmo com o filtro de equipes ligado). */
export function maximosDaGrade(grupos: GrupoDaGrade[]): { pjes: number; diarias: number } {
  const linhas = grupos.flatMap((g) => g.linhas);
  return { pjes: Math.max(0, ...linhas.map((l) => l.pjes)), diarias: Math.max(0, ...linhas.map((l) => l.diarias)) };
}

/**
 * Como o contorno do choque do dia `data` se liga aos vizinhos (6.83): o par de dias do choque (`paresDeChoque`) que é de dias vizinhos liga as duas células; se o outro dia fica fora
 * do mês (`diasDoMes` não o tem), o contorno fica aberto na borda. O par de dois dias não vizinhos, ou de um dia só, não liga nada.
 */
function ligacaoDoChoque(l: LinhaDaGrade, data: string, diasDoMes: Set<string>): LigacaoDoChoque {
  if (!l.choques.includes(data) || l.paresDeChoque.length === 0) return SEM_LIGACAO;
  const antes = somarDias(data, -1);
  const depois = somarDias(data, 1);
  const lado = (vizinho: string, tem: boolean) => (!tem ? null : diasDoMes.has(vizinho) ? ('liga' as const) : ('aberto' as const));
  return {
    anterior: lado(antes, l.paresDeChoque.some((p) => p.de === antes && p.ate === data)),
    seguinte: lado(depois, l.paresDeChoque.some((p) => p.de === data && p.ate === depois)),
  };
}

/** A linha clara à direita de cada dia, e uma mais forte à esquerda da segunda-feira (separa as semanas; no lugar da clara do domingo). */
function bordasDoDia(grade: GradeDoMes, i: number): string[] {
  const segunda = grade.dias[i]!.diaDaSemana === 1;
  const vesperaDeSegunda = grade.dias[i + 1]?.diaDaSemana === 1;
  return [segunda ? 'border-l border-l-grade-semana' : '', vesperaDeSegunda ? '' : 'border-r border-r-grade-linha'];
}

// A fronteira da rolagem (6.46 e 6.70; `lib/tabela-com-rolagem.ts`): entre o que fica preso e o que rola, uma linha de 3 px na cor `tinta`, contínua, e uma sombra ao rolar.
// Na Grade: à direita da coluna do militar, embaixo do cabeçalho (na largura toda) e, quando PJES e Diárias ficam presas (1440 px ou mais), à esquerda de PJES.
// As linhas de dentro (entre dias, entre militares, a de segunda-feira) continuam mais fracas que ela.
const FRONTEIRA_DO_MILITAR = COLUNA_PRESA_ESQUERDA;
const FRONTEIRA_DO_CABECALHO = CABECALHO_PRESO;
/** Na tela cheia do celular (6.70) a coluna do militar estreita para 112 px (7rem): o posto em cima do nome, sem a matrícula, e cabem seis dias de 44 px. */
const MILITAR_ESTREITO = 'max-md:w-28 max-md:min-w-28';
/** O fundo da faixa de cada equipe. */
const FUNDO_DA_FAIXA = 'bg-grade-faixa';
/** 6.314: a célula ativa da Grade (a que não é um botão: o cabeçalho "Militar", o nome sem ficha, o dia sem botão) tem o contorno forte do foco, por dentro, com o token de sempre. */
const FOCO_DA_CELULA = 'outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-tinta';

/** Quantos militares do grupo (as linhas que estão na tela) estão afastados no dia. */
const contarAfastadosHoje = (g: GrupoDaGrade, dia: string) => g.linhas.filter((l) => afastamentoDoDia(l.afastamentos, dia)).length;

/** O nome da equipe como a Grade o mostra: o grupo do expediente (chave `adm`) se escreve "ADM" (6.46). */
export const nomeDoGrupo = (g: Pick<GrupoDaGrade, 'chave' | 'nome'>) => (g.chave === 'adm' ? NOME_JORNADA.adm : g.nome);

/** PJES e Diárias: larguras fixas de verdade (w, min-w e max-w iguais; só w seria um mínimo) para as duas se empilharem presas à direita (right-16 = 4rem). */
const COLUNAS_FINAIS = [
  { nome: 'PJES', largura: 'w-16 min-w-16 max-w-16', direita: 'min-[1440px]:right-16', separador: 'min-[1440px]:border-l-3 min-[1440px]:border-l-tinta min-[1440px]:sombra-presa-dir' },
  { nome: 'Diárias', largura: 'w-16 min-w-16 max-w-16', direita: 'min-[1440px]:right-0', separador: '' },
] as const;
const CELULA_FINAL = 'border-b border-b-grade-linha px-2 py-1 min-[1440px]:sticky min-[1440px]:z-10';
/** O fundo da célula final: o da marca na linha escolhida; senão o da linha, com o de passar o mouse. */
const fundoDaFinal = (linhaMarcada: boolean) => (linhaMarcada ? FUNDO_DA_MARCA_NO_CABECALHO : 'bg-superficie group-hover:bg-grade-passa');

/** O fundo leve da marca (linha e coluna da célula escolhida) nas partes presas, que são opacas: o mesmo tom vinho, já misturado com o branco. */
const FUNDO_DA_MARCA_NO_CABECALHO = 'bg-grade-marca';

/**
 * A marca de motorista dá um passo de 2 px à direita ao passar o mouse na placa, ou com o foco nela (6.162); quem pede menos movimento não tem o passo. No Tailwind 4 o passo é a propriedade
 * `translate` (que `transform-none` não desliga): por isso ele só existe em `motion-safe`.
 */
const PASSO_DA_MARCA = 'motion-safe:group-hover/nome:translate-x-0.5 motion-safe:group-focus-visible/nome:translate-x-0.5';

/**
 * A patente e o nome. Quem é externo na unidade da linha leva a marca "Externo" depois do nome (6.121), e a primeira linha dele toma também a coluna da barra de saldo (o ícone da ficha fica no
 * canto): o nome comprido corta com reticências, e a marca fica inteira. O externo motorista (`comMarca`, 6.162) deixa essa coluna para a marca de motorista: o nome corta antes dela. Com as unidades juntas num grupo só ("Por equipe"), a marca leva a sigla de quem o trouxe (`trazidoPor`). Na tela cheia do
 * celular, onde
 * a matrícula não aparece, a patente e a marca dividem a primeira linha, e o nome fica embaixo.
 */
function PrimeiraLinha({ linha, cheia, apagado, trazidoPor, comMarca, className }: { linha: LinhaDaGrade; cheia: boolean; apagado: boolean; trazidoPor?: string; comMarca: boolean; className?: string }) {
  const externo = !!linha.externo;
  const patente = <span className="text-sm text-apagado">{linha.posto}</span>;
  return (
    <span data-nome-do-militar className={cn('col-start-1 row-start-1 flex items-baseline gap-1.5 whitespace-nowrap', externo && 'gap-1', externo && !comMarca && 'col-end-3 pr-4', className, cheia && 'max-md:row-span-2 max-md:flex-col max-md:items-start max-md:justify-center max-md:gap-0', externo && cheia && 'max-md:flex-row max-md:flex-wrap max-md:content-center max-md:items-baseline max-md:justify-start max-md:gap-x-1')}>
      {patente}
      <strong title={linha.nomeGuerra} className={cn('min-w-0 truncate text-[15px] leading-tight font-semibold', apagado && 'text-apagado', externo && cheia && 'max-md:order-last max-md:basis-full')}>{linha.nomeGuerra}</strong>
      {externo && (
        <span data-externo title={trazidoPor ? `Externo ${artigoDaSigla(trazidoPor)} ${trazidoPor}` : undefined} className="inline-flex shrink-0 divide-x divide-linha rounded-[4px] border border-linha font-cond text-[11px] leading-4 font-semibold text-apagado">
          <span className="px-[3px]">Externo</span>
          {trazidoPor && <span data-trazido-por className="px-[3px] text-tinta">{trazidoPor}</span>}
        </span>
      )}
    </span>
  );
}

/** A matrícula e, em quem é de fora da unidade (6.95), de onde ele é: "100001-1 · DA · ADM". Comprido demais, corta com reticências (o texto inteiro fica na dica). */
function SegundaLinha({ linha, cheia }: { linha: LinhaDaGrade; cheia: boolean }) {
  const texto = linha.origem ? `${linha.matricula} · ${linha.origem}` : linha.matricula;
  return <span className={cn('col-start-1 row-start-2 truncate text-xs text-apagado', cheia && 'max-md:hidden')} title={linha.origem ? texto : undefined}>{texto}</span>;
}

/**
 * A grade: uma linha por militar (o nome fica fixo à esquerda), uma coluna por dia, e no fim PJES e Diárias. `grupos` são os
 * que aparecem (o filtro de equipes já aplicado); `maximos` vêm da grade inteira.
 */
export function TabelaDaGrade({ grade, grupos, maximos, marcasDeNota, escolhida, aoEscolher, aoAbrirFicha, recolhidas, aoAlternar, cheia = false, permutas, escolha, lote, diaMarcado = null, aoMarcarDia, linkDoDia, semColunasFinais = false, filtro = null, posicao }: {
  /** Na tela cheia (6.70) a tabela ocupa quase a altura toda da janela. */
  cheia?: boolean;
  grade: GradeDoMes;
  grupos: GrupoDaGrade[];
  maximos: { pjes: number; diarias: number };
  /** as notas abertas das Escalas por militar (6.237, 6.249): a faixa vinho na borda da placa e a espiada ao parar o mouse; sem elas (ou com a rota falhando), a tabela é a de sempre */
  marcasDeNota?: MarcasDeNota;
  /** `linha`: a unidade da linha escolhida (o mesmo militar pode ter mais de uma linha, 6.121) */
  escolhida: { militarId: string; dia: string; linha?: string } | null;
  /** `unidadeId`: a unidade da linha (6.111): é nela que o militar é escalado */
  aoEscolher: (militarId: string, dia: string, unidadeId: string) => void;
  /** o modo Permutas (6.85): clicar numa célula com permuta a abre, e as outras não fazem nada */
  permutas?: ModoDaTabela;
  /** o dia marcado pelo clique no cabeçalho (6.89): a coluna toda leva o mesmo fundo da coluna da célula escolhida; sem `aoMarcarDia` o cabeçalho é só texto */
  diaMarcado?: string | null;
  aoMarcarDia?: (data: string) => void;
  /** sem `aoMarcarDia`, o dia do cabeçalho pode ser um link (6.159: na Grade da Visualização, leva ao Efetivo daquele dia); recebe o que o cabeçalho mostra */
  linkDoDia?: (data: string, dia: number, conteudo: ReactNode) => ReactNode;
  /** sem as colunas PJES e Diárias no fim (6.159: a Grade da Visualização não conta o voluntariado) */
  semColunasFinais?: boolean;
  /** o item da legenda que filtra a Grade (6.110) */
  filtro?: FiltroDaLegenda | null;
  /** 6.314: onde guardar a célula ativa quando a tela desmonta a tabela entre dois meses (a Grade geral); sem isto, ela vive com a tabela */
  posicao?: RefObject<PosicaoNaGrade | null>;
  /** a escolha dos dois serviços da permuta (6.85.1): os serviços viram botões, e a célula não abre o painel do dia */
  escolha?: EscolhaNaTabela;
  /** o lote (6.84): o estado de cada célula e o que o clique faz */
  lote?: LoteNaTabela;
  /** Clicar no militar (posto, nome e matrícula) abre a ficha dele, por cima da Grade. Sem ela (quem só consulta a unidade), o militar é só texto. */
  aoAbrirFicha?: (militarId: string) => void;
  /** As chaves das equipes recolhidas (só a faixa aparece) e o clique no nome da equipe. */
  recolhidas: Set<string>;
  aoAlternar: (chave: string) => void;
}) {
  // o dia de hoje, só no mês corrente; ao abrir, a tabela rola até ele uma vez (trocar o filtro ou atualizar os dados não rola de novo)
  const diaDeHoje = hoje();
  const temHoje = grade.dias.some((d) => d.data === diaDeHoje);
  const colunaDeHoje = useRef<HTMLTableCellElement>(null);
  const jaRolou = useRef(false);
  const sombra = useSombraDaRolagem();
  // 6.314: a Grade pelas setas (usar-grade-pelo-teclado.ts): a caixa é de dois donos (a sombra da rolagem e o teclado)
  const caixa = useRef<HTMLDivElement | null>(null);
  const refDaCaixa = useCallback((el: HTMLDivElement | null) => {
    caixa.current = el;
    sombra(el);
  }, [sombra]);
  const teclado = usarGradePeloTeclado(caixa, {
    guardarEm: posicao,
    ligado: !escolha,
    suspenso: !!escolhida || (!!permutas && permutas.aberta !== null),
    setasLateraisSaoDoResumo: diaMarcado !== null,
    colunaDeEntrada: grade.dias.some((d) => d.data === diaDeHoje) ? diaDeHoje : (grade.dias[0]?.data ?? ''),
  });
  const linhasDaGrade = 1 + grupos.length + grupos.reduce((n, g) => n + (recolhidas.has(g.chave) ? 0 : g.linhas.length), 0);
  // a espiada das notas (6.249): o cartão que abre ao parar o mouse no nome de quem tem a faixa (só no computador)
  const espiada = useEspiadaDasNotas({
    hoje: diaDeHoje,
    rotuloDe: (militarId, unidadeId) => {
      const l = grade.grupos.flatMap((g) => g.linhas).find((x) => x.militarId === militarId && x.unidadeId === unidadeId);
      return l ? `${l.posto} ${l.nomeGuerra}` : null;
    },
  });
  // com linhas de mais de uma unidade (as subordinadas juntas), o externo no grupo "Externos" diz quem o trouxe (6.121)
  const variasUnidades = new Set(grade.grupos.flatMap((g) => g.linhas.map((l) => l.unidadeId))).size > 1;
  // a linha escolhida é a da unidade dela; sem linha do militar nessa unidade (um endereço antigo), todas as dele
  const temALinha = !!escolhida?.linha && grupos.some((g) => g.linhas.some((x) => x.militarId === escolhida.militarId && x.unidadeId === escolhida.linha));
  const eAEscolhida = (l: LinhaDaGrade) => escolhida?.militarId === l.militarId && (!temALinha || l.unidadeId === escolhida.linha);
  /** a coluna marcada: a da célula escolhida e a do dia marcado no cabeçalho (podem ser duas) */
  const diasDoMes = new Set(grade.dias.map((x) => x.data));
  const colunaMarcadaDe = (data: string) => escolhida?.dia === data || diaMarcado === data;
  useEffect(() => {
    if (jaRolou.current || !temHoje || !colunaDeHoje.current) return;
    jaRolou.current = true;
    colunaDeHoje.current.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, [temHoje]);
  return (
    // a tabela rola nas duas direções dentro da própria caixa: assim o cabeçalho dos dias e a coluna "Militar" grudam nela (com
    // `overflow-x-auto` e a página rolando na vertical, o cabeçalho não tinha onde grudar). Vale também no celular. O `scroll-p*` deixa folga
    // para as partes presas (cabeçalho, coluna Militar e, a partir de 1440px, as duas colunas finais): a célula que rola à vista não para debaixo delas.
    <div ref={refDaCaixa} data-rolagem="grade" onKeyDown={teclado.aoTeclar} onFocus={teclado.aoFocar} onBlur={teclado.aoSairDoFoco} onMouseMove={marcasDeNota ? espiada.aoMover : undefined} onMouseLeave={marcasDeNota ? espiada.aoSair : undefined} onScroll={marcasDeNota ? espiada.aoEncerrar : undefined} onClickCapture={marcasDeNota ? espiada.aoEncerrar : undefined} className={cn(cheia ? 'max-h-[calc(100dvh-8rem)]' : 'max-h-[calc(100dvh-13rem)]', 'scroll-pt-16 scroll-pl-52 overflow-auto', !semColunasFinais && 'min-[1440px]:scroll-pr-32', cheia && 'max-md:scroll-pl-28')}>
      {espiada.cartao}
      <table role="grid" aria-rowcount={linhasDaGrade} aria-colcount={1 + grade.dias.length + (semColunasFinais ? 0 : COLUNAS_FINAIS.length)} aria-label={`Grade geral de ${mesPorExtenso(grade.mes)}`} className="w-full border-separate border-spacing-0 font-cond">
        <thead>
          <tr data-gl="dias">
            <th scope="col" data-gcelula="militar" className={cn('sticky top-0 left-0 z-30 min-w-[13rem] bg-superficie py-2 pr-3 pl-4 text-left text-sm font-medium text-apagado', FOCO_DA_CELULA, cheia && MILITAR_ESTREITO + ' max-md:pr-1 max-md:pl-2', FRONTEIRA_DO_MILITAR, FRONTEIRA_DO_CABECALHO)}>Militar</th>
            {grade.dias.map((d, i) => {
              const n = Number(d.data.slice(8));
              const fds = d.diaDaSemana === 0 || d.diaDaSemana === 6;
              const vinho = fds || Boolean(d.feriado);
              return (
                <th
                  key={d.data}
                  ref={d.data === diaDeHoje ? colunaDeHoje : undefined}
                  aria-current={d.data === diaDeHoje ? 'date' : undefined}
                  scope="col"
                  aria-label={`Dia ${n}, ${NOME_DO_DIA[d.diaDaSemana]}${d.feriado ? `, feriado: ${d.feriado}` : ''}`}
                  data-feriado={d.feriado ? '' : undefined}
                  data-fim-de-semana={fds ? '' : undefined}
                  data-coluna={d.data}
                  data-gcelula={aoMarcarDia ? undefined : d.data}
                  data-coluna-marcada={colunaMarcadaDe(d.data) ? '' : undefined}
                  title={d.feriado ?? undefined}
                  className={cn(!aoMarcarDia && FOCO_DA_CELULA, 'sticky top-0 z-20 min-w-12 px-px pt-2 pb-1.5 text-center text-[13px] font-medium text-apagado', 'bg-superficie', cheia && 'max-md:min-w-11', FRONTEIRA_DO_CABECALHO, colunaMarcadaDe(d.data) && FUNDO_DA_MARCA_NO_CABECALHO, ...bordasDoDia(grade, i))}
                >
                  {(() => {
                    const conteudo = (
                      <>
                        <span aria-hidden className={cn('block text-base font-semibold', vinho ? 'text-vinho-texto' : 'text-tinta')}>{n}</span>
                        <span aria-hidden className={cn(vinho && 'text-vinho-texto')}>{SIGLA_DO_DIA[d.diaDaSemana]}</span>
                        {d.feriado && <span aria-hidden data-ponto-feriado className="mx-auto mt-0.5 block size-1 rounded-full bg-vinho-texto" />}
                      </>
                    );
                    // o cabeçalho do dia é um botão que marca a coluna (6.89) e abre o resumo do dia (6.110)
                    return aoMarcarDia ? (
                      <button type="button" aria-label={`Marcar o dia ${n}`} aria-description={`${NOME_DO_DIA[d.diaDaSemana]}${d.feriado ? `, feriado: ${d.feriado}` : ''}`} data-gcelula={d.data} aria-haspopup="dialog" data-dia-do-resumo={d.data} aria-pressed={diaMarcado === d.data} onClick={() => aoMarcarDia(d.data)} className="block w-full cursor-pointer rounded px-px py-0.5 outline-none hover:bg-realce/[0.06] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-tinta">
                        {conteudo}
                      </button>
                    ) : linkDoDia ? (
                      linkDoDia(d.data, n, conteudo)
                    ) : (
                      conteudo
                    );
                  })()}
                </th>
              );
            })}
            {/* a partir de 1440px as duas colunas finais ficam presas à direita, empilhadas: Diárias e PJES (4rem cada) */}
            {!semColunasFinais && COLUNAS_FINAIS.map((c) => (
              <th key={c.nome} scope="col" className={cn('sticky top-0 z-20 bg-superficie px-2 pt-2 pb-1.5 text-center text-sm font-medium text-apagado min-[1440px]:z-30', FRONTEIRA_DO_CABECALHO, c.largura, c.direita, c.separador)}>{c.nome}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {grupos.map((g) => (
            <Fragment key={g.chave}>
              <tr data-grupo={g.chave} data-gl={`grupo:${g.chave}`}>
                {/* é uma célula comum, e não um cabeçalho de linha: o nome da equipe não é o nome de um militar. A faixa tem as mesmas colunas presas das linhas (a do militar e, a partir de 1440 px, PJES e Diárias): assim as fronteiras da rolagem a atravessam, contínuas */}
                <td className={cn('sticky left-0 z-10 min-w-[13rem] py-1.5 pr-3 pl-4 text-left', cheia && MILITAR_ESTREITO + ' max-md:pr-1 max-md:pl-2', FUNDO_DA_FAIXA, FRONTEIRA_DO_MILITAR)}>
                  <span data-nome-do-grupo className="flex items-center gap-2 whitespace-nowrap">
                    <span aria-hidden className="h-4 w-[3px] rounded-full bg-vinho-texto" />
                    <button type="button" data-gcelula="militar" aria-expanded={!recolhidas.has(g.chave)} aria-label={`${recolhidas.has(g.chave) ? 'Mostrar' : 'Recolher'} ${nomeDoGrupo(g)}`} onClick={() => aoAlternar(g.chave)} className="inline-flex items-center gap-1 rounded text-left hover:underline focus-visible:outline-2">
                      {recolhidas.has(g.chave) ? <ChevronRight className="size-4" aria-hidden /> : <ChevronDown className="size-4" aria-hidden />}
                      <strong className="text-[15px] font-bold text-tinta">{nomeDoGrupo(g)}</strong>
                    </button>
                    <span className="text-sm font-normal text-apagado">{g.linhas.length === 1 ? '1 militar' : `${g.linhas.length} militares`}</span>
                  </span>
                </td>
                <td colSpan={grade.dias.length} className={FUNDO_DA_FAIXA}>
                  {/* "2 afastados hoje" (6.70): só quando há, e só no mês corrente; fica à vista ao rolar (preso logo depois da coluna do militar) */}
                  {temHoje && contarAfastadosHoje(g, diaDeHoje) > 0 && (
                    <span data-afastados-hoje className={cn('sticky left-[calc(13rem+0.875rem)] inline-flex items-center gap-1.5 text-[13px] font-medium text-apagado', cheia && 'max-md:left-[calc(7rem+0.5rem)]')}>
                      <span aria-hidden className="inline-block h-[3px] w-4 rounded-sm bg-afastado" />
                      {contarAfastadosHoje(g, diaDeHoje) === 1 ? '1 afastado hoje' : `${contarAfastadosHoje(g, diaDeHoje)} afastados hoje`}
                    </span>
                  )}
                </td>
                {!semColunasFinais && (
                  <>
                    <td className={cn('min-[1440px]:sticky min-[1440px]:z-10', FUNDO_DA_FAIXA, COLUNAS_FINAIS[0].direita, COLUNAS_FINAIS[0].separador)} />
                    <td className={cn('min-[1440px]:sticky min-[1440px]:z-10', FUNDO_DA_FAIXA, COLUNAS_FINAIS[1].direita)} />
                  </>
                )}
              </tr>
              {(recolhidas.has(g.chave) ? [] : g.linhas).map((l) => {
                const linhaMarcada = eAEscolhida(l);
                // afastado em todos os dias do mês mostrado: o nome em tom apagado (quem dá para escalar é quem não está assim)
                const mesTodo = afastadoNoMesTodo(l.afastamentos, grade.dias.map((x) => x.data));
                const trazidoPor = l.externo && g.chave === 'outras' && variasUnidades ? l.unidadeSigla : undefined;
                // 6.162: quem tem a marca de motorista (do quadro, com B, C, D ou E)
                const marca = marcaDeMotorista(l);
                const comMarca = marca !== null;
                return (
                <tr key={`${l.unidadeId}|${l.militarId}`} data-gl={`${l.unidadeId}|${l.militarId}`} data-militar={l.militarId} data-unidade={l.unidadeId} data-linha-marcada={linhaMarcada ? '' : undefined} className={cn('group', linhaMarcada ? 'bg-vinho-texto/[0.06]' : 'hover:bg-realce/[0.03]')}>
                  <th scope="row" data-gcelula={aoAbrirFicha ? undefined : 'militar'} data-afastado-o-mes-todo={mesTodo ? '' : undefined} className={cn('sticky left-0 z-10 min-w-[13rem] border-b border-b-grade-linha p-0 text-left font-normal', !aoAbrirFicha && FOCO_DA_CELULA, cheia && MILITAR_ESTREITO, FRONTEIRA_DO_MILITAR, linhaMarcada ? FUNDO_DA_MARCA_NO_CABECALHO : 'bg-superficie group-hover:bg-grade-passa')}>
                    {/* a célula do nome é um botão só, da borda à borda (6.70): abre a ficha do militar. Ao passar o mouse, fundo vinho suave e o ícone da ficha no canto; no teclado, contorno por dentro.
                        A matrícula fica à esquerda e a barra da cota de saldo encostada à direita; sem barra (o Pronto), a matrícula fica no mesmo lugar. A barra leva o mês como `key`: voltar a um mês que a tela ainda guarda
                        entrega as mesmas linhas com outro valor, e sem a `key` toda barra com mais saldos piscaria de uma vez (o clarão é só de quem ganhou um saldo com a tela aberta, 6.144) */}
                    {aoAbrirFicha ? (
                      <button
                        type="button"
                        data-abrir-ficha
                        data-gcelula="militar"
                        aria-label={`Abrir a ficha de ${l.posto} ${l.nomeGuerra}${marcasDeNota?.[l.militarId] ? `, nota aberta: ${dicaDaNota(marcasDeNota[l.militarId]!, diaDeHoje)}` : ''}${l.externo ? ', externo' : ''}${trazidoPor ? ` ${artigoDaSigla(trazidoPor)} ${trazidoPor}` : ''}${marca ? `, motorista CNH ${marca.categoria}` : ''}`}
                        onClick={() => aoAbrirFicha(l.militarId)}
                        data-faixa-de-nota={marcasDeNota?.[l.militarId] ? '' : undefined}
                        className={cn('group/nome grid h-11 w-full cursor-pointer grid-cols-[minmax(0,1fr)_auto] grid-rows-[auto_auto] content-center gap-x-1.5 pr-3 pl-4 text-left outline-none hover:bg-vinho-texto/8 focus-visible:bg-vinho-texto/8 focus-visible:outline-2 focus-visible:outline-tinta focus-visible:-outline-offset-4', cheia && 'max-md:h-12 max-md:pr-1 max-md:pl-2', marcasDeNota?.[l.militarId] && FAIXA_DE_NOTA)}
                      >
                        <PrimeiraLinha linha={l} cheia={cheia} apagado={mesTodo} trazidoPor={trazidoPor} comMarca={comMarca} className="overflow-hidden" />
                        <SegundaLinha linha={l} cheia={cheia} />
                        {/* o canto de cima: o ícone da ficha (aparece ao passar o mouse ou com o foco) e, depois dele, a marca de motorista (6.162) */}
                        <span data-canto className={cn('col-start-2 row-start-1 flex min-h-4 items-center justify-end gap-1.5', cheia && 'max-md:row-span-2 max-md:flex-col max-md:items-end max-md:justify-center max-md:gap-[3px] max-md:self-center')}>
                          <IdCard aria-hidden data-icone-da-ficha className={cn('size-4 text-vinho-texto opacity-0 transition-opacity group-hover/nome:opacity-100 group-focus-visible/nome:opacity-100', cheia && 'max-md:hidden')} />
                          <MarcaDeMotorista linha={l} cheia={cheia} className={PASSO_DA_MARCA} />
                        </span>
                        {l.saldos && <span className={cn('col-start-2 row-start-2 self-center', cheia && 'max-md:hidden')}><CotaDeSaldo key={grade.mes} feitos={l.saldos.feitos} total={l.saldos.total} /></span>}
                      </button>
                    ) : (
                      <div data-faixa-de-nota={marcasDeNota?.[l.militarId] ? '' : undefined} className={cn('grid h-11 grid-cols-[minmax(0,1fr)_auto] grid-rows-[auto_auto] content-center gap-x-1.5 pr-3 pl-4 text-left', cheia && 'max-md:h-12 max-md:pr-1 max-md:pl-2', marcasDeNota?.[l.militarId] && FAIXA_DE_NOTA)}>
                        <PrimeiraLinha linha={l} cheia={cheia} apagado={mesTodo} trazidoPor={trazidoPor} comMarca={comMarca} />
                        <SegundaLinha linha={l} cheia={cheia} />
                        {comMarca && (
                          <span data-canto className={cn('col-start-2 row-start-1 flex min-h-4 items-center justify-end gap-1.5', cheia && 'max-md:row-span-2 max-md:flex-col max-md:items-end max-md:justify-center max-md:gap-[3px] max-md:self-center')}>
                            <MarcaDeMotorista linha={l} cheia={cheia} />
                          </span>
                        )}
                        {l.saldos && <span className={cn('col-start-2 row-start-2 self-center', cheia && 'max-md:hidden')}><CotaDeSaldo key={grade.mes} feitos={l.saldos.feitos} total={l.saldos.total} /></span>}
                      </div>
                    )}
                  </th>
                  {grade.dias.map((d, i) => {
                    const fds = d.diaDaSemana === 0 || d.diaDaSemana === 6;
                    const colunaMarcada = colunaMarcadaDe(d.data);
                    return (
                      <td
                        key={d.data}
                        data-fim-de-semana={fds ? '' : undefined}
                        data-feriado={d.feriado ? '' : undefined}
                        data-coluna={d.data}
                        data-coluna-marcada={colunaMarcada ? '' : undefined}
                        // 6.73: a coluna do fim de semana e do feriado não tem fundo (o dia vai só no cabeçalho); a marcada de vinho aparece
                        className={cn('border-b border-b-grade-linha px-px py-1', colunaMarcada && 'bg-vinho-texto/[0.06]', ...bordasDoDia(grade, i))}
                      >
                        <CelulaDaGrade
                          linha={l}
                          dia={Number(d.data.slice(8))}
                          data={d.data}
                          blocos={l.dias[d.data] ?? []}
                          choque={l.choques.includes(d.data)}
                          ligacao={ligacaoDoChoque(l, d.data, diasDoMes)}
                          escolhida={linhaMarcada && escolhida?.dia === d.data}
                          aoEscolher={(alocacaoId) => {
                            if (!permutas) return aoEscolher(l.militarId, d.data, l.unidadeId);
                            // o quadradinho clicado (6.231); sem ele, o primeiro serviço do dia que está numa permuta
                            const doPar = (l.dias[d.data] ?? []).filter((b) => !alocacaoId || b.alocacaoId === alocacaoId).map((b) => permutas.mapa.get(b.alocacaoId)).find(Boolean);
                            if (doPar) permutas.aoAbrir(doPar.id);
                          }}
                          permutas={permutas}
                          escolha={escolha}
                          lote={lote}
                          filtro={filtro}
                          afastado={afastamentoDoDia(l.afastamentos, d.data)}
                          foraDoVinculo={l.foraDoVinculo?.includes(d.data) ?? false}
                        />
                      </td>
                    );
                  })}
                  {!semColunasFinais && (
                    <>
                      <td className={cn(CELULA_FINAL, fundoDaFinal(linhaMarcada), COLUNAS_FINAIS[0].largura, COLUNAS_FINAIS[0].direita, COLUNAS_FINAIS[0].separador)}>{situacaoDaBarraPjes(l) === 'vazia' ? null : <BarraComparativa valor={l.pjes} maximo={maximos.pjes} {...(situacaoDaBarraPjes(l) === 'riscada' ? { riscada: true, dica: dicaDoRisco(l.pjes) } : {})} />}</td>
                      <td className={cn(CELULA_FINAL, fundoDaFinal(linhaMarcada), COLUNAS_FINAIS[1].largura, COLUNAS_FINAIS[1].direita)}><BarraComparativa valor={l.diarias} maximo={maximos.diarias} /></td>
                    </>
                  )}
                </tr>
                );
              })}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}
