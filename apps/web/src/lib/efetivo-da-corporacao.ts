// Os textos e as contas da tela Efetivo do dia da Visualização (6.158): o dia de serviço vai das 08h de um dia às 08h do seguinte; a tela o diz por extenso e desenha cada turno numa régua de 24 h.
import type { EstadoVisivel } from 'contratos';
import { hoje, somarDias } from './meses';
import { horaDoTurno } from './horario';

const SEMANA = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const SEMANA_CURTA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const MESES_CURTOS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
/** A hora em que o dia de serviço começa (e termina, no dia seguinte). */
const HORA_DO_DIA_DE_SERVICO = 8;

const partes = (dia: string) => {
  const [ano, mes, d] = dia.split('-').map(Number) as [number, number, number];
  return { ano, mes, dia: d, semana: new Date(`${dia}T00:00:00Z`).getUTCDay() };
};
const minutosDe = (hora: string) => Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3, 5));

/** '08:00' -> '8h'; '07:30' -> '7h30' (o formato do horário do turno, `lib/horario.ts`). */
export const horaCurta = horaDoTurno;

/** '2026-12-08' -> 'Terça, 8 de dezembro de 2026'. */
export function diaPorExtenso(dia: string): string {
  const p = partes(dia);
  return `${SEMANA[p.semana]}, ${p.dia} de ${MESES[p.mes - 1]} de ${p.ano}`;
}

/** '2026-12-08' -> 'ter 8 dez'. */
export function diaCurto(dia: string): string {
  const p = partes(dia);
  return `${SEMANA_CURTA[p.semana]} ${p.dia} ${MESES_CURTOS[p.mes - 1]}`;
}

/** O dia seguinte ao de serviço, como "qua 9"; o mês só entra quando muda ("sex 1 jan"). */
function diaSeguinteCurto(dia: string): string {
  const seguinte = somarDias(dia, 1);
  return seguinte.slice(0, 7) === dia.slice(0, 7) ? diaCurto(seguinte).replace(/ [a-zç]+$/, '') : diaCurto(seguinte);
}

/** 'das 8h às 8h de qua 9': o intervalo do dia de serviço. */
export function fimDoDiaDeServico(dia: string): string {
  return `das ${horaCurta('08:00')} às ${horaCurta('08:00')} de ${diaSeguinteCurto(dia)}`;
}

/** O dia anterior, dito como o seguinte ('seg 7'; na virada do mês, com o mês). */
function diaAnteriorCurto(dia: string): string {
  const anterior = somarDias(dia, -1);
  return anterior.slice(0, 7) === dia.slice(0, 7) ? diaCurto(anterior).replace(/ [a-zç]+$/, '') : diaCurto(anterior);
}

/** '8h às 20h'; quando o fim cai depois do dia de serviço, '20h às 8h de qua 9'; o que vem da véspera (6.202), '22h de seg 7 às 20h'. */
export function textoDoTurno(turno: { inicio: string; fim: string; fimNoDiaSeguinte: boolean; desde: number }, dia: string): string {
  // mais de 8h antes das 08h do dia é antes da meia-noite: começou na véspera
  const daVespera = turno.desde < -HORA_DO_DIA_DE_SERVICO * 60 ? ` de ${diaAnteriorCurto(dia)}` : '';
  // o turno que acaba à meia-noite diz "24h" e não leva o "de qua 9": a API marca o fim como do dia seguinte (`fim <= inicio`), mas é a meia-noite do mesmo dia
  const aMeiaNoite = turno.fim === '00:00';
  return `${horaCurta(turno.inicio)}${daVespera} às ${horaCurta(turno.fim, aMeiaNoite)}${turno.fimNoDiaSeguinte && !aMeiaNoite ? ` de ${diaSeguinteCurto(dia)}` : ''}`;
}

const HORA_EM_RECIFE = new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Recife', hour: '2-digit', hourCycle: 'h23' });

/** O dia de serviço em curso: antes das 08h de Recife ainda é o dia anterior. */
export function diaDeServicoEmCurso(agora: Date = new Date()): string {
  const hora = Number(HORA_EM_RECIFE.formatToParts(agora).find((p) => p.type === 'hour')!.value);
  return hora < HORA_DO_DIA_DE_SERVICO ? somarDias(hoje(agora), -1) : hoje(agora);
}

/** Onde o turno cai nas 24 h do dia de serviço, em % da régua: `de` é o começo e `ate` a largura, cortadas nas duas pontas (o que começa antes das 8h e é do dia entra pela esquerda, 6.202). */
export function reguaDoTurno({ desde, inicio, fim }: { desde: number; inicio: string; fim: string }): { de: number; ate: number } {
  const duracao = (minutosDe(fim) - minutosDe(inicio) + 1440) % 1440 || 1440;
  const de = Math.max(0, desde);
  return { de: (de * 100) / 1440, ate: (Math.max(0, Math.min(desde + duracao, 1440) - de) * 100) / 1440 };
}

/** '1 vaga aberta' / '2 vagas abertas'. */
export const pluralDe = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/** O estado da escala, em uma palavra: a retificação em andamento tem prioridade sobre "Publicada". */
export function textoDoEstado(estado: EstadoVisivel, emRetificacao: boolean): string {
  if (estado === 'previa') return 'Prévia';
  if (emRetificacao) return 'Em retificação';
  return { publicada: 'Publicada', retificada: 'Retificada', remessada: 'Remessada' }[estado];
}
