import type { BlocoDaGrade, LinhaDaGrade } from 'contratos';
import { useLayoutEffect, useRef } from 'react';
import { motivoDoQueNaoVeio, type EscolhaNaTabela } from '@/componentes/permutas/escolha-da-permuta';
import type { ModoDaTabela } from '@/componentes/permutas/ModoPermutas';
import { MarcaDePermuta } from './MarcaDePermuta';
import type { LoteNaTabela } from './lote/lote';
import { type AfastamentoDoDia, dicaDoAfastamento } from '@/lib/afastamento-na-grade';
import { estiloDaCor, estiloDaPrevia } from '@/lib/cores';
import { passaNoFiltro, type FiltroDaLegenda } from '@/lib/resumo-do-dia';
import { cn } from '@/lib/utils';

/** O texto do serviço de outra unidade (6.96): a marca, a dica e o nome acessível dizem o mesmo. 6.111: "em rascunho" quando a escala de lá não está publicada; na Visualização, "em prévia" (6.159). */
export const textoDeOutraUnidade = (b: BlocoDaGrade) => `Escalado em outra unidade: ${b.servico.nome} ${b.letra} (${b.deOutraUnidade?.unidadeSigla ?? ''})${b.deOutraUnidade?.emRascunho ? ', em rascunho' : b.previa ? ', em prévia' : ''}`;

/** O traço do afastado é o registro do item "Afastado": com outro item filtrando, fica claro (6.110). */
const tracoForaDo = (filtro: FiltroDaLegenda | null) => filtro && filtro.tipo !== 'afastado' && 'opacity-20';

/** O nome acessível da célula: "SD ALFA, dia 12: Pronto A, JES A, choque, afastado: Férias"; na Grade da Visualização, o serviço de escala em prévia: "JES B em prévia" (6.159). */
export function nomeDaCelula(l: Pick<LinhaDaGrade, 'posto' | 'nomeGuerra'>, dia: number, blocos: BlocoDaGrade[], choque: boolean, afastado?: string | null): string {
  const o = blocos.length ? blocos.map((b) => (b.deOutraUnidade ? textoDeOutraUnidade(b) : `${b.servico.nome} ${b.letra}${b.previa ? ' em prévia' : ''}`)).join(', ') : 'sem serviço';
  return `${l.posto} ${l.nomeGuerra}, dia ${dia}: ${o}${choque ? ', choque' : ''}${afastado ? `, afastado: ${afastado}` : ''}`;
}

/**
 * Como o contorno do choque desta célula se liga às vizinhas (6.83): `liga` é o dia vizinho dentro do mês, com o mesmo choque (as duas células ficam num contorno só); `aberto` é o
 * dia vizinho fora do mês (o contorno fica aberto na borda); `null`, sem ligação.
 */
export type LigacaoDoChoque = { anterior: 'liga' | 'aberto' | null; seguinte: 'liga' | 'aberto' | null };
export const SEM_LIGACAO: LigacaoDoChoque = { anterior: null, seguinte: null };

/**
 * O contorno vermelho do choque, num pseudo-elemento por cima de tudo. Ligado a um vizinho, perde a borda desse lado (e o da esquerda atravessa o vão até a célula vizinha, a linha entre
 * as colunas, a de segunda-feira inclusive), de modo que os dois lados formam um contorno só. Aberto na borda do mês, só perde a borda.
 */
const contornoDoChoque = (l: LigacaoDoChoque) =>
  cn(
    "after:pointer-events-none after:absolute after:inset-0 after:z-20 after:rounded after:border-2 after:border-alerta after:content-['']",
    l.anterior && 'after:rounded-l-none after:border-l-0',
    l.seguinte && 'after:rounded-r-none after:border-r-0',
    l.seguinte === 'liga' && 'after:-right-[3px]',
  );

/**
 * Um dia de um militar: um quadrado por serviço, na cor do serviço, com a letra do turno, em ordem de início (o expediente do Adm é o
 * serviço Expediente lançado pela pré-escala, 6.71: um quadrado como os outros). O choque é um contorno vermelho. O afastado (6.70) é um tracejado âmbar no meio da célula, por trás dos quadrados, com o tipo escrito no primeiro dia do
 * período e, na dica, o período inteiro. A célula é um botão: clicar abre o painel do dia daquele militar.
 */
