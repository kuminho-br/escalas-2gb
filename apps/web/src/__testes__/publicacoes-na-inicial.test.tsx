import { screen, waitFor, within } from '@testing-library/react';
import type { ListaDePublicacoes, ResumoDaPublicacao } from 'contratos';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { entrarNoModo } from '@/laboratorio/modo';
import { tituloDaAba } from '@/lib/titulo-da-aba';
import { abrir, chamadasA, EU_EXEMPLO, simularApi } from './apoio';

// 6.102.5, Tarefa 4: as publicações na tela inicial e a lista completa. Nomes fictícios.
const GET = 'GET /api/publicacoes';
const item = (n: number, extra: Partial<ResumoDaPublicacao> = {}): ResumoDaPublicacao => ({
  id: `p${n}`, endereco: `publicacao-${n}`, titulo: `Publicação ${n}`, resumo: `Resumo ${n}`, autor: { posto: '2º TEN', nomeGuerra: 'MARQUES' }, publicadaEm: '2026-12-01T13:00:00.000Z', temCapa: false, anexo: null, nova: false, ...extra,
});
const lista = (publicacoes: ResumoDaPublicacao[], ondePublicar: ListaDePublicacoes['ondePublicar'] = []): ListaDePublicacoes => ({ publicacoes, ondePublicar });

type Rotas = Parameters<typeof simularApi>[0];
function montar(resposta: ListaDePublicacoes | Rotas[string], caminho = '/', extra: Rotas = {}) {
  const rotas: Rotas = {
    '/api/eu': { status: 200, corpo: EU_EXEMPLO },
    '/api/eu/acessos': { status: 200, corpo: { acessos: {} } },
    [GET]: typeof resposta === 'object' && 'publicacoes' in resposta ? { status: 200, corpo: resposta } : resposta,
    ...extra,
  };
  const fetchFalso = simularApi(rotas);
  const router = abrir(caminho);
  return { fetchFalso, router };
}
const painel = () => screen.findByRole('region', { name: 'Publicações' });
const enderecos = (fetchFalso: ReturnType<typeof simularApi>) => fetchFalso.mock.calls.map(([e]) => String(e)).filter((u) => u.includes('/api/publicacoes'));

afterEach(() => {
  vi.unstubAllGlobals();
  sessionStorage.clear();
});

