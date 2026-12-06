import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Eu, EuDaApi } from '@/api/eu';
import { entrarNoModo, sairDoModo } from '@/laboratorio/modo';
import { cartasDaInicial } from '@/lib/cartas-da-inicial';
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
    expect(nomes).toEqual(['Confecção de escalas', 'Pecúlio Digital', 'Árvore hierárquica', 'Visualização de escalas', 'Meu voluntariado', 'Minha ficha', 'Configurações', 'Laboratório']);
    expect(itens.map(tamanho)).toEqual(['grande', 'largo', 'largo', 'normal', 'normal', 'normal', 'normal', 'normal']);
    expect(itens[0]).toHaveClass('col-span-2', 'row-span-2');
    // a grade: 2 colunas, 3 a partir de md e 4 a partir de lg, sem buracos
    const lista = itens[0]!.parentElement!;
    expect(lista).toHaveClass('grid-cols-2', 'md:grid-cols-3', 'lg:grid-cols-4', 'grid-flow-row-dense', 'auto-rows-[104px]', 'md:auto-rows-[132px]');
  });

  it('o militar sem nível de acesso não vê a Árvore hierárquica e vê o Pecúlio Digital e o Meu voluntariado', async () => {
    const { nomes, itens } = await cartas(COMUM);
    expect(nomes).toEqual(['Visualização de escalas', 'Meu voluntariado', 'Minha ficha', 'Pecúlio Digital', 'Configurações', 'Laboratório']);
    expect(tamanho(itens[0]!)).toBe('grande');
  });

  it('um só Pecúlio: quem cuida dele entra pelo Pecúlio da unidade, com "Sua função" (6.113)', async () => {
    const { nav, itens } = await cartas();
    const carta = within(nav).getByRole('link', { name: /Pecúlio/ });
    expect(carta).toHaveAttribute('href', '/peculio');
    expect(carta).toHaveTextContent('Pecúlio Digital');
    expect(carta).toHaveTextContent('Contatos e dados dos militares');
    expect(itens.find((li) => li.contains(carta))).toHaveTextContent('Sua função');
  });

  it('quem não cuida do Pecúlio entra direto no Pecúlio Geral, sem a marca', async () => {
    const { nav } = await cartas(SO_ESCALAS);
    const carta = within(nav).getByRole('link', { name: /Pecúlio/ });
    expect(carta).toHaveAttribute('href', '/peculio/pesquisar');
    expect(carta).not.toHaveTextContent('Sua função');
    await userEvent.click(carta);
    expect(await screen.findByRole('heading', { level: 1, name: 'Pecúlio Geral' })).toBeInTheDocument();
  });

  it('Meu voluntariado é carta própria de todo militar, com a coleta aberta ou o que fazer', async () => {
    const aberta = await cartas({ ...EU_EXEMPLO, coletasAbertas: ['2026-12'] });
    const carta = within(aberta.nav).getByRole('link', { name: /Meu voluntariado/ });
    expect(carta).toHaveAttribute('href', '/meu-voluntariado');
    expect(carta).toHaveTextContent('O voluntariado de dezembro está aberto');
    expect(within(aberta.nav).getByRole('link', { name: /Visualização de escalas/ })).toHaveTextContent('Sua escala e as da corporação');
    cleanup();
    const fechada = await cartas();
    expect(within(fechada.nav).getByRole('link', { name: /Meu voluntariado/ })).toHaveTextContent('Marque os dias em que pode trabalhar');
  });

  it('a conta sem militar (o administrador de instalação) não tem a carta Meu voluntariado, e o resto continua', () => {
    const sem = { ...EU_EXEMPLO, militar: null, unidade: EU_EXEMPLO.unidades[0]!, soConsulta: false } as unknown as Eu;
    const ids = cartasDaInicial(sem, false).map((c) => (typeof c.modulo === 'string' ? c.modulo : c.modulo.id));
    expect(ids).not.toContain('meu-voluntariado');
    expect(ids).toContain('peculio');
    expect(cartasDaInicial({ ...sem, militar: EU_EXEMPLO.militar } as Eu, false).map((c) => (typeof c.modulo === 'string' ? c.modulo : c.modulo.id))).toContain('meu-voluntariado');
  });

  it('com os acessos somados, a carta do Pecúlio cresce, e nenhuma carta some', async () => {
    const { nomes, itens } = await cartas(EU_EXEMPLO, { 'GET /api/eu/acessos': { status: 200, corpo: { acessos: { peculio: 12 } } } });
    expect(nomes[0]).toBe('Pecúlio Digital');
    expect(tamanho(itens[0]!)).toBe('grande');
    expect([...nomes].sort()).toEqual([...['Confecção de escalas', 'Pecúlio Digital', 'Árvore hierárquica', 'Visualização de escalas', 'Meu voluntariado', 'Minha ficha', 'Configurações', 'Laboratório']].sort());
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
    expect(itens.filter((li) => within(li).queryByText('Sua função')).map((li) => li.querySelector('b')!.textContent)).toEqual(['Confecção de escalas', 'Pecúlio Digital', 'Árvore hierárquica']);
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
    for (const nome of [/Confecção de escalas/, /Pecúlio Digital/]) expect(within(nav).getByRole('link', { name: nome }).querySelector('img')).toHaveAttribute('src', '/quartel.jpg');
    expect(carta.querySelector('img')).toBeNull();
  });

  it('o nome em duas linhas cabe na carta pequena do celular: a entrelinha apertada vale', async () => {
    const { nav } = await cartas();
    expect(within(nav).getByText('Visualização de escalas').className.split(' ')).toEqual(expect.arrayContaining(['text-nome', 'leading-5']));
  });

  it('a aba e o título dizem "Árvore hierárquica" e "Pecúlio Geral"', async () => {
    expect(tituloDaAba('/estrutura')).toMatch(/^Árvore hierárquica · /);
    expect(tituloDaAba('/peculio/pesquisar')).toMatch(/^Pecúlio Geral · /);
    expect(tituloDaAba('/consulta')).toMatch(/^Pecúlio Geral · /);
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
