import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { EfetivoDoDia } from 'contratos';
import { afterEach, describe, expect, it } from 'vitest';
import type { EuDaApi } from '@/api/eu';
import { abrir, cartasProntas, EU_EXEMPLO, simularApi } from './apoio';
import { fixarHoje } from './relogio-fixo';

// 6.232: a Confecção de escalas abre no Efetivo do dia, no dia de hoje; a Grade geral fica em 2º lugar no menu e os links diretos para ela continuam levando a ela. Dados fictícios.
fixarHoje('2026-12-16');
const HOJE = '2026-12-16';
const VAZIO: EfetivoDoDia = { data: HOJE, meta: { origem: 'padrao', total: 0, ativadas: 0 }, guarnicoes: [], desativadas: [], cotas: [], semEscala: [], semFuncao: [] };
const GESTOR: EuDaApi = { ...EU_EXEMPLO, papeis: [{ papel: 'gestor', unidadeId: 'u-1sb', unidadeSigla: '1ª SB' }] };
// quem só consulta: sem nível de acesso, mas com a unidade da 1ª SB só para ver
const SO_CONSULTA: EuDaApi = { ...EU_EXEMPLO, papeis: [], unidadesSoConsulta: EU_EXEMPLO.unidades };

function entrar(eu: EuDaApi) {
  const f = simularApi({
    '/api/eu': { status: 200, corpo: eu },
    [`GET /api/unidades/u-1sb/efetivo-do-dia/${HOJE}`]: { status: 200, corpo: VAZIO },
    'GET /api/unidades/u-1sb/guarnicoes': { status: 200, corpo: [] },
  });
  const router = abrir('/');
  return { f, router };
}
const atalho = async () => {
  await screen.findByRole('heading', { level: 1 });
  await cartasProntas();
  return within(screen.getByRole('navigation', { name: 'Módulos' })).getByRole('link', { name: /Confecção de escalas/ });
};
const pedidosDoEfetivo = (f: ReturnType<typeof simularApi>) => f.mock.calls.map(([e]) => String(e instanceof Request ? e.url : e)).filter((u) => u.includes('/efetivo-do-dia/'));

afterEach(() => window.localStorage.clear());

describe('a Confecção de escalas abre no Efetivo do dia (6.232)', () => {
  it('o atalho da tela inicial leva ao Efetivo do dia, no dia de hoje, sem buscar a Grade', async () => {
    const { f, router } = entrar(GESTOR);
    const a = await atalho();
    expect(a).toHaveAttribute('href', '/efetivo-por-dia');
    await userEvent.click(a);
    await waitFor(() => expect(router.state.location.pathname).toBe('/efetivo-por-dia'));
    expect(await screen.findByRole('heading', { name: 'Efetivo do dia' })).toBeInTheDocument();
    await waitFor(() => expect(pedidosDoEfetivo(f).some((u) => u.endsWith(`/efetivo-do-dia/${HOJE}`))).toBe(true));
    expect(f.mock.calls.some(([e]) => String(e instanceof Request ? e.url : e).includes('/grade/'))).toBe(false);
  });

  it('o menu da Confecção começa com "Efetivo do dia" e põe "Grade geral" em segundo, que continua levando à Grade', async () => {
    entrar(GESTOR);
    abrir('/efetivo-por-dia');
    const menu = await screen.findByRole('navigation', { name: 'Navegação principal' });
    const itens = within(menu).getAllByRole('link').filter((l) => l.getAttribute('aria-label') !== 'Ir para o início');
    expect(itens.slice(0, 3).map((l) => l.textContent)).toEqual(['Efetivo do dia', 'Grade geral', 'Escala do mês']);
    expect(within(menu).getByRole('link', { name: 'Grade geral' })).toHaveAttribute('href', '/grade');
  });

  it('quem só consulta entra pelo Efetivo do dia, só para ver', async () => {
    const { router } = entrar(SO_CONSULTA);
    const a = await atalho();
    expect(a).toHaveAttribute('href', '/efetivo-por-dia');
    await userEvent.click(a);
    await waitFor(() => expect(router.state.location.pathname).toBe('/efetivo-por-dia'));
    expect(await screen.findByRole('heading', { name: 'Efetivo do dia' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Adicionar guarnição|Voltar ao padrão/ })).toBeNull();
  });

  it('quem só consulta e abre uma tela que só altera (Militares) volta ao Efetivo do dia, a entrada da Confecção', async () => {
    const { router } = entrar(SO_CONSULTA);
    router.navigate({ to: '/militares' });
    await waitFor(() => expect(router.state.location.pathname).toBe('/efetivo-por-dia'));
  });
});
