import type { AssuntoDaConfiguracao } from 'contratos';
import { Lock } from 'lucide-react';
import { useTravadoPor } from '@/api/travas';

/** O aviso no alto da tela de um assunto da configuração travado por uma unidade de cima (6.98.2). Sem trava, não mostra nada. */
export function AvisoDeTrava({ assunto, unidadeId }: { assunto: AssuntoDaConfiguracao; unidadeId: string }) {
  const por = useTravadoPor(unidadeId, assunto);
  if (!por) return null;
  return (
    <p role="status" className="flex items-center gap-2 rounded-md bg-pendencia-fundo px-3 py-2 text-corpo text-pendencia">
      <Lock aria-hidden className="size-4 shrink-0" />
      {`Travado por ${por.rotulo}. Só ${por.rotulo} muda este assunto.`}
    </p>
  );
}
