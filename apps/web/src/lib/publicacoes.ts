// o relógio de Recife, em aaaa-mm-dd
const FORMATO = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Recife', year: 'numeric', month: '2-digit', day: '2-digit' });

/** O dia de um instante, no relógio de Recife, sem zeros à esquerda: "1/12/2026". */
export function diaDaPublicacao(iso: string): string {
  const [ano, mes, dia] = FORMATO.format(new Date(iso)).split('-');
  return `${Number(dia)}/${Number(mes)}/${ano}`;
}

/** O endereço de uma publicação no site. */
export const caminhoDaPublicacao = (endereco: string) => `/publicacoes/${endereco}`;
