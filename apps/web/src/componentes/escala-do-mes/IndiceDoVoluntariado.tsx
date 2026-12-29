import type { VoluntariadoDoCandidato } from 'contratos';
import { dicaDoIndice, textoDasHoras, textoDoIndice } from '@/lib/indice-do-voluntariado';

/**
 * O índice do voluntariado e as horas do mês (6.320), na linha do candidato, antes da barra de PJES ou de diárias: o índice ("4,0") em condensada e as horas ("96h · 32h", as marcadas e as de dias vermelhos) em
 * `apagado`. Segue o padrão da `BarraComparativa`: um só `role="img"`, cuja dica (a conta por extenso) é o `title` e o nome acessível; os textos de dentro ficam escondidos para o leitor de tela não ler duas vezes.
 */
export function IndiceDoVoluntariado({ v, mes }: { v: VoluntariadoDoCandidato; mes: string }) {
  const dica = dicaDoIndice(v, mes);
  return (
    <span className="flex shrink-0 items-baseline gap-1.5" title={dica} role="img" aria-label={dica}>
      <span aria-hidden className="font-cond text-base font-semibold">{textoDoIndice(v)}</span>
      <span aria-hidden className="text-xs text-apagado">{textoDasHoras(v)}</span>
    </span>
  );
}
