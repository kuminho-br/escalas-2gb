// 6.322: os textos do desligamento de uma escala herdada na unidade (a lista Escalas e a ficha).
import type { DesligamentoDaEscala } from 'contratos';
import { mesAtual } from './meses';

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

/** O mês como a marca o escreve: '2026-12' -> 'dez/2026'. */
export function mesDaMarca(mes: string): string {
  return `${MESES[Number(mes.slice(5, 7)) - 1] ?? mes.slice(5, 7)}/${mes.slice(0, 4)}`;
}

/** O desligamento já vale neste mês? O que começa depois deixa a escala na lista ativa, com a marca "Desliga…". */
export const desligadaAgora = (d: DesligamentoDaEscala | undefined, agora: string = mesAtual()): boolean => d !== undefined && d.desde <= agora;

/** O religar já marcado para depois: "Volta a valer em fev/2027" (nada quando o desligamento está aberto). */
export const voltaAValer = (d: DesligamentoDaEscala): string | null => (d.ate ? `Volta a valer em ${mesDaMarca(d.ate)}` : null);

/**
 * A marca do desligamento: "Desligada aqui desde dez/2026", "Desligada pelo 2º GB desde dez/2026" (a de cima desligou) e, no que ainda vai começar, "Desliga aqui a partir de jan/2027"
 * ("Desliga pelo 2º GB a partir de jan/2027").
 */
export function marcaDoDesligamento(d: DesligamentoDaEscala, agora: string = mesAtual()): string {
  const quem = d.por === null ? 'aqui' : `pelo ${d.por}`;
  return desligadaAgora(d, agora) ? `Desligada ${quem} desde ${mesDaMarca(d.desde)}` : `Desliga ${quem} a partir de ${mesDaMarca(d.desde)}`;
}
