// O medidor de tráfego do banco (6.214): o tamanho em KB, MB e GB, com vírgula, e o número com ponto de milhar.
const UM_DECIMAL = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });
const INTEIRO = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });

/** 0 -> "0 B"; 1536 -> "1,5 KB"; 310 MB -> "310 MB"; 1,2 GB -> "1,2 GB". Uma casa só, e só quando há. */
export function formatarBytes(bytes: number): string {
  if (bytes < 1024) return `${INTEIRO.format(bytes)} B`;
  const unidades = ['KB', 'MB', 'GB', 'TB'];
  let valor = bytes / 1024;
  let i = 0;
  while (valor >= 1024 && i < unidades.length - 1) {
    valor /= 1024;
    i++;
  }
  return `${UM_DECIMAL.format(valor)} ${unidades[i]}`;
}

/** 1200 -> "1.200". */
export const formatarNumero = (n: number): string => INTEIRO.format(n);
