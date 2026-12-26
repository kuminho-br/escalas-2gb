import type { LinhaMilitar, NotaDoMilitar } from 'contratos';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { abrir } from './apoio';
import { apiDaFicha, FICHA } from './apoio-ficha';

// 6.130, Task 5: a ficha das Escalas no mesmo estilo, sem trocar de módulo. Dados fictícios.
const linha = (l: Partial<LinhaMilitar>): LinhaMilitar => ({
  id: 'm1', matricula: '100001-1', posto: 'SD', quadro: { id: 'q-qbmg', sigla: 'QBMG' }, nomeGuerra: 'ALENCAR', equipe: 'Alfa', jornada: 'pronto', motorista: null, voluntarioPjes: false, ativo: true, situacao: 'Disponível', pendencias: [], ...l,
});
const EXTERNO = linha({ id: 'm9', matricula: '100009-9', nomeGuerra: 'FORASTEIRO', equipe: 'Externo', externo: { lotacao: '2ª SB' } });
const NOTA: NotaDoMilitar = { id: 'n1', texto: 'Conferir o atestado antes de escalar à noite.', prazo: null, modulo: 'escalas', autor: 'CB SOUZA', autorId: 'u-outro', criadaEm: '2026-12-05', lembretes: [], podeEncerrar: true, encerrada: null };
const SECAO_DA_LISTA = { 'GET /api/unidades/u-1sb/militares': { status: 200, corpo: [linha({}), EXTERNO] }, 'GET /api/unidades/u-1sb/equipes': { status: 200, corpo: [] } };

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
});

describe('a ficha das Escalas no estilo da Minha ficha (6.130)', () => {
  it('a ficha das Escalas tem o mesmo estilo e o quadro de notas', async () => {
    apiDaFicha(SECAO_DA_LISTA, FICHA, undefined, [NOTA]);
    abrir('/militares/m1');
    // o sumário e os cartões são os mesmos do Pecúlio, só com o que serve à escala (sem Dados pessoais nem Comportamento)
    const sumario = within(await screen.findByRole('navigation', { name: 'Seções da ficha' }));
    expect(sumario.getAllByRole('link').map((a) => a.textContent)).toEqual(['Identificação', 'Contato', 'Habilitações', 'Voluntariado', 'Histórico funcional', 'Afastamentos', 'Acesso ao sistema']);
    expect(within(await screen.findByRole('region', { name: 'Habilitações' })).getByRole('button', { name: 'Editar' })).toBeEnabled();
    expect(screen.queryByRole('region', { name: 'Dados pessoais' })).toBeNull();
    expect(screen.queryByRole('region', { name: 'Comportamento' })).toBeNull();
    // as notas são uma lista só: a escrita nas Escalas, com a marca de onde veio
    const notas = within(await screen.findByRole('region', { name: 'Notas' }));
    expect(notas.getByText('Conferir o atestado antes de escalar à noite.')).toBeInTheDocument();
    // 6.253: quem escreveu e o prazo ficam atrás do i do quadrado; a das Escalas não leva o selo do Pecúlio
    await userEvent.click(notas.getByRole('button', { name: 'Detalhes da nota' }));
    expect(notas.getByText('CB SOUZA, 05/12')).toBeInTheDocument();
    expect(notas.getByText('sem prazo')).toBeInTheDocument();
    expect(notas.queryByText('Pecúlio')).toBeNull();
    expect(notas.getByRole('button', { name: 'Escrever nota' })).toBeInTheDocument();
  });

  it('o alto mostra "Escalas" e "Voltar"', async () => {
    apiDaFicha(SECAO_DA_LISTA);
    const router = abrir('/militares/m1');
    const alto = within(await screen.findByRole('navigation', { name: 'Onde você está' }));
    expect(alto.getByText('Escalas')).toBeInTheDocument();
    expect(alto.queryByText('Pecúlio')).toBeNull();
    const voltar = alto.getByRole('link', { name: 'Militares' });
    expect(voltar).toHaveAttribute('href', '/militares');
    await userEvent.click(voltar);
    await waitFor(() => expect(router.state.location.pathname).toBe('/militares'));
  });

  it('o "Voltar" da ficha do Pecúlio diz "Pecúlio" no alto e leva à lista do Pecúlio', async () => {
    apiDaFicha();
    abrir('/peculio/militar/m1');
    const alto = within(await screen.findByRole('navigation', { name: 'Onde você está' }));
    expect(alto.getByText('Pecúlio')).toBeInTheDocument();
    expect(alto.queryByText('Escalas')).toBeNull();
  });

  // Review Focus 5: o militar externo, aberto por Escalas › Militares, fica nas Escalas
  it('o militar externo aberto por Escalas › Militares fica nas Escalas, e o "Voltar" leva à lista de origem', async () => {
    apiDaFicha({ ...SECAO_DA_LISTA, 'GET /api/militares/m9': { status: 200, corpo: { ...FICHA, id: 'm9', nomeGuerra: 'FORASTEIRO', matricula: '100009-9' } }, 'GET /api/militares/m9/pedido-da-ficha': { status: 200, corpo: { pedido: null, podeDecidir: { identificacao: true, contato: true, dados_pessoais: true, habilitacoes: true } } }, 'GET /api/militares/m9/notas': { status: 200, corpo: [] } });
    const router = abrir('/militares');
    const item = (await screen.findByText('FORASTEIRO')).closest('li')!;
    expect(within(item).getByRole('link')).toHaveAttribute('href', '/militares/m9');
    await userEvent.click(within(item).getByRole('link'));
    await waitFor(() => expect(router.state.location.pathname).toBe('/militares/m9'));
    const alto = within(await screen.findByRole('navigation', { name: 'Onde você está' }));
    expect(alto.getByText('Escalas')).toBeInTheDocument();
    await userEvent.click(alto.getByRole('link', { name: 'Militares' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/militares'));
    expect(router.state.location.pathname).not.toContain('/peculio');
  });

  it('quem não tem poder sobre o militar de outra unidade (403) vê a ficha de consulta, ainda dentro das Escalas', async () => {
    apiDaFicha({
      ...SECAO_DA_LISTA,
      'GET /api/militares/m9': { status: 403, corpo: { erro: 'Você não tem nível de acesso sobre este militar.' } },
      'GET /api/consulta/militares/m9': { status: 200, corpo: { id: 'm9', matricula: '100009-9', postoGrad: 'SD', nomeGuerra: 'FORASTEIRO', lotacao: '2º GB / 2ª SB', quadro: 'QBMG', podeAbrirFichaCompleta: false } },
    });
    const router = abrir('/militares/m9');
    expect(await screen.findByText('FORASTEIRO')).toBeInTheDocument();
    await act(async () => undefined);
    expect(router.state.location.pathname).toBe('/militares/m9');
  });
});
