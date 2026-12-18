import { ChevronDown } from 'lucide-react';
import { estiloDaCor } from '@/lib/cores';
import { cn } from '@/lib/utils';

type ServicoDaEtiqueta = { turnoId: string; nome: string; cor?: string };

/**
 * O serviço na placa do militar (6.260, item 225): uma etiqueta na ponta direita, na cor do serviço (a do cadastro, ajustada para dar contraste: `estiloDaCor`). Com um serviço só, é fixa e não
 * recebe o clique (`pointer-events-none`: clicar nela escala, como o resto da placa). Com mais de um, um `<select>` nativo e transparente cobre a etiqueta: a lista abre ao tocar (no celular e no computador)
 * e o clique não chega ao botão da placa; a setinha diz que dá para trocar. Quem usa põe a etiqueta como irmã do botão da placa, dentro de um item `relative`, e reserva à direita (`pr-32`) o espaço dela.
 */
export function EtiquetaDoServico({ servicos, turnoId, aoTrocar, nome }: { servicos: ServicoDaEtiqueta[]; turnoId: string; aoTrocar?: (turnoId: string) => void; /** o nome de guerra: "Serviço de {nome}" */ nome: string }) {
  const atual = servicos.find((s) => s.turnoId === turnoId) ?? servicos[0];
  if (!atual) return null;
  const caixa = cn(
    'absolute top-1/2 right-2 inline-flex h-6 max-w-28 -translate-y-1/2 items-center gap-1 rounded-controle px-2 text-apoio leading-none font-medium',
    !atual.cor && 'border border-linha bg-passa text-tinta',
  );
  const estilo = atual.cor ? estiloDaCor(atual.cor) : undefined;
  if (servicos.length < 2) {
    return (
      <span role="img" aria-label={`Serviço de ${nome}: ${atual.nome}`} data-etiqueta-do-servico className={cn(caixa, 'pointer-events-none')} style={estilo}>
        <span className="min-w-0 truncate">{atual.nome}</span>
      </span>
    );
  }
  return (
    // o select é transparente: o foco do teclado (que o estilo.css desenha no próprio select) some com ele, então a etiqueta é quem mostra o anel
    <span data-etiqueta-do-servico data-com-troca className={cn(caixa, 'has-[select:focus-visible]:outline-2 has-[select:focus-visible]:outline-offset-2 has-[select:focus-visible]:outline-tinta')} style={estilo}>
      <span aria-hidden className="min-w-0 truncate">{atual.nome}</span>
      <ChevronDown aria-hidden className="size-3 shrink-0" strokeWidth={2.2} />
      <select aria-label={`Serviço de ${nome}`} value={turnoId} onChange={(e) => aoTrocar?.(e.target.value)} className="absolute inset-0 size-full cursor-pointer opacity-0">
        {servicos.map((s) => (
          <option key={s.turnoId} value={s.turnoId}>{s.nome}</option>
        ))}
      </select>
    </span>
  );
}
