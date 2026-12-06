import { QueryClient } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import { RouterProvider, createMemoryHistory } from '@tanstack/react-router';
import type { MinhaEnquete } from 'contratos';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Eu } from '@/api/eu';
import { esquecerCartaDaEnquete } from '@/componentes/enquete/deslize';
import { entrarNoModo, sairDoModo } from '@/laboratorio/modo';
import { cartasDaInicial } from '@/lib/cartas-da-inicial';
import { criarRoteador } from '@/roteador';
import { abrir, cartasProntas, chamadasA, EU_EXEMPLO, simularApi } from './apoio';
import { ENQUETE_OFICIAL, ENQUETE_PENDENTE, ENQUETE_VOTADA } from './apoio-enquete';

// 6.122, Tarefa 6: a carta da enquete no mosaico da tela inicial. Nomes fictícios.
const EU = { ...EU_EXEMPLO, unidade: { id: 'u-1sb', sigla: '1ª SB' }, soConsulta: false } as unknown as Eu;
const abrirInicial = async (minha: MinhaEnquete | 'erro', extra: Record<string, unknown> = {}) => {
  const fetchFalso = simularApi({ '/api/eu': { status: 200, corpo: EU_EXEMPLO }, '/api/enquetes/minha': minha === 'erro' ? { status: 500 } : { status: 200, corpo: minha }, ...extra } as Parameters<typeof simularApi>[0]);
  abrir('/');
  await screen.findByRole('heading', { level: 1 });
  await cartasProntas();
  return fetchFalso;
};
const itens = () => within(screen.getByRole('navigation', { name: 'Módulos' })).getAllByRole('listitem');
const nomes = () => itens().map((li) => li.querySelector('b')?.textContent);
const tamanho = (li: HTMLElement) => (li.classList.contains('row-span-2') ? 'grande' : li.classList.contains('col-span-2') ? 'largo' : 'normal');
const carta = () => within(screen.getByRole('navigation', { name: 'Módulos' })).findByRole('link', { name: /Destaques do 2º GB/ });
const menosMovimento = () => vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('prefers-reduced-motion'), media: q, addEventListener: () => {}, removeEventListener: () => {} }));

beforeEach(() => {
  // o jsdom não desenha em canvas: o fogo só liga onde há contexto
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
});
afterEach(() => {
  esquecerCartaDaEnquete();
  sairDoModo();
  sessionStorage.clear();
  vi.restoreAllMocks();
});

