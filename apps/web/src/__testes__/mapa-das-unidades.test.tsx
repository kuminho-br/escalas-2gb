import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { RodapeDaUnidade, UnidadesNoMapa } from 'contratos';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { EuDaApi } from '@/api/eu';
import { abrir, EU_EXEMPLO, simularApi } from './apoio';

// 6.102.7, Tarefa 2: "Ver no mapa" e a janela "As unidades no mapa". O Leaflet é substituído por um falso que guarda os marcadores (o mapa de verdade não roda no jsdom).
// Unidades, endereços e posições fictícios.
const falso = vi.hoisted(() => {
  type Marcador = { latlng: [number, number]; html: string; ouvintes: Record<string, (e?: unknown) => void>; el: HTMLElement };
  const estado = { marcadores: [] as Marcador[], enquadrados: [] as [number, number][][], mapas: 0, removidos: 0 };
  const mapa = {
    setView: () => mapa, fitBounds: (pontos: [number, number][]) => { estado.enquadrados.push(pontos); return mapa; }, invalidateSize: () => {}, panTo: () => mapa, flyTo: () => mapa,
    remove: () => { estado.removidos++; }, on: () => mapa, attributionControl: { setPrefix: () => {} },
  };
  const grupo = { addTo: () => grupo, clearLayers: () => { estado.marcadores = []; } };
  const L = {
    map: () => { estado.mapas++; return mapa; },
    tileLayer: () => ({ addTo: () => ({}) }),
    layerGroup: () => grupo,
    divIcon: (o: { html: string }) => o,
    marker: (latlng: [number, number], o: { icon: { html: string } }) => {
      const el = document.createElement('div');
      const m: Marcador = { latlng, html: o.icon.html, ouvintes: {}, el };
      estado.marcadores.push(m);
      const api = { addTo: () => api, on: (ev: string, f: (e?: unknown) => void) => { m.ouvintes[ev] = f; return api; }, getElement: () => el, setZIndexOffset: () => api };
      return api;
    },
  };
  return { estado, L };
});
vi.mock('leaflet', () => ({ default: falso.L }));

const EU: EuDaApi = { ...EU_EXEMPLO, usuario: { id: 'u1', nome: 'CB ALMEIDA', email: 'almeida@exemplo.test' }, militar: { matricula: '100002-2', postoGrad: 'CB', nomeGuerra: 'ALMEIDA' } };
const RODAPE: RodapeDaUnidade = { sigla: '1ª SB', nome: '1ª Seção de Bombeiros', daUnidade: null, endereco: { cep: '55000000', logradouro: 'Avenida Exemplo', numero: '100', complemento: null, bairro: 'Centro', cidade: 'Gravatá', uf: 'PE' } };
const uni = (id: string, sigla: string, deCima: string, latitude: number, longitude: number, endereco: string[] = []) => ({ id, sigla, nome: `${sigla} por extenso`, deCima, endereco, latitude, longitude });
const NO_MAPA: UnidadesNoMapa = {
  unidades: [
    uni('u-gb', '2º GB', 'DInter/1', -8.28, -35.97),
    uni('u-1sb', '1ª SB', '2º GB', -8.283271, -35.975614, ['Avenida Exemplo, 100, Centro', 'Gravatá/PE, CEP 55000-000']),
    uni('u-2sb', '2ª SB', '2º GB', -8.11, -35.29, ['Rua Modelo, 250, Bairro Modelo', 'Vitória de Santo Antão/PE']),
    uni('u-4gb', '4º GB', 'DInter/2', -8.89, -36.49),
  ],
  grupamento: { id: 'u-gb', sigla: '2º GB', ids: ['u-gb', 'u-1sb', 'u-2sb'] },
};
const ROTA_DO_MAPA = 'GET /api/unidades/no-mapa';

const abrirInicial = async (noMapa: UnidadesNoMapa = NO_MAPA, eu: EuDaApi = EU) => {
  simularApi({ '/api/eu': { status: 200, corpo: eu }, 'GET /api/unidades/u-1sb/rodape': { status: 200, corpo: RODAPE }, 'GET /api/saude': { status: 200, corpo: { ok: true } }, [ROTA_DO_MAPA]: { status: 200, corpo: noMapa } });
  const router = abrir('/');
  await screen.findByRole('heading', { level: 1 });
  return { router, rodape: document.querySelector<HTMLElement>('[data-rodape-da-inicial]')! };
};
const abrirMapa = async (eu: EuDaApi = EU) => {
  const { rodape, router } = await abrirInicial(NO_MAPA, eu);
  const botao = await within(rodape).findByRole('button', { name: 'Ver no mapa' });
  await userEvent.click(botao);
  const janela = await screen.findByRole('dialog', { name: 'As unidades no mapa' });
  return { janela: within(janela), botao, router };
};
const lista = (j: ReturnType<typeof within>) => j.getByRole('list', { name: 'Unidades no mapa' });
const nomesNaLista = (j: ReturnType<typeof within>) => within(lista(j)).getAllByRole('button').map((b) => b.querySelector('b')!.textContent);

