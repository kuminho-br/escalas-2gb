import { vi } from 'vitest';

/** O jsdom não decodifica nem desenha imagem: a imagem "lida" tem o tamanho pedido, e a tela de desenho só anota com que tamanho gravou. Devolve as gravações. */
export function simularImagens(largura = 800, altura = 600) {
  const gravadas: { largura: number; altura: number; tipo: string; qualidade: number }[] = [];
  vi.stubGlobal('createImageBitmap', async () => ({ width: largura, height: altura, close: () => {} }));
  HTMLCanvasElement.prototype.getContext = (() => ({ drawImage: () => {}, fillRect: () => {}, fillStyle: '' })) as unknown as typeof HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.toBlob = function (this: HTMLCanvasElement, pronto: BlobCallback, tipo = 'image/png', qualidade = 1) {
    gravadas.push({ largura: this.width, altura: this.height, tipo, qualidade });
    pronto(new Blob([new Uint8Array(200_000)], { type: tipo }));
  };
  let n = 0;
  URL.createObjectURL = () => `blob:foto-${++n}`;
  URL.revokeObjectURL = () => {};
  return gravadas;
}
