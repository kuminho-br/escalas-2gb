import { useQueries } from '@tanstack/react-query';
import type { MarcaDeNota as Marca, MarcasDeNota } from 'contratos';
import { consultaMarcasDeNota, partesDeMarcas } from '@/api/notas';
import { cn } from '@/lib/utils';

const ddmm = (dia: string) => `${dia.slice(8, 10)}/${dia.slice(5, 7)}`;

/**
 * O texto da bolinha (6.237): o da primeira nota aberta; se o prazo dela venceu (antes de hoje: no dia do prazo ainda não venceu), " (prazo vencido em dd/mm)"; se há mais notas abertas, " · +N notas"
 * ("+1 nota" no singular).
 */
export function dicaDaNota(m: Marca, hoje: string): string {
  const vencido = m.prazo !== null && m.prazo < hoje ? ` (prazo vencido em ${ddmm(m.prazo)})` : '';
  const mais = m.abertas > 1 ? ` · +${m.abertas - 1} ${m.abertas === 2 ? 'nota' : 'notas'}` : '';
  return `${m.primeira}${vencido}${mais}`;
}

/**
 * A bolinha de quem tem nota aberta (6.237), antes da patente na Grade e ao lado do nome nas listas de escolha: a cor `tinta` com um anel claro (não é a cor de nenhum serviço), o texto da primeira nota
 * ao passar o mouse e no leitor de tela. Nunca bloqueia nem muda a ordem: é só um aviso. Sem marca, não desenha nada.
 */
export function MarcaDeNota({ marca, hoje, className }: { marca: Marca | undefined; hoje: string; className?: string }) {
  if (!marca) return null;
  const dica = dicaDaNota(marca, hoje);
  return <span role="img" data-marca-de-nota aria-label={`Nota aberta: ${dica}`} title={dica} className={cn('inline-block size-2 shrink-0 rounded-full bg-tinta ring-2 ring-tinta/25', className)} />;
}

/**
 * As marcas de nota dos militares da tela: vazio enquanto carrega ou se a rota falhar (a marca é apoio: nada de mensagem de erro). Acima de 2000 ids o pedido sai em partes (6.239), uma consulta
 * por parte: a parte que falhar fica sem bolinha e as outras aparecem. A chave de cada consulta são os ids da parte, em ordem: os mesmos ids vêm do cache, sem pedido novo. Uma lista que
 * cresce aos poucos (os achados da busca) deve ir numa chamada própria, para não mudar as partes da lista que já foi pedida.
 */
export function useMarcasDeNota(militarIds: string[]): MarcasDeNota {
  return useQueries({ queries: partesDeMarcas(militarIds).map(consultaMarcasDeNota), combine: juntarMarcas });
}
const SEM_MARCAS: MarcasDeNota = {};
function juntarMarcas(partes: { data?: MarcasDeNota }[]): MarcasDeNota {
  const dadas = partes.flatMap((p) => (p.data ? [p.data] : []));
  return dadas.length ? Object.assign({}, ...dadas) : SEM_MARCAS;
}
