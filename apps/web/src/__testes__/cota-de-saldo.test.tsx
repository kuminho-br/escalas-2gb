import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CotaDeSaldo, NumeroDaCota } from '@/componentes/CotaDeSaldo';
import * as regra from '@/lib/transicao-login/regra';

// 6.38, Task 7: a cota de saldo do Adm à vista. 6.144 (item 30): a barra é de segmentos, um por saldo, em lâminas inclinadas (estilo B, tamanho "Maior" do mockup aprovado em 05/12);
// o que passa da cota entra em âmbar depois do último segmento; passar nunca trava. Dados fictícios.
afterEach(() => vi.restoreAllMocks());

const segmentos = (barra: HTMLElement) => [...barra.querySelectorAll<HTMLElement>('[data-segmento]')];
const tipos = (barra: HTMLElement) => segmentos(barra).map((x) => x.dataset.segmento);
const px = (v: string) => parseFloat(v.replace('px', ''));
/** a largura da barra sem as folgas das pontas: a soma dos segmentos mais as frestas */
const larguraDosSegmentos = (barra: HTMLElement) => segmentos(barra).reduce((soma, x) => soma + px(x.style.width), 0) + px(barra.style.gap) * (segmentos(barra).length - 1);
const repete = (tipo: string, n: number) => Array.from({ length: n }, () => tipo);
/** O fim da animação: o jsdom não tem AnimationEvent, e então o React escuta o nome com prefixo (webkitAnimationEnd); o navegador de verdade manda animationend. Manda os dois. */
const fimDaAnimacao = (el: Element) => {
  fireEvent(el, new Event('animationend', { bubbles: true }));
  fireEvent(el, new Event('webkitAnimationEnd', { bubbles: true }));
};

