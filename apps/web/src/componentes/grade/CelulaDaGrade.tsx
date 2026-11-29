import type { BlocoDaGrade, LinhaDaGrade } from 'contratos';
import { motivoDoQueNaoVeio, type EscolhaNaTabela } from '@/componentes/permutas/escolha-da-permuta';
import type { ModoDaTabela } from '@/componentes/permutas/ModoPermutas';
import { MarcaDePermuta } from './MarcaDePermuta';
import { type AfastamentoDoDia, dicaDoAfastamento } from '@/lib/afastamento-na-grade';
import { estiloDaCor } from '@/lib/cores';
import { cn } from '@/lib/utils';

/** O nome acessível da célula: "SD ALFA, dia 12: Pronto A, JES A, choque, afastado: Férias". */
export function nomeDaCelula(l: Pick<LinhaDaGrade, 'posto' | 'nomeGuerra'>, dia: number, blocos: BlocoDaGrade[], choque: boolean, afastado?: string | null): string {
  const o = blocos.length ? blocos.map((b) => `${b.servico.nome} ${b.letra}`).join(', ') : 'sem serviço';
  return `${l.posto} ${l.nomeGuerra}, dia ${dia}: ${o}${choque ? ', choque' : ''}${afastado ? `, afastado: ${afastado}` : ''}`;
}

/**
 * Um dia de um militar: um quadrado por serviço, na cor do serviço, com a letra do turno, em ordem de início (o expediente do Adm é o
 * serviço Expediente lançado pela pré-escala, 6.71: um quadrado como os outros). O choque é um contorno vermelho. O afastado (6.70) é um tracejado âmbar no meio da célula, por trás dos quadrados, com o tipo escrito no primeiro dia do
 * período e, na dica, o período inteiro. A célula é um botão: clicar abre o painel do dia daquele militar.
 */
export function CelulaDaGrade({ linha, dia, data, blocos, choque, escolhida, aoEscolher, afastado, permutas, escolha }: {
  linha: LinhaDaGrade;
  dia: number;
  /** 'aaaa-mm-dd': para devolver o foco a esta célula quando o painel do dia fechar */
  data: string;
  blocos: BlocoDaGrade[];
  choque: boolean;
  escolhida: boolean;
  aoEscolher: () => void;
  /** o afastamento que cobre o dia (`afastamentoDoDia`); sem ele, a célula é a de sempre */
  afastado?: AfastamentoDoDia | null;
  /** o modo Permutas (6.85): só os serviços das permutas ficam acesos (os das pendentes, tracejados) e clicar nelas abre a permuta */
  permutas?: ModoDaTabela;
  /** a escolha dos dois serviços da permuta (6.85.1): a célula vira um grupo, e cada serviço dela, um botão (ou hachurado, com o motivo na dica) */
  escolha?: EscolhaNaTabela;
}) {
  if (escolha) return <CelulaDeEscolha linha={linha} dia={dia} data={data} blocos={blocos} choque={choque} afastado={afastado} escolha={escolha} />;
  return (
    <button
      type="button"
      aria-label={nomeDaCelula(linha, dia, blocos, choque, afastado?.tipo) + blocos.flatMap((b) => (b.permuta ? [`, permuta nº ${b.permuta.numero}`] : permutas?.mapa.get(b.alocacaoId)?.pendente ? [', permuta pendente'] : [])).join('') + (permutas && blocos.some((b) => permutas.mapa.has(b.alocacaoId)) ? ', abrir a permuta' : '')}
      title={afastado ? dicaDoAfastamento(afastado) : undefined}
      data-data={data}
      data-choque={choque ? '' : undefined}
      data-escolhida={escolhida ? '' : undefined}
      data-afastado={afastado ? '' : undefined}
      onClick={aoEscolher}
      className={cn(
        'relative isolate flex h-7 w-full min-w-12 items-center justify-evenly max-md:h-11 rounded px-px outline-none focus-visible:ring-2 focus-visible:ring-tinta',
        // o contorno do choque e o da escolhida ficam por cima do traço do afastado (um pseudo-elemento sobre tudo), então o traço nunca os esconde
        (choque || escolhida) && `after:pointer-events-none after:absolute after:inset-0 after:z-20 after:rounded after:ring-2 after:ring-inset after:content-['']`,
        choque && 'after:ring-alerta',
        // o choque é o contorno vermelho; a escolhida tem o fundo vinho, também quando há choque (o contorno continua o do choque)
        choque && !escolhida && 'bg-alerta/10',
        escolhida && 'bg-vinho/15',
        escolhida && !choque && 'after:ring-vinho',
        !blocos.length && !choque && !escolhida && 'hover:bg-black/[0.06]',
      )}
    >
      {afastado && <span aria-hidden data-traco-do-afastado data-comeca={afastado.comeca ? '' : undefined} data-termina={afastado.termina ? '' : undefined} className="afastado-traco" />}
      {afastado?.comeca && <span aria-hidden data-rotulo-do-afastado className="pointer-events-none absolute top-1 left-1 z-10 font-cond text-[11px] leading-none font-semibold whitespace-nowrap text-pendencia">{afastado.tipo}</span>}
      {blocos.map((b, i) => {
        return (
          <span
            key={`${b.alocacaoId}|${i}`}
            aria-hidden
            className={cn(
              'relative z-10 grid h-[18px] w-5 shrink-0 place-items-center rounded-[3px] font-cond text-[11px] leading-none font-bold',
              // no modo Permutas o resto apaga; a pendente fica tracejada; o par aberto ganha o contorno vinho
              permutas && !permutas.mapa.has(b.alocacaoId) && 'opacity-20',
              permutas?.mapa.get(b.alocacaoId)?.pendente && 'outline-[1.5px] outline-offset-1 outline-tinta outline-dashed',
              permutas && permutas.aberta !== null && permutas.mapa.get(b.alocacaoId)?.id === permutas.aberta && 'outline-[2.5px] outline-offset-2 outline-vinho outline-solid',
            )}
            style={estiloDaCor(b.servico.cor)}
            title={b.permuta ? `Permuta nº ${b.permuta.numero}` : undefined}
            data-pendente={permutas?.mapa.get(b.alocacaoId)?.pendente ? '' : undefined}
            data-par={permutas && permutas.aberta !== null && permutas.mapa.get(b.alocacaoId)?.id === permutas.aberta ? '' : undefined}
          >
            {b.letra}
            {b.permuta && <MarcaDePermuta />}
          </span>
        );
      })}
    </button>
  );
}

