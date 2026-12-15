// As coordenadas coladas (6.210.3, decisão 18): do celular ou do Google Maps, em decimal ("-8.05, -34.9", "-8,05; -34,9") ou em graus ("8°03'12\"S 34°52'30\"W"; L e O valem como leste e oeste).
// Latitude primeiro, longitude depois, como o Google Maps copia. O que não é um par de coordenadas no intervalo vale null: quem usa decide o que dizer.

export type Coordenadas = { lat: number; lng: number };

const NUMERO = String.raw`-?\d+(?:[.,]\d+)?`;
const PONTO = String.raw`-?\d+(?:\.\d+)?`;
const VIRGULA = String.raw`-?\d+,\d+`;

const num = (s: string) => Number(s.trim().replace(',', '.'));

function emDecimal(t: string): [number, number] | null {
  const par = (a: string, b: string): [number, number] => [num(a), num(b)];
  // "lat; lng": o ponto e vírgula separa, e cada número pode ter vírgula decimal
  let m = new RegExp(`^(${NUMERO})\\s*;\\s*(${NUMERO})$`).exec(t);
  if (m) return par(m[1]!, m[2]!);
  // "lat, lng", com ponto decimal
  m = new RegExp(`^(${PONTO})\\s*,\\s*(${PONTO})$`).exec(t);
  if (m) return par(m[1]!, m[2]!);
  // "lat lng", com ponto ou vírgula decimal
  m = new RegExp(`^(${NUMERO})\\s+(${NUMERO})$`).exec(t);
  if (m) return par(m[1]!, m[2]!);
  // "lat, lng", os dois com vírgula decimal
  m = new RegExp(`^(${VIRGULA})\\s*,\\s*(${VIRGULA})$`).exec(t);
  if (m) return par(m[1]!, m[2]!);
  return null;
}

const PARTE = String.raw`(-?)\s*(\d{1,3})\s*[°º]\s*(?:(\d{1,2})\s*['’′]\s*(?:(\d{1,2}(?:[.,]\d+)?)\s*(?:"|”|″|''|’’|′′)\s*)?)?([NSLEWO])?`;
const EM_GRAUS = new RegExp(`^${PARTE}\\s*[,;]?\\s*${PARTE}$`, 'i');
const SINAL_DA_LETRA: Record<string, 1 | -1> = { N: 1, S: -1, L: 1, E: 1, W: -1, O: -1 };

function emGraus(t: string): [number, number] | null {
  const m = EM_GRAUS.exec(t);
  if (!m) return null;
  const parte = (i: number, letrasValidas: string): number | null => {
    const [menos, graus, minutos, segundos, letra] = [m[i]!, m[i + 1]!, m[i + 2], m[i + 3], m[i + 4]?.toUpperCase()];
    if (letra && !letrasValidas.includes(letra)) return null;
    const min = minutos === undefined ? 0 : Number(minutos);
    const seg = segundos === undefined ? 0 : num(segundos);
    if (min >= 60 || seg >= 60) return null;
    const valor = Number(graus) + min / 60 + seg / 3600;
    return (menos || (letra && SINAL_DA_LETRA[letra] === -1) ? -1 : 1) * valor;
  };
  const lat = parte(1, 'NS');
  const lng = parte(6, 'LEWO');
  return lat === null || lng === null ? null : [lat, lng];
}

/** O par de coordenadas que o texto diz, ou null se não for um (ou se estiver fora do intervalo: latitude de -90 a 90 e longitude de -180 a 180). */
export function lerCoordenadas(texto: string): Coordenadas | null {
  const t = texto.trim().replace(/^[([]\s*|\s*[)\]]$/g, '');
  if (!t) return null;
  const par = emGraus(t) ?? emDecimal(t);
  if (!par) return null;
  const [lat, lng] = par;
  return Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;
}

/** Como o campo mostra o local marcado: cinco casas, e dá para colar de volta. */
export const formatarCoordenadas = ({ lat, lng }: Coordenadas): string => `${lat.toFixed(5)}, ${lng.toFixed(5)}`;

/**
 * O ponto cai fora de Pernambuco? A caixa vai de -10 a -3 de latitude e de -42 a -32 de longitude: o estado inteiro e Fernando de Noronha. Serve só para avisar de latitude e longitude trocadas ("-34.9, -8.05"),
 * nunca para recusar.
 */
export const foraDePernambuco = (lat: number, lng: number): boolean => lat < -10 || lat > -3 || lng < -42 || lng > -32;
