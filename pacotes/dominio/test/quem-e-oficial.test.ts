import { describe, expect, it } from 'vitest';
import { ehOficialPeloQuadro, QUADRO_DE_PRACA, QUADROS_DE_OFICIAL } from '../src/quem-e-oficial.ts';

describe('quem é oficial (6.313.2, spec 2.5): uma regra só, fixa no código', () => {
  it('QOC e QOA são oficiais', () => {
    expect(ehOficialPeloQuadro('QOC')).toBe(true);
    expect(ehOficialPeloQuadro('QOA')).toBe(true);
  });

  it('QBMG é praça, e quem está sem quadro não é oficial', () => {
    expect(ehOficialPeloQuadro('QBMG')).toBe(false);
    expect(ehOficialPeloQuadro(null)).toBe(false);
  });

  it('um quadro de outro nome não é oficial, nem com a caixa diferente', () => {
    expect(ehOficialPeloQuadro('QOX')).toBe(false);
    expect(ehOficialPeloQuadro('qoc')).toBe(false);
    expect(ehOficialPeloQuadro('')).toBe(false);
  });

  it('as siglas que os trechos SQL usam são as mesmas da regra', () => {
    expect([...QUADROS_DE_OFICIAL]).toEqual(['QOC', 'QOA']);
    expect(QUADRO_DE_PRACA).toBe('QBMG');
    for (const sigla of QUADROS_DE_OFICIAL) expect(ehOficialPeloQuadro(sigla)).toBe(true);
    expect(ehOficialPeloQuadro(QUADRO_DE_PRACA)).toBe(false);
  });
});
