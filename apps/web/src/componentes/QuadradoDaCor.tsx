import { anelDaCor, corClara, corLegivel } from '@/lib/cores';
import { cn } from '@/lib/utils';

/** O quadradinho com a cor de um serviço, a mesma das células (a ajustada para contraste, 6.227); a cor muito clara ganha borda, para não sumir no branco. A salva não muda. */
export function QuadradoDaCor({ cor, className }: { cor: string; className?: string }) {
  const { fundo } = corLegivel(cor);
  return <span aria-hidden data-claro={corClara(fundo) ? '' : undefined} className={cn('size-3 shrink-0 rounded-sm', className)} style={{ backgroundColor: fundo, ...anelDaCor(fundo) }} />;
}
