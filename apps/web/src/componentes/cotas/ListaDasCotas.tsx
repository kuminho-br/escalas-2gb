import { mesPorExtenso, type Cota } from 'contratos';
import type { ReactNode } from 'react';
import { QuadradoDaCor } from '@/componentes/QuadradoDaCor';
import { ReguaDaCota } from '@/componentes/cotas/ReguaDaCota';
import { corLegivel } from '@/lib/cores';
import { medidasDaRegua, rotuloDaRegua } from '@/lib/regua-da-cota';
import { cn } from '@/lib/utils';

/**
 * A lista das cotas do mês (6.297), pela prioridade: cada linha tem a prioridade, o quadrado da cor do serviço, o nome e a régua da cota. A cota aberta fica marcada (`aria-current`, o fundo
 * na cor do serviço e a borda dela à esquerda). `escolhida` é o serviço da cota aberta. A cota que só tem a sobra do mês anterior (quantidade 0) leva o selo "só a sobra".
 * `destino` é a unidade em que as cotas se gravam (só aparece para quem grava); `rodape` é o que vem sob as linhas (as cotas das unidades de baixo).
 */
export function ListaDasCotas({ cotas, escolhida, aoEscolher, mes, destino, rodape, className }: { cotas: Cota[]; escolhida: string | null; aoEscolher: (servicoId: string) => void; mes: string; destino?: string; rodape?: ReactNode; className?: string }) {
  return (
    <section aria-label={`As cotas de ${mesPorExtenso(mes)}`} className={cn('rounded-superficie border border-linha bg-superficie pt-1.5 pb-1', className)}>
      <p className="flex flex-wrap justify-between gap-x-3 px-3.5 pt-1.5 pb-2 text-apoio text-apagado">
        <span>{`${cotas.length} ${cotas.length === 1 ? 'cota' : 'cotas'}, pela prioridade`}</span>
        {destino && <span className="whitespace-nowrap">{`Destino: ${destino}`}</span>}
      </p>
      <ul>
        {cotas.map((c) => (
          <li key={c.id ?? `sobra-${c.servicoId}`}>
            <ItemDaCota cota={c} atual={c.servicoId === escolhida} aoEscolher={() => aoEscolher(c.servicoId)} />
          </li>
        ))}
      </ul>
      {rodape}
    </section>
  );
}

/** O nome, a prioridade e a régua: a linha da lista (botão) e, sem `aoEscolher`, a linha só para ver (as cotas das unidades de baixo). */
export function ItemDaCota({ cota, atual = false, aoEscolher }: { cota: Cota; atual?: boolean; aoEscolher?: () => void }) {
  const m = medidasDaRegua(cota);
  const cor = corLegivel(cota.cor).fundo;
  const corpo = (
    <>
      {atual && <span aria-hidden className="absolute inset-y-0 left-0 w-1" style={{ backgroundColor: cor }} />}
      <span aria-hidden className={cn('row-span-2 grid size-6.5 place-items-center rounded-full border-2 font-cond text-apoio leading-none font-semibold', atual ? 'text-tinta' : 'border-encaixe text-apagado')} style={atual ? { borderColor: cor } : undefined}>
        {cota.prioridade}
      </span>
      <span className="flex min-w-0 items-center gap-2 font-cond text-nome font-semibold">
        <QuadradoDaCor cor={cota.cor} ajustada />
        <span className="min-w-0 break-words">{cota.servico}</span>
        {m.soSobra && <span className="rounded-sm bg-pendencia-fundo px-1.5 text-xs leading-4.5 font-semibold text-pendencia">só a sobra</span>}
      </span>
      <ReguaDaCota cota={cota} />
    </>
  );
  const classe = 'relative grid w-full grid-cols-[1.625rem_minmax(0,1fr)] gap-x-2.5 gap-y-1 border-t border-linha px-3.5 py-3 text-left';
  if (!aoEscolher) return <div className={classe}>{corpo}</div>;
  return (
    <button
      type="button"
      aria-current={atual ? 'true' : undefined}
      aria-label={`${cota.servico}, prioridade ${cota.prioridade}, ${rotuloDaRegua(m)}${m.soSobra ? ', só a sobra' : ''}`}
      onClick={aoEscolher}
      className={cn(classe, 'cursor-pointer outline-none hover:bg-passa focus-visible:ring-2 focus-visible:ring-tinta focus-visible:ring-inset')}
      style={atual ? { backgroundColor: `color-mix(in srgb, ${cor} 7%, var(--color-superficie))` } : undefined}
    >
      {corpo}
    </button>
  );
}
