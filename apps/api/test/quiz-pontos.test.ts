import { describe, expect, it } from 'vitest';
import { bonusDaSequencia, pontosDoAcerto } from '../src/quiz/pontos.ts';

// 6.118: acerto vale de 500 a 1000 conforme a rapidez; cada terceiro acerto seguido soma 200.
describe('os pontos do quiz', () => {
  it.each([[0, 20, 1000], [10_000, 20, 750], [20_000, 20, 500], [20_800, 20, 500], [7_500, 15, 750]])('%i ms de %i s valem %i', (ms, s, p) => {
    expect(pontosDoAcerto(ms, s)).toBe(p);
  });

  it('o 3º e o 6º acertos seguidos somam 200; os outros, nada', () => {
    expect([0, 1, 2, 3, 4, 5, 6].map(bonusDaSequencia)).toEqual([0, 0, 0, 200, 0, 0, 200]);
  });
});
