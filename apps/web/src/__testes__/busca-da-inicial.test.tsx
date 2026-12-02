import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { LinhaDaConsulta } from 'contratos';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { EuDaApi } from '@/api/eu';
import { abrir, chamadasA, EU_EXEMPLO, simularApi } from './apoio';

// 6.102.1, Tarefa 5: a busca da tela inicial. Nomes e matrículas fictícios.
const ROTA = 'GET /api/consulta/militares';
const MSG_429 = 'Muitas buscas em pouco tempo. Espere um minuto e tente de novo.';
const militar = (n: number): LinhaDaConsulta => ({
  id: `m-${n}`, postoGrad: 'SD', nomeGuerra: `FALCÃO ${n}`, nomeCompleto: `Falcão Fictício ${n}`, matricula: `10000${n}-${n}`, lotacao: '1ª SB', quadro: null, lotacaoCaminho: n === 2 ? null : '2º GB / 1ª SB',
});
const abrirBusca = async (rotas: Parameters<typeof simularApi>[0] = {}, eu: EuDaApi = EU_EXEMPLO) => {
  const fetchFalso = simularApi({ '/api/eu': { status: 200, corpo: eu }, ...rotas });
  const router = abrir('/');
  const caixa = await screen.findByRole('combobox', { name: 'Buscar militar ou módulo' });
  return { fetchFalso, router, caixa };
};
const comMilitares = (n: number) => ({ [ROTA]: { status: 200, corpo: { militares: Array.from({ length: n }, (_, i) => militar(i + 1)), haMais: false } } });
const grupo = (nome: string) => screen.queryByRole('group', { name: nome });

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('a busca da tela inicial (6.102.1)', () => {
  it('com 2 letras só aparecem módulos e nenhuma consulta sai', async () => {
    const { fetchFalso, caixa } = await abrirBusca(comMilitares(1));
    await userEvent.type(caixa, 'es');
    expect(await screen.findByRole('group', { name: 'Módulos' })).toBeInTheDocument();
    await new Promise((r) => setTimeout(r, 400));
    expect(grupo('Militares')).toBeNull();
    expect(chamadasA(fetchFalso, ROTA)).toBe(0);
  });

  it('sem texto não há lista', async () => {
    const { caixa } = await abrirBusca();
    await userEvent.click(caixa);
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(caixa).toHaveAttribute('aria-expanded', 'false');
  });

  it('espera parar de digitar', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const usuario = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const { fetchFalso, caixa } = await abrirBusca(comMilitares(1));
    await usuario.type(caixa, 'fal');
    await act(() => vi.advanceTimersByTimeAsync(100));
    await usuario.type(caixa, 'c');
    await act(() => vi.advanceTimersByTimeAsync(100));
    await usuario.type(caixa, 'a');
    expect(screen.getByText('Buscando militares…')).toBeInTheDocument();
    expect(chamadasA(fetchFalso, ROTA)).toBe(0);
    await act(() => vi.advanceTimersByTimeAsync(400));
    await waitFor(() => expect(chamadasA(fetchFalso, ROTA)).toBe(1));
    const url = String(fetchFalso.mock.calls.find(([e]) => String(e).includes('/api/consulta/militares'))![0]);
    expect(new URL(url, 'http://localhost').searchParams.get('texto')).toBe('falca');
  });

  it('mostra até 5 militares e "Ver todos no Pecúlio Digital"', async () => {
    const { caixa } = await abrirBusca(comMilitares(7));
    await userEvent.type(caixa, 'falca');
    const todos = await screen.findByRole('option', { name: 'Ver todos no Pecúlio Digital' });
    expect(todos).toHaveAttribute('href', '/peculio/pesquisar?texto=falca');
    const opcoes = within(grupo('Militares')!).getAllByRole('option');
    expect(opcoes).toHaveLength(6);
    expect(opcoes[0]).toHaveTextContent('SD FALCÃO 1');
    expect(opcoes[0]).toHaveTextContent('100001-1');
    expect(opcoes[0]).toHaveTextContent('2º GB / 1ª SB');
    expect(opcoes[1]).toHaveTextContent('Sem lotação');
    expect(caixa).toHaveAttribute('aria-expanded', 'true');
    expect(caixa.getAttribute('aria-controls')).toBe(screen.getByRole('listbox').id);
  });

  it('sem militar com o texto, a frase diz', async () => {
    const { caixa } = await abrirBusca(comMilitares(0));
    await userEvent.type(caixa, 'zzz');
    expect(await screen.findByText('Nenhum militar com esse nome.')).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'Ver todos no Pecúlio Digital' })).toBeNull();
  });

  it('mostra a frase do 429', async () => {
    const { caixa, fetchFalso } = await abrirBusca({ [ROTA]: { status: 429, corpo: { erro: MSG_429 } } });
    await userEvent.type(caixa, 'falca');
    expect(await screen.findByText(MSG_429)).toBeInTheDocument();
    expect(chamadasA(fetchFalso, ROTA)).toBe(1);
    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument();
  });

  it('Ctrl K põe o foco na busca, e só na tela inicial', async () => {
    const { caixa, router } = await abrirBusca();
    expect(caixa).not.toHaveFocus();
    await userEvent.keyboard('{Control>}k{/Control}');
    expect(caixa).toHaveFocus();
    await act(() => router.navigate({ to: '/minha-ficha' }));
    await waitFor(() => expect(screen.queryByRole('combobox', { name: 'Buscar militar ou módulo' })).toBeNull());
    const evento = new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, cancelable: true });
    window.dispatchEvent(evento);
    expect(evento.defaultPrevented).toBe(false);
  });

  it('a seta e o Enter abrem a ficha do militar', async () => {
    const { caixa, router } = await abrirBusca(comMilitares(2));
    await userEvent.type(caixa, 'falca');
    await screen.findByRole('option', { name: /SD FALCÃO 1/ });
    await userEvent.keyboard('{ArrowDown}');
    const primeira = screen.getByRole('option', { name: /SD FALCÃO 1/ });
    expect(primeira).toHaveAttribute('aria-selected', 'true');
    expect(caixa.getAttribute('aria-activedescendant')).toBe(primeira.id);
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(router.state.location.pathname).toBe('/peculio/militar/m-1'));
    expect(router.state.location.search).toEqual({ de: 'pesquisa', texto: 'falca' });
  });

  it('Esc fecha a lista e limpa a escolha', async () => {
    const { caixa } = await abrirBusca();
    await userEvent.type(caixa, 'es');
    await screen.findByRole('listbox');
    await userEvent.keyboard('{ArrowDown}');
    expect(caixa).toHaveAttribute('aria-activedescendant');
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(caixa).not.toHaveAttribute('aria-activedescendant');
    expect(caixa).toHaveValue('es');
  });

  it('"árvore" acha a Árvore hierárquica só para quem tem nível de acesso', async () => {
    const { caixa } = await abrirBusca();
    await userEvent.type(caixa, 'árvore');
    const opcao = await within(await screen.findByRole('group', { name: 'Módulos' })).findByRole('option', { name: /Árvore hierárquica/ });
    expect(opcao).toHaveAttribute('href', '/estrutura');
  });

  it('sem nível de acesso, "árvore" não acha módulo', async () => {
    const { caixa } = await abrirBusca(comMilitares(0), { ...EU_EXEMPLO, papeis: [] });
    await userEvent.type(caixa, 'arvore');
    await screen.findByText('Nenhum militar com esse nome.');
    expect(grupo('Módulos')).toBeNull();
  });
});
