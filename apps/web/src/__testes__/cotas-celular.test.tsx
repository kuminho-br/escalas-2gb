import { nomeDoMes, somarMeses, type Cota } from 'contratos';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mesAtual } from '@/lib/meses';
import { abrir, EU_EXEMPLO, simularApi } from './apoio';

// 6.297: a tela Cotas pela largura da própria tela (e não da janela): abaixo de 760 px a lista e a cota são duas telas, e o painel do dia sobe de baixo; na tela média (até 1100 px) a lista
// estreita e o painel desce para baixo do calendário. A medida é simulada (o jsdom não tem layout). Serviços fictícios.
const tela = vi.hoisted(() => ({ largura: null as number | null }));
vi.mock('@/lib/use-largura', () => ({
  useLarguraDe: () => [() => undefined, tela.largura],
  useTelaLarga: () => true,
}));

const mes = mesAtual();
const anterior = somarMeses(mes, -1);
const cota = (c: Partial<Cota>): Cota => ({
  id: 'c1', mes, servicoId: 'sv-jes', quantidade: 30, prioridade: 1, servico: 'JES', cor: '#6E56A8', distribuidas: 12, usadaPeloSeguinte: 0, dias: [], acumula: true, sobra: null, disponivel: c.quantidade ?? 30, ...c,
});
const COTAS = [cota({}), cota({ id: 'c2', servicoId: 'sv-pe', servico: 'PE Seguro', cor: '#3C5F9C', quantidade: 10, prioridade: 2, distribuidas: 3 })];
function api(cotas: Cota[] = COTAS) {
  return simularApi({
    '/api/eu': { status: 200, corpo: EU_EXEMPLO },
    'GET /api/unidades/u-1sb/cotas': { status: 200, corpo: cotas },
    'GET /api/unidades/u-1sb/cotas/abaixo': { status: 200, corpo: [] },
    'GET /api/unidades/u-1sb/servicos': { status: 200, corpo: [] },
    'GET /api/unidades/u-1sb/feriados': { status: 200, corpo: [] },
  });
}
const lista = () => screen.queryByRole('region', { name: /^As cotas de/ });
const detalhe = (nome: string) => screen.queryByRole('region', { name: `A cota de ${nome}` });
const item = (nome: string) => screen.findByRole('button', { name: new RegExp(`^${nome}, prioridade`) });
const buscaDe = (router: ReturnType<typeof abrir>) => router.state.location.search as { mes?: string; cota?: string };

beforeEach(() => {
  tela.largura = 390;
});
afterEach(() => vi.restoreAllMocks());

describe('no celular, a lista e a cota são duas telas (6.297)', () => {
  it('sem cota no endereço abre a lista, sem a cota aberta', async () => {
    api();
    abrir('/cotas');
    await item('JES');
    expect(lista()).toBeInTheDocument();
    expect(detalhe('JES')).toBeNull();
    expect(screen.getByRole('button', { name: /^JES, prioridade/ })).not.toHaveAttribute('aria-current');
  });

  it('tocar numa cota abre a tela dela, com "Cotas de <mês>" no alto, e some a lista; o endereço guarda a cota', async () => {
    api();
    const router = abrir('/cotas');
    await userEvent.click(await item('PE Seguro'));
    const aberta = await screen.findByRole('region', { name: 'A cota de PE Seguro' });
    expect(lista()).toBeNull();
    expect(buscaDe(router).cota).toBe('sv-pe');
    expect(within(aberta).getByRole('button', { name: `Cotas de ${nomeDoMes(mes)}` })).toBeInTheDocument();
  });

  it('"Cotas de <mês>" volta à lista e tira a cota do endereço', async () => {
    api();
    const router = abrir('/cotas?cota=sv-pe');
    const aberta = await screen.findByRole('region', { name: 'A cota de PE Seguro' });
    await userEvent.click(within(aberta).getByRole('button', { name: `Cotas de ${nomeDoMes(mes)}` }));
    expect(await screen.findByRole('region', { name: /^As cotas de/ })).toBeInTheDocument();
    expect(detalhe('PE Seguro')).toBeNull();
    expect(buscaDe(router).cota).toBeUndefined();
  });

  it('o endereço com uma cota que não existe no mês abre a lista, e nada quebra', async () => {
    api();
    abrir('/cotas?cota=sv-que-nao-existe');
    await item('JES');
    expect(lista()).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: /^A cota de/ })).toBeNull();
  });

  it('voltar à lista com mudanças nos dias pergunta "Descartar as mudanças?"; "Continuar editando" fica na cota', async () => {
    api();
    abrir('/cotas?cota=sv-jes');
    const aberta = await screen.findByRole('region', { name: 'A cota de JES' });
    await userEvent.click(within(aberta).getByRole('button', { name: /^Dia 9,/ }));
    await userEvent.click(await screen.findByRole('button', { name: 'Aumentar a reserva do dia 9' }));
    await userEvent.click(within(aberta).getByRole('button', { name: `Cotas de ${nomeDoMes(mes)}` }));
    const pergunta = await screen.findByRole('dialog', { name: 'Descartar as mudanças?' });
    await userEvent.click(within(pergunta).getByRole('button', { name: 'Continuar editando' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(detalhe('JES')).toBeInTheDocument();
    // e "Descartar" volta à lista
    await userEvent.click(within(detalhe('JES')!).getByRole('button', { name: `Cotas de ${nomeDoMes(mes)}` }));
    await userEvent.click(within(await screen.findByRole('dialog', { name: 'Descartar as mudanças?' })).getByRole('button', { name: 'Descartar' }));
    expect(await screen.findByRole('region', { name: /^As cotas de/ })).toBeInTheDocument();
  });

  it('o painel do dia sobe de baixo, como folha, e o calendário continua à vista', async () => {
    api();
    abrir('/cotas?cota=sv-jes');
    const aberta = await screen.findByRole('region', { name: 'A cota de JES' });
    await userEvent.click(within(aberta).getByRole('button', { name: /^Dia 9,/ }));
    const folha = await screen.findByRole('complementary', { name: 'O dia 9' });
    expect(folha).toHaveClass('fixed', 'bottom-0');
    expect(within(aberta).getByRole('button', { name: /^Dia 10,/ })).toBeInTheDocument();
    await userEvent.click(within(folha).getByRole('button', { name: 'Fechar o dia' }));
    expect(screen.queryByRole('complementary')).toBeNull();
  });

  it('o Esc dentro da folha a fecha', async () => {
    api();
    abrir('/cotas?cota=sv-jes');
    await userEvent.click(within(await screen.findByRole('region', { name: 'A cota de JES' })).getByRole('button', { name: /^Dia 9,/ }));
    await userEvent.click(await screen.findByRole('button', { name: 'Aumentar a reserva do dia 9' }));
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('complementary')).toBeNull();
  });
});

