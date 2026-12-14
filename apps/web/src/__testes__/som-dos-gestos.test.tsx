import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Carimbo } from '@/componentes/inicio/Carimbo';
import { ChaveDoRodape, ChaveSomEVibracao } from '@/componentes/configuracoes/SomEVibracao';
import { ProvedorDeResposta } from '@/componentes/resposta/ProvedorDeResposta';
import { Button } from '@/componentes/ui/button';
import { marcarCartaAnterior, reiniciarEntrada } from '@/lib/entrada-no-modulo';
import { guardarNoAparelho, somEVibracaoLigados } from '@/lib/sensacao';
import { useSomDoClique } from '@/lib/som-do-clique';
import { abrir, cartasProntas, chamadasA, corpoEnviado, EU_EXEMPLO, simularApi } from './apoio';

// 6.102.9, Tarefa 2: os gestos que ainda não soavam (o clique, o carimbo, entrar e voltar) e a chave no rodapé. O áudio e a vibração são falsos; cada som se reconhece pela frequência.
const PUT = 'PUT /api/eu/preferencias';
const vibrate = vi.fn();
let toques: { frequencias: number[] }[] = [];
const AC = vi.fn(function (this: Record<string, unknown>) {
  this.state = 'running';
  this.currentTime = 0;
  this.destination = {};
  this.resume = vi.fn();
  this.createOscillator = () => {
    const o = { frequencias: [] as number[] };
    toques.push(o);
    return { type: '', frequency: { setValueAtTime: (f: number) => o.frequencias.push(f), exponentialRampToValueAtTime: (f: number) => o.frequencias.push(f) }, connect: vi.fn(), start: vi.fn(), stop: vi.fn() };
  };
  this.createGain = () => ({ gain: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() }, connect: vi.fn() });
});
/** Que som foi: o clique é agudo (acima de 1000 Hz); o carimbo termina grave (abaixo de 60 Hz); entrar sobe; voltar desce. */
const quais = () => toques.map((t) => (t.frequencias[0]! > 1000 ? 'clique' : t.frequencias[1]! < 60 ? 'carimbo' : t.frequencias[1]! > t.frequencias[0]! ? 'entrar' : 'voltar'));

beforeEach(() => {
  localStorage.clear();
  toques = [];
  AC.mockClear();
  vibrate.mockClear();
  vi.stubGlobal('AudioContext', AC);
  Object.defineProperty(navigator, 'vibrate', { configurable: true, value: vibrate });
  reiniciarEntrada();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
  reiniciarEntrada();
});

function ParaOClique({ naInicial = true }: { naInicial?: boolean }) {
  useSomDoClique(naInicial);
  return (
    <>
      <Button>Salvar</Button>
      <Button disabled>Parado</Button>
      <button type="button">Comum</button>
      <div className="placa-com-peso">
        <button type="button">Placa</button>
      </div>
    </>
  );
}

describe('o clique', () => {
  it('soa e vibra 5 ms nos elementos com o botão com peso, ao soltar; nos outros, não', async () => {
    guardarNoAparelho(true);
    render(<ParaOClique />);
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(quais()).toEqual(['clique']);
    expect(vibrate).toHaveBeenCalledTimes(1);
    expect(vibrate).toHaveBeenLastCalledWith(5);
    await userEvent.click(screen.getByRole('button', { name: 'Comum' }));
    // a placa dos próximos serviços tem o som dela (o "abrir"): o clique não soma
    await userEvent.click(screen.getByRole('button', { name: 'Placa' }));
    await userEvent.click(screen.getByRole('button', { name: 'Parado' }));
    expect(quais()).toEqual(['clique']);
  });

  it('Review Focus 1: com a chave desligada, nada é criado nem vibra', async () => {
    render(<ParaOClique />);
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(AC).not.toHaveBeenCalled();
    expect(vibrate).not.toHaveBeenCalled();
  });

  it('6.196: fora da tela inicial o mesmo botão não soa nem vibra', async () => {
    guardarNoAparelho(true);
    render(<ParaOClique naInicial={false} />);
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(AC).not.toHaveBeenCalled();
    expect(vibrate).not.toHaveBeenCalled();
  });

  it('6.196: noutra tela do sistema o botão com peso não faz clique; de volta à tela inicial, faz', async () => {
    guardarNoAparelho(true);
    simularApi({ '/api/eu': { status: 200, corpo: EU_EXEMPLO }, '/api/eu/acessos': { status: 200, corpo: { acessos: {} } } });
    const router = abrir('/configuracoes');
    await screen.findByRole('checkbox', { name: 'Som e vibração' });
    // um botão com a marca do botão com peso, solto no documento: o ouvinte é um só, no documento
    const botao = document.body.appendChild(document.createElement('button'));
    botao.className = 'com-peso';
    await userEvent.click(botao);
    expect(toques).toHaveLength(0);
    expect(vibrate).not.toHaveBeenCalled();
    await router.navigate({ to: '/' });
    await cartasProntas();
    await userEvent.click(botao);
    // (a volta para a tela inicial tem o som dela, o "voltar")
    expect(quais().filter((q) => q === 'clique')).toEqual(['clique']);
    botao.remove();
  });

  it('a tela inicial instala o clique: um módulo (que tem o botão com peso) soa ao ser tocado, e um texto solto não', async () => {
    guardarNoAparelho(true);
    simularApi({ '/api/eu': { status: 200, corpo: EU_EXEMPLO }, '/api/eu/acessos': { status: 200, corpo: { acessos: {} } } });
    abrir('/');
    await cartasProntas();
    await userEvent.click(screen.getByRole('heading', { level: 1 }));
    expect(toques).toHaveLength(0);
    await userEvent.click(document.querySelector<HTMLElement>('li[data-carta="escalas"] a')!);
    expect(quais()).toContain('clique');
  });
});