describe('as publicações na tela inicial (6.102.5)', () => {
  it('a primeira vem em destaque e a lista tem no máximo 4', async () => {
    const { fetchFalso } = montar(lista([item(1, { temCapa: true, anexo: 'documento' }), item(2, { temCapa: true, anexo: 'link' }), item(3), item(4), item(5)]));
    const p = await painel();
    const itens = within(p).getAllByRole('listitem');
    expect(itens).toHaveLength(4);
    expect(enderecos(fetchFalso)[0]).toContain('limite=4');
    expect(itens[0]!.querySelector('img')).toHaveAttribute('src', '/api/publicacoes/p1/capa');
    // só a primeira mostra a capa
    expect(itens[1]!.querySelector('img')).toBeNull();
    expect(itens[0]!.querySelector('[data-destaque]')).not.toBeNull();
    expect(itens[1]!.querySelector('[data-destaque]')).toBeNull();
    expect(within(itens[0]!).getByRole('link', { name: /Publicação 1/ })).toHaveAttribute('href', '/publicacoes/publicacao-1');
    expect(within(itens[0]!).getByText('Resumo 1')).toBeInTheDocument();
    expect(within(itens[0]!).getByText('2º TEN MARQUES, 1/12/2026')).toBeInTheDocument();
    expect(within(itens[0]!).getByText('Documento')).toBeInTheDocument();
    expect(within(itens[1]!).getByText('Link')).toBeInTheDocument();
    expect(within(p).getByRole('link', { name: 'Ver todas as publicações' })).toHaveAttribute('href', '/publicacoes');
  });

  it('a primeira sem capa vem sem imagem', async () => {
    montar(lista([item(1)]));
    expect((await painel()).querySelector('img')).toBeNull();
  });

  it('a marca Nova aparece só nas não abertas', async () => {
    montar(lista([item(1, { nova: true }), item(2)]));
    const [a, b] = within(await painel()).getAllByRole('listitem');
    expect(within(a!).getByText('Nova')).toBeInTheDocument();
    expect(within(b!).queryByText('Nova')).toBeNull();
  });

  it('quem não publica não vê Publicar', async () => {
    montar(lista([item(1)]));
    expect(within(await painel()).queryByRole('button', { name: 'Publicar' })).toBeNull();
  });

  it('sem publicações o painel não aparece para quem não publica', async () => {
    const { fetchFalso } = montar(lista([]), '/', { '/api/eu': { status: 200, corpo: { ...EU_EXEMPLO, papeis: [] } } });
    await screen.findByRole('heading', { name: 'Módulos' });
    await waitFor(() => expect(chamadasA(fetchFalso, GET)).toBe(1));
    await waitFor(() => expect(document.querySelector('[data-lugar-das-publicacoes]')).toBeNull());
    expect(screen.queryByRole('region', { name: 'Publicações' })).toBeNull();
  });

  it('quem publica vê o painel mesmo vazio', async () => {
    montar(lista([], [{ id: 'u-1sb', rotulo: '1ª SB' }]));
    const p = await painel();
    expect(within(p).getByRole('button', { name: 'Publicar' })).toBeInTheDocument();
    expect(within(p).queryByRole('link', { name: 'Ver todas as publicações' })).toBeNull();
  });

  it('com a falha o painel não aparece, sem erro na tela', async () => {
    const { fetchFalso } = montar({ status: 500, corpo: { erro: 'Falhou.' } });
    await screen.findByRole('heading', { name: 'Módulos' });
    await waitFor(() => expect(chamadasA(fetchFalso, GET)).toBe(1));
    await waitFor(() => expect(document.querySelector('[data-lugar-das-publicacoes]')).toBeNull());
    expect(screen.queryByRole('region', { name: 'Publicações' })).toBeNull();
    expect(screen.queryByText('Falhou.')).toBeNull();
  });

  it('fica na coluna da direita, depois dos módulos; as missões vão à esquerda deles (6.183)', async () => {
    montar(lista([item(1)]), '/', { 'GET /api/missoes': { status: 200, corpo: { abertas: [], cumpridas: [], podeCadastrar: false, cadastrei: false } }, 'GET /api/missoes/automaticas': { status: 200, corpo: [] } });
    const p = await painel();
    const missoes = await screen.findByRole('region', { name: 'Missões' });
    const modulos = screen.getByRole('navigation', { name: 'Módulos' });
    expect(missoes.compareDocumentPosition(modulos) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(modulos.compareDocumentPosition(p) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(missoes.closest('[data-coluna-de-missoes]')).not.toBeNull();
    expect(p.closest('[data-coluna-da-direita]')).not.toBeNull();
    expect(missoes.closest('[data-coluna-da-direita]')).toBeNull();
  });

  it('no Laboratório a capa vem pela API do Laboratório', async () => {
    entrarNoModo();
    URL.createObjectURL = vi.fn(() => 'blob:capa');
    URL.revokeObjectURL = vi.fn();
    const { fetchFalso } = montar(lista([item(1, { temCapa: true })]), '/', {
      '/api/lab/eu': { status: 200, corpo: EU_EXEMPLO },
      'GET /api/lab/publicacoes': { status: 200, corpo: lista([item(1, { temCapa: true })]) },
      'GET /api/lab/publicacoes/p1/capa': { status: 200, corpo: {} },
    });
    const p = await painel();
    await waitFor(() => expect(p.querySelector('img')).toHaveAttribute('src', 'blob:capa'));
    expect(chamadasA(fetchFalso, 'GET /api/lab/publicacoes/p1/capa')).toBe(1);
  });
});

describe('a tela "Publicações" (6.102.5)', () => {
  it('mostra a lista completa com o mesmo item', async () => {
    const { fetchFalso } = montar(lista([item(1, { nova: true }), item(2), item(3), item(4), item(5), item(6)]), '/publicacoes');
    expect(await screen.findByRole('heading', { level: 1, name: 'Publicações' })).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: /Publicação 6/ })).toHaveAttribute('href', '/publicacoes/publicacao-6');
    expect(screen.getByText('Nova')).toBeInTheDocument();
    expect(enderecos(fetchFalso)[0]).toContain('limite=100');
    expect(tituloDaAba('/publicacoes')).toBe('Publicações · Sistema de Gestão - 2º GB');
  });

  it('vazia diz que não há publicação', async () => {
    montar(lista([]), '/publicacoes');
    expect(await screen.findByText('Nenhuma publicação.')).toBeInTheDocument();
  });
});