describe('os botões do alto conforme a largura (6.297)', () => {
  it('no celular, Importar e Exportar são botões só com o ícone, com o nome para o leitor de tela; os outros seguem com texto', async () => {
    api();
    abrir('/cotas');
    const importar = await screen.findByRole('button', { name: 'Importar planilha' });
    const exportar = screen.getByRole('button', { name: 'Exportar planilha' });
    expect(importar).toHaveTextContent('');
    expect(exportar).toHaveTextContent('');
    expect(screen.getByRole('button', { name: `Copiar cotas de ${nomeDoMes(anterior)}` })).toHaveTextContent(`Copiar cotas de ${nomeDoMes(anterior)}`);
    expect(screen.getByRole('button', { name: 'Adicionar cota' })).toHaveTextContent('Adicionar cota');
  });

  it('com 1280 px, Importar e Exportar levam o texto', async () => {
    tela.largura = 1280;
    api();
    abrir('/cotas');
    expect(await screen.findByRole('button', { name: 'Importar' })).toHaveTextContent('Importar');
    expect(screen.getByRole('button', { name: 'Exportar' })).toHaveTextContent('Exportar');
    expect(screen.queryByRole('button', { name: 'Importar planilha' })).toBeNull();
  });

  it('o Exportar só com o ícone continua desligado sem cotas no mês, e o motivo vai no title', async () => {
    api([]);
    abrir('/cotas');
    const exportar = await screen.findByRole('button', { name: 'Exportar planilha' });
    await waitFor(() => expect(exportar).toBeDisabled());
    expect(exportar).toHaveAttribute('title', 'Não há cotas neste mês.');
  });
});

describe('na tela média e na larga (6.297)', () => {
  const doDia = async () => {
    const aberta = await screen.findByRole('region', { name: 'A cota de JES' });
    await userEvent.click(within(aberta).getByRole('button', { name: /^Dia 9,/ }));
    return screen.findByRole('complementary', { name: 'O dia 9' });
  };

  it('com 1280 px, a lista e a cota ficam lado a lado, e o painel do dia fica ao lado do calendário', async () => {
    tela.largura = 1280;
    api();
    abrir('/cotas');
    expect(await screen.findByRole('region', { name: /^As cotas de/ })).toBeInTheDocument();
    const painel = await doDia();
    expect(painel).not.toHaveClass('fixed');
    expect(painel.parentElement!.className).toContain('15.625rem');
  });

  it('com 900 px, a lista e a cota continuam lado a lado, e o painel do dia desce para baixo do calendário', async () => {
    tela.largura = 900;
    api();
    abrir('/cotas');
    expect(await screen.findByRole('region', { name: /^As cotas de/ })).toBeInTheDocument();
    const painel = await doDia();
    expect(painel).not.toHaveClass('fixed');
    expect(painel.parentElement!.className).not.toContain('15.625rem');
    expect(painel.parentElement!.tagName).toBe('SECTION');
  });
});
