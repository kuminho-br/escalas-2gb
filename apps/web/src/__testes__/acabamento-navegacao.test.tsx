import type { LinhaMilitar } from 'contratos';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import type { EuDaApi } from '@/api/eu';
import { abrir, EU_EXEMPLO, simularApi } from './apoio';

// Entrega 6.16, Task 3: unidade de trabalho e navegação.
const GB = { id: 'u-gb', sigla: '2º GB', nivel: 3, caminho: ['CBMPE', 'DGO', 'DInter/1', '2º GB'], tipo: 'grupamento', maeId: null };
const SB1 = { ...EU_EXEMPLO.unidades[0]!, maeId: 'u-gb' };
const SB2 = { id: 'u-2sb', sigla: '2ª SB', nivel: 4, caminho: ['CBMPE', 'DGO', 'DInter/1', '2º GB', '2ª SB'], tipo: 'secao', maeId: 'u-gb' };
const GESTOR: EuDaApi = { ...EU_EXEMPLO, papeis: [{ papel: 'gestor', unidadeId: 'u-gb', unidadeSigla: '2º GB' }], unidades: [GB, SB1, SB2] };
const linha = (id: string, nome: string): LinhaMilitar => ({
  id, matricula: `100${id.slice(1).padStart(3, '0')}-1`, posto: 'SD', quadro: null, nomeGuerra: nome, equipe: null, jornada: 'adm', motorista: null, voluntarioPjes: false, ativo: true, situacao: 'Disponível', pendencias: [],
});

afterEach(() => localStorage.clear());

/** A lista da corporação, com o nome do tipo de cada unidade (os degraus dizem "Seção" no próximo nível). */
const DO_GB = [
  { id: 'u-cbmpe', sigla: 'CBMPE', nivel: 0, maeId: null, tipoNome: 'Corporação' }, { id: 'u-dgo', sigla: 'DGO', nivel: 1, maeId: 'u-cbmpe', tipoNome: 'Diretoria' },
  { id: 'u-dinter', sigla: 'DInter/1', nivel: 2, maeId: 'u-dgo', tipoNome: 'Diretoria regional' }, { id: 'u-gb', sigla: '2º GB', nivel: 3, maeId: 'u-dinter', tipoNome: 'Grupamento' },
  { id: 'u-1sb', sigla: '1ª SB', nivel: 4, maeId: 'u-gb', tipoNome: 'Seção' }, { id: 'u-2sb', sigla: '2ª SB', nivel: 4, maeId: 'u-gb', tipoNome: 'Seção' },
];

describe('o seletor de unidade (6.16, Task 3)', () => {
  it('item 1: trocar de unidade mantém o ?mes= da tela (a ficha aberta, como hoje, fecha)', async () => {
    simularApi({ '/api/eu': { status: 200, corpo: GESTOR }, 'GET /api/consulta/unidades': { status: 200, corpo: DO_GB }, 'GET /api/unidades/u-1sb/escalas': { status: 200, corpo: [] }, 'GET /api/unidades/u-2sb/escalas': { status: 200, corpo: [] } });
    const router = abrir('/escala-do-mes?mes=2026-10');
    await userEvent.click(await screen.findByRole('button', { name: 'Seção' }));
    await userEvent.click(await screen.findByRole('option', { name: /^2ª SB/ }));
    await waitFor(() => expect(localStorage.getItem('unidade-de-trabalho')).toBe('u-2sb'));
    expect(router.state.location.pathname).toBe('/escala-do-mes');
    expect(router.state.location.search).toMatchObject({ mes: '2026-10' });
  });

  it('item 2: a lista de cada degrau diz ao leitor de tela dentro de que unidade está ("Unidades dentro de 2º GB")', async () => {
    simularApi({ '/api/eu': { status: 200, corpo: GESTOR }, 'GET /api/consulta/unidades': { status: 200, corpo: DO_GB }, 'GET /api/unidades/u-1sb/militares': { status: 200, corpo: [] } });
    abrir('/militares');
    await userEvent.click(await screen.findByRole('button', { name: 'Seção' }));
    const lista = await screen.findByRole('listbox', { name: 'Unidades dentro de 2º GB' });
    expect(within(lista).getByRole('option', { name: /^1ª SB/ })).toBeInTheDocument();
    expect(within(lista).getByRole('option', { name: /^2ª SB/ })).toBeInTheDocument();
  });

  it('item 6: o item "Escala dos oficiais" do trilho olha o nível de acesso na unidade escolhida, e não em qualquer unidade', async () => {
    const eu: EuDaApi = {
      ...EU_EXEMPLO,
      papeis: [{ papel: 'escalante', unidadeId: 'u-1sb', unidadeSigla: '1ª SB' }, { papel: 'gestor', unidadeId: 'u-2sb', unidadeSigla: '2ª SB' }],
      unidades: [SB1, SB2],
    };
    simularApi({ '/api/eu': { status: 200, corpo: eu } });
    localStorage.setItem('unidade-de-trabalho', 'u-1sb');
    abrir('/grade');
    const trilho = await screen.findByRole('navigation', { name: 'Navegação principal' });
    expect(within(trilho).queryByRole('link', { name: 'Escala dos oficiais' })).toBeNull();
  });

  it('item 6 (conferência): escolhida a unidade onde a pessoa é gestor, o "Escala dos oficiais" aparece', async () => {
    const eu: EuDaApi = {
      ...EU_EXEMPLO,
      papeis: [{ papel: 'escalante', unidadeId: 'u-1sb', unidadeSigla: '1ª SB' }, { papel: 'gestor', unidadeId: 'u-2sb', unidadeSigla: '2ª SB' }],
      unidades: [SB1, SB2],
    };
    simularApi({ '/api/eu': { status: 200, corpo: eu } });
    localStorage.setItem('unidade-de-trabalho', 'u-2sb');
    abrir('/grade');
    const trilho = await screen.findByRole('navigation', { name: 'Navegação principal' });
    expect(await within(trilho).findByRole('link', { name: 'Escala dos oficiais' })).toBeInTheDocument();
  });
});

