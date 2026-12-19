import type { MapaDoLote } from 'contratos';

/**
 * 6.279: o lote lê o mapa uma vez por escolha. O que os cliques do próprio lote mudam nele (a cota gasta e a vaga que enche) a tela acerta aqui, sem ler o mapa de novo; `cota` e `vagaPorDia` contam o
 * que o lote escalou desde a leitura do mapa. O que o lote não vê (outra pessoa escalando) o servidor recusa, e "Atualizar o mapa" lê o mapa quando se quer.
 */
export type Ajustes = { cota: number; vagaPorDia: Map<string, number> };
export const ajustesVazios = (): Ajustes => ({ cota: 0, vagaPorDia: new Map() });

/** Quantas escaladas ainda cabem na cota: o que o mapa traz menos o que o lote gastou; null sem cota (serviço ordinário). */
export function restaDaCota(cota: MapaDoLote['cota'], a: Ajustes): number | null {
  return cota ? Math.max(0, cota.quantidade - cota.usadas - a.cota) : null;
}

/** A vaga escolhida está completa no dia: o que o mapa trouxe mais o que o lote escalou nela; sem máximo, nunca enche. */
export function vagaCheia(vaga: MapaDoLote['vaga'], data: string, a: Ajustes): boolean {
  if (!vaga || vaga.maximo === null) return false;
  return (vaga.ocupados[data] ?? 0) + (a.vagaPorDia.get(data) ?? 0) >= vaga.maximo;
}

type Situacao = {
  /** a frase de quando a cota acaba (a da API); null sem cota */
  fraseEsgotada: string | null;
  /** o que resta da cota já com o que o lote gastou; null sem cota */
  resta: number | null;
  /** "Chefe, ABT": a vaga escolhida antes dos cliques; null sem vaga escolhida */
  rotuloDaVaga: string | null;
  cheia: boolean;
  /** a escalada desta célula gasta cota (quem está no turno sem função e vai para a vaga, não) */
  pagaCota: boolean;
};

/**
 * O motivo da célula depois do que o lote escalou desde a leitura do mapa. Só acrescenta os dois motivos que o próprio lote causa: a vaga que encheu e a cota que acabou. Qualquer outro motivo
 * (afastado, choque, CNH, ou o que o mapa já travou) fica como o mapa disse; o que o Desfazer liberou vem do mapa lido de novo ao fim dele.
 */
export function motivoAcertado(motivoDoMapa: string | null, { fraseEsgotada, resta, rotuloDaVaga, cheia, pagaCota }: Situacao): string | null {
  if (motivoDoMapa !== null) return motivoDoMapa;
  if (cheia && rotuloDaVaga) return `${rotuloDaVaga} já preenchido`;
  if (pagaCota && resta === 0 && fraseEsgotada) return fraseEsgotada;
  return null;
}
