// Quem é oficial e quem é praça (6.313.2, spec 2.5): uma regra só, fixa no código, como a hierarquia da CNH. Oficial é quem está no QOC ou no QOA;
// praça, quem está no QBMG; sem quadro continua nas escalas das praças (com a pendência na ficha, RN-137). Um quadro de outro nome não é oficial.
// A escala, a enquete e o resto da API usam estas siglas; a camada de visão (`quadro.oficial`, Configurações) é outra coisa: uma marca que o administrador liga.

/** Os quadros dos oficiais. */
export const QUADROS_DE_OFICIAL = ['QOC', 'QOA'] as const;

/** O quadro das praças. */
export const QUADRO_DE_PRACA = 'QBMG';

/** O quadro (sigla) é de oficial? `null` é quem está sem quadro: não é. */
export const ehOficialPeloQuadro = (quadro: string | null): boolean => quadro !== null && (QUADROS_DE_OFICIAL as readonly string[]).includes(quadro);
