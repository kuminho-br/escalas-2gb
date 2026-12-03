import { pendentesPorExtenso } from '@/lib/missoes';
import { cn } from '@/lib/utils';

/** O losango vermelho com o número de missões (6.102.4): no título do painel e nas cartas dos módulos que as resolvem. */
export function Losango({ n, className }: { n: number; className?: string }) {
  return (
    <span role="img" aria-label={pendentesPorExtenso(n)} className={cn('losango grid size-6 flex-none place-items-center bg-alerta text-apoio leading-none font-bold text-white tabular-nums', className)}>
      {n}
    </span>
  );
}
