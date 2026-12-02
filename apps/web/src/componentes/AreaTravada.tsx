import type { AssuntoDaConfiguracao } from 'contratos';
import type { ReactNode } from 'react';
import { useTravadoPor } from '@/api/travas';

/**
 * O conteúdo de uma tela de assunto da configuração (6.98.2): com a trava de uma unidade de cima, todos os campos e botões de dentro ficam desabilitados (a API recusa a gravação de qualquer
 * modo). O aviso "Travado por" vai à parte, no alto da tela (`AvisoDeTrava`).
 */
export function AreaTravada({ assunto, unidadeId, children }: { assunto: AssuntoDaConfiguracao; unidadeId: string; children: ReactNode }) {
  const por = useTravadoPor(unidadeId, assunto);
  return <fieldset disabled={por !== null} className="contents">{children}</fieldset>;
}
