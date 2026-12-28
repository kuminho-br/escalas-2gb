import type { DiaDaEscala, FaixaDoDia, OcupanteDaVaga } from 'contratos';
import { ChevronDown, CircleMinus } from 'lucide-react';
import { Popover } from 'radix-ui';
import { useEffect, useRef, useState, type RefObject } from 'react';
import { AlvoSemFuncao, PlacaPegavel, useDarFuncao } from '@/componentes/dar-funcao/DarFuncao';
import { Etiqueta } from '@/componentes/ui/etiqueta';
import { cn } from '@/lib/utils';
import { CardDaGuarnicao, PlacaDoOcupante, pegavelDe, type VagaDaTela } from './CardDaGuarnicao';
import { horarioDoTurno } from '@/lib/horario';

const DIA_DA_SEMANA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];

type Acoes = {
  aoEscolher?: (vaga: VagaDaTela) => void;
  aoRemover?: (o: OcupanteDaVaga, guarnicao: string, dia: number, vaga: string, daVaga?: Omit<VagaDaTela, 'data' | 'inicio' | 'fim'>) => void;
  aoTrocar?: (o: OcupanteDaVaga, guarnicao: string, dia: number, vaga: string, daVaga: VagaDaTela) => void;
  /** "Permitir de novo": a remoção, e quem e de que turno, para o aviso curto da tela (6.125) */
  aoDesfazer?: (remocaoId: string, quem: { nomeGuerra: string; horario: string }) => void;
};

