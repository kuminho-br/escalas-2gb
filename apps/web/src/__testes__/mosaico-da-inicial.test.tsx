import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { EuDaApi } from '@/api/eu';
import { entrarNoModo, sairDoModo } from '@/laboratorio/modo';
import { tituloDaAba } from '@/lib/titulo-da-aba';
import { abrir, EU_EXEMPLO, simularApi, SO_ESCALAS, cartasProntas } from './apoio';

// 6.102.1, Tarefa 4: o mosaico dos módulos. Nomes fictícios.
const COMUM: EuDaApi = { ...EU_EXEMPLO, papeis: [] };

const cartas = async (eu: EuDaApi = EU_EXEMPLO, extra: Record<string, unknown> = {}) => {
  simularApi({ '/api/eu': { status: 200, corpo: eu }, ...extra } as Parameters<typeof simularApi>[0]);
  abrir('/');
  await screen.findByRole('heading', { level: 1 });
  await cartasProntas();
  const nav = screen.getByRole('navigation', { name: 'Módulos' });
  const itens = within(nav).getAllByRole('listitem');
  return { nav, itens, nomes: itens.map((li) => li.querySelector('b')?.textContent) };
};
const tamanho = (li: HTMLElement) => (li.classList.contains('row-span-2') ? 'grande' : li.classList.contains('col-span-2') ? 'largo' : 'normal');

afterEach(() => {
  sairDoModo();
  sessionStorage.clear();
  vi.unstubAllGlobals();
});

