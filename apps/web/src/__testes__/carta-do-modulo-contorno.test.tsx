import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { abrir, cartasProntas, EU_EXEMPLO, simularApi } from './apoio';

// 6.122 (pedido da DESIGN): o contorno das cartas da tela inicial ao passar o mouse, o do mockup (inicio-v4.css, `.d-tile:hover`).
// o plugin do Tailwind intercepta `?raw` em .css e devolve vazio: lê o arquivo direto
const css = readFileSync(join(process.cwd(), 'src', 'estilo.css'), 'utf8');

afterEach(() => vi.unstubAllGlobals());

describe('o contorno das cartas', () => {
  it('a carta tem o contorno no hover e no foco do teclado', async () => {
    simularApi({ '/api/eu': { status: 200, corpo: EU_EXEMPLO } });
    abrir('/');
    await cartasProntas();
    const carta = within(screen.getByRole('navigation', { name: 'Módulos' })).getByRole('link', { name: /Pecúlio Digital/ });
    expect(carta).toHaveClass('carta-com-contorno', 'motion-safe:hover:-translate-y-0.5');
    expect(carta).not.toHaveClass('hover:brightness-110');
    expect(carta.querySelector('[data-anel-interno]')).not.toBeNull();
  });

  it('o filtro é o do mockup, fica na carta e não na arte recortada', () => {
    expect(css).toMatch(/\.carta-com-contorno\s*\{[^}]*transition:\s*filter \.2s/);
    expect(css).toMatch(/\.carta-com-contorno:hover,\s*\.carta-com-contorno:focus-visible\s*\{\s*filter:\s*drop-shadow\(0 0 1px rgb\(255 255 255 \/ 0\.8\)\) drop-shadow\(0 8px 18px rgb\(226 72 58 \/ 0\.35\)\);\s*\}/);
  });
});
