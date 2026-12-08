import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Aviso, MeuServico, QuadroDeAvisos } from 'contratos';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { EuDaApi } from '@/api/eu';
import { abrir, EU_EXEMPLO, simularApi } from './apoio';

// 6.102.1: a base da tela inicial v4 (docs/superpowers/specs/2026-12-02-tela-inicial-v4-design.md). Nomes, matrículas e datas fictícios.
const EU: EuDaApi = { ...EU_EXEMPLO, usuario: { id: 'u1', nome: 'CB ALMEIDA', email: 'almeida@exemplo.test' }, militar: { matricula: '100002-2', postoGrad: 'CB', nomeGuerra: 'ALMEIDA' } };

const aviso = (n: number, extra: Partial<Aviso> = {}): Aviso => ({
  id: `av-${n}`, unidadeId: 'u-1sb', unidadeSigla: '1ª SB', titulo: `Aviso ${n}`, texto: `Texto do aviso ${n}.`, fixado: false, valeAte: null, publicadoEm: '2026-11-24T15:00:00.000Z',
  autor: { patente: 'CAP', nomeGuerra: 'FOTO' }, podeAlterar: false, ...extra,
});
const quadro = (avisos: Aviso[], podePublicar = false): QuadroDeAvisos => ({ avisos, podePublicar });

type Opcoes = { avisos?: QuadroDeAvisos; servicos?: MeuServico[]; eu?: EuDaApi };
const abrirInicial = async ({ avisos, servicos, eu = EU }: Opcoes = {}) => {
  const fetchFalso = simularApi({
    '/api/eu': { status: 200, corpo: eu },
    ...(avisos ? { 'GET /api/avisos': { status: 200, corpo: avisos } } : {}),
    ...(servicos ? { 'GET /api/eu/proximos-servicos': { status: 200, corpo: { servicos } } } : {}),
  });
  const router = abrir('/');
  const titulo = await screen.findByRole('heading', { level: 1 });
  return { router, titulo, fetchFalso };
};
const painel = () => screen.findByRole('region', { name: 'Avisos' });

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('o tema escuro (6.102.1)', () => {
  it('a tela inicial liga o tema escuro', async () => {
    await abrirInicial();
    expect(document.documentElement.dataset.tema).toBe('escuro');
  });

  it('ao sair da tela inicial o tema volta ao claro', async () => {
    const { router } = await abrirInicial();
    await act(() => router.navigate({ to: '/minha-ficha' }));
    await waitFor(() => expect(document.documentElement.dataset.tema).toBeUndefined());
  });
});

