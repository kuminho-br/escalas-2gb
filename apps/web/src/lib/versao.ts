/** "Versão 1f6a4a6, de 02/12/2026": o commit e o dia do build (`__VERSAO__`, no vite.config.ts). Fora da hospedagem não há commit. */
export function textoDaVersao(v: typeof __VERSAO__): string {
  if (!v.commit) return 'Versão local';
  const [ano, mes, dia] = v.data.split('-');
  return `Versão ${v.commit}, de ${dia}/${mes}/${ano}`;
}
