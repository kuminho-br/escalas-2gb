import { describe, expect, it } from 'vitest';
import { oQueMoverAntesDeExtinguir } from '../src/estrutura.ts';

// 9.4 (P8): o aviso do Extinguir cita só o que existe, no singular e no plural; 9.4.1 (P3): as unidades são "de baixo" (não parece mandar mover a própria unidade).
describe('o que mover antes de extinguir uma unidade', () => {
  it.each([
    [2, 3, 'Antes de extinguir, mova as 2 unidades de baixo e os 3 militares lotados.'],
    [1, 0, 'Antes de extinguir, mova a unidade de baixo.'],
    [0, 1, 'Antes de extinguir, mova o militar lotado.'],
    [0, 3, 'Antes de extinguir, mova os 3 militares lotados.'],
    [2, 1, 'Antes de extinguir, mova as 2 unidades de baixo e o militar lotado.'],
    [1, 1, 'Antes de extinguir, mova a unidade de baixo e o militar lotado.'],
    [4, 0, 'Antes de extinguir, mova as 4 unidades de baixo.'],
  ])('%i unidades e %i militares: "%s"', (unidades, militares, frase) => {
    expect(oQueMoverAntesDeExtinguir(unidades, militares)).toBe(frase);
  });

  it('sem nada para mover, a frase não existe (quem chama só a mostra quando há o que mover)', () => {
    expect(oQueMoverAntesDeExtinguir(0, 0)).toBe('');
  });
});
