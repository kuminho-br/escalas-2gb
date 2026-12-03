import { pedeMenosMovimento } from '@/lib/transicao-login/regra';
import { cn } from '@/lib/utils';

const TAMANHOS = { fina: 'h-1.5 w-full', mini: 'h-1.5 w-5 flex-none', grande: 'h-2.5 w-full' };

/**
 * A faixa refletiva da farda (6.102.2): uma fita escura com as listras limão, prata e limão. `enchendo` é a carga do site: acende da esquerda para a direita, com um brilho na ponta que
 * some no fim, e recomeça enquanto a carga dura. `cheia` é a faixa parada; com menos movimento pedido ao aparelho, é sempre ela. É só desenho: quem carrega diz o que carrega.
 */
export function FaixaRefletiva({ modo, tamanho, className }: { modo: 'enchendo' | 'cheia'; tamanho: keyof typeof TAMANHOS; className?: string }) {
  const como = modo === 'enchendo' && pedeMenosMovimento() ? 'cheia' : modo;
  return (
    <span aria-hidden="true" data-faixa-refletiva="" data-modo={como} data-tamanho={tamanho} className={cn('faixa-refletiva relative block overflow-hidden rounded-full', TAMANHOS[tamanho], className)}>
      <span data-acesa="" className="faixa-acesa">
        {como === 'enchendo' && <span data-ponta="" className="faixa-ponta" />}
      </span>
    </span>
  );
}