describe('CotaDeSaldo (a barra de segmentos)', () => {
  it('2 de 6: seis segmentos, dois cheios e quatro vazios; rótulo "2 de 6 saldos no mês"', () => {
    render(<CotaDeSaldo feitos={2} total={6} />);
    const barra = screen.getByRole('img', { name: '2 de 6 saldos no mês' });
    expect(barra).toHaveAttribute('title', '2 de 6 saldos no mês');
    expect(barra).toHaveAttribute('data-estado', 'dentro');
    expect(tipos(barra)).toEqual(['cheio', 'cheio', ...repete('vazio', 4)]);
  });

  it('6 de 6: tudo cheio, ainda dentro da cota; segmentos de 7,5 px com fresta de 2 px (a barra de seis mede 55 px)', () => {
    render(<CotaDeSaldo feitos={6} total={6} />);
    const barra = screen.getByRole('img', { name: '6 de 6 saldos no mês' });
    expect(tipos(barra)).toEqual(repete('cheio', 6));
    expect(barra).toHaveAttribute('data-estado', 'dentro');
    for (const x of segmentos(barra)) expect(x.style.width).toBe('7.5px');
    expect(barra.style.gap).toBe('2px');
    expect(larguraDosSegmentos(barra)).toBeCloseTo(55, 3);
  });

  it('8 de 6: oito segmentos, seis cheios e dois acima; rótulo "8 de 6 saldos no mês (2 acima da cota)"; data-estado acima', () => {
    render(<CotaDeSaldo feitos={8} total={6} />);
    const barra = screen.getByRole('img', { name: '8 de 6 saldos no mês (2 acima da cota)' });
    expect(barra).toHaveAttribute('title', '8 de 6 saldos no mês (2 acima da cota)');
    expect(barra).toHaveAttribute('data-estado', 'acima');
    expect(tipos(barra)).toEqual([...repete('cheio', 6), ...repete('acima', 2)]);
    // os âmbar têm a mesma largura dos outros
    for (const x of segmentos(barra)) expect(x.style.width).toBe('7.5px');
  });

  it('14 de 6: dez segmentos à vista (6 cheios e 4 acima), e o rótulo diz 14 de 6 (8 acima da cota)', () => {
    render(<CotaDeSaldo feitos={14} total={6} />);
    const barra = screen.getByRole('img', { name: '14 de 6 saldos no mês (8 acima da cota)' });
    expect(tipos(barra)).toEqual([...repete('cheio', 6), ...repete('acima', 4)]);
  });

  it('cota 12: doze segmentos, e a largura somada com as frestas dá 55 px (fresta de 1 px acima da cota 10)', () => {
    render(<CotaDeSaldo feitos={5} total={12} />);
    const barra = screen.getByRole('img', { name: '5 de 12 saldos no mês' });
    expect(segmentos(barra)).toHaveLength(12);
    expect(barra.style.gap).toBe('1px');
    expect(larguraDosSegmentos(barra)).toBeCloseTo(55, 3);
    expect(tipos(barra)).toEqual([...repete('cheio', 5), ...repete('vazio', 7)]);
  });

  it('cota 8 (fresta de 2 px) e cota 20 (fresta de 1 px): a barra mantém os 55 px, e o segmento afina', () => {
    const { unmount } = render(<CotaDeSaldo feitos={0} total={8} />);
    let barra = screen.getByRole('img', { name: '0 de 8 saldos no mês' });
    expect(barra.style.gap).toBe('2px');
    expect(larguraDosSegmentos(barra)).toBeCloseTo(55, 3);
    unmount();
    render(<CotaDeSaldo feitos={0} total={20} />);
    barra = screen.getByRole('img', { name: '0 de 20 saldos no mês' });
    expect(barra.style.gap).toBe('1px');
    expect(larguraDosSegmentos(barra)).toBeCloseTo(55, 3);
    expect(px(segmentos(barra)[0]!.style.width)).toBeCloseTo((55 - 19) / 20, 3);
  });

  it('cota 4: quatro segmentos de 7,5 px (a barra é mais curta, não se estica)', () => {
    render(<CotaDeSaldo feitos={1} total={4} />);
    const barra = screen.getByRole('img', { name: '1 de 4 saldos no mês' });
    expect(segmentos(barra)).toHaveLength(4);
    for (const x of segmentos(barra)) expect(x.style.width).toBe('7.5px');
    expect(barra.style.gap).toBe('2px');
  });

  it('cota 0: 1 saldo dá um segmento acima; 0 dá nenhum, com o rótulo "0 de 0 saldos no mês"', () => {
    const { rerender } = render(<CotaDeSaldo feitos={1} total={0} />);
    let barra = screen.getByRole('img', { name: '1 de 0 saldos no mês (1 acima da cota)' });
    expect(barra).toHaveAttribute('data-estado', 'acima');
    expect(tipos(barra)).toEqual(['acima']);
    expect(segmentos(barra)[0]!.style.width).toBe('7.5px');
    rerender(<CotaDeSaldo feitos={0} total={0} />);
    barra = screen.getByRole('img', { name: '0 de 0 saldos no mês' });
    expect(barra).toHaveAttribute('data-estado', 'dentro');
    expect(segmentos(barra)).toHaveLength(0);
  });

  it('rerender de 2 para 3: o terceiro segmento ganha data-novo; de 3 para 2, nenhum; na montagem, nenhum', () => {
    const { rerender } = render(<CotaDeSaldo feitos={2} total={6} />);
    let barra = screen.getByRole('img');
    expect(barra.querySelectorAll('[data-novo]')).toHaveLength(0);
    rerender(<CotaDeSaldo feitos={3} total={6} />);
    barra = screen.getByRole('img');
    expect(segmentos(barra).map((x) => x.hasAttribute('data-novo'))).toEqual([false, false, true, false, false, false]);
    expect(segmentos(barra)[2]).toHaveAttribute('data-segmento', 'cheio');
    // o valor diminui (um saldo foi tirado): sem clarão, e o segmento volta a ser só contorno
    rerender(<CotaDeSaldo feitos={2} total={6} />);
    barra = screen.getByRole('img');
    expect(barra.querySelectorAll('[data-novo]')).toHaveLength(0);
    expect(tipos(barra)).toEqual(['cheio', 'cheio', ...repete('vazio', 4)]);
  });

  it('passando da cota, o segmento âmbar que entrou é o novo; e o clarão sai quando a animação acaba (um re-render não o repete)', () => {
    const { rerender } = render(<CotaDeSaldo feitos={6} total={6} />);
    rerender(<CotaDeSaldo feitos={7} total={6} />);
    const barra = screen.getByRole('img');
    const novo = segmentos(barra).filter((x) => x.hasAttribute('data-novo'));
    expect(novo).toHaveLength(1);
    expect(novo[0]).toHaveAttribute('data-segmento', 'acima');
    fimDaAnimacao(novo[0]!);
    expect(barra.querySelectorAll('[data-novo]')).toHaveLength(0);
    rerender(<CotaDeSaldo feitos={7} total={6} className="x" />);
    expect(screen.getByRole('img').querySelectorAll('[data-novo]')).toHaveLength(0);
  });

  it('com menos movimento pedido, o segmento novo não ganha data-novo', () => {
    vi.spyOn(regra, 'pedeMenosMovimento').mockReturnValue(true);
    const { rerender } = render(<CotaDeSaldo feitos={2} total={6} />);
    rerender(<CotaDeSaldo feitos={3} total={6} />);
    expect(screen.getByRole('img').querySelectorAll('[data-novo]')).toHaveLength(0);
    expect(tipos(screen.getByRole('img'))).toEqual(['cheio', 'cheio', 'cheio', ...repete('vazio', 3)]);
  });
});

describe('NumeroDaCota (o "2/6" da placa)', () => {
  it('mostra feitos/total, com o nome acessível por extenso, e fica âmbar acima do total', () => {
    const { rerender } = render(<NumeroDaCota feitos={2} total={6} />);
    const n = screen.getByText('2/6');
    expect(n).toHaveClass('text-apagado');
    expect(n).toHaveAttribute('title', '2 de 6 saldos no mês');
    rerender(<NumeroDaCota feitos={7} total={6} />);
    expect(screen.getByText('7/6')).toHaveClass('text-pendencia');
  });
});
