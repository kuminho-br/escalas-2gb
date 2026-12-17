import { useQueries } from '@tanstack/react-query';
import type { MarcaDeNota as Marca, MarcasDeNota } from 'contratos';
import { StickyNote } from 'lucide-react';
import { useState } from 'react';
import { consultaMarcasDeNota, partesDeMarcas } from '@/api/notas';
import { cn } from '@/lib/utils';

const ddmm = (dia: string) => `${dia.slice(8, 10)}/${dia.slice(5, 7)}`;

/**
 * O texto da etiqueta (6.237, 6.248): o da primeira nota aberta; se o prazo dela venceu (antes de hoje: no dia do prazo ainda não venceu), " (prazo vencido em dd/mm)"; se há mais notas abertas, " · +N notas"
 * ("+1 nota" no singular).
 */
export function dicaDaNota(m: Marca, hoje: string): string {
  const vencido = m.prazo !== null && m.prazo < hoje ? ` (prazo vencido em ${ddmm(m.prazo)})` : '';
  const mais = m.abertas > 1 ? ` · +${m.abertas - 1} ${m.abertas === 2 ? 'nota' : 'notas'}` : '';
  return `${m.primeira}${vencido}${mais}`;
}

/** A etiqueta cheia na tinta (prancha da 6.248): o ícone de nota e o número de notas abertas das Escalas, letra branca de 12 px estreita, 18 px de altura. Não é a cor de nenhum serviço. */
const ETIQUETA = 'inline-flex h-[18px] shrink-0 items-center gap-[3px] rounded-[4px] bg-tinta pr-[5px] pl-1 font-cond text-xs leading-none font-bold tracking-[0.02em] text-superficie';

/** No celular em tela cheia (a coluna do militar de 112 px, 6.70) a etiqueta cai para 15 px: o ícone e a letra menores. */
export const ETIQUETA_PEQUENA_NO_CELULAR = 'max-md:h-[15px] max-md:gap-0.5 max-md:pr-1 max-md:pl-[3px] max-md:text-[11px] max-md:[&>svg]:size-2.5';

/** A faixa de 4 px na borda esquerda da placa ou do item (a mesma tinta da etiqueta): o olho acha o militar ao descer a coluna. O elemento precisa ser `relative`. */
export const FAIXA_DE_NOTA = 'relative before:absolute before:top-[3px] before:bottom-[3px] before:left-0 before:w-1 before:rounded-r-[3px] before:bg-tinta';
/** A faixa nas listas de escolha: um pouco mais afastada das bordas (o item é mais alto). */
export const FAIXA_DE_NOTA_NA_LISTA = 'relative before:absolute before:top-1.5 before:bottom-1.5 before:left-0 before:w-1 before:rounded-r-[3px] before:bg-tinta';

/**
 * A etiqueta de quem tem nota aberta das Escalas (6.248, no lugar da bolinha da 6.237): o ícone de nota e o número, no canto direito da placa na Grade (antes da marca de motorista, e não encolhe: quem
 * corta é o nome) e depois do nome nas listas de escolha. A dica (`title`) e o nome acessível são os de sempre (`dicaDaNota`). Nunca bloqueia nem muda a ordem: é só um aviso. Sem marca, não desenha nada.
 * Com `aoTocar` é um botão (nas listas, onde não há dica ao passar o mouse no celular: mostra o texto da primeira nota); sem ele é só a imagem (a Grade, onde a placa toda já é um botão).
 */
export function MarcaDeNota({ marca, hoje, className, aoTocar, aberta }: { marca: Marca | undefined; hoje: string; className?: string; aoTocar?: () => void; aberta?: boolean }) {
  if (!marca) return null;
  const dica = dicaDaNota(marca, hoje);
  const corpo = (
    <>
      <StickyNote aria-hidden className="size-3 shrink-0" strokeWidth={2.2} />
      {marca.abertas}
    </>
  );
  if (aoTocar) {
    return (
      <button type="button" data-marca-de-nota aria-label={`Nota aberta: ${dica}`} aria-expanded={aberta ?? false} title={dica} onClick={(e) => { e.stopPropagation(); aoTocar(); }} className={cn(ETIQUETA, 'cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tinta', className)}>
        {corpo}
      </button>
    );
  }
  return <span role="img" data-marca-de-nota aria-label={`Nota aberta: ${dica}`} title={dica} className={cn(ETIQUETA, className)}>{corpo}</span>;
}

/** O texto da primeira nota, numa linha embaixo do nome (o toque na etiqueta, nas listas de escolha): sem abrir a ficha. */
export function TextoDaNota({ marca, hoje }: { marca: Marca; hoje: string }) {
  return (
    <p data-texto-da-nota className="mt-1 flex basis-full gap-1.5 rounded-controle bg-passa px-[9px] py-1.5 text-apoio leading-[18px] text-tinta">
      <StickyNote aria-hidden className="mt-0.5 size-3.5 shrink-0 text-apagado" strokeWidth={2} />
      <span>{dicaDaNota(marca, hoje)}</span>
    </p>
  );
}

/** Qual lista mostra o texto da nota: um item por vez (tocar de novo fecha). */
export function useNotaMostrada(): [string | null, (id: string) => void] {
  const [aberta, setAberta] = useState<string | null>(null);
  return [aberta, (id) => setAberta((atual) => (atual === id ? null : id))];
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
