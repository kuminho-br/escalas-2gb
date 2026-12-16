import { anelDaCor, corClara, corLegivel } from '@/lib/cores';
import { cn } from '@/lib/utils';

/**
 * O quadradinho com a cor de um serviço; a cor muito clara ganha borda, para não sumir no branco. Mostra a cor salva, a mesma das marcas ao lado dele (as faixas, os blocos). Onde o que ele representa
 * está na cor ajustada das células (as cotas, 6.227), `ajustada` põe o quadrado nela: o quadrado tem sempre a cor do que ele representa. A cor salva não muda.
 */
export function QuadradoDaCor({ cor, ajustada = false, className }: { cor: string; ajustada?: boolean; className?: string }) {
  const fundo = ajustada ? corLegivel(cor).fundo : cor;
  return <span aria-hidden data-claro={corClara(fundo) ? '' : undefined} className={cn('size-3 shrink-0 rounded-sm', className)} style={{ backgroundColor: fundo, ...anelDaCor(fundo) }} />;
}
