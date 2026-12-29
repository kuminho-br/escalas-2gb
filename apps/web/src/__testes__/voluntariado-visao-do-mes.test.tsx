import type { EuDaApi } from '@/api/eu';
import type { LivreNaFaixa, VisaoDoVoluntariado, VoluntariadoDoMes } from 'contratos';
import { somarMeses } from 'contratos';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mesAtual } from '@/lib/meses';
import { abrir, chamadasA, EU_EXEMPLO, simularApi } from './apoio';

// 6.319: a Visão do mês do voluntariado: um calendário do mês com quantos voluntários estão livres em cada dia e faixa; tocar num número mostra quem são. Dados fictícios.
const MES = '2026-12';
// duas faixas e três dias: o dia 1 tem 3 livres das 8h às 20h (1 com o atributo PJES) e nenhum das 20h às 24h; o dia 3 não tem ninguém
const VISAO: VisaoDoVoluntariado = {
  mes: MES,
  faixas: [{ inicio: '08:00', fim: '20:00' }, { inicio: '20:00', fim: '24:00' }],
  dias: [
    { data: '2026-12-01', livres: [3, 0], livresPjes: [1, 0] },
    { data: '2026-12-02', livres: [1, 2], livresPjes: [0, 2] },
    { data: '2026-12-03', livres: [0, 0], livresPjes: [0, 0] },
  ],
};
const LIVRES: LivreNaFaixa[] = [
  { militarId: 'm1', posto: 'Sd', nomeGuerra: 'ALFA1', secao: '1ª SB', voluntarioPjes: true },
  { militarId: 'm2', posto: 'Cb', nomeGuerra: 'BRAVO2', secao: '2ª SB', voluntarioPjes: false },
];
const LISTA: VoluntariadoDoMes = { mes: MES, secoes: [], militares: [] };
const CONSULTA: EuDaApi = { ...EU_EXEMPLO, papeis: [], unidades: [], unidadesSoConsulta: [{ id: 'u-1sb', sigla: '1ª SB', caminho: ['CBMPE', 'DGO', 'DInter/1', '2º GB', '1ª SB'], nivel: 4, tipo: 'secao', maeId: null }] };
const ROTA_VISAO = `GET /api/unidades/u-1sb/voluntariado/${MES}/visao`;
const ROTA_LIVRES = `GET /api/unidades/u-1sb/voluntariado/${MES}/visao/livres`;

function api(visao: VisaoDoVoluntariado = VISAO, livres: LivreNaFaixa[] = LIVRES, eu: EuDaApi = EU_EXEMPLO) {
  return simularApi({
    '/api/eu': { status: 200, corpo: eu },
    [`GET /api/unidades/u-1sb/voluntariado/${MES}`]: { status: 200, corpo: LISTA },
    [ROTA_VISAO]: { status: 200, corpo: visao },
    [ROTA_LIVRES]: { status: 200, corpo: livres },
  });
}
const celula = (dia: string, faixa: string, livres: string) => screen.findByRole('button', { name: `${dia}, ${faixa}: ${livres}` });
/** Os endereços pedidos a uma rota, com a busca. */
const pedidos = (f: ReturnType<typeof simularApi>, caminho: string) =>
  f.mock.calls.map(([e]) => new URL(typeof e === 'string' ? e : e instanceof URL ? e.href : e.url, 'http://localhost')).filter((u) => u.pathname === caminho);