export function CelulaDaGrade({ linha, dia, data, blocos, choque, ligacao = SEM_LIGACAO, escolhida, aoEscolher, afastado, permutas, escolha, lote, foraDoVinculo = false, filtro = null }: {
  linha: LinhaDaGrade;
  dia: number;
  /** 'aaaa-mm-dd': para devolver o foco a esta célula quando o painel do dia fechar */
  data: string;
  blocos: BlocoDaGrade[];
  choque: boolean;
  /** como o contorno do choque se liga aos dias vizinhos (6.83); sem choque, não importa */
  ligacao?: LigacaoDoChoque;
  escolhida: boolean;
  /** `alocacaoId`: o quadradinho clicado (6.231, quando o dia tem duas permutas); sem ele, o clique é na célula toda */
  aoEscolher: (alocacaoId?: string) => void;
  /** o afastamento que cobre o dia (`afastamentoDoDia`); sem ele, a célula é a de sempre */
  afastado?: AfastamentoDoDia | null;
  /** o modo Permutas (6.85): só os serviços das permutas ficam acesos (os das pendentes, tracejados) e clicar nelas abre a permuta */
  permutas?: ModoDaTabela;
  /** a escolha dos dois serviços da permuta (6.85.1): a célula vira um grupo, e cada serviço dela, um botão (ou hachurado, com o motivo na dica) */
  escolha?: EscolhaNaTabela;
  /** o lote (6.84): a célula é livre (encaixe tracejado), travada (hachurada, com o motivo na dica), feita neste lote (contorno vinho) ou, no Remover, aceso ou apagado */
  lote?: LoteNaTabela;
  /** o dia fora do vínculo de quem não é desta unidade (6.96, 6.95): a célula abre como as outras (o painel diz por que não lança); no lote ela trava */
  foraDoVinculo?: boolean;
  /** o item da legenda que filtra a Grade (6.110): o que não é dele fica claro */
  filtro?: FiltroDaLegenda | null;
}) {
  // o serviço de outra unidade (6.96) é só para ler: o lote e as permutas só enxergam os daqui
  const noLote = lote?.estado(linha, data, blocos.filter((b) => !b.deOutraUnidade)) ?? null;
  const travadaNoLote = noLote?.tipo === 'travada' || noLote?.tipo === 'apagada';
  // tirado um quadradinho, o botão que tinha o foco some (a célula muda de grupo para botão): o foco volta à célula, ou a um quadradinho se a remoção falhar (6.187)
  const raiz = useRef<HTMLElement>(null);
  const devolverFoco = useRef(false);
  useLayoutEffect(() => {
    if (!devolverFoco.current || !raiz.current) return;
    if (!noLote?.ocupada) devolverFoco.current = false;
    // quem já pôs o foco noutro lugar não é puxado de volta
    if (document.activeElement && document.activeElement !== document.body) return;
    const el = raiz.current;
    (el.tagName === 'BUTTON' ? el : el.querySelector('button'))?.focus();
  });
  if (escolha) return <CelulaDeEscolha linha={linha} dia={dia} data={data} blocos={blocos} choque={choque} ligacao={ligacao} afastado={afastado} escolha={escolha} filtro={filtro} />;
  // no Remover com mais de um serviço aceso (6.187), cada quadradinho é um botão: a célula vira um grupo (botão não vai dentro de botão)
  const tiraPorQuadradinho = noLote?.tipo === 'alvo' && (noLote.acesos?.size ?? 0) > 1;
  // no modo Permutas (6.231) é igual: com duas ou mais permutas diferentes no dia, cada quadradinho abre a permuta dele; com uma só (ou nenhuma), o dia continua sendo um botão
  const permutaDe = (b: BlocoDaGrade) => permutas?.mapa.get(b.alocacaoId);
  const permutasDoDia = new Set(blocos.flatMap((b) => permutaDe(b)?.id ?? []));
  const abrePorQuadradinho = !!permutas && !lote && permutasDoDia.size > 1;
  const porQuadradinho = tiraPorQuadradinho || abrePorQuadradinho;
  // os quadradinhos de um dia com permuta ganham um vão (a marca da permuta avança 5 px sobre o vizinho). Só com dois: 20 + 20 + 6 = 46 cabe nos 48 px da coluna; com três ela já cresce, e o vão a faria crescer mais
  const comVao = !!permutas && !lote && blocos.length === 2 && permutasDoDia.size > 0;
  const Celula = porQuadradinho ? 'div' : 'button';
  // o mesmo serviço e turno em escalas diferentes: o nome do botão diz a escala
  const nomeDoBloco = (b: BlocoDaGrade) => `${b.servico.nome} ${b.letra}${b.escalaNome && blocos.some((o) => o !== b && o.servico.nome === b.servico.nome && o.letra === b.letra) ? ` (${b.escalaNome})` : ''}`;
  return (
    <Celula
      ref={raiz as never}
      {...(porQuadradinho ? { role: 'group' } : { type: 'button' as const })}
      aria-label={nomeDaCelula(linha, dia, blocos, choque, afastado?.tipo) + (noLote?.tipo === 'travada' ? `, travada: ${noLote.motivo}` : noLote?.tipo === 'livre' ? ', livre no lote' : noLote?.tipo === 'feita' ? ', feito neste lote' : noLote?.tipo === 'alvo' ? ', acesa' : noLote?.tipo === 'apagada' ? ', apagada' : '') + blocos.flatMap((b) => (b.permuta ? [`, permuta nº ${b.permuta.numero}`] : permutas?.mapa.get(b.alocacaoId)?.pendente ? [', permuta pendente'] : [])).join('') + (permutas && !abrePorQuadradinho && blocos.some((b) => permutas.mapa.has(b.alocacaoId)) ? ', abrir a permuta' : '')}
      title={noLote?.tipo === 'travada' ? (noLote.motivo ?? undefined) : afastado ? dicaDoAfastamento(afastado) : undefined}
      data-data={data}
      data-gcelula={data}
      data-lote-estado={noLote?.tipo}
      data-fora-do-vinculo={foraDoVinculo ? '' : undefined}
      aria-disabled={travadaNoLote ? true : undefined}
      aria-busy={noLote?.ocupada ? true : undefined}
      data-choque={choque ? '' : undefined}
      data-choque-anterior={choque ? (ligacao.anterior ?? undefined) : undefined}
      data-choque-seguinte={choque ? (ligacao.seguinte ?? undefined) : undefined}
      data-escolhida={escolhida ? '' : undefined}
      data-afastado={afastado ? '' : undefined}
      onClick={lote ? (e: React.MouseEvent<HTMLElement>) => lote.aoClicar(linha, data, e.currentTarget) : abrePorQuadradinho ? undefined : () => aoEscolher()}
      className={cn(
        'group/celula relative isolate flex h-7 w-full min-w-12 items-center justify-evenly max-md:h-11 rounded px-px outline-none focus-visible:ring-2 focus-visible:ring-tinta',
        comVao && 'gap-1.5',
        // o lote (6.84): sem verde e sem vermelho: encaixe tracejado, hachura e contorno vinho
        noLote?.tipo === 'livre' && 'border border-dashed border-encaixe hover:bg-realce/[0.04]',
        noLote?.tipo === 'travada' && 'lote-travada',
        noLote?.tipo === 'apagada' && 'cursor-default opacity-45 focus-visible:opacity-100',
        noLote?.tipo === 'feita' && 'ring-2 ring-vinho-texto ring-inset',
        // o contorno do choque e o da escolhida ficam por cima do traço do afastado (um pseudo-elemento sobre tudo), então o traço nunca os esconde
        // o do choque é de borda (para abrir de um lado quando liga ao vizinho); o da escolhida sem choque é um anel
        choque && contornoDoChoque(ligacao),
        escolhida && !choque && `after:pointer-events-none after:absolute after:inset-0 after:z-20 after:rounded after:ring-2 after:ring-inset after:content-['']`,
        // o choque é o contorno vermelho; a escolhida tem o fundo vinho, também quando há choque (o contorno continua o do choque)
        choque && !escolhida && 'bg-alerta/10',
        escolhida && 'bg-vinho-texto/15',
        escolhida && !choque && 'after:ring-vinho-texto',
        !blocos.length && !choque && !escolhida && 'hover:bg-realce/[0.06]',
      )}
    >
      {noLote?.tipo === 'livre' && blocos.length === 0 && <span aria-hidden className="pointer-events-none absolute inset-0 hidden place-items-center text-corpo font-semibold text-apagado group-hover/celula:grid">+</span>}
      {afastado && <span aria-hidden data-traco-do-afastado data-comeca={afastado.comeca ? '' : undefined} data-termina={afastado.termina ? '' : undefined} className={cn('afastado-traco', tracoForaDo(filtro))} />}
      {afastado?.comeca && <span aria-hidden data-rotulo-do-afastado className={cn('pointer-events-none absolute top-1 left-1 z-10 font-cond text-[11px] leading-none font-semibold whitespace-nowrap text-pendencia', tracoForaDo(filtro))}>{afastado.tipo}</span>}
      {blocos.map((b, i) => {
        // o serviço que o lote vai tirar continua aceso, mesmo fora do filtro
        const foraDoFiltro = !passaNoFiltro(b, filtro) && !noLote?.acesos?.has(b.alocacaoId);
        const tira = tiraPorQuadradinho && !!noLote?.acesos?.has(b.alocacaoId);
        const abre = abrePorQuadradinho ? permutaDe(b) : undefined;
        const Bloco = tira || abre ? 'button' : 'span';
        return (
          <Bloco
            key={`${b.alocacaoId}|${i}`}
            {...(tira
              ? {
                  type: 'button' as const,
                  'aria-label': `Tirar ${nomeDoBloco(b)}, ${linha.posto} ${linha.nomeGuerra}, dia ${dia}`,
                  onClick: (e: React.MouseEvent) => {
                    e.stopPropagation();
                    devolverFoco.current = true;
                    lote!.aoClicarNoBloco(linha, data, b.alocacaoId);
                  },
                }
              : abre
                ? {
                    type: 'button' as const,
                    'aria-label': `${nomeDoBloco(b)} do dia ${dia}: permuta nº ${abre.numero}${abre.pendente ? ', pendente' : ''}`,
                    onClick: (e: React.MouseEvent) => {
                      e.stopPropagation();
                      aoEscolher(b.alocacaoId);
                    },
                  }
                : { 'aria-hidden': true })}
            data-bloco={b.servico.id}
            data-fora-do-filtro={foraDoFiltro ? '' : undefined}
            data-aceso={noLote?.acesos?.has(b.alocacaoId) ? '' : undefined}
            className={cn(
              'relative z-10 grid h-[18px] w-5 shrink-0 place-items-center rounded-[3px] font-cond text-[11px] leading-none font-bold',
              // o quadradinho que se clica: foco à vista e, no celular, do tamanho do dedo
              tira && 'cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-tinta max-md:h-7 max-md:w-7',
              // o quadradinho da permuta (6.231): no celular a área de toque cresce (3 px de cada lado, 5 em cima e embaixo) sem crescer o desenho, e a coluna não muda
              abre && "cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-tinta max-md:after:absolute max-md:after:-inset-x-[3px] max-md:after:-inset-y-[5px] max-md:after:content-['']",
              b.deOutraUnidade && 'de-outra-unidade',
              // a escala em prévia (6.159, na Grade da Visualização): vazado, com o contorno tracejado na cor do serviço (estilo.css)
              b.previa && 'bloco-em-previa',
              // em rascunho lá (6.111): o ponto no canto (estilo.css)
              b.deOutraUnidade?.emRascunho && 'em-rascunho',
              // no Remover (6.84) acendem, com o contorno tracejado, só os serviços que o clique tira; o resto apaga
              noLote?.acesos && (noLote.acesos.has(b.alocacaoId) ? 'escolha-alvo' : 'opacity-20'),
              // no modo Permutas o resto apaga; a pendente fica tracejada; o par aberto ganha o contorno vinho
              permutas && !permutas.mapa.has(b.alocacaoId) && 'opacity-20',
              permutas?.mapa.get(b.alocacaoId)?.pendente && 'outline-[1.5px] outline-offset-1 outline-tinta outline-dashed',
              permutas && permutas.aberta !== null && permutas.mapa.get(b.alocacaoId)?.id === permutas.aberta && 'outline-[2.5px] outline-offset-2 outline-vinho-texto outline-solid',
              foraDoFiltro && 'opacity-20',
            )}
            style={b.previa ? estiloDaPrevia(b.servico.cor) : estiloDaCor(b.servico.cor)}
            title={b.deOutraUnidade ? textoDeOutraUnidade(b) : b.permuta ? `Permuta nº ${b.permuta.numero}` : b.previa ? 'Escala em prévia' : undefined}
            data-previa={b.previa ? '' : undefined}
            data-de-outra-unidade={b.deOutraUnidade ? '' : undefined}
            data-em-rascunho={b.deOutraUnidade?.emRascunho ? '' : undefined}
            data-pendente={permutas?.mapa.get(b.alocacaoId)?.pendente ? '' : undefined}
            data-par={permutas && permutas.aberta !== null && permutas.mapa.get(b.alocacaoId)?.id === permutas.aberta ? '' : undefined}
          >
            {b.letra}
            {b.permuta && <MarcaDePermuta className={comVao ? '-right-[3px]' : undefined} />}
          </Bloco>
        );
      })}
    </Celula>
  );
}