describe('o alto da tela inicial (6.102.1)', () => {
  it('a foto tem a saudação e as marcas da animação', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-02T00:00:00Z') });
    const { titulo } = await abrirInicial();
    expect(titulo).toHaveTextContent('Boa noite, CB ALMEIDA');
    expect(screen.getByText('Terça-feira, 1 de dezembro de 2026')).toBeInTheDocument();
    const faixa = titulo.closest<HTMLElement>('[data-faixa-boas-vindas]')!;
    expect(faixa).not.toBeNull();
    expect(titulo.closest('[data-saudacao-da-faixa]')!.closest('[data-faixa-boas-vindas]')).toBe(faixa);
    expect(faixa.className).toMatch(/rounded-superficie/);
    expect(faixa.className).toMatch(/min-h-\[330px\]/);
    expect(faixa.className).toMatch(/lg:min-h-\[400px\]/);
    const img = faixa.querySelector('img')!;
    expect(img).toHaveAttribute('src', '/boas-vindas.jpg');
    // o corte: no computador ao centro e a 66%; abaixo de lg, 68% 66%
    expect(img.style.getPropertyValue('--corte-largo')).toBe('center 66%');
    expect(img.style.getPropertyValue('--corte-estreito')).toBe('68% 66%');
    expect(img.className).toMatch(/foto-da-inicial/);
  });

  it('os avisos vêm todos em lista, o fixado primeiro com a marca', async () => {
    const { titulo } = await abrirInicial({ avisos: quadro([aviso(1, { fixado: true }), aviso(2), aviso(3)]) });
    const p = await painel();
    const itens = within(p).getAllByRole('listitem');
    expect(itens.map((li) => li.querySelector('b')!.textContent)).toEqual(['Fixado: Aviso 1', 'Aviso 2', 'Aviso 3']);
    expect(itens[0]!.querySelector('[data-marca-do-fixado]')).not.toBeNull();
    expect(itens[1]!.querySelector('[data-marca-do-fixado]')).toBeNull();
    expect(itens[0]).toHaveTextContent('Texto do aviso 1.');
    expect(itens[0]).toHaveTextContent('CAP FOTO, 24/11, 1ª SB');
    expect(within(p).getByRole('heading', { name: 'Avisos' })).toBeInTheDocument();
    expect(p.querySelector('[data-quantos-avisos]')).toHaveTextContent('3');
    // sem setas, pontos nem anúncio de troca
    expect(within(p).queryByRole('button', { name: /aviso/i })).toBeNull();
    expect(p.querySelector('[aria-live]')).toBeNull();
    // a lista rola por dentro, e o painel é vizinho da foto (não fica dentro dela)
    expect(within(p).getByRole('list').className).toMatch(/overflow-y-auto/);
    const faixa = titulo.closest('[data-faixa-boas-vindas]')!;
    expect(faixa.contains(p)).toBe(false);
    expect(faixa.compareDocumentPosition(p) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(p.compareDocumentPosition(screen.getByRole('navigation', { name: 'Módulos' })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(p.closest('[data-alto-da-inicial]')!.className).toMatch(/lg:grid-cols-\[minmax\(0,1fr\)_340px\]/);
  });

  it('quem pode publicar vê "Novo aviso", que abre a janela de publicar', async () => {
    await abrirInicial({ avisos: quadro([aviso(1)], true) });
    await userEvent.click(within(await painel()).getByRole('button', { name: 'Novo aviso' }));
    expect(await screen.findByRole('dialog', { name: 'Publicar aviso' })).toBeInTheDocument();
  });

  it('sem avisos a foto ocupa a linha', async () => {
    const { titulo } = await abrirInicial({ avisos: quadro([], false) });
    await screen.findByRole('navigation', { name: 'Módulos' });
    await new Promise((r) => setTimeout(r, 30));
    expect(screen.queryByRole('region', { name: 'Avisos' })).toBeNull();
    expect(titulo.closest('[data-alto-da-inicial]')!.className).not.toMatch(/lg:grid-cols-/);
  });

  it('não há mais o detalhe do primeiro serviço nem a barra ao rolar', async () => {
    const servico: MeuServico = {
      alocacaoId: 'a1', data: '2026-12-04', inicio: '07:00', fim: '19:00', servico: 'Pronto', cor: '#2F8F5B', turno: 'B', escala: 'Ordinário', unidadeSigla: '1ª SB', unidadeId: 'u-1sb',
      estado: 'publicada', emRetificacao: false, dosOficiais: false, guarnicao: 'ABT', funcao: 'Combatente', composicao: [{ patente: 'CB', nomeGuerra: 'ALMEIDA', funcao: 'Combatente', eu: true }],
    };
    const { titulo } = await abrirInicial({ servicos: [servico] });
    await screen.findByRole('region', { name: 'Seus próximos serviços' });
    expect(screen.queryByText(/Próximo serviço:/)).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Seu próximo serviço' })).toBeNull();
    const faixa = titulo.closest<HTMLElement>('[data-faixa-boas-vindas]')!;
    Object.defineProperty(window, 'scrollY', { value: 5000, configurable: true });
    window.dispatchEvent(new Event('scroll'));
    await new Promise((r) => setTimeout(r, 30));
    expect(faixa.style.height).toBe('');
    expect(document.querySelector('[data-espaco-da-cena]')).toBeNull();
    Object.defineProperty(window, 'scrollY', { value: 0, configurable: true });
  });
});

describe('as placas na tela inicial (6.102.1)', () => {
  it('o serviço que começou ontem e ainda não acabou vem aceso', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-02T05:00:00Z') });
    const noite = (data: string, extra: Partial<MeuServico> = {}): MeuServico => ({
      alocacaoId: `a-${data}`, data, inicio: '19:00', fim: '07:00', servico: 'Pronto', cor: '#2F8F5B', turno: 'A', escala: 'Ordinário', unidadeSigla: '1ª SB', unidadeId: 'u-1sb',
      estado: 'publicada', emRetificacao: false, dosOficiais: false, guarnicao: null, funcao: null, composicao: [], ...extra,
    });
    await abrirInicial({ servicos: [noite('2026-12-01'), noite('2026-12-04')] });
    const area = await screen.findByRole('region', { name: 'Seus próximos serviços' });
    const [acesa, apagada] = within(area).getAllByRole('listitem');
    expect(within(acesa!).getByText('Em serviço agora')).toBeInTheDocument();
    expect(within(apagada!).queryByText('Em serviço agora')).toBeNull();
    expect(within(area).getByRole('link', { name: 'Ver a minha escala' })).toHaveAttribute('href', '/minha-escala');
  });
});
