import { describe, expect, it } from 'vitest';
import { medidorDoNavegador, medidorEstimado } from '@/lib/medida-do-texto';

// 6.287 (itens 245 e 247): o medidor de texto que a conta de largura das placas usa. Sem layout (o jsdom), vale a estimativa: 0,6 × o tamanho da fonte × as letras.
describe('o medidor de texto', () => {
  it('a estimativa: 13 px na patente e no selo (text-apoio) e 15 px no nome (text-corpo)', () => {
    expect(medidorEstimado('ABCDE', 'patente')).toBeCloseTo(0.6 * 13 * 5);
    expect(medidorEstimado('ABCDE', 'selo')).toBeCloseTo(0.6 * 13 * 5);
    expect(medidorEstimado('ABCDE', 'nome')).toBeCloseTo(0.6 * 15 * 5);
    expect(medidorEstimado('', 'nome')).toBe(0);
  });

  it('sem canvas (o jsdom), o do navegador cai na estimativa', () => {
    const medir = medidorDoNavegador();
    expect(medir('JULIO CEZAR', 'nome')).toBe(medidorEstimado('JULIO CEZAR', 'nome'));
    expect(medir('Sgt', 'selo')).toBe(medidorEstimado('Sgt', 'selo'));
  });
});
