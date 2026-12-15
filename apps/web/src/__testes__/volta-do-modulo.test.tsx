import { act, cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { estadoDaEntrada, marcarCartaAnterior, reiniciarEntrada } from '@/lib/entrada-no-modulo';
import { abrir, cartasProntas, EU_EXEMPLO, simularApi, trava } from './apoio';

// 6.102.2, Tarefa 4: a volta do módulo para a tela inicial encolhe para a carta de onde a pessoa veio, dá o "+1" e desliza as cartas que mudaram de lugar. Nomes fictícios.
type Chamada = { alvo: Element; quadros: Keyframe[]; opcoes: KeyframeAnimationOptions };
const animar = () => {
  const chamadas: Chamada[] = [];
  Object.defineProperty(Element.prototype, 'animate', {
    configurable: true,
    writable: true,
    value: function (this: Element, quadros: Keyframe[], opcoes: KeyframeAnimationOptions) {
      chamadas.push({ alvo: this, quadros, opcoes });
      return { finished: Promise.resolve(), cancel: () => {}, finish: () => {} };
    },
  });
  return chamadas;
};
/** Cada carta ocupa o lugar da sua posição na lista: quem muda de posição muda de lugar. */
const lugaresPelaPosicao = () =>
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const i = this.matches('li[data-carta]') ? [...this.parentElement!.children].indexOf(this) : -1;
    const [left, top, width, height] = i < 0 ? [0, 0, 0, 0] : [i * 100, 300, 90, 90];
    return { left, top, width, height, right: left! + width!, bottom: top! + height!, x: left, y: top, toJSON: () => ({}) } as DOMRect;
  });
/**
 * Uma janela baixa (500 px) com as cartas uma embaixo da outra, de 200 em 200 px na página: da terceira em diante ficam abaixo da dobra. O lugar na janela acompanha a rolagem.
 */
const janelaBaixa = () => {
  const original = Object.getOwnPropertyDescriptor(window, 'scrollY');
  let rolagem = 0;
  Object.defineProperty(window, 'scrollY', { configurable: true, get: () => rolagem });
  desfazer.push(() => void (original ? Object.defineProperty(window, 'scrollY', original) : delete (window as { scrollY?: number }).scrollY));
  vi.stubGlobal('innerHeight', 500);
  const rolar = vi.fn((a: number | ScrollToOptions, b?: number) => void (rolagem = typeof a === 'number' ? b! : (a.top ?? 0)));
  vi.stubGlobal('scrollTo', rolar);
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const i = this.matches('li[data-carta]') ? [...this.parentElement!.children].indexOf(this) : -1;
    const [left, top, width, height] = i < 0 ? [0, 0, 0, 0] : [0, 100 + i * 200 - rolagem, 90, 90];
    return { left, top, width, height, right: left! + width!, bottom: top! + height!, x: left, y: top, toJSON: () => ({}) } as DOMRect;
  });
  /** as rolagens pedidas pela volta (as do roteador vêm com um objeto) */
  return () => rolar.mock.calls.filter((c) => typeof c[0] === 'number');
};
let desfazer: (() => void)[] = [];
const menosMovimento = () => vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('reduce'), addEventListener: () => {}, removeEventListener: () => {} }));

type Rotas = Parameters<typeof simularApi>[0];
function montar(caminho = '/', eu: unknown = EU_EXEMPLO) {
  const rotas: Rotas = { '/api/eu': { status: 200, corpo: eu }, 'GET /api/eu/acessos': { status: 200, corpo: { acessos: {} } }, 'POST /api/eu/acessos': { status: 204 } };
  simularApi(rotas);
  return { rotas, router: abrir(caminho) };
}
const camada = () => document.querySelector<HTMLElement>('[data-volta-do-modulo]');
const carta = (chave: string) => document.querySelector<HTMLElement>(`li[data-carta="${chave}"]`)!;
const foraDoInicio = () => waitFor(() => expect(screen.queryByRole('navigation', { name: 'Módulos' })).toBeNull());
const pausa = (ms: number) => act(() => new Promise<void>((r) => setTimeout(r, ms)));
/** Entra pelo endereço (como pelo menu, sem clicar na carta) e volta pelo botão "voltar" do navegador. */
async function irEVoltar(router: ReturnType<typeof abrir>) {
  await cartasProntas();
  await router.navigate({ to: '/minha-ficha' });
  await foraDoInicio();
  await waitFor(() => expect(estadoDaEntrada().cartaAnterior).toBe('minha-ficha'));
  act(() => router.history.back());
}
const terminou = () => waitFor(() => expect(estadoDaEntrada().fase).toBe('parada'), { timeout: 3000 });

