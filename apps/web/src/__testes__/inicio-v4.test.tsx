import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Aviso, GestaoAVista, ListaDePublicacoes, LinkDaUnidade, MeuPedidoDaFicha, MeuServico, MinhasMissoes, QuadroDeAvisos } from 'contratos';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { EuDaApi } from '@/api/eu';
import { abrir, cartasProntas, EU_EXEMPLO, simularApi } from './apoio';

// A chegada pela animação do login (6.102.10): a fase da cena é a do teste, e não a do armazém de verdade.
const transicao = vi.hoisted(() => ({ atual: { fase: 'parada', entrando: false, cartoes: true } as { fase: string; entrando: boolean; cartoes: boolean } }));
vi.mock('@/lib/transicao-login/armazem', async (importar) => ({ ...(await importar<typeof import('@/lib/transicao-login/armazem')>()), useTransicao: () => transicao.atual }));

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
  transicao.atual = { fase: 'parada', entrando: false, cartoes: true };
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

describe('a ordem da chegada depois do login (6.102.10)', () => {
  const SERVICO: MeuServico = {
    alocacaoId: 'a1', data: '2026-12-04', inicio: '07:00', fim: '19:00', servico: 'Pronto', cor: '#2F8F5B', turno: 'B', escala: 'Ordinário', unidadeSigla: '1ª SB', unidadeId: 'u-1sb',
    estado: 'publicada', emRetificacao: false, dosOficiais: false, guarnicao: 'ABT', funcao: 'Combatente', composicao: [{ patente: 'CB', nomeGuerra: 'ALMEIDA', funcao: 'Combatente', eu: true }],
  };
  const LINK: LinkDaUnidade = { id: 'l1', nome: 'Diário Oficial', endereco: 'https://diario.exemplo.test/', icone: { tipo: 'galeria', galeria: 'jornal' }, unidadeId: 'u-1sb', unidadeSigla: '1ª SB', podeAlterar: false };
  const MISSOES: MinhasMissoes = {
    abertas: [{ id: 'm1', texto: 'Entregar o relatório', prazo: '2026-12-04', atrasada: false, modo: 'cada_um', autor: { posto: '1º SGT', nomeGuerra: 'FALCÃO' }, cumpridaEm: null, cumpridaPor: null, possoDesmarcar: false }],
    cumpridas: [], podeCadastrar: false, cadastrei: false,
  };
  const PUBLICACOES: ListaDePublicacoes = {
    publicacoes: [{ id: 'p1', endereco: 'publicacao-1', titulo: 'Publicação 1', resumo: 'Resumo 1', autor: { posto: '2º TEN', nomeGuerra: 'MARQUES' }, publicadaEm: '2026-12-01T13:00:00.000Z', temCapa: false, anexo: null, nova: false }],
    ondePublicar: [],
  };
  const VISTA: GestaoAVista = { perfil: 'gestao', titulo: 'Gestão à vista', aoLado: '1ª SB, agora', numeros: [{ valor: '3', legenda: 'vagas vazias em dezembro', atencao: true }, { valor: '24', legenda: 'de serviço hoje', atencao: false }] };

  const PEDIDO_ANALISADO: MeuPedidoDaFicha = { secoesEditaveis: ['contato'], aguardando: null, ultimo: null, analisadoNaoVisto: true };

  /** A tela inteira, com todos os grupos que entram depois do pouso. */
  const abrirCompleta = async () => {
    simularApi({
      '/api/eu': { status: 200, corpo: EU },
      '/api/eu/acessos': { status: 200, corpo: { acessos: {} } },
      'GET /api/avisos': { status: 200, corpo: quadro([aviso(1)]) },
      'GET /api/eu/proximos-servicos': { status: 200, corpo: { servicos: [SERVICO] } },
      'GET /api/links-da-unidade': { status: 200, corpo: [LINK] },
      'GET /api/missoes': { status: 200, corpo: MISSOES },
      'GET /api/missoes/automaticas': { status: 200, corpo: [] },
      'GET /api/publicacoes': { status: 200, corpo: PUBLICACOES },
      'GET /api/inicio/gestao-a-vista': { status: 200, corpo: VISTA },
      // as duas faixas de aviso da tela: a ficha analisada e a oferta de permuta que a pessoa pode atender
      'GET /api/eu/ficha/pedido': { status: 200, corpo: PEDIDO_ANALISADO },
      'GET /api/minhas-permutas/mural': { status: 200, corpo: { ofertas: [{}] } },
    });
    abrir('/');
    const titulo = await screen.findByRole('heading', { level: 1 });
    const regiao = async (nome: string | RegExp) => (await screen.findByRole('region', { name: nome })).closest<HTMLElement>('[data-chegada]')!;
    const grupos = {
      avisos: await regiao('Avisos'),
      proximos: await regiao('Seus próximos serviços'),
      links: await regiao('Links úteis'),
      missoes: await regiao(/Missões pendentes/),
      publicacoes: await regiao('Publicações'),
      vista: await regiao(/Gestão à vista/),
      // o título "Módulos" entra junto da primeira carta: sozinho na tela, sem cartas embaixo, ficaria solto
      modulos: screen.getByRole('heading', { level: 2, name: 'Módulos' }).closest<HTMLElement>('[data-chegada]')!,
    };
    await cartasProntas();
    const cartas = [...document.querySelectorAll<HTMLElement>('[data-carta]')];
    const rodape = document.querySelector<HTMLElement>('[data-rodape-da-inicial]')!;
    // as faixas de aviso (a ficha analisada e a oferta de permuta) ficam entre o alto e os próximos serviços
    const faixas = [(await screen.findByText(/Sua atualização da ficha foi analisada\./)).closest<HTMLElement>('p')!, (await screen.findByRole('link', { name: 'Ver' })).closest<HTMLElement>('p')!];
    return { titulo, grupos, cartas, rodape, faixas };
  };
  const atraso = (el: HTMLElement) => el.style.getPropertyValue('--atraso-da-chegada');

  it('no pouso, cada grupo entra no seu atraso, contado do pouso: avisos 150 ms, próximos serviços 300 ms, o resto 450 ms e as cartas em cascata', async () => {
    transicao.atual = { fase: 'pousou', entrando: false, cartoes: true };
    const { titulo, grupos, cartas, rodape, faixas } = await abrirCompleta();
    // a saudação e a busca entram na hora do pouso, como hoje
    expect(titulo.closest('[data-chegada]')).toHaveAttribute('data-chegada', 'entrando');
    expect(atraso(titulo.closest<HTMLElement>('[data-chegada]')!)).toBe('');
    expect(atraso(grupos.avisos)).toBe('150ms');
    expect(atraso(grupos.proximos)).toBe('300ms');
    // as faixas de aviso entram junto dos próximos serviços, em cima dos quais ficam
    for (const f of faixas) {
      expect(f).toHaveAttribute('data-chegada', 'entrando');
      expect(atraso(f)).toBe('300ms');
    }
    expect(atraso(grupos.links)).toBe('450ms');
    expect(cartas.length).toBeGreaterThan(2);
    expect(cartas.slice(0, 3).map(atraso)).toEqual(['450ms', '585ms', '720ms']);
    for (const g of [grupos.missoes, grupos.publicacoes, grupos.vista, grupos.modulos]) expect(atraso(g)).toBe('450ms');
    expect(rodape).toHaveAttribute('data-chegada', 'entrando');
    expect(atraso(rodape)).toBe('450ms');
    for (const g of Object.values(grupos)) expect(g).toHaveAttribute('data-chegada', 'entrando');
  });

  it('durante o afastamento da câmera, nada da tela entra: tudo fica escondido até o pouso', async () => {
    transicao.atual = { fase: 'afastando', entrando: false, cartoes: false };
    const { titulo, grupos, cartas, rodape, faixas } = await abrirCompleta();
    for (const el of [titulo.closest<HTMLElement>('[data-chegada]')!, ...Object.values(grupos), ...cartas, ...faixas, rodape]) expect(el).toHaveAttribute('data-chegada', 'escondida');
  });

  it('sem a animação (por link, ao recarregar, ou na volta de um erro), tudo aparece de uma vez: nada escondido e nenhum atraso', async () => {
    transicao.atual = { fase: 'parada', entrando: false, cartoes: true };
    await abrirCompleta();
    expect(document.querySelectorAll('[data-chegada]')).toHaveLength(0);
    expect(document.querySelectorAll('[style*="--atraso-da-chegada"]')).toHaveLength(0);
  });
});
