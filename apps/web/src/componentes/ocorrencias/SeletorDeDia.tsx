// O seletor do dia de serviço das telas de depois do serviço (6.210.4): os dias mais recentes em botões (o que corre agora leva "em andamento") e um campo para qualquer outro dia.
import { Data } from 'contratos';
import { cn } from '@/lib/utils';
import { diaCurto, somarDiasDeServico, useAgora } from './formatos';
import { diaDeServico } from 'dominio';

/** Quantos dias recentes ficam em botões. */
const BOTOES = 4;

export function useHojeDeServico(): string {
  return diaDeServico(useAgora(60_000));
}

export function SeletorDeDia({ dia, aoEscolher, className }: { dia: string; aoEscolher: (dia: string) => void; className?: string }) {
  const hoje = useHojeDeServico();
  const recentes = Array.from({ length: BOTOES }, (_, i) => somarDiasDeServico(hoje, -i));
  return (
    <div role="group" aria-label="Dia de serviço" className={cn('flex flex-wrap items-center gap-2', className)}>
      <div className="inline-flex gap-px rounded-controle border border-encaixe bg-superficie p-0.75">
        {recentes.map((d) => (
          <button
            key={d}
            type="button"
            aria-pressed={dia === d}
            onClick={() => aoEscolher(d)}
            className="grid min-h-8 min-w-14 content-center justify-items-center rounded-xs px-2.5 font-cond text-corpo leading-4.5 font-semibold hover:bg-passa aria-pressed:bg-tinta aria-pressed:text-superficie pointer-coarse:min-h-11"
          >
            {diaCurto(d)}
            {d === hoje && <small className="font-sans text-apoio leading-3 font-normal">em andamento</small>}
          </button>
        ))}
      </div>
      <label className="inline-flex items-center gap-2 text-apoio text-apagado">
        Outro dia
        <input
          type="date"
          max={hoje}
          value={dia}
          onChange={(e) => Data.safeParse(e.target.value).success && aoEscolher(e.target.value)}
          className="h-(--altura-controle) rounded-controle border border-encaixe bg-superficie px-2 text-corpo text-tinta pointer-coarse:min-h-11"
        />
      </label>
    </div>
  );
}