afterEach(() => {
  for (const f of desfazer) f();
  desfazer = [];
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  delete (Element.prototype as { animate?: unknown }).animate;
  reiniciarEntrada();
});

describe('a volta do módulo (6.102.2)', () => {
  it('a volta pelo histórico encolhe para a carta do módulo de onde veio', async () => {
    const chamadas = animar();
    lugaresPelaPosicao();
    const { router } = montar();
    await irEVoltar(router);
    await waitFor(() => expect(estadoDaEntrada()).toMatchObject({ fase: 'voltando', carta: 'minha-ficha' }));
    expect(camada()).toHaveAttribute('inert');
    expect(camada()).toHaveClass('pointer-events-none', 'fixed', 'inset-0', 'z-50');
    expect(camada()).not.toHaveTextContent('Entrando em');
    await waitFor(() => expect(chamadas.some((c) => c.alvo === camada())).toBe(true));
    const encolhe = chamadas.find((c) => c.alvo === camada())!;
    expect(encolhe.opcoes.duration).toBe(450);
    expect(encolhe.quadros[0]!.clipPath).toMatch(/^inset\(0px/);
    // Minha ficha é a sexta carta da ordem padrão (o Meu voluntariado vem antes, 6.113): o lugar dela começa em 500 px
    expect(encolhe.quadros.at(-1)!.clipPath).toContain('500px');
    await terminou();
    expect(camada()).toBeNull();
    expect(estadoDaEntrada().cartaAnterior).toBeNull();
    expect(estadoDaEntrada().retratos).toBeUndefined();
  });

  it('com a carta abaixo da dobra, a tela rola até ela antes de encolher', async () => {
    const chamadas = animar();
    const rolagens = janelaBaixa();
    const { router } = montar();
    await irEVoltar(router);
    await screen.findByText('+1', undefined, { timeout: 2000 });
    // Minha ficha, a sexta (o Meu voluntariado vem antes, 6.113), está a 1100 px do alto da página: vai para o meio da janela de 500 px
    expect(rolagens()).toEqual([[0, 895]]);
    const encolhe = chamadas.find((c) => c.alvo.matches('[data-volta-do-modulo]'))!;
    expect(encolhe.quadros.at(-1)!.clipPath).toMatch(/^inset\(205px /);
    await terminou();
  });

  it('com a carta já à vista, a tela não rola', async () => {
    animar();
    const rolagens = janelaBaixa();
    const { router } = montar();
    await cartasProntas();
    await router.navigate({ to: '/grade' });
    await waitFor(() => expect(estadoDaEntrada().cartaAnterior).toBe('escalas'));
    act(() => router.history.back());
    await screen.findByText('+1', undefined, { timeout: 2000 });
    expect(rolagens()).toEqual([]);
    await terminou();
  });

  it('a camada leva a arte da carta de onde veio', async () => {
    animar();
    const { router } = montar();
    await cartasProntas();
    await router.navigate({ to: '/grade' });
    await waitFor(() => expect(estadoDaEntrada().cartaAnterior).toBe('escalas'));
    act(() => router.history.back());
    // 6.183: a arte do módulo no lugar da foto do quartel: a camada leva o ícone da carta, sem foto
    await waitFor(() => expect(camada()?.querySelector('svg')).not.toBeNull());
    expect(camada()?.querySelector('img')).toBeNull();
    await terminou();
  });

  it('a carta de onde veio ganha o +1', async () => {
    animar();
    const { router } = montar();
    await irEVoltar(router);
    const mais = await screen.findByText('+1', undefined, { timeout: 2000 });
    expect(carta('minha-ficha')).toContainElement(mais);
    expect(mais).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getAllByText('+1')).toHaveLength(1);
    await waitFor(() => expect(screen.queryByText('+1')).toBeNull(), { timeout: 2000 });
  });

  it('as cartas que mudaram de lugar deslizam', async () => {
    const chamadas = animar();
    lugaresPelaPosicao();
    const { rotas, router } = montar();
    await cartasProntas();
    await userEvent.click(screen.getByRole('link', { name: /Minha ficha/ }));
    await foraDoInicio();
    await terminou();
    rotas['GET /api/eu/acessos'] = { status: 200, corpo: { acessos: { 'minha-ficha': 9 } } };
    chamadas.length = 0;
    act(() => router.history.back());
    await screen.findByText('+1', undefined, { timeout: 2000 });
    const deslizes = chamadas.filter((c) => c.alvo.matches('li[data-carta]'));
    expect(deslizes.map((c) => (c.alvo as HTMLElement).dataset.carta).sort()).toEqual(['escalas', 'estrutura', 'meu-voluntariado', 'minha-ficha', 'peculio', 'visualizacao']);
    const daFicha = deslizes.find((c) => (c.alvo as HTMLElement).dataset.carta === 'minha-ficha')!;
    // estava no sexto lugar (500 px) e passou ao primeiro
    expect(daFicha.quadros[0]!.transform).toContain('translate(500px, 0px)');
    expect(daFicha.quadros.at(-1)!.transform).toBe('none');
    // desliza em 0,3 s, depois que a camada encolheu
    expect(daFicha.opcoes).toMatchObject({ duration: 300, delay: 450, fill: 'backwards' });
    // a camada encolhe para onde a carta ainda é vista, e é dali que ela sai
    const encolhe = chamadas.find((c) => c.alvo.matches('[data-volta-do-modulo]'))!;
    expect(encolhe.quadros.at(-1)!.clipPath).toContain('500px');
    await terminou();
  });

  it('uma carta que não está no mosaico: a camada só some', async () => {
    const chamadas = animar();
    // sem nível de acesso, a Árvore hierárquica não está no mosaico
    marcarCartaAnterior('estrutura');
    montar('/', { ...EU_EXEMPLO, papeis: [] });
    await cartasProntas();
    await waitFor(() => expect(chamadas.some((c) => c.alvo.matches('[data-volta-do-modulo]'))).toBe(true));
    expect(chamadas.find((c) => c.alvo.matches('[data-volta-do-modulo]'))!.quadros.at(-1)).toMatchObject({ opacity: 0 });
    expect(chamadas.find((c) => c.alvo.matches('[data-volta-do-modulo]'))!.quadros.at(-1)!.clipPath).toBeUndefined();
    await terminou();
    expect(screen.queryByText('+1')).toBeNull();
  });

  it('com os acessos demorando, a camada some sem esperar as cartas', async () => {
    animar();
    const { rotas, router } = montar();
    await cartasProntas();
    await router.navigate({ to: '/minha-ficha' });
    await waitFor(() => expect(estadoDaEntrada().cartaAnterior).toBe('minha-ficha'));
    const t = trava();
    rotas['GET /api/eu/acessos'] = { status: 200, corpo: { acessos: {} }, espera: t.espera };
    act(() => router.history.back());
    await waitFor(() => expect(camada()).not.toBeNull());
    await pausa(700);
    expect(camada()).not.toBeNull();
    await waitFor(() => expect(camada()).toBeNull(), { timeout: 1000 });
    t.soltar();
    await cartasProntas();
    await pausa(600);
    expect(screen.queryByText('+1')).toBeNull();
  });

  it('recarregar a tela inicial não repete a volta', async () => {
    animar();
    const { router } = montar();
    await irEVoltar(router);
    await screen.findByText('+1', undefined, { timeout: 2000 });
    await terminou();
    expect(estadoDaEntrada()).toMatchObject({ cartaAnterior: null, retratos: undefined });
    cleanup();
    montar();
    await cartasProntas();
    expect(camada()).toBeNull();
    await pausa(600);
    expect(screen.queryByText('+1')).toBeNull();
  });

  it('com menos movimento não há volta nem +1', async () => {
    const chamadas = animar();
    menosMovimento();
    const { router } = montar();
    await irEVoltar(router);
    await cartasProntas();
    await waitFor(() => expect(estadoDaEntrada().cartaAnterior).toBeNull());
    expect(camada()).toBeNull();
    await pausa(600);
    expect(screen.queryByText('+1')).toBeNull();
    expect(chamadas).toHaveLength(0);
  });

  it('sem animate a tela aparece direto', async () => {
    const { router } = montar();
    await irEVoltar(router);
    await cartasProntas();
    await waitFor(() => expect(estadoDaEntrada().cartaAnterior).toBeNull());
    expect(camada()).toBeNull();
    expect(screen.queryByText('+1')).toBeNull();
  });

  it('a chegada pelo login não tem volta', async () => {
    animar();
    const { router } = montar('/minha-ficha');
    await waitFor(() => expect(estadoDaEntrada().cartaAnterior).toBe('minha-ficha'));
    await router.navigate({ to: '/entrar' });
    await waitFor(() => expect(estadoDaEntrada().cartaAnterior).toBeNull());
    await router.navigate({ to: '/' });
    await cartasProntas();
    expect(camada()).toBeNull();
    expect(estadoDaEntrada().fase).toBe('parada');
  });

  it('sair da tela inicial no meio da volta tira a camada', async () => {
    animar();
    const { router } = montar();
    await irEVoltar(router);
    await waitFor(() => expect(camada()).not.toBeNull());
    await router.navigate({ to: '/configuracoes' });
    await waitFor(() => expect(camada()).toBeNull(), { timeout: 300 });
    expect(within(document.body).queryByText('+1')).toBeNull();
  });
});
