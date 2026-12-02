// O recorte da imagem da cena (/boas-vindas.jpg) dentro do quadro de boas-vindas. A tela inicial e a câmera da animação do login usam
// esta conta, e só ela: se um dia mudar, muda nos dois lugares de uma vez (6.42).

/** O tamanho da imagem final. */
export const IW = 1536;
export const IH = 1024;
/** O ponto da imagem (fração da altura) que fica no mesmo ponto do quadro: o chão molhado e o engate ficam à mostra, o céu sai primeiro. */
export const POSICAO_VERTICAL = 0.66;
/** Abaixo de 1024 px o quadro é mais alto que largo e corta dos lados: o ponto de 68% da largura da imagem fica no de 68% do quadro (6.102.1). */
export const POSICAO_HORIZONTAL_ESTREITA = 0.68;
/** O ponto horizontal do recorte para a largura da tela: no computador, o centro. */
export const posicaoHorizontal = (larguraDaTela: number) => (larguraDaTela < 1024 ? POSICAO_HORIZONTAL_ESTREITA : 0.5);
/** Os cantos do quadro (o raio de superfície, `rounded-superficie`); a câmera da animação pousa com a mesma silhueta. */
export const RAIO_DO_QUADRO = 12;

/**
 * A imagem cobre o quadro (`object-fit: cover`), com `horizontal` na horizontal (o centro, sem dizer) e `POSICAO_VERTICAL` na vertical (`object-position: center 66%`).
 * Devolve a escala (pixels da tela por pixel da imagem) e o canto da imagem que fica no canto do quadro, em coordenadas da imagem.
 */
export function recorteDaFaixa(largura: number, altura: number, horizontal = 0.5): { escala: number; x0: number; y0: number } {
  const escala = Math.max(largura / IW, altura / IH);
  const visivelW = largura / escala;
  const visivelH = altura / escala;
  return { escala, x0: (IW - visivelW) * horizontal, y0: (IH - visivelH) * POSICAO_VERTICAL };
}