afterEach(() => {
  falso.estado.marcadores = [];
  falso.estado.enquadrados = [];
  sessionStorage.clear();
  vi.unstubAllGlobals();
});

describe('o mapa das unidades (6.102.7)', () => {
  it('nenhuma unidade com posição: "Ver no mapa" não aparece, e o rodapé segue igual (Review Focus 1)', async () => {
    const { rodape } = await abrirInicial({ unidades: [], grupamento: { id: 'u-gb', sigla: '2º GB', ids: ['u-gb'] } });
    expect(await within(rodape).findByText('1ª Seção de Bombeiros')).toBeInTheDocument();
    expect(within(rodape).queryByRole('button', { name: 'Ver no mapa' })).toBeNull();
  });

  it('"Ver no mapa" abre a janela no grupamento: a lista, os losangos e "3 unidades no mapa"', async () => {
    const { janela } = await abrirMapa();
    expect(janela.getByRole('button', { name: '2º GB' })).toHaveAttribute('aria-pressed', 'true');
    expect(janela.getByRole('button', { name: 'Todas' })).toHaveAttribute('aria-pressed', 'false');
    expect(nomesNaLista(janela)).toEqual(['2º GB', '1ª SB', '2ª SB']);
    expect(janela.getByRole('status')).toHaveTextContent('3 unidades no mapa');
    await waitFor(() => expect(falso.estado.marcadores).toHaveLength(3));
    // a unidade da pessoa: em destaque no losango (vermelho, com o pulso) e na lista, já escolhida
    const sua = falso.estado.marcadores.find((m) => m.html.includes('1ª SB'))!;
    expect(sua.html).toMatch(/\bsua\b/);
    expect(falso.estado.marcadores.filter((m) => /\bsua\b/.test(m.html))).toHaveLength(1);
    const daPessoa = within(lista(janela)).getByRole('button', { name: /1ª SB/ });
    expect(daPessoa).toHaveAttribute('aria-pressed', 'true');
    expect(daPessoa).toHaveTextContent('A sua unidade');
  });

  // 6.203 (item 170)
  it('a unidade da pessoa sem posição: "A sua unidade" é a primeira de cima que está no mapa', async () => {
    const semASecao = { ...NO_MAPA, unidades: NO_MAPA.unidades.filter((u) => u.id !== 'u-1sb') };
    const { rodape } = await abrirInicial(semASecao);
    await userEvent.click(await within(rodape).findByRole('button', { name: 'Ver no mapa' }));
    const janela = within(await screen.findByRole('dialog', { name: 'As unidades no mapa' }));
    const deCima = within(lista(janela)).getByRole('button', { name: /^2º GB/ });
    expect(deCima).toHaveTextContent('A sua unidade');
    expect(deCima).toHaveAttribute('aria-pressed', 'true');
    expect(within(lista(janela)).getAllByText('A sua unidade')).toHaveLength(1);
    await waitFor(() => expect(falso.estado.marcadores.filter((m) => /\bsua\b/.test(m.html)).map((m) => m.html.includes('2º GB'))).toEqual([true]));
  });

  it('a de cima é a da cadeia da pessoa, e não a homônima de outro grupamento', async () => {
    const posto = { id: 'u-posto', sigla: 'Posto 1', caminho: ['CBMPE', 'DGO', 'DInter/1', '2º GB', '1ª SB', 'Posto 1'], nivel: 5, tipo: 'secao' as const, maeId: 'u-1sb' };
    const eu: EuDaApi = { ...EU, unidades: [posto], papeis: [{ papel: 'escalante', unidadeId: 'u-posto', unidadeSigla: 'Posto 1' }] };
    const comHomonima = { ...NO_MAPA, unidades: [uni('u-1sb-4gb', '1ª SB', '4º GB', -8.9, -36.5), ...NO_MAPA.unidades] };
    const { rodape } = await abrirInicial(comHomonima, eu);
    await userEvent.click(await within(rodape).findByRole('button', { name: 'Ver no mapa' }));
    const janela = within(await screen.findByRole('dialog', { name: 'As unidades no mapa' }));
    await userEvent.click(janela.getByRole('button', { name: 'Todas' }));
    const marcadas = within(lista(janela)).getAllByRole('button').filter((b) => b.textContent!.includes('A sua unidade'));
    expect(marcadas).toHaveLength(1);
    expect(marcadas[0]).toHaveTextContent('1ª SB');
    expect(marcadas[0]).toHaveTextContent('2º GB');
  });

  it('"Todas" troca a lista, os losangos e a conta', async () => {
    const { janela } = await abrirMapa();
    await userEvent.click(janela.getByRole('button', { name: 'Todas' }));
    expect(nomesNaLista(janela)).toEqual(['2º GB', '1ª SB', '2ª SB', '4º GB']);
    expect(janela.getByRole('status')).toHaveTextContent('4 unidades no mapa');
    await waitFor(() => expect(falso.estado.marcadores).toHaveLength(4));
  });

  it('escolher na lista mostra o endereço, "Abrir a rota" no Google Maps e "Ver na Árvore hierárquica"; o losango também escolhe', async () => {
    const { janela } = await abrirMapa();
    await userEvent.click(within(lista(janela)).getByRole('button', { name: /2ª SB/ }));
    const escolhida = within(lista(janela)).getByRole('button', { name: /2ª SB/ });
    expect(escolhida).toHaveAttribute('aria-pressed', 'true');
    expect(lista(janela)).toHaveTextContent('Rua Modelo, 250, Bairro Modelo');
    const rota = janela.getByRole('link', { name: 'Abrir a rota' });
    expect(rota).toHaveAttribute('href', 'https://www.google.com/maps/dir/?api=1&destination=-8.11,-35.29');
    expect(rota).toHaveAttribute('target', '_blank');
    expect(janela.getByRole('link', { name: 'Ver na Árvore hierárquica' })).toHaveAttribute('href', '/estrutura?unidade=u-2sb');
    // clicar no losango do 2º GB o escolhe na lista
    await waitFor(() => expect(falso.estado.marcadores.find((m) => m.html.includes('2º GB'))?.ouvintes.click).toBeTruthy());
    falso.estado.marcadores.find((m) => m.html.includes('2º GB'))!.ouvintes.click!();
    await waitFor(() => expect(within(lista(janela)).getByRole('button', { name: /^2º GB/ })).toHaveAttribute('aria-pressed', 'true'));
  });

  it('o militar sem nível de acesso não recebe "Ver na Árvore hierárquica" (a Árvore o mandaria de volta), e "Abrir a rota" fica', async () => {
    const { janela } = await abrirMapa({ ...EU, papeis: [] });
    expect(within(lista(janela)).getByRole('button', { name: /1ª SB/ })).toHaveAttribute('aria-pressed', 'true');
    expect(janela.getByRole('link', { name: 'Abrir a rota' })).toBeInTheDocument();
    expect(janela.queryByRole('link', { name: 'Ver na Árvore hierárquica' })).toBeNull();
  });

  it('o losango atende ao Enter e ao espaço, como um botão', async () => {
    const { janela } = await abrirMapa();
    await waitFor(() => expect(falso.estado.marcadores.find((m) => m.html.includes('2ª SB'))?.ouvintes.keydown).toBeTruthy());
    const espaco = vi.fn();
    falso.estado.marcadores.find((m) => m.html.includes('2ª SB'))!.ouvintes.keydown!({ originalEvent: { key: 'Enter', preventDefault: () => {} } });
    await waitFor(() => expect(within(lista(janela)).getByRole('button', { name: /2ª SB/ })).toHaveAttribute('aria-pressed', 'true'));
    falso.estado.marcadores.find((m) => m.html.includes('2º GB'))!.ouvintes.keydown!({ originalEvent: { key: ' ', preventDefault: espaco } });
    await waitFor(() => expect(within(lista(janela)).getByRole('button', { name: /^2º GB/ })).toHaveAttribute('aria-pressed', 'true'));
    expect(espaco).toHaveBeenCalled();
  });

  it('escolher uma unidade não refaz os losangos (o foco de quem usa o teclado fica no lugar); só a marca de escolhido muda', async () => {
    const { janela } = await abrirMapa();
    await waitFor(() => expect(falso.estado.marcadores).toHaveLength(3));
    const antes = [...falso.estado.marcadores];
    await userEvent.click(within(lista(janela)).getByRole('button', { name: /2ª SB/ }));
    expect(falso.estado.marcadores).toHaveLength(3);
    antes.forEach((m, i) => expect(falso.estado.marcadores[i]).toBe(m));
    await waitFor(() => expect(antes.find((m) => m.html.includes('2ª SB'))!.el).toHaveAttribute('aria-pressed', 'true'));
    expect(antes.find((m) => m.html.includes('1ª SB'))!.el).toHaveAttribute('aria-pressed', 'false');
  });

  it('Esc fecha e devolve o foco a "Ver no mapa"', async () => {
    const { botao } = await abrirMapa();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'As unidades no mapa' })).toBeNull());
    await waitFor(() => expect(botao).toHaveFocus());
  });

  it('"Voltar à tela inicial" fecha a janela', async () => {
    const { janela } = await abrirMapa();
    await userEvent.click(janela.getByRole('button', { name: 'Voltar à tela inicial' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'As unidades no mapa' })).toBeNull());
  });
});

describe('a conta das unidades', () => {
  it('"1 unidade no mapa" no singular', async () => {
    const { contaDoMapa } = await import('@/componentes/inicio/MapaDasUnidades');
    expect(contaDoMapa(1)).toBe('1 unidade no mapa');
    expect(contaDoMapa(0)).toBe('0 unidades no mapa');
    expect(contaDoMapa(3)).toBe('3 unidades no mapa');
  });
});