function Faixa({ faixa, dia, escalaId, soVazias, aoEscolher, aoRemover, aoTrocar, aoDesfazer }: { faixa: FaixaDoDia; dia: string; escalaId?: string; soVazias: boolean } & Acoes) {
  const { pego } = useDarFuncao();
  const cabecalho = useRef<HTMLDivElement>(null);
  // com `escalaId` (quem pode escalar) as placas se pegam e os lugares aceitam soltar (6.76)
  const dar = escalaId ? { escalaId, data: dia, inicio: faixa.inicio, fim: faixa.fim } : undefined;
  const listaAtiva = !!dar && !!pego?.de && pego.escalaId === escalaId && pego.data === dia && pego.inicio === faixa.inicio && pego.fim === faixa.fim;
  const cards = soVazias ? faixa.guarnicoes.filter((g) => !g.completa) : faixa.guarnicoes;
  if (soVazias && cards.length === 0) return null;
  const letras = [...new Set(faixa.turnos.map((t) => t.letra))].join(', ');
  // uma etiqueta para cada serviço da faixa, na cor cadastrada
  const servicos = [...new Map(faixa.turnos.map((t) => [t.servicoId, t])).values()];
  return (
    // o turno com mais de uma guarnição (como no Ordinário) ocupa a linha inteira; o de uma só fica lado a lado com os outros
    <div
      data-faixa
      data-noturna={faixa.noturna ? '' : undefined}
      data-larga={faixa.guarnicoes.length > 1 ? '' : undefined}
      className={cn('flex min-w-0', faixa.guarnicoes.length > 1 && 'col-span-full')}
    >
      <div className="grid min-w-0 flex-1 content-start gap-2">
        {/* o cabeçalho do turno, uma faixa cinza igual empilhado ou lado a lado (6.125, escolha 4C): o horário, a letra, os serviços e, se há, os removidos. Tem foco próprio para a lista dos removidos devolver o foco quando fecha por mudança dos dados */}
        <div ref={cabecalho} tabIndex={-1} data-cabecalho-do-turno className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-controle bg-faixa-do-turno px-2 py-1.5 font-cond text-sm font-semibold focus:outline-none focus-visible:outline-2 focus-visible:outline-tinta">
          <span>{horarioDoTurno(faixa.inicio, faixa.fim)}</span>
          <span className="font-normal text-apagado">{letras}</span>
          {servicos.map((t) => <Etiqueta key={t.servicoId} tipo="servico" cor={t.cor}>{t.servico}</Etiqueta>)}
          <RemovidosDoTurno dia={dia} horario={horarioDoTurno(faixa.inicio, faixa.fim)} removidos={faixa.removidos} cabecalho={cabecalho} aoDesfazer={aoDesfazer} />
        </div>
        {cards.length > 0 && (
          <div data-cards-do-turno className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,14rem),1fr))] items-start gap-3">
            {cards.map((g) => (
              <CardDaGuarnicao key={g.guarnicaoId} card={g} dar={dar} aoEscolher={aoEscolher && ((v) => aoEscolher({ ...v, data: dia, inicio: faixa.inicio, fim: faixa.fim }))} aoRemover={aoRemover && ((o, guarnicao, vaga, daVaga) => aoRemover(o, guarnicao, Number(dia.slice(8)), vaga, daVaga))} aoTrocar={aoTrocar && aoEscolher && ((o, guarnicao, vaga, v) => aoTrocar(o, guarnicao, Number(dia.slice(8)), vaga, { ...v, data: dia, inicio: faixa.inicio, fim: faixa.fim }))} />
            ))}
          </div>
        )}
        {(faixa.semPosto.length > 0 || listaAtiva) && (
          <div className="grid gap-1.5" data-sem-funcao>
            <p className="text-apoio font-medium text-apagado">Alocados sem função</p>
            {(() => {
              const lista = (
                <ul className="grid gap-1.5">
                  {faixa.semPosto.map((o) => {
                    const placa = <PlacaDoOcupante o={o} vaga="Alocados sem função" acoes={aoRemover ? [{ rotulo: 'Remover do turno', aoEscolher: () => aoRemover(o, 'Alocados sem função', Number(dia.slice(8)), 'Alocados sem função') }] : undefined} />;
                    return <li key={o.alocacaoId}>{dar ? <PlacaPegavel pegavel={pegavelDe(o, dar, null)}>{placa}</PlacaPegavel> : placa}</li>;
                  })}
                </ul>
              );
              return dar ? <AlvoSemFuncao {...dar}>{lista}</AlvoSemFuncao> : lista;
            })()}
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Os removidos do turno (6.125, escolha 3B): quem foi tirado do turno e não volta quando a pré-escala é gerada de novo. Ficam recolhidos no cabeçalho do turno ("N removidos"); ao tocar, a lista abre
 * por cima da tela, sem empurrar os turnos, com o "Permitir de novo" de cada um. Turno sem removidos não mostra nada. Se a lista está aberta e a tela se mexe (o último removido é liberado, a
 * pré-escala é gerada de novo, o turno some), ela fecha, e o foco vai para o cabeçalho do turno (ou para o dia, se o turno some): ele não se perde.
 */
function RemovidosDoTurno({ dia, horario, removidos, cabecalho, aoDesfazer }: { dia: string; horario: string; removidos: FaixaDoDia['removidos']; cabecalho: RefObject<HTMLDivElement | null>; aoDesfazer?: Acoes['aoDesfazer'] }) {
  const [aberto, setAberto] = useState(false);
  const n = removidos.length;
  const abertoAgora = useRef(false);
  abertoAgora.current = aberto;
  useEffect(() => {
    if (aberto && n === 0) {
      setAberto(false);
      cabecalho.current?.focus({ preventScroll: true });
    }
  }, [aberto, n, cabecalho]);
  // o turno sai da tela com a lista aberta: o foco vai para o dia
  useEffect(() => () => {
    if (abertoAgora.current) document.getElementById(`dia-${dia}`)?.focus({ preventScroll: true });
  }, [dia]);
  if (n === 0) return null;
  return (
    <Popover.Root open={aberto} onOpenChange={setAberto}>
      <Popover.Trigger asChild>
        <button
          type="button"
          className="inline-flex h-6 shrink-0 cursor-pointer items-center gap-1.25 rounded-controle border border-transparent bg-passa px-2 text-apoio leading-none font-medium whitespace-nowrap text-apagado hover:border-encaixe hover:text-tinta data-[state=open]:border-encaixe data-[state=open]:text-tinta"
        >
          <CircleMinus aria-hidden className="size-[13px] shrink-0" strokeWidth={2} />
          {n} {n === 1 ? 'removido' : 'removidos'}
          <ChevronDown aria-hidden className="size-[13px] shrink-0" strokeWidth={2} />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="start"
          sideOffset={4}
          collisionPadding={16}
          aria-label={`Removidos das ${horario}`}
          className="z-50 grid w-max max-w-70 min-w-55 gap-2 rounded-controle border border-linha bg-superficie px-3 py-2.5 text-apoio text-tinta shadow-por-cima outline-none"
        >
          <p className="font-cond text-corpo leading-5 font-semibold">Removidos das {horario}</p>
          <ul className="grid gap-1.5">
            {removidos.map((r) => (
              <li key={r.remocaoId} className="flex flex-wrap items-center justify-between gap-x-2">
                <span className="font-medium">{r.nomeGuerra}</span>
                {aoDesfazer && (
                  <button
                    type="button"
                    aria-label={`Permitir de novo ${r.nomeGuerra} neste turno`}
                    title="Tira a marca de remoção: a pré-escala poderá escalar este militar neste turno de novo. Ele não volta para a vaga agora."
                    onClick={(ev) => {
                      // o botão clicado sai da lista: o foco vai para o "Permitir de novo" de quem sobrou (o último cai no cabeçalho do turno, pelo efeito acima)
                      const linha = ev.currentTarget.closest('li');
                      (linha?.nextElementSibling ?? linha?.previousElementSibling)?.querySelector('button')?.focus({ preventScroll: true });
                      aoDesfazer(r.remocaoId, { nomeGuerra: r.nomeGuerra, horario });
                    }}
                    className="font-medium text-vinho-texto underline underline-offset-2"
                  >
                    Permitir de novo
                  </button>
                )}
              </li>
            ))}
          </ul>
          <p className="text-apoio text-apagado">Quem foi tirado deste turno não volta quando a pré-escala é gerada de novo.</p>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

/** Um dia: o número grande parado à esquerda durante a rolagem e, ao lado, as faixas do dia. */
export function DiaDaEscalaVista({ dia, escalaId, soVazias, aoEscolher, aoRemover, aoTrocar, aoDesfazer }: { dia: DiaDaEscala; /** a escala do mês, para quem pode dar função arrastando (6.76); sem ela, as placas só se veem */ escalaId?: string; soVazias: boolean } & Acoes) {
  if (soVazias && dia.obrigatoriasVazias === 0) return null;
  const n = Number(dia.data.slice(8));
  const fimDeSemana = dia.diaDaSemana === 0 || dia.diaDaSemana === 6;
  return (
    <section id={`dia-${dia.data}`} aria-label={`Dia ${n}`} tabIndex={-1} className={cn('focus:outline-none focus-visible:outline-2 focus-visible:outline-tinta scroll-mt-[calc(var(--faixa)+5rem)] grid grid-cols-[4.5rem_0.375rem_1fr] gap-3 rounded-xl border border-linha p-3 sm:grid-cols-[6rem_0.375rem_1fr]', fimDeSemana ? 'bg-realce/[0.03]' : 'bg-fundo/40')}>
      <div className="self-start sticky top-[calc(var(--faixa)+4.5rem)]">
        <span className={cn('block font-cond text-4xl leading-none font-semibold', dia.feriado && 'text-alerta')}>{n}</span>
        <span className="block text-xs text-apagado">{DIA_DA_SEMANA[dia.diaDaSemana]}</span>
        {dia.feriado && <span className="block text-xs font-medium text-alerta">{dia.feriado}</span>}
      </div>
      {/* uma barra só por dia, entre o número e os turnos (sai a barra clara/escura de cada turno) */}
      <div data-barra-do-dia aria-hidden className="w-1.5 self-stretch rounded-full bg-linha" />
      {/* os turnos do dia lado a lado, numa grade de ~20rem (adendo de 19/11 depois da 2.4): no celular, um embaixo do outro */}
      <div data-faixas-do-dia className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,16rem),1fr))] gap-4">
        {/* 6.72: o serviço com meta neste dia que ainda tem menos escalados do que o mínimo; só avisa, não impede fechar a escala */}
        {dia.metasAbaixo.length > 0 && (
          <ul aria-label={`Metas do dia ${n}`} className="col-span-full grid gap-0.5 rounded-md bg-pendencia-fundo px-2.5 py-1.5 text-sm text-pendencia">
            {dia.metasAbaixo.map((m) => <li key={m.servico}>{m.servico}: {m.escalados} de {m.minimo} neste dia.</li>)}
          </ul>
        )}
        {dia.faixas.map((f) => <Faixa key={`${f.inicio}|${f.fim}`} faixa={f} dia={dia.data} escalaId={escalaId} soVazias={soVazias} aoEscolher={aoEscolher} aoRemover={aoRemover} aoTrocar={aoTrocar} aoDesfazer={aoDesfazer} />)}
      </div>
    </section>
  );
}