/**
 * A célula na escolha da permuta (6.85.1). No 1º passo todo serviço com alocação é um alvo; no 2º, só os que a API diz que podem trocar (motivo nulo) são alvos, e os outros ficam hachurados e apagados,
 * com o motivo na dica e no nome acessível. O serviço que saiu leva o contorno vinho duplo e, clicado de novo, volta ao 1º passo.
 */
function CelulaDeEscolha({ linha, dia, data, blocos, choque, afastado, escolha }: { linha: LinhaDaGrade; dia: number; data: string; blocos: BlocoDaGrade[]; choque: boolean; afastado?: AfastamentoDoDia | null; escolha: EscolhaNaTabela }) {
  return (
    <div
      role="group"
      aria-label={nomeDaCelula(linha, dia, blocos, choque, afastado?.tipo)}
      data-data={data}
      data-choque={choque ? '' : undefined}
      data-afastado={afastado ? '' : undefined}
      className={cn('relative isolate flex h-7 w-full min-w-12 items-center justify-evenly rounded px-px max-md:h-11', choque && 'bg-alerta/10 ring-2 ring-alerta ring-inset')}
    >
      {afastado && <span aria-hidden data-traco-do-afastado data-comeca={afastado.comeca ? '' : undefined} data-termina={afastado.termina ? '' : undefined} className="afastado-traco" />}
      {afastado?.comeca && <span aria-hidden className="pointer-events-none absolute top-1 left-1 z-10 font-cond text-[11px] leading-none font-semibold whitespace-nowrap text-pendencia">{afastado.tipo}</span>}
      {blocos.map((b, i) => {
        const ehSai = escolha.sai === b.alocacaoId;
        // 1º passo (sem motivos): todo serviço é alvo; 2º: só os de motivo nulo. O que a API não listou (Expediente sem escala, outra unidade) é travado
        const noSegundo = escolha.sai !== null && escolha.motivos !== null;
        const motivo = !noSegundo || ehSai ? null : escolha.motivos!.has(b.alocacaoId) ? escolha.motivos!.get(b.alocacaoId)! : motivoDoQueNaoVeio(b.servico.nome);
        const alvo = ehSai || motivo === null;
        const nome = `${b.servico.nome} ${b.letra}, ${linha.posto} ${linha.nomeGuerra}, dia ${dia}`;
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
            )}
            style={estiloDaCor(b.servico.cor)}
          >
            {b.letra}
          </button>
        );
      })}
    </div>
  );
}
