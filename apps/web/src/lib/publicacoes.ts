// o relógio de Recife, em aaaa-mm-dd
const FORMATO = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Recife', year: 'numeric', month: '2-digit', day: '2-digit' });

/** O dia de um instante, no relógio de Recife, sem zeros à esquerda: "1/12/2026". */
export function diaDaPublicacao(iso: string): string {
  const [ano, mes, dia] = FORMATO.format(new Date(iso)).split('-');
  return `${Number(dia)}/${Number(mes)}/${ano}`;
}

/** O endereço de uma publicação no site. */
export const caminhoDaPublicacao = (endereco: string) => `/publicacoes/${endereco}`;

const TIPOS: Record<string, string> = {
  'application/pdf': 'PDF',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'Word',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'Excel',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'PowerPoint',
  'image/png': 'Imagem',
  'image/jpeg': 'Imagem',
};

/** O tipo e o tamanho de um arquivo anexo: "PDF, 1,2 MB". */
export function tipoETamanho(mime: string, bytes: number): string {
  const tamanho = bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${TIPOS[mime] ?? 'Arquivo'}, ${tamanho}`;
}