// celular: a largura da tela passa a ser de celular (matchMedia simulado; sem ele, a tela é de computador)
const matchMediaOriginal = window.matchMedia;
afterEach(() => {
  window.matchMedia = matchMediaOriginal;
  try {
    window.localStorage.clear();
  } catch {
    /* sem armazenamento */
  }
});
function emCelular() {
  window.matchMedia = ((consulta: string) => ({
    matches: consulta === '(max-width: 767px)', media: consulta, onchange: null, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
}

describe('a Visão do mês: a abertura', () => {
  it('o botão "Visão do mês" do Voluntariado abre a visão no mesmo mês', async () => {
    api();
    const router = abrir(`/voluntariado?mes=${MES}`);
    await userEvent.click(await screen.findByRole('link', { name: 'Visão do mês' }));
    await waitFor(() => expect(router.state.location.href).toBe(`/voluntariado/visao-do-mes?mes=${MES}`));
    expect(await screen.findByRole('heading', { level: 1, name: 'Visão do mês' })).toBeInTheDocument();
  });

  it('da visão se volta ao Voluntariado, no mesmo mês', async () => {
    api();
    const router = abrir(`/voluntariado/visao-do-mes?mes=${MES}`);
    await userEvent.click(await screen.findByRole('link', { name: '‹ Voluntariado' }));
    await waitFor(() => expect(router.state.location.href).toBe(`/voluntariado?mes=${MES}`));
  });

  it('sem mês no endereço, abre no mês seguinte, como o Voluntariado; mudar o mês pede o mês novo', async () => {
    const proximo = somarMeses(mesAtual(), 1);
    const f = simularApi({
      '/api/eu': { status: 200, corpo: EU_EXEMPLO },
      [`GET /api/unidades/u-1sb/voluntariado/${proximo}/visao`]: { status: 200, corpo: { ...VISAO, mes: proximo } },
      [`GET /api/unidades/u-1sb/voluntariado/${somarMeses(proximo, 1)}/visao`]: { status: 200, corpo: { ...VISAO, mes: somarMeses(proximo, 1) } },
    });
    const router = abrir('/voluntariado/visao-do-mes');
    await screen.findByRole('columnheader', { name: '8h às 20h' });
    expect(chamadasA(f, `GET /api/unidades/u-1sb/voluntariado/${proximo}/visao`)).toBe(1);
    await userEvent.click(screen.getByRole('button', { name: 'Próximo mês' }));
    await waitFor(() => expect(router.state.location.search).toMatchObject({ mes: somarMeses(proximo, 1) }));
    await waitFor(() => expect(chamadasA(f, `GET /api/unidades/u-1sb/voluntariado/${somarMeses(proximo, 1)}/visao`)).toBe(1));
  });
});

describe('a Visão do mês: o mês da tela', () => {
  it('o campo do mês tem rótulo para o leitor de tela', async () => {
    api();
    abrir(`/voluntariado/visao-do-mes?mes=${MES}`);
    expect(await screen.findByLabelText('Mês')).toHaveValue(MES);
  });

  it('o Voltar do navegador para outro mês não deixa a lista da célula do mês antigo', async () => {
    const f = simularApi({
      '/api/eu': { status: 200, corpo: EU_EXEMPLO },
      [ROTA_VISAO]: { status: 200, corpo: VISAO },
      '/api/unidades/u-1sb/voluntariado/2026-11/visao': { status: 200, corpo: { ...VISAO, mes: '2026-11', dias: VISAO.dias.map((d) => ({ ...d, data: d.data.replace('2026-12', '2026-11') })) } },
      [ROTA_LIVRES]: { status: 200, corpo: LIVRES },
    });
    const router = abrir(`/voluntariado/visao-do-mes?mes=${MES}`);
    await userEvent.click(await celula('01/12', '8h às 20h', '3 livres'));
    expect(await screen.findByText('Livres em 01/12, 8h às 20h')).toBeInTheDocument();
    // o endereço volta a novembro por outro caminho que o campo do mês (o botão Voltar do navegador)
    await router.navigate({ to: '/voluntariado/visao-do-mes', search: { mes: '2026-11' } });
    await celula('01/11', '8h às 20h', '3 livres');
    expect(chamadasA(f, 'GET /api/unidades/u-1sb/voluntariado/2026-11/visao')).toBe(1);
    expect(screen.queryByText('Livres em 01/12, 8h às 20h')).toBeNull();
    expect(screen.queryByRole('link', { name: /ALFA1/ })).toBeNull();
    expect(await screen.findByText('Toque num número para ver quem está livre.')).toBeInTheDocument();
  });
});

describe('a Visão do mês: a grade', () => {
  it('uma coluna por faixa, uma linha por dia, o número de livres (singular em 1) e a frase de apoio', async () => {
    api();
    abrir(`/voluntariado/visao-do-mes?mes=${MES}`);
    expect(await screen.findByRole('columnheader', { name: '8h às 20h' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: '20h às 24h' })).toBeInTheDocument();
    expect(await celula('01/12', '8h às 20h', '3 livres')).toHaveTextContent('3');
    expect(await celula('02/12', '8h às 20h', '1 livre')).toHaveTextContent('1');
    // o dia com dois dígitos e o dia da semana abreviado (1/12/2026 é terça)
    expect(screen.getByRole('rowheader', { name: '01 ter' })).toBeInTheDocument();
    expect(screen.getAllByRole('row')).toHaveLength(4);
    expect(screen.getByText('Livres: marcaram o horário inteiro e não estão escalados (nem em rascunho) nem afastados.')).toBeInTheDocument();
    expect(screen.getByText('Toque num número para ver quem está livre.')).toBeInTheDocument();
  });

  it('o zero fica destacado', async () => {
    api();
    abrir(`/voluntariado/visao-do-mes?mes=${MES}`);
    expect(await celula('01/12', '20h às 24h', '0 livres')).toHaveAttribute('data-zero');
    expect(screen.getByRole('button', { name: '01/12, 8h às 20h: 3 livres' })).not.toHaveAttribute('data-zero');
  });

  it('a chave "Só voluntários PJES" refaz a contagem e o zero acompanha', async () => {
    api();
    abrir(`/voluntariado/visao-do-mes?mes=${MES}`);
    const chave = await screen.findByRole('checkbox', { name: 'Só voluntários PJES' });
    expect(chave).not.toBeChecked();
    await userEvent.click(chave);
    expect(await celula('01/12', '8h às 20h', '1 livre')).not.toHaveAttribute('data-zero');
    expect(screen.getByRole('button', { name: '02/12, 8h às 20h: 0 livres' })).toHaveAttribute('data-zero');
    expect(screen.getByRole('button', { name: '02/12, 20h às 24h: 2 livres' })).toBeInTheDocument();
  });

  it('o cabeçalho das faixas gruda logo abaixo do topo fixo, e não atrás dele', async () => {
    api();
    abrir(`/voluntariado/visao-do-mes?mes=${MES}`);
    // o topo tem 3,5rem de altura e a faixa de aviso (--faixa) o empurra; o cabeçalho da tabela acompanha, como o do calendário do militar
    for (const nome of ['Dia', '8h às 20h', '20h às 24h']) expect(await screen.findByRole('columnheader', { name: nome })).toHaveClass('sticky', 'top-[calc(var(--faixa)+3.5rem)]');
  });

  it('sem ninguém no mês, o aviso da lista vazia', async () => {
    api({ mes: MES, faixas: [], dias: [] });
    abrir(`/voluntariado/visao-do-mes?mes=${MES}`);
    expect(await screen.findByText('Nenhum militar neste mês')).toBeInTheDocument();
    expect(screen.getByText('Ninguém está lotado nesta seção no mês escolhido.')).toBeInTheDocument();
    expect(screen.queryByRole('table')).toBeNull();
  });

  it('o erro da leitura aparece como alerta', async () => {
    simularApi({ '/api/eu': { status: 200, corpo: EU_EXEMPLO }, [ROTA_VISAO]: { status: 500, corpo: { erro: 'Não foi possível ler a visão.' } } });
    abrir(`/voluntariado/visao-do-mes?mes=${MES}`);
    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível ler a visão.');
  });
});

describe('a Visão do mês: quem está livre', () => {
  it('tocar no número abre ao lado a lista dos livres, lida na hora, com a faixa pedida', async () => {
    const f = api();
    abrir(`/voluntariado/visao-do-mes?mes=${MES}`);
    expect(chamadasA(f, ROTA_LIVRES)).toBe(0);
    const botao = await celula('01/12', '8h às 20h', '3 livres');
    await userEvent.click(botao);
    expect(botao).toHaveAttribute('aria-pressed', 'true');
    expect(await screen.findByText('Livres em 01/12, 8h às 20h')).toBeInTheDocument();
    const alfa = (await screen.findByText('ALFA1')).closest('li')!;
    expect(alfa).toHaveTextContent('Sd');
    expect(alfa).toHaveTextContent('1ª SB');
    expect(within(alfa).getByText('PJES')).toBeInTheDocument();
    const bravo = screen.getByText('BRAVO2').closest('li')!;
    expect(bravo).toHaveTextContent('Cb');
    expect(bravo).toHaveTextContent('2ª SB');
    expect(within(bravo).queryByText('PJES')).toBeNull();
    expect(screen.queryByText('Toque num número para ver quem está livre.')).toBeNull();
    const [pedido] = pedidos(f, `/api/unidades/u-1sb/voluntariado/${MES}/visao/livres`);
    expect(Object.fromEntries(pedido!.searchParams)).toEqual({ data: '2026-12-01', inicio: '08:00', fim: '20:00' });
    // a lista traz só os PJES com a chave ligada (a mesma leitura, filtrada no site)
    await userEvent.click(screen.getByRole('checkbox', { name: 'Só voluntários PJES' }));
    await waitFor(() => expect(screen.queryByText('BRAVO2')).toBeNull());
    expect(screen.getByText('ALFA1')).toBeInTheDocument();
    expect(chamadasA(f, ROTA_LIVRES)).toBe(1);
  });

  it('a lista fica à vista: parada ao lado quando há duas colunas e levada à tela quando só há uma', async () => {
    const rolar = vi.fn();
    const original = HTMLElement.prototype.scrollIntoView;
    HTMLElement.prototype.scrollIntoView = rolar;
    try {
      api();
      abrir(`/voluntariado/visao-do-mes?mes=${MES}`);
      await userEvent.click(await celula('01/12', '8h às 20h', '3 livres'));
      const lista = await screen.findByRole('region', { name: 'Quem está livre' });
      // duas colunas (a partir de 1024 px): o painel acompanha a rolagem da tabela, com rolagem própria se passar da tela
      expect(lista).toHaveClass('lg:sticky', 'lg:top-[calc(var(--faixa)+4.5rem)]', 'lg:overflow-y-auto');
      // uma coluna (de 768 a 1023 px): a lista fica embaixo da tabela, e a tela a leva para a vista ao tocar
      await waitFor(() => expect(rolar).toHaveBeenCalledWith({ block: 'nearest' }));
      expect(rolar.mock.contexts.at(-1)).toBe(lista);
    } finally {
      HTMLElement.prototype.scrollIntoView = original;
    }
  });

  it('a lista vazia diz que ninguém está livre', async () => {
    api(VISAO, []);
    abrir(`/voluntariado/visao-do-mes?mes=${MES}`);
    await userEvent.click(await celula('03/12', '8h às 20h', '0 livres'));
    expect(await screen.findByText('Ninguém livre neste horário.')).toBeInTheDocument();
  });

  it('com a chave ligada, a lista só de quem não é PJES também fica vazia', async () => {
    api(VISAO, [LIVRES[1]!]);
    abrir(`/voluntariado/visao-do-mes?mes=${MES}`);
    await userEvent.click(await screen.findByRole('checkbox', { name: 'Só voluntários PJES' }));
    await userEvent.click(await celula('02/12', '20h às 24h', '2 livres'));
    expect(await screen.findByText('Ninguém livre neste horário.')).toBeInTheDocument();
  });

  it('tocar num nome volta ao Voluntariado com o militar aberto', async () => {
    api();
    const router = abrir(`/voluntariado/visao-do-mes?mes=${MES}`);
    await userEvent.click(await celula('01/12', '8h às 20h', '3 livres'));
    await userEvent.click(await screen.findByRole('link', { name: /ALFA1/ }));
    await waitFor(() => expect(router.state.location.href).toBe(`/voluntariado?mes=${MES}&militar=m1`));
  });
});

describe('a Visão do mês: unidade só de consulta e celular', () => {
  it('a unidade só de consulta abre a visão', async () => {
    api(VISAO, LIVRES, CONSULTA);
    const router = abrir(`/voluntariado?mes=${MES}`);
    await userEvent.click(await screen.findByRole('link', { name: 'Visão do mês' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/voluntariado/visao-do-mes'));
    await celula('01/12', '8h às 20h', '3 livres');
    expect(router.state.location.pathname).toBe('/voluntariado/visao-do-mes');
  });

  it('no celular, os dias ficam um embaixo do outro e a lista abre no lugar', async () => {
    emCelular();
    api();
    abrir(`/voluntariado/visao-do-mes?mes=${MES}`);
    const botao = await celula('01/12', '8h às 20h', '3 livres');
    expect(screen.queryByRole('table')).toBeNull();
    const dias = [...document.querySelectorAll('[data-dia-da-visao]')];
    expect(dias.map((d) => d.getAttribute('data-dia-da-visao'))).toEqual(['2026-12-01', '2026-12-02', '2026-12-03']);
    // as faixas ficam em linha dentro do dia, cada uma com o horário e o número
    expect(within(dias[0] as HTMLElement).getAllByRole('button')).toHaveLength(2);
    expect(botao).toHaveTextContent('8h às 20h');
    await userEvent.click(botao);
    expect(await screen.findByText('Livres em 01/12, 8h às 20h')).toBeInTheDocument();
    expect(document.querySelector('[data-dia-da-visao]')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: '‹ Visão do mês' }));
    await waitFor(() => expect(document.querySelectorAll('[data-dia-da-visao]')).toHaveLength(3));
    expect(screen.queryByText('Livres em 01/12, 8h às 20h')).toBeNull();
  });
});
