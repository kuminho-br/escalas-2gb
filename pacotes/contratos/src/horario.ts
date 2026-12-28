// O horário do turno num formato só em todo o sistema (6.315 e 6.315.1, item 46): "8h às 20h". Sem zero à esquerda, com "às" entre os dois, os minutos só quando houver ("7h30 às 19h30"),
// a meia-noite no fim como 24h ("16h às 24h") e no início como 0h ("0h às 8h"); o turno que vira o dia aparece como é ("20h às 8h"). Recebe "HH:MM" (com segundos, "HH:MM:SS", sai igual).
// A API (mensagens, planilha, PDFs) e o site usam esta mesma regra. Não valem para os eixos da régua ("00h, 06h") nem para a hora de um instante ("09h10").

/** "08:00" -> "8h"; "07:30" -> "7h30"; a meia-noite é "0h", ou "24h" quando é o fim do turno (`comoFim`). */
export function horaDoTurno(hhmm: string, comoFim = false): string {
  const [hh = '', mm = ''] = hhmm.split(':');
  const h = Number(hh);
  const m = mm.slice(0, 2);
  if (h === 0 && m === '00' && comoFim) return '24h';
  return m === '00' || m === '' ? `${h}h` : `${h}h${m}`;
}

/** "08:00", "20:00" -> "8h às 20h". */
export function horarioDoTurno(inicio: string, fim: string): string {
  return `${horaDoTurno(inicio)} às ${horaDoTurno(fim, true)}`;
}
