import { Flame } from 'lucide-react';
import { ddmm } from '@/lib/evidencia';

/** O selo do módulo em evidência (6.183): "Em evidência até 20/12", com a chama, no bloco e no alto das colunas de Missões e Publicações. */
export function SeloDeEvidencia({ ate }: { ate: string }) {
  return (
    <span className="v5-evid-tag">
      <Flame aria-hidden className="size-3.5" />
      Em evidência até {ddmm(ate)}
    </span>
  );
}
