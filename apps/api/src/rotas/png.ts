// As medidas de um PNG pelo começo do arquivo (6.102.3), sem biblioteca de imagem: os 8 bytes da assinatura e o bloco IHDR, que é sempre o primeiro.
const ASSINATURA = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const IHDR = [0x49, 0x48, 0x44, 0x52];

/** A largura e a altura, em pixels; null se os bytes não são o começo de um PNG. */
export function medidasDoPng(bytes: Uint8Array): { largura: number; altura: number } | null {
  if (bytes.byteLength < 24 || !ASSINATURA.every((b, i) => bytes[i] === b) || !IHDR.every((b, i) => bytes[12 + i] === b)) return null;
  const visao = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return { largura: visao.getUint32(16), altura: visao.getUint32(20) };
}
