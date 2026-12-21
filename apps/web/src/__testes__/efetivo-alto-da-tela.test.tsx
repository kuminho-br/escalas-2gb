import type { EfetivoDoDia } from 'contratos';
import { act, cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { abrir, chamadasA, EU_EXEMPLO, simularApi } from './apoio';

// o jsdom não tem layout: a largura da tela é simulada (a grade, sem medida, fica como era)
const tela = vi.hoisted(() => ({ larga: true }));
vi.mock('@/lib/use-largura', () => ({
  useLarguraDe: () => [() => undefined, null],
  useTelaLarga: () => tela.larga,
}));

// 6.287 (item 248): o alto do Efetivo do dia mais enxuto: o dia da semana no seletor (sem o rótulo "Dia"), a meta num botão com painel e as cotas. Dia fictício 26/01/2027, uma terça-feira.
const DIA = '2027-01-26';
const VOLTAR = `DELETE /api/unidades/u-1sb/meta-do-dia/${DIA}`;
const efetivo = (meta: EfetivoDoDia['meta']): EfetivoDoDia => ({
  data: DIA, meta, guarnicoes: [], desativadas: [], cotas: [{ servicoId: 's-jes', servico: 'JES', cor: '#6E56A8', quantidade: 40, usadas: 2 }], semEscala: [], semFuncao: [],
});
function api(meta: EfetivoDoDia['meta'] = { origem: 'padrao', total: 7, ativadas: 5 }) {
  return simularApi({
    '/api/eu': { status: 200, corpo: EU_EXEMPLO },
    [`GET /api/unidades/u-1sb/efetivo-do-dia/${DIA}`]: { status: 200, corpo: efetivo(meta) },
    'GET /api/unidades/u-1sb/guarnicoes': { status: 200, corpo: [] },
    [VOLTAR]: { status: 200, corpo: { data: DIA, origem: 'padrao', guarnicoes: [] } },
  });
}
const abrirTela = async () => {
  abrir(`/efetivo-por-dia?data=${DIA}`);
  return screen.findByRole('button', { name: /^Meta do dia/ });
};
const antes = (a: Element, b: Element) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
afterEach(() => {
  window.localStorage.clear();
  tela.larga = true;
});

describe('o alto do Efetivo do dia (6.287, item 248)', () => {
  it('mostra [‹] [26/01/2027 (terça-feira)] [›] [Meta do dia], nesta ordem, e não o rótulo "Dia"', async () => {
    api();
    const meta = await abrirTela();
    const anterior = screen.getByRole('button', { name: 'Dia anterior (←)' });
    const seletor = screen.getByRole('button', { name: '26/01/2027 (terça-feira)' });
    const seguinte = screen.getByRole('button', { name: 'Dia seguinte (→)' });
    expect(antes(anterior, seletor) && antes(seletor, seguinte) && antes(seguinte, meta)).toBe(true);
    expect(screen.queryByLabelText('Dia')).toBeNull();
    expect(screen.queryByText('Dia')).toBeNull();
    // o campo de data fica por baixo do botão, sem aparência própria, e o dia da semana não é mais uma linha à parte
    expect(document.getElementById('ed-data')).toHaveValue(DIA);
    expect(screen.queryByText('terça-feira')).toBeNull();
  });

  it('o seletor abre o calendário e escolher outro dia leva para ele', async () => {
    const showPicker = vi.fn();
    (HTMLInputElement.prototype as unknown as { showPicker: () => void }).showPicker = showPicker;
    try {
      api();
      await abrirTela();
      await userEvent.click(screen.getByRole('button', { name: '26/01/2027 (terça-feira)' }));
      expect(showPicker).toHaveBeenCalledTimes(1);
    } finally {
      delete (HTMLInputElement.prototype as unknown as { showPicker?: () => void }).showPicker;
    }
  });

  it('a frase da meta só aparece ao clicar em "Meta do dia"; o Esc fecha o painel', async () => {
    api();
    const meta = await abrirTela();
    expect(screen.queryByText('7 guarnições, 5 ativadas')).toBeNull();
    await userEvent.click(meta);
    expect(await screen.findByText('7 guarnições, 5 ativadas')).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByText('7 guarnições, 5 ativadas')).toBeNull());
  });

  it('sem guarnição na meta, a frase diz "nenhuma guarnição"', async () => {
    api({ origem: 'padrao', total: 0, ativadas: 0 });
    await userEvent.click(await abrirTela());
    expect(await screen.findByText('nenhuma guarnição')).toBeInTheDocument();
  });

  it('com a meta no padrão, "Voltar ao padrão" fica desligado e não há a marca', async () => {
    api();
    const meta = await abrirTela();
    expect(meta).toHaveAccessibleName('Meta do dia');
    await userEvent.click(meta);
    expect(await screen.findByRole('button', { name: 'Voltar ao padrão' })).toBeDisabled();
    expect(screen.queryByText('Meta alterada neste dia')).toBeNull();
  });

  it('com a meta alterada, o botão tem a marca e o nome "Meta do dia, alterada neste dia"; "Voltar ao padrão" abre a confirmação e o painel fecha', async () => {
    const f = api({ origem: 'dia', total: 7, ativadas: 5 });
    const meta = await abrirTela();
    expect(meta).toHaveAccessibleName('Meta do dia, alterada neste dia');
    expect(meta.querySelector('[data-marca-da-meta]')).not.toBeNull();
    await userEvent.click(meta);
    expect(await screen.findByText('Meta alterada neste dia')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Voltar ao padrão' }));
    const dialogo = await screen.findByRole('dialog', { name: 'Voltar este dia à meta padrão?' });
    // o painel da meta fechou: só a confirmação está aberta
    expect(screen.queryByText('7 guarnições, 5 ativadas')).toBeNull();
    expect(chamadasA(f, VOLTAR)).toBe(0);
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Voltar' }));
    await waitFor(() => expect(chamadasA(f, VOLTAR)).toBe(1));
  });

  it('trocar de dia fecha o painel da meta (a tela o remonta por dia)', async () => {
    simularApi({
      '/api/eu': { status: 200, corpo: EU_EXEMPLO },
      [`GET /api/unidades/u-1sb/efetivo-do-dia/${DIA}`]: { status: 200, corpo: efetivo({ origem: 'padrao', total: 7, ativadas: 5 }) },
      'GET /api/unidades/u-1sb/efetivo-do-dia/2027-01-27': { status: 200, corpo: { ...efetivo({ origem: 'padrao', total: 3, ativadas: 3 }), data: '2027-01-27' } },
      'GET /api/unidades/u-1sb/guarnicoes': { status: 200, corpo: [] },
    });
    const router = abrir(`/efetivo-por-dia?data=${DIA}`);
    await userEvent.click(await screen.findByRole('button', { name: /^Meta do dia/ }));
    await screen.findByText('7 guarnições, 5 ativadas');
    // o dia muda por fora do painel (o endereço), sem clique fora: quem fecha é a troca de dia
    await act(async () => {
      await router.navigate({ to: '/efetivo-por-dia', search: { data: '2027-01-27' } } as never);
    });
    await screen.findByRole('button', { name: '27/01/2027 (quarta-feira)' });
    expect(screen.queryByText('7 guarnições, 5 ativadas')).toBeNull();
    expect(screen.queryByText('3 guarnições, 3 ativadas')).toBeNull();
  });

  it('as cotas continuam no alto, depois da meta', async () => {
    api();
    const meta = await abrirTela();
    const cotas = screen.getByRole('list', { name: 'Cotas restantes' });
    expect(within(cotas).getByText('JES: restam 38 de 40')).toBeInTheDocument();
    expect(antes(meta, cotas)).toBe(true);
  });

  it('no celular, o seletor tem a linha dele e a meta e as cotas descem, nessa ordem; na tela larga ficam na mesma linha', async () => {
    api();
    const meta = await abrirTela();
    const seletor = screen.getByRole('button', { name: 'Dia anterior (←)' }).parentElement!;
    expect(seletor).not.toHaveClass('basis-full');
    expect(meta.parentElement).toHaveClass('order-2');
    expect(screen.getByRole('list', { name: 'Cotas restantes' }).parentElement).toHaveClass('order-3');
    cleanup();
    tela.larga = false;
    api();
    await abrirTela();
    expect(screen.getByRole('button', { name: 'Dia anterior (←)' }).parentElement).toHaveClass('basis-full');
  });
});
