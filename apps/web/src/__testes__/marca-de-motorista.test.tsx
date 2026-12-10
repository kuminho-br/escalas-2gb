import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { MarcaDeMotorista, marcaDeMotorista } from '@/componentes/grade/MarcaDeMotorista';

// 6.162: a marca de motorista da placa da Grade. A categoria mais alta da CNH decide (E > D > C > B; A não conta): B é o carro de passeio; C, D e E, o carro de bombeiros.
describe('marcaDeMotorista', () => {
  it('a CNH B é o carro de passeio, com a dica do que ela habilita', () => {
    expect(marcaDeMotorista({ motorista: true, cnh: ['B'] })).toEqual({ icone: 'carro', categoria: 'B', dica: 'Motorista · CNH B (habilita B)' });
  });

  it('a CNH D é o carro de bombeiros', () => {
    expect(marcaDeMotorista({ motorista: true, cnh: ['D'] })).toEqual({ icone: 'bombeiro', categoria: 'D', dica: 'Motorista · CNH D (habilita D, C e B)' });
  });

  it('A e C: a mais alta decide, e a dica lista as categorias como vieram do cadastro', () => {
    expect(marcaDeMotorista({ motorista: true, cnh: ['A', 'C'] })).toEqual({ icone: 'bombeiro', categoria: 'C', dica: 'Motorista · CNH A e C (habilita C e B)' });
  });

  it('a CNH E habilita tudo de E a B', () => {
    const m = marcaDeMotorista({ motorista: true, cnh: ['E'] })!;
    expect(m.categoria).toBe('E');
    expect(m.dica.endsWith('(habilita E, D, C e B)')).toBe(true);
  });

  it('a categoria em minúscula vale, e a dica a escreve em maiúscula (Review Focus 2)', () => {
    expect(marcaDeMotorista({ motorista: true, cnh: ['b'] })).toEqual({ icone: 'carro', categoria: 'B', dica: 'Motorista · CNH B (habilita B)' });
  });

  it('a ordem do cadastro não importa: a mais alta decide (Review Focus 2)', () => {
    expect(marcaDeMotorista({ motorista: true, cnh: ['C', 'A'] })).toMatchObject({ icone: 'bombeiro', categoria: 'C', dica: 'Motorista · CNH C e A (habilita C e B)' });
  });

  it('sem marca: só a CNH A, a CNH vazia ou nula, e quem não é do quadro de motoristas', () => {
    expect(marcaDeMotorista({ motorista: true, cnh: ['A'] })).toBeNull();
    expect(marcaDeMotorista({ motorista: true, cnh: [] })).toBeNull();
    expect(marcaDeMotorista({ motorista: true, cnh: null })).toBeNull();
    expect(marcaDeMotorista({ motorista: false, cnh: ['D'] })).toBeNull();
  });
});

describe('MarcaDeMotorista', () => {
  it('com a CNH D: o ícone do carro de bombeiros e a letra, com o nome acessível', () => {
    render(<MarcaDeMotorista linha={{ motorista: true, cnh: ['D'] }} />);
    const marca = screen.getByRole('img', { name: 'Motorista · CNH D (habilita D, C e B)' });
    expect(marca).toHaveAttribute('data-icone', 'bombeiro');
    expect(marca).toHaveAttribute('title', 'Motorista · CNH D (habilita D, C e B)');
    expect(marca).toHaveTextContent('D');
    // o traço do ícone é o degradê vinho, declarado no próprio desenho
    const svg = marca.querySelector('svg')!;
    const id = svg.querySelector('linearGradient')!.getAttribute('id');
    expect(svg.querySelector('path')!.closest('[stroke]')?.getAttribute('stroke') ?? svg.getAttribute('stroke')).toBe(`url(#${id})`);
  });

  it('o degradê é medido no quadro de 24 do desenho, e não em cada traço: a reta (horizontal ou vertical) não some (achado da revisão)', () => {
    render(<MarcaDeMotorista linha={{ motorista: true, cnh: ['D'] }} />);
    const gradiente = screen.getByRole('img', { name: /CNH D/ }).querySelector('linearGradient')!;
    expect(gradiente).toHaveAttribute('gradientUnits', 'userSpaceOnUse');
    expect([gradiente.getAttribute('x1'), gradiente.getAttribute('y1'), gradiente.getAttribute('x2'), gradiente.getAttribute('y2')]).toEqual(['0', '0', '0', '24']);
  });

  it('com a CNH B: o carro de passeio', () => {
    render(<MarcaDeMotorista linha={{ motorista: true, cnh: ['B'] }} />);
    expect(screen.getByRole('img', { name: 'Motorista · CNH B (habilita B)' })).toHaveAttribute('data-icone', 'carro');
  });

  it('com só a CNH A: nada', () => {
    const { container } = render(<MarcaDeMotorista linha={{ motorista: true, cnh: ['A'] }} />);
    expect(container).toBeEmptyDOMElement();
  });
});