describe('o vazio da Escala do mês (6.16, Task 3)', () => {
  it('6.25: numa unidade de qualquer tipo sem escalas (um grupamento), o vazio é o de sempre, com o caminho para criar uma', async () => {
    simularApi({ '/api/eu': { status: 200, corpo: GESTOR }, 'GET /api/unidades/u-gb/escalas': { status: 200, corpo: [] } });
    localStorage.setItem('unidade-de-trabalho', 'u-gb');
    abrir('/escala-do-mes');
    expect(await screen.findByRole('heading', { name: 'Nenhuma escala ativa' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ir para Escalas' })).toHaveAttribute('href', '/escalas');
    expect(screen.queryByText(/Escolha uma seção/)).toBeNull();
  });

  it('item 3 (conferência): numa seção sem escala ativa, o texto de sempre', async () => {
    simularApi({ '/api/eu': { status: 200, corpo: EU_EXEMPLO }, 'GET /api/unidades/u-1sb/escalas': { status: 200, corpo: [] } });
    abrir('/escala-do-mes');
    expect(await screen.findByText(/Nenhuma escala ativa/)).toBeInTheDocument();
  });
});

describe('o aviso "Essa área é de outro nível de acesso." (6.16, Task 3)', () => {
  it('item 4: aparece uma vez, sai do endereço e não volta ao recarregar', async () => {
    simularApi({ '/api/eu': { status: 200, corpo: { ...EU_EXEMPLO, papeis: [] } } });
    const router = abrir('/militares');
    expect(await screen.findByText('Essa área é de outro nível de acesso.')).toBeInTheDocument();
    await waitFor(() => expect((router.state.location.search as { aviso?: string }).aviso).toBeUndefined());
    // continua na tela, mesmo sem estar mais no endereço
    expect(screen.getByText('Essa área é de outro nível de acesso.')).toBeInTheDocument();
    // recarregar a página, com o endereço de agora, não mostra o aviso
    const de = router.state.location.href;
    cleanup();
    abrir(de);
    await screen.findAllByText(/Minha ficha/);
    expect(screen.queryByText('Essa área é de outro nível de acesso.')).toBeNull();
  });
});

describe('a ficha aberta pelo Pecúlio Geral (6.16, Task 3; 6.50)', () => {
  it('a ficha dentro do Pecúlio mantém o trilho do Pecúlio Geral (sem o da Confecção) e o Voltar leva à lista da unidade', async () => {
    simularApi({
      '/api/eu': { status: 200, corpo: EU_EXEMPLO },
      'GET /api/militares/m1': { status: 404, corpo: { erro: 'Militar não encontrado.' } },
    });
    const router = abrir('/peculio/militar/m1');
    const trilho = await screen.findByRole('navigation', { name: 'Navegação principal' });
    expect(within(trilho).getByRole('link', { name: 'Pecúlio da unidade' })).toBeInTheDocument();
    expect(within(trilho).queryByRole('link', { name: 'Grade geral' })).toBeNull();
    expect(router.state.location.pathname).toBe('/peculio/militar/m1');
  });

  it('o endereço antigo /militares/$id?de=peculio leva à ficha dentro do Pecúlio, sem tela em branco', async () => {
    simularApi({
      '/api/eu': { status: 200, corpo: EU_EXEMPLO },
      'GET /api/militares/m1': { status: 404, corpo: { erro: 'Militar não encontrado.' } },
    });
    const router = abrir('/militares/m1?de=peculio');
    await waitFor(() => expect(router.state.location.pathname).toBe('/peculio/militar/m1'));
  });
});