describe('o carimbo', () => {
  const ABERTA = { id: 'm1', texto: 'Entregar o relatório', prazo: '2026-12-04', atrasada: false, modo: 'cada_um', autor: { posto: '1º SGT', nomeGuerra: 'FALCÃO' }, cumpridaEm: null, cumpridaPor: null, possoDesmarcar: false };
  const minhas = (abertas: unknown[], cumpridas: unknown[] = []) => ({ abertas, cumpridas, podeCadastrar: false, cadastrei: false });
  /** Marca a missão como cumprida no painel da tela inicial e espera o fim do gesto (a linha desce para as cumpridas). */
  const cumprir = async () => {
    const rotas: Parameters<typeof simularApi>[0] = {
      '/api/eu': { status: 200, corpo: EU_EXEMPLO },
      '/api/eu/acessos': { status: 200, corpo: { acessos: {} } },
      'GET /api/missoes': { status: 200, corpo: minhas([ABERTA]) },
      'GET /api/missoes/automaticas': { status: 200, corpo: [] },
      'POST /api/missoes/m1/cumprir': { status: 204 },
    };
    simularApi(rotas);
    abrir('/');
    const painel = await screen.findByRole('region', { name: 'Missões' });
    rotas['GET /api/missoes'] = { status: 200, corpo: minhas([], [{ ...ABERTA, cumpridaEm: '2026-12-01T15:00:00.000Z', possoDesmarcar: true }]) };
    await userEvent.click(within(painel).getByRole('button', { name: 'Marcar como cumprida' }));
    await within(painel).findByRole('list', { name: 'Cumpridas nas últimas 24 horas' }, { timeout: 3000 });
  };

  // o botão "Marcar como cumprida" tem o botão com peso: o clique vem antes, e o baque do carimbo uma vez só
  it('soa um baque grave e vibra 20 ms uma vez quando a missão é cumprida', async () => {
    guardarNoAparelho(true);
    await cumprir();
    expect(quais()).toEqual(['clique', 'carimbo']);
    expect(vibrate.mock.calls).toEqual([[5], [20]]);
  });

  it('Review Focus 4: com menos movimento, em que o carimbo grande nem chega a ser desenhado, o baque soa do mesmo jeito', async () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('prefers-reduced-motion'), media: q, addEventListener: () => {}, removeEventListener: () => {} }));
    guardarNoAparelho(true);
    await cumprir();
    expect(quais()).toEqual(['clique', 'carimbo']);
    expect(vibrate.mock.calls).toEqual([[5], [20]]);
  });

  it('o desenho do carimbo é mudo: o grande e o pequeno não tocam por si', () => {
    guardarNoAparelho(true);
    render(<Carimbo tamanho="pequeno" />);
    render(<Carimbo tamanho="grande" />);
    expect(toques).toHaveLength(0);
    expect(vibrate).not.toHaveBeenCalled();
  });

  it('Review Focus 1: com a chave desligada o carimbo bate sem som', async () => {
    await cumprir();
    expect(AC).not.toHaveBeenCalled();
    expect(vibrate).not.toHaveBeenCalled();
  });
});

describe('entrar no módulo e voltar', () => {
  const abrirInicio = async () => {
    simularApi({ '/api/eu': { status: 200, corpo: EU_EXEMPLO }, '/api/eu/acessos': { status: 200, corpo: { acessos: {} } } });
    const router = abrir('/');
    await cartasProntas();
    return router;
  };

  it('entrar soa quando a pessoa toca a carta de um módulo, mesmo sem animação (menos movimento não muda o som), e não vibra', async () => {
    guardarNoAparelho(true);
    const router = await abrirInicio();
    await userEvent.click(document.querySelector<HTMLElement>('li[data-carta="escalas"] a')!);
    await waitFor(() => expect(router.state.location.pathname).not.toBe('/'));
    expect(quais().sort()).toEqual(['clique', 'entrar']);
    // a vibração é só a do clique
    expect(vibrate.mock.calls).toEqual([[5]]);
  });

  it('com Ctrl, o navegador abre outra aba: não é entrar, e não soa', async () => {
    guardarNoAparelho(true);
    await abrirInicio();
    // uma instância só: o Ctrl apertado vale para o clique que vem depois
    const u = userEvent.setup();
    await u.keyboard('{Control>}');
    await u.click(document.querySelector<HTMLElement>('li[data-carta="escalas"] a')!);
    await u.keyboard('{/Control}');
    expect(quais()).not.toContain('entrar');
  });

  it('voltar soa quando a tela inicial abre de volta de um módulo, mesmo sem animação, e não vibra', async () => {
    guardarNoAparelho(true);
    marcarCartaAnterior('escalas');
    await abrirInicio();
    expect(quais()).toEqual(['voltar']);
    expect(vibrate).not.toHaveBeenCalled();
  });

  it('a tela inicial aberta sem vir de um módulo não soa', async () => {
    guardarNoAparelho(true);
    await abrirInicio();
    expect(toques).toHaveLength(0);
  });

  it('Review Focus 1: desligada, nem entrar nem voltar criam áudio', async () => {
    marcarCartaAnterior('escalas');
    await abrirInicio();
    await userEvent.click(document.querySelector<HTMLElement>('li[data-carta="escalas"] a')!);
    expect(AC).not.toHaveBeenCalled();
    expect(vibrate).not.toHaveBeenCalled();
  });
});

