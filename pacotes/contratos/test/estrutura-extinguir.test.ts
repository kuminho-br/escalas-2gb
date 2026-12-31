import { describe, expect, it } from 'vitest';
import { oQueMoverAntesDeExtinguir } from '../src/estrutura.ts';

// 9.4 (P8): o aviso do Extinguir cita só o que existe, no singular e no plural.
describe('o que mover antes de extinguir uma unidade', () => {
  it.each([
    [2, 3, 'Antes de extinguir, mova as 2 unidades e os 3 militares lotados.'],
    [1, 0, 'Antes de extinguir, mova a unidade.'],
    [0, 1, 'Antes de extinguir, mova o militar lotado.'],
    [0, 3, 'Antes de extinguir, mova os 3 militares lotados.'],
    [2, 1, 'Antes de extinguir, mova as 2 unidades e o militar lotado.'],
    [1, 1, 'Antes de extinguir, mova a unidade e o militar lotado.'],
    [4, 0, 'Antes de extinguir, mova as 4 unidades.'],
  ])('%i unidades e %i militares: "%s"', (unidades, militares, frase) => {
    expect(oQueMoverAntesDeExtinguir(unidades, militares)).toBe(frase);
  });

  it('sem nada para mover, a frase não existe (quem chama só a mostra quando há o que mover)', () => {
    expect(oQueMoverAntesDeExtinguir(0, 0)).toBe('');
  });
});
