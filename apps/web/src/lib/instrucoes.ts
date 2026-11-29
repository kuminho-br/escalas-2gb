// Pequenos formatos das telas de Instruções (6.88).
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
