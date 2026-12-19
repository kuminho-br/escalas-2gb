import type { MapaDoLote } from 'contratos';

/**
 * 6.279: o lote lê o mapa uma vez por escolha. O que os cliques do próprio lote mudam nele (a cota gasta e a vaga que enche) a tela acerta aqui, sem ler o mapa de novo; `cota` e `vagaPorDia` contam o
 * que o lote escalou (ou desfez) desde a leitura do mapa. O que o lote não vê (outra pessoa escalando) o servidor recusa, e "Atualizar o mapa" lê o mapa quando se quer.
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
 * O motivo da célula depois do que o lote fez desde a leitura do mapa. Só mexe nos dois motivos que a tela sabe refazer: a cota esgotada e a vaga completa. Acrescenta quando o lote os causou e tira
 * quando o "Desfazer" os desfez; qualquer outro motivo (afastado, choque, CNH…) fica como o mapa disse.
 */
export function motivoAcertado(motivoDoMapa: string | null, { fraseEsgotada, resta, rotuloDaVaga, cheia, pagaCota }: Situacao): string | null {
  const daVaga = rotuloDaVaga ? `${rotuloDaVaga} já preenchido` : null;
  if (motivoDoMapa === null) {
    if (cheia && daVaga) return daVaga;
    if (pagaCota && resta === 0 && fraseEsgotada) return fraseEsgotada;
    return null;
  }
  if (fraseEsgotada && motivoDoMapa === fraseEsgotada && resta !== null && resta > 0) return null;
  if (daVaga && motivoDoMapa === daVaga && !cheia) return null;
  return motivoDoMapa;
}