describe('a chave no rodapé', () => {
  const abrirRodape = async (somEVibracao = false, rotas: Parameters<typeof simularApi>[0] = {}) => {
    const f = simularApi({ '/api/eu': { status: 200, corpo: { ...EU_EXEMPLO, somEVibracao } }, '/api/eu/acessos': { status: 200, corpo: { acessos: {} } }, [PUT]: { status: 204 }, ...rotas });
    abrir('/');
    const chave = await screen.findByRole('switch', { name: 'Som e vibração' });
    return { f, chave };
  };

  it('fica na coluna "O sistema", depois da versão, desligada, e diz "desligados"', async () => {
    const { chave } = await abrirRodape();
    expect(chave).toHaveAttribute('aria-checked', 'false');
    const sistema = chave.closest('section')!;
    expect(sistema.querySelector('h2')).toHaveTextContent('O sistema');
    const versao = [...sistema.querySelectorAll('p')].find((p) => /Versão/i.test(p.textContent ?? ''))!;
    expect(versao).toBeDefined();
    expect(versao.compareDocumentPosition(chave) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(chave).toHaveTextContent('desligados');
  });

  it('ligar grava na conta, liga o aparelho, toca e diz "ligados"; desligar grava o contrário', async () => {
    const { f, chave } = await abrirRodape();
    await userEvent.click(chave);
    await waitFor(() => expect(corpoEnviado(f, PUT)).toEqual({ somEVibracao: true }));
    expect(chave).toHaveAttribute('aria-checked', 'true');
    expect(chave).toHaveTextContent('ligados');
    expect(somEVibracaoLigados()).toBe(true);
    // o encaixe toca ao ligar, para a pessoa ouvir o que ligou
    expect(toques.length).toBeGreaterThan(0);
    await userEvent.click(chave);
    await waitFor(() => expect(corpoEnviado(f, PUT)).toEqual({ somEVibracao: false }));
    expect(chave).toHaveAttribute('aria-checked', 'false');
    expect(chamadasA(f, PUT)).toBe(2);
  });

  it('a conta ligada traz a chave ligada, num aparelho novo (Review Focus 2)', async () => {
    const { chave } = await abrirRodape(true);
    await waitFor(() => expect(chave).toHaveAttribute('aria-checked', 'true'));
  });

  it('Review Focus 3: se a gravação é recusada, a chave volta e o aviso de erro aparece', async () => {
    const { chave } = await abrirRodape(false, { [PUT]: { status: 500, corpo: { erro: 'Fora do ar.' } } });
    await userEvent.click(chave);
    expect(await screen.findByText('Fora do ar.')).toBeInTheDocument();
    await waitFor(() => expect(chave).toHaveAttribute('aria-checked', 'false'));
  });

  it('a chave do rodapé e a das Preferências mostram o mesmo estado: mudar numa muda na outra', async () => {
    simularApi({ [PUT]: { status: 204 } });
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ProvedorDeResposta>
          <ChaveDoRodape />
          <ChaveSomEVibracao />
        </ProvedorDeResposta>
      </QueryClientProvider>,
    );
    const rodape = screen.getByRole('switch', { name: 'Som e vibração' });
    const preferencias = screen.getByRole('checkbox', { name: 'Som e vibração' });
    expect([rodape.getAttribute('aria-checked'), (preferencias as HTMLInputElement).checked]).toEqual(['false', false]);
    await userEvent.click(rodape);
    await waitFor(() => expect(rodape).toHaveAttribute('aria-checked', 'true'));
    expect(preferencias).toBeChecked();
    await userEvent.click(preferencias);
    await waitFor(() => expect(rodape).toHaveAttribute('aria-checked', 'false'));
    expect(preferencias).not.toBeChecked();
  });

  it('o teclado liga a chave (Espaço e Enter), como qualquer botão', async () => {
    const { f, chave } = await abrirRodape();
    chave.focus();
    await userEvent.keyboard(' ');
    await waitFor(() => expect(corpoEnviado(f, PUT)).toEqual({ somEVibracao: true }));
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(corpoEnviado(f, PUT)).toEqual({ somEVibracao: false }));
  });
});
