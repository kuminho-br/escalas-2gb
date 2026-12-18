import { useQueries } from '@tanstack/react-query';
import type { MarcaDeNota as Marca, MarcasDeNota } from 'contratos';
import { StickyNote } from 'lucide-react';
import { consultaMarcasDeNota, partesDeMarcas } from '@/api/notas';
import { cn } from '@/lib/utils';

/**
 * O texto da marca (6.237, 6.248, 6.249: o nome acessível da placa e a dica da linha): o da primeira nota aberta; se o prazo dela venceu (antes de hoje: no dia do prazo ainda não venceu), " (prazo vencido em dd/mm)"; se há mais notas abertas, " · +N notas"
 * ("+1 nota" no singular).
 */
export function dicaDaNota(m: Marca, hoje: string): string {
  const vencido = m.prazo !== null && m.prazo < hoje ? ` (prazo vencido em ${ddmm(m.prazo)})` : '';
  const mais = m.abertas > 1 ? ` · +${m.abertas - 1} ${m.abertas === 2 ? 'nota' : 'notas'}` : '';
  return `${m.primeira}${vencido}${mais}`;
}

/**
 * A marca da nota das Escalas (6.249, no lugar da etiqueta da 6.248): só a faixa vinho (`vinho-texto`: o vinho no tema claro e o rosa claro no escuro, onde o vinho cheio some sobre o painel) de 5 px na borda esquerda da placa ou do item, de ponta a ponta com 3 px de folga em cima e embaixo, raio
 * de 0 3 3 0. Sem número e sem ícone: o olho acha o militar ao descer a coluna, e o texto vem da espiada (Grade do computador) ou da linha da nota (listas). Não toma lugar do nome e fica à vista
 * em qualquer largura, inclusive na coluna de 112 px do celular em tela cheia. O elemento precisa ser `relative`.
 */
export const FAIXA_DE_NOTA = 'relative before:absolute before:top-[3px] before:bottom-[3px] before:left-0 before:w-[5px] before:rounded-r-[3px] before:bg-vinho-texto';
/** A faixa nas listas de escolha: o item é mais alto, então mais afastada das bordas (6 px). */
export const FAIXA_DE_NOTA_NA_LISTA = 'relative before:absolute before:top-1.5 before:bottom-1.5 before:left-0 before:w-[5px] before:rounded-r-[3px] before:bg-vinho-texto';

/**
 * A faixa nos cartões das listas de escolha (6.253, item 228): a borda esquerda do próprio cartão (o botão ou a placa), 5 px de `vinho-texto` da altura do cartão, cortada pelo raio dele. Quem usa
 * ainda põe a `NotaNaLista` dentro do cartão (`noCartao`). O cartão precisa ser `relative` com `overflow-hidden`, e o texto recua para 15 px.
 */
export const FAIXA_DE_NOTA_NO_CARTAO = 'relative overflow-hidden pl-[15px] before:absolute before:inset-y-0 before:left-0 before:w-[5px] before:bg-vinho-texto';

const ddmm = (dia: string) => `${dia.slice(8, 10)}/${dia.slice(5, 7)}`;

/**
 * A primeira nota à vista nas listas de escolha (Escolher militar, Trocar, em choque; 6.249): numa linha embaixo do item, o ícone de nota em vinho, o texto cortado com reticências, "prazo venceu em
 * dd/mm" em tom de pendência quando o prazo passou (antes de hoje: no dia do prazo ainda não venceu) e "+N" em negrito quando há mais notas abertas. Só texto: o clique na linha segue escalando.
 * Sem marca, não desenha nada. `noCartao` (6.253): a nota é a segunda linha do cartão, depois de um fio; é um `span` (um `p` não cabe dentro do botão do cartão).
 */
export function NotaNaLista({ marca, hoje, noCartao }: { marca: Marca | undefined; hoje: string; noCartao?: boolean }) {
  if (!marca) return null;
  return (
    <span data-nota-na-lista title={dicaDaNota(marca, hoje)} className={cn('flex min-w-0 basis-full items-center gap-[5px] text-apoio leading-[18px] text-vinho-texto', noCartao && 'mt-1.5 border-t border-linha pt-1.5 font-normal')}>
      <StickyNote aria-hidden className="size-[13px] shrink-0" strokeWidth={2.2} />
      <span className="min-w-0 truncate text-tinta">{marca.primeira}</span>
      {marca.prazo !== null && marca.prazo < hoje && <span data-vencida className="shrink-0 font-semibold text-pendencia">prazo venceu em {ddmm(marca.prazo)}</span>}
      {marca.abertas > 1 && <b className="shrink-0 font-semibold">+{marca.abertas - 1}</b>}
    </span>
  );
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