/**
 * A célula na escolha da permuta (6.85.1). No 1º passo todo serviço com alocação é um alvo; no 2º, só os que a API diz que podem trocar (motivo nulo) são alvos, e os outros ficam hachurados e apagados,
 * com o motivo na dica e no nome acessível. O serviço que saiu leva o contorno vinho duplo e, clicado de novo, volta ao 1º passo.
 */
function CelulaDeEscolha({ linha, dia, data, blocos, choque, ligacao, afastado, escolha, filtro }: { linha: LinhaDaGrade; dia: number; data: string; blocos: BlocoDaGrade[]; choque: boolean; ligacao: LigacaoDoChoque; afastado?: AfastamentoDoDia | null; escolha: EscolhaNaTabela; filtro: FiltroDaLegenda | null }) {
  return (
    <div
      role="group"
      aria-label={nomeDaCelula(linha, dia, blocos, choque, afastado?.tipo)}
      data-data={data}
      data-choque={choque ? '' : undefined}
      data-choque-anterior={choque ? (ligacao.anterior ?? undefined) : undefined}
      data-choque-seguinte={choque ? (ligacao.seguinte ?? undefined) : undefined}
      data-afastado={afastado ? '' : undefined}
      className={cn('relative isolate flex h-7 w-full min-w-12 items-center justify-evenly rounded px-px max-md:h-11', choque && ['bg-alerta/10', contornoDoChoque(ligacao)])}
    >
      {afastado && <span aria-hidden data-traco-do-afastado data-comeca={afastado.comeca ? '' : undefined} data-termina={afastado.termina ? '' : undefined} className={cn('afastado-traco', tracoForaDo(filtro))} />}
      {afastado?.comeca && <span aria-hidden className={cn('pointer-events-none absolute top-1 left-1 z-10 font-cond text-[11px] leading-none font-semibold whitespace-nowrap text-pendencia', tracoForaDo(filtro))}>{afastado.tipo}</span>}
      {blocos.map((b, i) => {
        const ehSai = escolha.sai === b.alocacaoId;
        // 1º passo (sem motivos): todo serviço é alvo; 2º: só os de motivo nulo. O que a API não listou (Expediente sem escala, outra unidade) é travado
        const noSegundo = escolha.sai !== null && escolha.motivos !== null;
        // o serviço de outra unidade (6.96) nunca é alvo: só quem escala lá o muda
        const deFora = !!b.deOutraUnidade;
        const motivo = deFora ? 'Só quem escala na outra unidade o muda.' : !noSegundo || ehSai ? null : escolha.motivos!.has(b.alocacaoId) ? escolha.motivos!.get(b.alocacaoId)! : motivoDoQueNaoVeio(b.servico);
        const alvo = ehSai || motivo === null;
        const nome = `${deFora ? textoDeOutraUnidade(b) : `${b.servico.nome} ${b.letra}`}, ${linha.posto} ${linha.nomeGuerra}, dia ${dia}`;
        return (
          <button
            key={`${b.alocacaoId}|${i}`}
            type="button"
            aria-label={ehSai ? `${nome}: escolhido para sair, tocar de novo desfaz` : alvo ? (escolha.sai === null ? `${nome}: este serviço sai` : `${nome}: o colega assume este serviço`) : `${nome}: não pode trocar. ${motivo}`}
            aria-disabled={alvo ? undefined : true}
            title={alvo ? undefined : motivo!}
            data-travado={alvo ? undefined : ''}
            data-sai={ehSai ? '' : undefined}
            onClick={() => (alvo ? escolha.aoClicar(b, linha) : escolha.aoTravado?.(motivo!))}
            className={cn(
              'relative z-10 grid h-[18px] w-5 shrink-0 place-items-center rounded-[3px] font-cond text-[11px] leading-none font-bold outline-none focus-visible:ring-2 focus-visible:ring-tinta max-md:h-7 max-md:w-7',
              ehSai ? 'escolha-sai' : alvo ? 'escolha-alvo' : 'escolha-travado',
              !ehSai && !passaNoFiltro(b, filtro) && 'opacity-20',
            )}
            style={estiloDaCor(b.servico.cor)}
            data-de-outra-unidade={deFora ? '' : undefined}
            data-bloco={b.servico.id}
            data-fora-do-filtro={!ehSai && !passaNoFiltro(b, filtro) ? '' : undefined}
          >
            {b.letra}
          </button>
        );
      })}
    </div>
  );
}
