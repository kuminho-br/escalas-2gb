import { ChevronRight } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

/**
 * Um grupo de militares que abre e fecha (6.189, no "Trocar" e no "Escolher militar"): o cabeçalho é o botão "{título} ({quantos})", e a contagem continua à vista
 * com o grupo fechado. O grupo sem ninguém não some: diz isso (com busca, que ninguém tem esse nome nele). A lista rola dentro do grupo, para os cabeçalhos dos outros
 * não irem parar longe.
 */
export function GrupoRecolhivel({ titulo, quantos, abertoAoAbrir, comBusca, aoAlternar, children }: {
  titulo: string;
  quantos: number;
  abertoAoAbrir: boolean;
  comBusca?: boolean;
  /** para quem desmonta a lista e a monta de novo (a confirmação do "Trocar") lembrar como a pessoa deixou o grupo */
  aoAlternar?: (aberto: boolean) => void;
  children: ReactNode;
}) {
  const [aberto, setAberto] = useState(abertoAoAbrir);
  const id = useId();
  const alternar = () => {
    setAberto(!aberto);
    aoAlternar?.(!aberto);
  };
  return (
    <section aria-label={titulo} className="grid min-w-0 gap-1.5">
      <h3 className="text-sm font-medium">
        <button type="button" aria-expanded={aberto} aria-controls={aberto ? id : undefined} onClick={alternar} className="flex min-h-8 w-full items-center gap-1.5 rounded-md border-b border-linha text-left hover:bg-accent max-md:min-h-11">
          <ChevronRight aria-hidden className={cn('size-4 shrink-0 transition-transform', aberto && 'rotate-90')} />
          <span>{titulo}</span>{' '}
          <span className="font-normal text-apagado">({quantos})</span>
        </button>
      </h3>
      {aberto && (
        <div id={id} className="max-h-60 min-w-0 overflow-y-auto">
          {quantos === 0 ? <p className="text-sm text-apagado">{comBusca ? 'Ninguém com esse nome neste grupo.' : 'Ninguém neste grupo.'}</p> : children}
        </div>
      )}
    </section>
  );
}
