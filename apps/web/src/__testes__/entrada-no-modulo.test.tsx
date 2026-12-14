import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { estadoDaEntrada, reiniciarEntrada } from '@/lib/entrada-no-modulo';
import { abrir, EU_EXEMPLO, simularApi, trava } from './apoio';

// 6.102.2, Tarefa 3: entrar num módulo pela carta. A navegação começa no clique; a camada cresce da carta até a tela e sai sozinha. Nomes fictícios.
const camada = () => document.querySelector<HTMLElement>('[data-entrada-no-modulo]');
const animar = () => {
  const falso = vi.fn((_quadros: Keyframe[], _opcoes?: KeyframeAnimationOptions) => ({ finished: Promise.resolve(), cancel: vi.fn(), finish: vi.fn() }));
  Object.defineProperty(Element.prototype, 'animate', { configurable: true, writable: true, value: falso });
  return falso;
};
const menosMovimento = () => vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('reduce'), addEventListener: () => {}, removeEventListener: () => {} }));

async function inicio(nome: RegExp = /Minha ficha/) {
  simularApi({ '/api/eu': { status: 200, corpo: EU_EXEMPLO }, '/api/eu/acessos': { status: 200, corpo: { acessos: {} } } });
  const router = abrir('/');
  const carta = await screen.findByRole('link', { name: nome });
  return { router, carta };
}

let desfazer: (() => void)[] = [];
/** Põe um `loader` na tela de destino (o roteador é montado de novo em cada teste, mas as rotas são as mesmas: por isso o desfazer). */
function carregamento(router: ReturnType<typeof abrir>, rota: '/_app/minha-ficha', loader: () => Promise<unknown>) {
  const opcoes = router.routesById[rota].options as { loader?: unknown };
  const antes = opcoes.loader;
  opcoes.loader = loader;
  desfazer.push(() => void (opcoes.loader = antes));
}
/** O tempo passa em passos curtos, cada um no seu `act`: assim o React desenha entre um temporizador e o seguinte, como no navegador. */
const passar = async (ms: number) => {
  for (let t = 0; t < ms; t += 10) await act(() => vi.advanceTimersByTimeAsync(10));
};
const clicarNoRelogioFalso = async (carta: HTMLElement) => {
  vi.useFakeTimers();
  await act(async () => void fireEvent.click(carta, { button: 0 }));
};

afterEach(() => {
  for (const f of desfazer) f();
  desfazer = [];
  vi.useRealTimers();
  vi.unstubAllGlobals();
  delete (Element.prototype as { animate?: unknown }).animate;
  reiniciarEntrada();
});

