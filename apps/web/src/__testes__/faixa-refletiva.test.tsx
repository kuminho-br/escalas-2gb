import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FaixaRefletiva } from '@/componentes/FaixaRefletiva';
import { Espera } from '@/componentes/resposta/Espera';
import { Button } from '@/componentes/ui/button';
import { abrir, EU_EXEMPLO, simularApi } from './apoio';

// 6.102.2, Tarefa 3: a faixa refletiva como carga em todo o site.
const faixa = (raiz: ParentNode = document) => raiz.querySelector<HTMLElement>('[data-faixa-refletiva]');
const menosMovimento = () => vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('reduce'), addEventListener: () => {}, removeEventListener: () => {} }));
const css = () => readFileSync(join(process.cwd(), 'src', 'estilo.css'), 'utf8');

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('a faixa refletiva (6.102.2)', () => {
  it('as três alturas, e a faixa não é lida em voz alta', () => {
    const { rerender } = render(<FaixaRefletiva modo="enchendo" tamanho="fina" />);
    expect(faixa()).toHaveAttribute('aria-hidden', 'true');
    expect(faixa()).toHaveClass('faixa-refletiva', 'h-1.5');
    expect(faixa()!.querySelector('[data-acesa]')).not.toBeNull();
    expect(faixa()!.querySelector('[data-ponta]')).not.toBeNull();
    rerender(<FaixaRefletiva modo="cheia" tamanho="mini" />);
    expect(faixa()).toHaveClass('h-1.5', 'w-5');
    expect(faixa()).toHaveAttribute('data-modo', 'cheia');
    // parada, sem o brilho na ponta
    expect(faixa()!.querySelector('[data-ponta]')).toBeNull();
    rerender(<FaixaRefletiva modo="enchendo" tamanho="grande" className="max-w-sm" />);
    expect(faixa()).toHaveClass('h-2.5', 'max-w-sm');
  });

  it('com menos movimento a faixa vem cheia', () => {
    menosMovimento();
    render(<FaixaRefletiva modo="enchendo" tamanho="grande" />);
    expect(faixa()).toHaveAttribute('data-modo', 'cheia');
    expect(faixa()!.querySelector('[data-ponta]')).toBeNull();
  });

  it('a espera mostra a faixa e diz Carregando…', () => {
    vi.useFakeTimers();
    const { container } = render(<Espera altura={240} />);
    expect(faixa()).toBeNull();
    expect(container.firstElementChild).toHaveStyle({ minHeight: '240px' });
    act(() => void vi.advanceTimersByTime(200));
    const espera = screen.getByRole('status');
    expect(espera).toHaveTextContent('Carregando…');
    expect(espera).toHaveStyle({ minHeight: '240px' });
    expect(faixa(espera)).toHaveAttribute('data-modo', 'enchendo');
    expect(faixa(espera)).toHaveAttribute('data-tamanho', 'fina');
    expect(espera.querySelectorAll('[data-faixa-refletiva]')).toHaveLength(1);
  });

  it('sem a altura, a espera reserva o espaço das linhas', () => {
    vi.useFakeTimers();
    render(<Espera linhas={2} />);
    act(() => void vi.advanceTimersByTime(200));
    // duas linhas de 44 px com 8 px entre elas
    expect(screen.getByRole('status').querySelector('[data-lugar]')).toHaveStyle({ minHeight: '96px' });
  });

  it('o botão ocupado mostra a faixa e não a rodinha', () => {
    render(<Button ocupado="Salvando…">Salvar</Button>);
    const botao = screen.getByRole('button', { name: 'Salvando…' });
    expect(botao).toBeDisabled();
    expect(botao).toHaveAttribute('aria-busy', 'true');
    expect(faixa(botao)).toHaveAttribute('data-tamanho', 'mini');
    expect(faixa(botao)).toHaveAttribute('data-modo', 'enchendo');
    expect(botao.querySelector('svg')).toBeNull();
  });

  it('o rodapé da tela inicial usa a faixa parada', async () => {
    simularApi({ '/api/eu': { status: 200, corpo: EU_EXEMPLO } });
    abrir('/');
    await screen.findByRole('heading', { level: 1 });
    expect(faixa(document.querySelector('[data-rodape-da-inicial]')!)).toHaveAttribute('data-modo', 'cheia');
  });

  it('a fita é escura nos dois temas, e o brilho antigo da espera saiu', () => {
    expect(css()).toMatch(/--color-fita: var\(--color-tinta\);/);
    expect(/:root\[data-tema='escuro'\] \{([^}]*)\}/.exec(css())![1]).toMatch(/--color-fita: var\(--color-casco\);/);
    expect(css()).toMatch(/\.faixa-refletiva \{/);
    expect(css()).not.toMatch(/espera-brilho|espera-corre/);
  });
});
