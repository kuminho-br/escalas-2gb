import { textoFaixa, type DiaDaEscala, type FaixaDoDia, type OcupanteDaVaga } from 'contratos';
import { AlvoSemFuncao, PlacaPegavel, useDarFuncao } from '@/componentes/dar-funcao/DarFuncao';
import { Etiqueta } from '@/componentes/ui/etiqueta';
import { MSG_TIRE_O_ACUMULO } from '@/lib/dar-funcao';
import { cn } from '@/lib/utils';
import { CardDaGuarnicao, PlacaDoOcupante, pegavelDe, type VagaDaTela } from './CardDaGuarnicao';

const DIA_DA_SEMANA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];

type Acoes = {
  aoEscolher?: (vaga: VagaDaTela) => void;
  aoRemover?: (o: OcupanteDaVaga, guarnicao: string, dia: number, vaga: string, daVaga?: Omit<VagaDaTela, 'data' | 'inicio' | 'fim'>) => void;
  aoTrocar?: (o: OcupanteDaVaga, guarnicao: string, dia: number, vaga: string, daVaga: VagaDaTela) => void;
  aoDesfazer?: (remocaoId: string) => void;
};

/** A linha tracejada entre os turnos do dia (6.76): entre linhas; com dois turnos de uma guarnição só, que ficam lado a lado na tela larga, entre colunas. */
type Divisor = 'linha' | 'coluna' | null;

function Faixa({ faixa, dia, escalaId, divisor, soVazias, aoEscolher, aoRemover, aoTrocar }: { faixa: FaixaDoDia; dia: string; escalaId?: string; divisor: Divisor; soVazias: boolean } & Acoes) {
  const { pego } = useDarFuncao();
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
      className={cn(
        'flex min-w-0',
        faixa.guarnicoes.length > 1 && 'col-span-full',
        divisor && 'border-dashed border-encaixe',
        divisor === 'linha' && 'border-t-[1.5px] pt-4',
        divisor === 'coluna' && 'border-t-[1.5px] pt-4 xl:border-t-0 xl:border-l-[1.5px] xl:pt-0 xl:pl-4',
      )}
    >
      <div className="min-w-0 flex-1 grid gap-2">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-cond text-sm font-semibold">
          <span>{textoFaixa(faixa.inicio, faixa.fim)}</span>
          <span className="font-normal text-apagado">{letras}</span>
          {servicos.map((t) => <Etiqueta key={t.servicoId} tipo="servico" cor={t.cor}>{t.servico}</Etiqueta>)}
        </p>
        {cards.length > 0 && (
          <div data-cards-do-turno className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,18rem),1fr))] items-start gap-3">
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
                    const placa = <PlacaDoOcupante o={o} vaga="Alocados sem função" acoes={aoRemover ? [{ rotulo: 'Remover do turno', aoEscolher: () => aoRemover(o, 'Alocados sem função', Number(dia.slice(8)), 'Alocados sem função') }] : undefined} dica={dar && o.acumuloId !== null ? MSG_TIRE_O_ACUMULO : undefined} />;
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
 * O painel "Removidos" do dia: quem foi tirado de um turno e não volta quando a pré-escala é gerada de novo. Fica junto, no fim do dia, e cresce
 * para mostrar todos (cada um com o horário do turno e o "Permitir de novo").
 */
