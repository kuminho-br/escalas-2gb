// A foto do registro da instrução é reduzida no aparelho antes do envio (6.204): a do celular tem de 2 a 5 MB, e o depósito guarda no banco.
const LADO_MAXIMO = 1600;
const QUALIDADE = 0.8;
export const MSG_FOTO_ILEGIVEL = 'Não deu para ler esta foto. Tente outra.';

/** A foto em JPEG, com o lado maior em até 1600 px (a menor não aumenta). Reconverter também deixa de fora a localização que o celular grava no arquivo. */
export async function reduzirFoto(arquivo: File): Promise<Blob> {
  let imagem: ImageBitmap;
  try {
    // a orientação gravada pelo celular vale: sem isto a foto em pé pode sair deitada
    imagem = await createImageBitmap(arquivo, { imageOrientation: 'from-image' });
  } catch {
    throw new Error(MSG_FOTO_ILEGIVEL);
  }
  try {
    const fator = Math.min(1, LADO_MAXIMO / Math.max(imagem.width, imagem.height));
    const tela = document.createElement('canvas');
    tela.width = Math.max(1, Math.round(imagem.width * fator));
    tela.height = Math.max(1, Math.round(imagem.height * fator));
    const pincel = tela.getContext('2d');
    if (!pincel) throw new Error(MSG_FOTO_ILEGIVEL);
    // o JPEG não tem transparência: o fundo de um PNG sai branco, e não preto
    pincel.fillStyle = 'white';
    pincel.fillRect(0, 0, tela.width, tela.height);
    pincel.drawImage(imagem, 0, 0, tela.width, tela.height);
    return await new Promise<Blob>((pronto, falhou) => tela.toBlob((b) => (b ? pronto(b) : falhou(new Error(MSG_FOTO_ILEGIVEL))), 'image/jpeg', QUALIDADE));
  } finally {
    imagem.close();
  }
}