describe('a carta da enquete na tela inicial', () => {
  it('pendente: a carta é a primeira, grande, com Voto obrigatório e Faltam N votos', async () => {
    await abrirInicial(ENQUETE_PENDENTE);
    const link = await carta();
    expect(itens()[0]).toContainElement(link);
    expect(tamanho(itens()[0]!)).toBe('grande');
    expect(link).toHaveAttribute('href', '/destaques');
    expect(link).toHaveTextContent('Voto obrigatório');
    expect(link).toHaveTextContent('Escolha os seus. Faltam 98 votos.');
    expect(within(link).getByLabelText('Voto pendente')).toHaveTextContent('!');
    expect(link.querySelectorAll('canvas')).toHaveLength(2);
    expect(link).toHaveClass('carta-com-contorno', 'enq-tile', 'pendente');
    expect(link).not.toHaveClass('calmo');
    // as outras descem um lugar: a que era grande vira larga, as outras ficam como estavam
    expect(nomes().slice(1, 4)).toEqual(['Confecção de escalas', 'Pecúlio Geral', 'Árvore hierárquica']);
    expect(itens().slice(1, 4).map(tamanho)).toEqual(['largo', 'largo', 'largo']);
  });

  it('pendente com menos movimento: sem canvas de fogo e com a classe calmo', async () => {
    menosMovimento();
    await abrirInicial(ENQUETE_PENDENTE);
    const link = await carta();
    expect(link).toHaveClass('pendente', 'calmo');
    expect(link.querySelector('canvas')).toBeNull();
  });

  it('falta um voto só: no singular', async () => {
    await abrirInicial({ ...ENQUETE_PENDENTE!, participacao: { votaram: 311, total: 312 } });
    expect(await carta()).toHaveTextContent('Escolha os seus. Falta 1 voto.');
  });

  it('votado: carta normal com "Voto registrado. 215 de 312 votaram." e o brasão', async () => {
    await abrirInicial(ENQUETE_VOTADA);
    const link = await carta();
    expect(tamanho(itens()[0]!)).toBe('normal');
    expect(link).toHaveTextContent('Voto registrado. 215 de 312 votaram.');
    expect(link.querySelector('img[src="/brasao-2gb.png"]')).not.toBeNull();
    expect(link).toHaveClass('votado');
    expect(link).not.toHaveClass('recem');
    expect(link).toHaveAttribute('href', '/destaques');
    expect(itens()[1] && tamanho(itens()[1]!)).toBe('grande');
  });

  it('oficial: "Acompanhe a votação: N de M votaram." e leva a /destaques/acompanhamento', async () => {
    await abrirInicial(ENQUETE_OFICIAL);
    const link = await carta();
    expect(tamanho(itens()[0]!)).toBe('largo');
    expect(link).toHaveTextContent('Acompanhe a votação: 214 de 312 votaram.');
    expect(link).toHaveAttribute('href', '/destaques/acompanhamento');
  });

  it('sem enquete ou com erro: nenhuma carta', async () => {
    for (const minha of [null, 'erro' as const]) {
      await abrirInicial(minha);
      await waitFor(() => expect(nomes()).not.toContain('Destaques do 2º GB'));
      expect(tamanho(itens()[0]!)).toBe('grande');
      document.body.innerHTML = '';
    }
  });

  it('o votante com a enquete encerrada não vê a carta', async () => {
    await abrirInicial({ ...ENQUETE_PENDENTE!, enquete: { ...ENQUETE_PENDENTE!.enquete, aberta: false, encerrada: true } });
    expect(nomes()).not.toContain('Destaques do 2º GB');
  });

  it('no Laboratório a enquete não existe', async () => {
    entrarNoModo();
    const fetchFalso = await abrirInicial(ENQUETE_PENDENTE, { '/api/lab/eu': { status: 200, corpo: EU_EXEMPLO } });
    expect(nomes()).not.toContain('Destaques do 2º GB');
    expect(chamadasA(fetchFalso, 'GET /api/lab/enquetes/minha')).toBe(0);
  });

  it('depois do voto a carta encolhe e o brasão acende', async () => {
    simularApi({ '/api/eu': { status: 200, corpo: EU_EXEMPLO }, '/api/enquetes/minha': { status: 200, corpo: ENQUETE_PENDENTE } });
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<RouterProvider router={criarRoteador(queryClient, createMemoryHistory({ initialEntries: ['/'] }))} />);
    await cartasProntas();
    expect(await carta()).toHaveClass('pendente');
    act(() => {
      queryClient.setQueryData(['enquete', 'minha'], ENQUETE_VOTADA);
    });
    await waitFor(async () => expect(await carta()).toHaveClass('votado', 'recem'));
  });
});

describe('a ordem das cartas com a enquete', () => {
  it('as outras cartas descem um lugar quando a enquete é grande', () => {
    const resumo = (estado?: 'pendente' | 'votado' | 'oficial' | null) =>
      cartasDaInicial(EU, false, {}, estado).slice(0, 4).map((c) => [typeof c.modulo === 'string' ? c.modulo : c.modulo.id, c.tamanho]);
    expect(resumo()).toEqual([['escalas', 'grande'], ['peculio', 'largo'], ['estrutura', 'largo'], ['visualizacao', 'normal']]);
    expect(resumo('pendente')).toEqual([['enquete', 'grande'], ['escalas', 'largo'], ['peculio', 'largo'], ['estrutura', 'largo']]);
    expect(resumo('votado')).toEqual([['enquete', 'normal'], ['escalas', 'grande'], ['peculio', 'largo'], ['estrutura', 'largo']]);
    expect(resumo('oficial')).toEqual([['enquete', 'largo'], ['escalas', 'grande'], ['peculio', 'largo'], ['estrutura', 'largo']]);
    expect(cartasDaInicial(EU, true, {}, 'pendente').map((c) => c.modulo)).not.toContain('enquete');
  });
});