describe('entrar no módulo (6.102.2)', () => {
  it('a entrada termina no mínimo mesmo com a tela pronta', async () => {
    const animate = animar();
    const { router, carta } = await inicio();
    await clicarNoRelogioFalso(carta);
    // a navegação começa no clique, sem esperar a animação
    expect(router.state.location.pathname).toBe('/minha-ficha');
    expect(camada()).toHaveTextContent('Entrando em');
    expect(camada()).toHaveTextContent('Minha ficha');
    expect(camada()!.querySelector('[data-faixa-refletiva]')).toHaveAttribute('data-modo', 'enchendo');
    expect(animate).toHaveBeenCalled();
    expect(animate.mock.calls[0]![1]).toMatchObject({ duration: 450 });
    await passar(600);
    expect(router.state.status).toBe('idle');
    expect(camada()).not.toBeNull();
    await passar(100 + 150 + 20);
    expect(camada()).toBeNull();
    expect(estadoDaEntrada().fase).toBe('parada');
  });

  it('a carta cresce do lugar dela e a arte é a da carta', async () => {
    const animate = animar();
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ top: 100, left: 40, right: 240, bottom: 200, width: 200, height: 100, x: 40, y: 100, toJSON: () => ({}) });
    try {
      const { carta } = await inicio(/Confecção de escalas/);
      await clicarNoRelogioFalso(carta);
      expect(estadoDaEntrada().origem).toMatchObject({ top: 100, left: 40 });
      expect(Object.keys(estadoDaEntrada().retratos ?? {})).toEqual(expect.arrayContaining(['escalas', 'minha-ficha', 'configuracoes']));
      // 6.183: a arte do módulo no lugar da foto do quartel: a camada leva o ícone da carta, sem foto
      expect(camada()!.querySelector('svg')).not.toBeNull();
      expect(camada()!.querySelector('img')).toBeNull();
      const quadros = animate.mock.calls[0]![0];
      expect(quadros[0]!.clipPath).toContain('100px');
      expect(quadros[0]!.clipPath).toContain('40px');
      expect(quadros.at(-1)!.clipPath).toMatch(/^inset\(0px/);
    } finally {
      vi.restoreAllMocks();
    }
  });

  it('a entrada espera a tela carregar', async () => {
    animar();
    const { router, carta } = await inicio();
    const t = trava();
    carregamento(router, '/_app/minha-ficha', () => t.espera);
    await clicarNoRelogioFalso(carta);
    await passar(2000);
    expect(camada()).not.toBeNull();
    t.soltar();
    await passar(200);
    expect(camada()).toBeNull();
  });

  it('a entrada sai quando a navegação termina em erro', async () => {
    animar();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const { router, carta } = await inicio();
      carregamento(router, '/_app/minha-ficha', () => Promise.reject(new Error('falhou')));
      await clicarNoRelogioFalso(carta);
      // antes do tempo mínimo: com a tela de falha à vista, não há o que esconder
      await passar(250);
      expect(camada()).toBeNull();
      const titulo = screen.getByRole('heading', { name: 'Não foi possível abrir o sistema.' });
      expect(titulo).toHaveFocus();
    } finally {
      vi.restoreAllMocks();
    }
  });

  it('a entrada sai depois de 8 s mesmo sem a tela pronta', async () => {
    animar();
    const { router, carta } = await inicio();
    carregamento(router, '/_app/minha-ficha', () => new Promise(() => {}));
    await clicarNoRelogioFalso(carta);
    await passar(7900);
    expect(camada()).not.toBeNull();
    await passar(300);
    expect(camada()).toBeNull();
    expect(estadoDaEntrada().fase).toBe('parada');
  });

  it('Enter na carta também anima', async () => {
    animar();
    const { carta } = await inicio();
    carta.focus();
    await userEvent.keyboard('{Enter}');
    expect(estadoDaEntrada()).toMatchObject({ fase: 'entrando', carta: 'minha-ficha', nome: 'Minha ficha' });
  });

  it('clique com Ctrl não anima', async () => {
    const animate = animar();
    const { router, carta } = await inicio();
    for (const tecla of [{ ctrlKey: true }, { metaKey: true }, { shiftKey: true }, { altKey: true }, { button: 1 }]) {
      fireEvent.click(carta, { button: 0, ...tecla });
      expect(estadoDaEntrada().fase).toBe('parada');
    }
    expect(camada()).toBeNull();
    expect(animate).not.toHaveBeenCalled();
    expect(router.state.location.pathname).toBe('/');
  });

  it('menos movimento não anima', async () => {
    const animate = animar();
    menosMovimento();
    const { router, carta } = await inicio();
    await userEvent.click(carta);
    expect(estadoDaEntrada().fase).toBe('parada');
    expect(camada()).toBeNull();
    expect(animate).not.toHaveBeenCalled();
    await waitFor(() => expect(router.state.location.pathname).toBe('/minha-ficha'));
  });

  it('sem animate não anima', async () => {
    expect('animate' in Element.prototype).toBe(false);
    const { router, carta } = await inicio();
    await userEvent.click(carta);
    expect(estadoDaEntrada().fase).toBe('parada');
    expect(camada()).toBeNull();
    await waitFor(() => expect(router.state.location.pathname).toBe('/minha-ficha'));
  });

  it('a camada não recebe foco nem clique', async () => {
    animar();
    const { carta } = await inicio();
    await userEvent.click(carta);
    expect(camada()).toHaveAttribute('inert');
    expect(camada()).toHaveClass('pointer-events-none', 'fixed', 'inset-0', 'z-50');
    expect(within(camada()!).queryByRole('button')).toBeNull();
    expect(camada()!.contains(document.activeElement)).toBe(false);
  });

  it('a carta do Laboratório abre a janela, sem entrada', async () => {
    animar();
    await inicio();
    await userEvent.click(within(screen.getByRole('navigation', { name: 'Módulos' })).getByRole('button', { name: /Laboratório/ }));
    expect(estadoDaEntrada().fase).toBe('parada');
    expect(camada()).toBeNull();
  });
});
