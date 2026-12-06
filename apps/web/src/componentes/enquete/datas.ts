// As datas da enquete (6.122), sempre no horário de Recife.
const PARTES = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Recife', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

function partes(iso: string) {
  const p = Object.fromEntries(PARTES.formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return { dia: p.day!, mes: p.month!, ano: p.year!, hora: p.hour!, minuto: p.minute! };
}

/** "12/12" */
export const diaEMes = (iso: string) => {
  const p = partes(iso);
  return `${p.dia}/${p.mes}`;
};

/** "05/12/2026, às 21h14" */
export const diaEHora = (iso: string) => {
  const p = partes(iso);
  return `${p.dia}/${p.mes}/${p.ano}, às ${p.hora}h${p.minuto}`;
};

/** "05/12, 21h14" (a tabela dos votos) */
export const diaMesEHora = (iso: string) => {
  const p = partes(iso);
  return `${p.dia}/${p.mes}, ${p.hora}h${p.minuto}`;
};

/** "12/12, às 18h" (com os minutos só quando há) */
export const prazo = (iso: string) => {
  const p = partes(iso);
  return `${p.dia}/${p.mes}, às ${p.hora}h${p.minuto === '00' ? '' : p.minuto}`;
};

/** O instante como o campo de data e hora o escreve: "2027-03-10T08:00". */
export const paraOCampo = (iso: string) => {
  const p = partes(iso);
  return `${p.ano}-${p.mes}-${p.dia}T${p.hora}:${p.minuto}`;
};

/** O campo de data e hora, lido como horário de Recife (sem horário de verão). Vazio continua vazio. */
export const doCampo = (valor: string) => (valor ? `${valor}:00-03:00` : '');