function Removidos({ dia, aoDesfazer }: { dia: DiaDaEscala; aoDesfazer?: Acoes['aoDesfazer'] }) {
  const removidos = dia.faixas.flatMap((f) => f.removidos.map((r) => ({ ...r, horario: textoFaixa(f.inicio, f.fim) })));
  if (removidos.length === 0) return null;
  return (
    <section aria-label="Removidos" data-removidos className="col-span-full grid gap-1.5 rounded-lg bg-passa px-3 py-2 text-xs">
      <h4 className="font-medium text-apagado">Removidos</h4>
      <ul className="grid gap-1">
        {removidos.map((r) => (
          <li key={r.remocaoId} className="flex flex-wrap items-center gap-x-2">
            <span className="text-apagado">{r.horario}</span>
            <span className="font-medium">{r.nomeGuerra}</span>
            {aoDesfazer && (
              <button
                type="button"
                aria-label={`Permitir de novo ${r.nomeGuerra} neste turno`}
                title="Tira a marca de remoção: a pré-escala poderá escalar este militar neste turno de novo. Ele não volta para a vaga agora."
                onClick={() => aoDesfazer(r.remocaoId)}
                className="font-medium text-vinho underline underline-offset-2"
              >
                Permitir de novo
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** O turno depois do primeiro ganha a linha tracejada, só quando o dia tem mais de uma faixa. Dois turnos de uma guarnição só ficam lado a lado na tela larga: a linha vai entre as colunas. */
function divisorDa(dia: DiaDaEscala, i: number): Divisor {
  if (dia.faixas.length < 2 || i === 0) return null;
  return dia.faixas.length === 2 && dia.faixas.every((f) => f.guarnicoes.length <= 1) ? 'coluna' : 'linha';
}

/** Um dia: o número grande parado à esquerda durante a rolagem e, ao lado, as faixas do dia. */
export function DiaDaEscalaVista({ dia, escalaId, soVazias, aoEscolher, aoRemover, aoTrocar, aoDesfazer }: { dia: DiaDaEscala; /** a escala do mês, para quem pode dar função arrastando (6.76); sem ela, as placas só se veem */ escalaId?: string; soVazias: boolean } & Acoes) {
  if (soVazias && dia.obrigatoriasVazias === 0) return null;
  const n = Number(dia.data.slice(8));
  const fimDeSemana = dia.diaDaSemana === 0 || dia.diaDaSemana === 6;
  return (
    <section id={`dia-${dia.data}`} aria-label={`Dia ${n}`} className={cn('scroll-mt-[calc(var(--faixa)+5rem)] grid grid-cols-[4.5rem_0.375rem_1fr] gap-3 rounded-xl border border-linha p-3 sm:grid-cols-[6rem_0.375rem_1fr]', fimDeSemana ? 'bg-black/[0.03]' : 'bg-fundo/40')}>
      <div className="self-start sticky top-[calc(var(--faixa)+4.5rem)]">
        <span className={cn('block font-cond text-4xl leading-none font-semibold', dia.feriado && 'text-alerta')}>{n}</span>
        <span className="block text-xs text-apagado">{DIA_DA_SEMANA[dia.diaDaSemana]}</span>
        {dia.feriado && <span className="block text-xs font-medium text-alerta">{dia.feriado}</span>}
      </div>
      {/* uma barra só por dia, entre o número e os turnos (sai a barra clara/escura de cada turno) */}
      <div data-barra-do-dia aria-hidden className="w-1.5 self-stretch rounded-full bg-linha" />
      {/* os turnos do dia lado a lado, numa grade de ~20rem (adendo de 19/11 depois da 2.4): no celular, um embaixo do outro */}
      <div data-faixas-do-dia className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,20rem),1fr))] gap-4">
        {/* 6.72: o serviço com meta neste dia que ainda tem menos escalados do que o mínimo; só avisa, não impede fechar a escala */}
        {dia.metasAbaixo.length > 0 && (
          <ul aria-label={`Metas do dia ${n}`} className="col-span-full grid gap-0.5 rounded-md bg-pendencia-fundo px-2.5 py-1.5 text-sm text-pendencia">
            {dia.metasAbaixo.map((m) => <li key={m.servico}>{m.servico}: {m.escalados} de {m.minimo} neste dia.</li>)}
          </ul>
        )}
        {dia.faixas.map((f, i) => <Faixa key={`${f.inicio}|${f.fim}`} faixa={f} dia={dia.data} escalaId={escalaId} divisor={divisorDa(dia, i)} soVazias={soVazias} aoEscolher={aoEscolher} aoRemover={aoRemover} aoTrocar={aoTrocar} />)}
        <Removidos dia={dia} aoDesfazer={aoDesfazer} />
      </div>
    </section>
  );
}