describe('o mosaico dos módulos (6.102.1)', () => {
  it('o escalante vê as cartas da função primeiro, a primeira grande e as duas seguintes largas', async () => {
    const { itens, nomes } = await cartas();
    expect(nomes).toEqual(['Confecção de escalas', 'Pecúlio Geral', 'Árvore hierárquica', 'Visualização de escalas', 'Minha ficha', 'Pecúlio Digital', 'Configurações', 'Laboratório']);
    expect(itens.map(tamanho)).toEqual(['grande', 'largo', 'largo', 'normal', 'normal', 'normal', 'normal', 'normal']);
    expect(itens[0]).toHaveClass('col-span-2', 'row-span-2');
    // a grade: 2 colunas, 3 a partir de md e 4 a partir de lg, sem buracos
    const lista = itens[0]!.parentElement!;
    expect(lista).toHaveClass('grid-cols-2', 'md:grid-cols-3', 'lg:grid-cols-4', 'grid-flow-row-dense', 'auto-rows-[104px]', 'md:auto-rows-[132px]');
  });

  it('o militar sem nível de acesso não vê Pecúlio Geral nem Árvore hierárquica e vê Pecúlio Digital', async () => {
    const { nomes, itens } = await cartas(COMUM);
    expect(nomes).toEqual(['Visualização de escalas', 'Minha ficha', 'Pecúlio Digital', 'Configurações', 'Laboratório']);
    expect(tamanho(itens[0]!)).toBe('grande');
  });

  it('quem cuida do Pecúlio vê as duas cartas do Pecúlio, e quem só cuida das Escalas vê só o Pecúlio Digital', async () => {
    const { nav } = await cartas();
    expect(within(nav).getByRole('link', { name: /Pecúlio Geral/ })).toHaveAttribute('href', '/peculio');
    expect(within(nav).getByRole('link', { name: /Pecúlio Geral/ })).toHaveTextContent('Contatos e cadastros');
    expect(within(nav).getByRole('link', { name: /Pecúlio Digital/ })).toHaveTextContent('Contatos e dados dos militares');
  });

  it('quem só cuida das Escalas não vê o Pecúlio Geral', async () => {
    const { nomes } = await cartas(SO_ESCALAS);
    expect(nomes).not.toContain('Pecúlio Geral');
    expect(nomes).toContain('Pecúlio Digital');
  });

  it('o Laboratório é a última carta, e os Retornos são só do administrador', async () => {
    const { nomes } = await cartas({ ...EU_EXEMPLO, papeis: [{ papel: 'administrador', unidadeId: 'u-1sb', unidadeSigla: '1ª SB' }] });
    expect(nomes.slice(-2)).toEqual(['Retornos do Laboratório', 'Laboratório']);
    expect(screen.getByRole('link', { name: /Retornos do Laboratório/ })).toHaveAttribute('href', '/laboratorio/retornos');
  });

  it('no Laboratório a carta do Laboratório não aparece, e as Instruções sim', async () => {
    entrarNoModo();
    const { nomes } = await cartas(EU_EXEMPLO, { '/api/lab/eu': { status: 200, corpo: EU_EXEMPLO } });
    expect(nomes).not.toContain('Laboratório');
    expect(nomes).not.toContain('Retornos do Laboratório');
    expect(nomes).toContain('Instruções');
  });

  it('"Sua função" só nas cartas da função', async () => {
    const { itens, nomes } = await cartas();
    expect(itens.filter((li) => within(li).queryByText('Sua função')).map((li) => li.querySelector('b')!.textContent)).toEqual(['Confecção de escalas', 'Pecúlio Geral', 'Árvore hierárquica']);
    expect(nomes).toHaveLength(8);
  });

  it('a carta com foco mostra o anel por dentro (o chanfro cortaria o contorno)', async () => {
    const { nav } = await cartas();
    const carta = within(nav).getByRole('link', { name: /Minha ficha/ });
    expect(carta.className).toMatch(/(^| )group( |$)/);
    const anel = carta.querySelector('[data-anel-interno]')!;
    expect(anel).not.toBeNull();
    expect(anel.className).toMatch(/anel-chanfrado/);
    expect(anel.className).toMatch(/bg-limao/);
    expect(anel.className).toMatch(/group-focus-visible:block/);
    // as três com foto do quartel
    for (const nome of [/Confecção de escalas/, /Pecúlio Geral/]) expect(within(nav).getByRole('link', { name: nome }).querySelector('img')).toHaveAttribute('src', '/quartel.jpg');
    expect(carta.querySelector('img')).toBeNull();
  });

  it('o nome em duas linhas cabe na carta pequena do celular: a entrelinha apertada vale', async () => {
    const { nav } = await cartas();
    expect(within(nav).getByText('Visualização de escalas').className.split(' ')).toEqual(expect.arrayContaining(['text-nome', 'leading-5']));
  });

  it('Pecúlio Digital leva a /peculio/pesquisar', async () => {
    const { nav } = await cartas();
    const carta = within(nav).getByRole('link', { name: /Pecúlio Digital/ });
    expect(carta).toHaveAttribute('href', '/peculio/pesquisar');
    await userEvent.click(carta);
    expect(await screen.findByRole('heading', { level: 1, name: 'Pecúlio Digital' })).toBeInTheDocument();
  });

  it('a aba e o título dizem "Árvore hierárquica" e "Pecúlio Digital"', async () => {
    expect(tituloDaAba('/estrutura')).toMatch(/^Árvore hierárquica · /);
    expect(tituloDaAba('/peculio/pesquisar')).toMatch(/^Pecúlio Digital · /);
    expect(tituloDaAba('/consulta')).toMatch(/^Pecúlio Digital · /);
    simularApi({ '/api/eu': { status: 200, corpo: EU_EXEMPLO } });
    abrir('/estrutura');
    expect(await screen.findByRole('heading', { level: 1, name: 'Árvore hierárquica' })).toBeInTheDocument();
  });

  it('a carta das Instruções mantém a marca para ler e o contorno do adjunto', async () => {
    entrarNoModo();
    const minhas = { vigentes: [], proximas: [], naoLidas: 2, registrarHoje: { unidadeId: 'u-1sb', data: '2026-12-02', enviado: false } };
    simularApi({ '/api/lab/eu': { status: 200, corpo: EU_EXEMPLO }, '/api/lab/minhas-instrucoes': { status: 200, corpo: minhas } });
    abrir('/');
    const carta = await screen.findByRole('link', { name: /Instruções/ });
    await waitFor(() => expect(carta).toHaveAttribute('data-acao'));
    expect(within(carta).getByLabelText('2 para ler')).toBeInTheDocument();
    expect(carta.querySelector('[data-destaque]')).not.toBeNull();
    expect(carta.querySelector('img')).toHaveAttribute('src', '/quartel.jpg');
  });
});
