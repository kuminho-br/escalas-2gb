// Em que dia de serviço (das 08h de D às 08h de D+1) um serviço entra (6.202, item 166): naquele em que passa a maior parte das horas; no empate, no dia em que começa. A tela do Efetivo do dia da
// Visualização e o documento em PDF usam esta mesma conta.
import { duracaoMinutos } from 'dominio';
import { agoraRecife, somarDias } from '../datas.ts';

const VIRADA = 8 * 60;
const MEIO_DIA_DE_SERVICO = 12 * 60;
const DIA = 24 * 60;
const minutos = (hora: string) => Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3, 5));

/** Os minutos, a partir das 08h do dia de serviço em que o turno COMEÇA, até o começo dele (de 0 a 1439). */
const desdeAsOito = (inicio: string) => (minutos(inicio) - VIRADA + DIA) % DIA;

/** Se o turno passa mais tempo depois das 8h seguintes do que antes delas, ele é do dia de serviço seguinte ao que começa. */
const passaAoSeguinte = (inicio: string, fim: string) => {
  const antes = Math.min(duracaoMinutos(inicio, fim), DIA - desdeAsOito(inicio));
  return duracaoMinutos(inicio, fim) - antes > antes;
};

export function diaDoServico(data: string, inicio: string, fim: string): string {
  const comeca = minutos(inicio) < VIRADA ? somarDias(data, -1) : data;
  return passaAoSeguinte(inicio, fim) ? somarDias(comeca, 1) : comeca;
}

/** O mesmo dia, dito pelos minutos a partir das 08h dele: negativo para quem começa antes das 8h e entra no próprio dia. */
const desdeODiaDele = (inicio: string, fim: string) => desdeAsOito(inicio) - (passaAoSeguinte(inicio, fim) ? DIA : 0);

/**
 * O turno do documento dentro do dia de serviço (A das 8h às 20h; B das 20h às 8h): aquele em que o serviço passa mais tempo; no empate, aquele em que começa. `desde` é a hora de começo em minutos a partir
 * das 8h do dia, para a ordem dentro da folha.
 */
export function turnoNoDiaDeServico(inicio: string, fim: string): { turno: 'A' | 'B'; desde: number } {
  const desde = desdeODiaDele(inicio, fim);
  const ate = desde + duracaoMinutos(inicio, fim);
  const dentro = (de: number, para: number) => Math.max(0, Math.min(ate, para) - Math.max(desde, de));
  const a = dentro(0, MEIO_DIA_DE_SERVICO);
  const b = dentro(MEIO_DIA_DE_SERVICO, DIA);
  return { turno: a > b || (a === b && desde < MEIO_DIA_DE_SERVICO) ? 'A' : 'B', desde };
}

/** O dia de serviço aberto agora (6.204): antes das 8h de Recife, o de ontem. */
export function diaDeServicoDe(agora: Date = new Date()): string {
  const { dia, minutos: passados } = agoraRecife(agora);
  return passados < VIRADA ? somarDias(dia, -1) : dia;
}

/** Se agora está no dia de serviço de `data` (das 08h dela às 08h do dia seguinte, com as duas pontas): o prazo do registro da instrução para quem não é gestor (6.204). */
export function noDiaDeServico(data: string, agora: Date = new Date()): boolean {
  const { dia, minutos: passados } = agoraRecife(agora);
  return (dia === data && passados >= VIRADA) || (dia === somarDias(data, 1) && passados <= VIRADA);
}
