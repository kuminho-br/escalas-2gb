import { cn } from '@/lib/utils';

/**
 * O número sobre uma barra: a largura é o valor em relação ao maior da coluna (0 quando o maior é 0). `riscada` (6.277): um risco vinho tracejado corta a barra de lado a lado, por baixo do número (que fica numa
 * camada acima e segue legível); `dica` vai no `title` e vira o nome acessível do contêiner (`role="img"`: um `span` sem papel não tem nome para o leitor de tela; a dica já diz o número).
 */
export function BarraComparativa({ valor, maximo, className, riscada = false, dica }: { valor: number; maximo: number; className?: string; riscada?: boolean; dica?: string }) {
  const pct = maximo > 0 ? Math.min(100, (valor / maximo) * 100) : 0;
  return (
    <span className={cn('relative block h-6 overflow-hidden rounded bg-realce/[0.04]', className)} title={dica} role={dica ? 'img' : undefined} aria-label={dica}>
      <span data-barra aria-hidden className="absolute inset-y-0 left-0 rounded bg-vinho-texto/20" style={{ width: `${pct}%` }} />
      {riscada && <span data-risco aria-hidden className="absolute inset-x-0 top-1/2 -translate-y-1/2 border-t-2 border-dashed border-vinho-texto" />}
      <span className="relative z-10 grid h-full place-items-center font-cond text-sm font-semibold">{valor}</span>
    </span>
  );
}
