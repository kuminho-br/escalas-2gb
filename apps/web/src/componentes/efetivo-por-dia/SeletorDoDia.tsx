import { CalendarDays } from 'lucide-react';
import type { RefObject } from 'react';
import { abrirOCalendario } from '@/lib/atalhos-do-dia';
import { dataBr, diaDaSemanaPorExtenso } from '@/lib/meses';

const DICA = 'Abrir o calendário (Espaço)';

/**
 * O seletor do dia do Efetivo (6.287, item 248): um botão com a data e o dia da semana ("26/01/2027 (terça-feira)") no lugar do rótulo "Dia", do campo de data e da linha do dia da semana. Por baixo do
 * botão vai o campo de data de verdade, sem aparência própria (transparente, preso ao botão): clicar no botão, ou o Espaço da tela, abre o calendário dele, que escolhe o dia. `campoRef` expõe o campo para os atalhos.
 */
export function SeletorDoDia({ data, aoMudar, campoRef }: { data: string; aoMudar: (data: string) => void; campoRef: RefObject<HTMLInputElement | null> }) {
  return (
    <div className="relative">
      <button
        type="button"
        title={DICA}
        onClick={() => abrirOCalendario(campoRef.current)}
        className="inline-flex h-(--altura-controle) items-center gap-2 rounded-controle border border-encaixe bg-superficie px-3 font-cond text-corpo font-semibold whitespace-nowrap text-tinta transition-colors hover:border-tinta hover:bg-passa"
      >
        <CalendarDays aria-hidden className="size-4 text-apagado" strokeWidth={1.75} />
        {dataBr(data)} ({diaDaSemanaPorExtenso(data)})
      </button>
      <input
        id="ed-data"
        ref={campoRef}
        type="date"
        value={data}
        tabIndex={-1}
        aria-label={DICA}
        title={DICA}
        onChange={(e) => e.target.value && aoMudar(e.target.value)}
        className="pointer-events-none absolute inset-0 size-full opacity-0"
      />
    </div>
  );
}
