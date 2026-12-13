import { useEffect, useRef, type ReactNode } from 'react';
import { iniciarFogo } from '@/componentes/enquete/fogo';
import { pedeMenosMovimento } from '@/lib/transicao-login/regra';
import { cn } from '@/lib/utils';

/** A altura do alto da coluna que pega fogo (mais ou menos os primeiros 90 px, 6.183). */
const ALTURA_DO_FOGO = 90;

/**
 * Missões e Publicações não têm bloco: em evidência, pega fogo o alto da coluna, com o mesmo fogo da carta da enquete e o mesmo selo (o selo vai dentro do painel). Fora da evidência, só passa o painel adiante.
 * O painel é cortado pelo chanfro, e as chamas passam das bordas: por isso o fogo mora neste invólucro, e não no painel. Com menos movimento, o alto fica aceso, sem chamas.
 */
export function FogoNoAlto({ ate, children }: { ate?: string; children: ReactNode }) {
  const calmo = pedeMenosMovimento();
  const queima = Boolean(ate) && !calmo;
  const caixa = useRef<HTMLDivElement>(null);
  const fora = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!queima || !caixa.current || !fora.current) return;
    return iniciarFogo(caixa.current, fora.current, null, { topo: ALTURA_DO_FOGO });
  }, [queima]);
  if (!ate) return <>{children}</>;
  return (
    <div ref={caixa} data-em-evidencia className={cn('v5-painel evid relative isolate min-w-0', calmo && 'calmo')}>
      {queima && <canvas ref={fora} aria-hidden className="fogo-fora" />}
      {children}
    </div>
  );
}
