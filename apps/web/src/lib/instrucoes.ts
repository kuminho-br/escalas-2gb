// Pequenos formatos das telas de Instruções (6.88).
import { hoje } from '@/lib/meses';

const SEMANA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];

/** "2026-11-30" → "30/11" */
export const diaEMes = (data: string) => `${Number(data.slice(8))}/${Number(data.slice(5, 7))}`;
/** "30/11 a 6/12" */
export const periodoCurto = (inicio: string, fim: string) => `${diaEMes(inicio)} a ${diaEMes(fim)}`;
/** "quinta, 3/12" */
export const diaDaSemanaEMes = (data: string) => `${SEMANA[new Date(`${data}T12:00:00Z`).getUTCDay()]}, ${diaEMes(data)}`;

/** 2400000 → "2,3 MB"; 180000 → "176 KB" */
export function tamanhoLegivel(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/** "https://videos.exemplo.br/abordagem?x=1" → "videos.exemplo.br/abordagem" */
export function linkLegivel(link: string): string {
  try {
    const u = new URL(link);
    return `${u.host}${u.pathname === '/' ? '' : u.pathname}`;
  } catch {
    return link;
  }
}

/** A segunda-feira da semana de um dia 'aaaa-mm-dd'. */
export function segundaDaSemana(dia: string): string {
  const d = new Date(`${dia}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}
export function somarDiasDe(dia: string, n: number): string {
  const d = new Date(`${dia}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

const HORA_DE_RECIFE = new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Recife', hour: '2-digit', hourCycle: 'h23' });
/** O dia de serviço aberto agora (6.204): antes das 8h de Recife, o de ontem. É o dia que "Registrar a instrução de hoje" abre. */
export function diaDeServicoHoje(agora: Date = new Date()): string {
  return Number(HORA_DE_RECIFE.format(agora)) < 8 ? somarDiasDe(hoje(agora), -1) : hoje(agora);
}

/** "2026-11" → "novembro" (com o ano quando não é o de agora: "novembro de 2025"). */
export function nomeDoMes(mes: string): string {
  const nome = new Intl.DateTimeFormat('pt-BR', { month: 'long', timeZone: 'UTC' }).format(new Date(`${mes}-15T12:00:00Z`));
  return mes.slice(0, 4) === hoje().slice(0, 4) ? nome : `${nome} de ${mes.slice(0, 4)}`;
}

/** "2026-12-14" → "14/12/2026" */
export const dataCompleta = (data: string) => `${data.slice(8)}/${data.slice(5, 7)}/${data.slice(0, 4)}`;
