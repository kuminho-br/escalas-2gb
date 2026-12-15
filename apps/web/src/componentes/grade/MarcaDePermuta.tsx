import { ArrowLeftRight } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * A marca da permuta (6.85): duas setas num círculo branco, no canto de cima à direita do quadradinho do serviço. Não muda a cor, a letra, o contorno do choque nem o traço do afastado.
 * Fica sempre por cima, sem pegar o clique (quem clica é a célula).
 */
export function MarcaDePermuta({ className }: { className?: string }) {
  return (
    <span aria-hidden data-permuta className={cn('pointer-events-none absolute -top-[5px] -right-[5px] z-20 grid size-[11px] place-items-center rounded-full bg-superficie ring-1 ring-tinta', className)}>
      <ArrowLeftRight className="size-[7px] text-tinta" strokeWidth={2.5} />
    </span>
  );
}
