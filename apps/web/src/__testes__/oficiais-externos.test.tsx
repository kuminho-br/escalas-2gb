import type { EscalaDosOficiais, OficialExterno, ResultadoDaConsulta } from 'contratos';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { EuDaApi } from '@/api/eu';
import { abrir, chamadasA, corpoEnviado, EU_EXEMPLO, responderConfirmacao, simularApi } from './apoio';

// 6.313.2: o bloco "Oficiais de outras unidades" da escala dos oficiais (dados fictícios, D7).
const UNIDADE = { id: 'u-gb', sigla: '2º GB', caminho: ['CBMPE', 'DGO', 'DInter/1', '2º GB'], nivel: 3, tipo: 'grupamento', maeId: null };
const GESTOR: EuDaApi = { ...EU_EXEMPLO, papeis: [{ papel: 'gestor', unidadeId: 'u-gb', unidadeSigla: '2º GB' }], unidades: [UNIDADE] };
const MES = '2027-03';
const ESCALA: EscalaDosOficiais = {
  mes: MES, etapa: 'nao-aberto', abertaEm: null, fechadaEm: null, encerradaEm: null, escala: { id: 'e-of', nome: 'Oficiais de operações' }, escalas: [{ id: 'e-of', nome: 'Oficiais de operações' }],
  servicos: { saldo: null }, turnosDoServico: [], oficiais: [], vez: null, turnos: [], lugaresDeSaldo: 0, lancadosAntes: [], diasVermelhos: [], avisos: [],
};
const EXTERNO: OficialExterno = { vinculoId: 'v-1', militarId: 'm-ext', posto: 'CAP', nomeGuerra: 'EXT', matricula: '103301-1', lotacao: 'GB3', desde: '2027-03-10', ate: '2027-03-31', observacao: null };
const LINHA = { id: 'm-novo', postoGrad: 'MAJ', nomeGuerra: 'NOVO', nomeCompleto: null, matricula: '103302-2', lotacao: 'GB3', quadro: 'QOA' };
const BUSCA: ResultadoDaConsulta = {
  haMais: false,
  militares: [
    LINHA,
    { ...LINHA, id: 'm-praca', postoGrad: 'SD', nomeGuerra: 'PRACA', quadro: 'QBMG' },
    { ...LINHA, id: 'm-sem', postoGrad: 'CAP', nomeGuerra: 'SEMQUADRO', quadro: null },
    { ...LINHA, id: 'm-casa', postoGrad: 'CAP', nomeGuerra: 'DACASA', quadro: 'QOC', daUnidade: true },
  ],
};
const EXTERNOS = '/api/escalas/e-of/oficiais-externos';

function abrirOficiais(externos: OficialExterno[] = [EXTERNO], busca: { status: number; corpo: unknown } = { status: 200, corpo: BUSCA }) {
  const f = simularApi({
    '/api/eu': { status: 200, corpo: GESTOR },
    [`/api/unidades/u-gb/oficiais/${MES}`]: { status: 200, corpo: ESCALA },
    '/api/unidades/u-gb/oficiais-saldo': { status: 200, corpo: [] },
    '/api/consulta/militares': busca,
    [`GET ${EXTERNOS}`]: { status: 200, corpo: externos },
    [`POST ${EXTERNOS}`]: { status: 201, corpo: { ...EXTERNO, vinculoId: 'v-2', militarId: 'm-novo', nomeGuerra: 'NOVO', posto: 'MAJ' } },
    [`PATCH ${EXTERNOS}/v-1`]: { status: 200, corpo: { ...EXTERNO, ate: '2027-03-20' } },
    [`DELETE ${EXTERNOS}/v-1`]: { status: 204 },
  });
  abrir(`/oficiais?mes=${MES}`);
  return f;
}
const abrirBloco = async () => {
  await userEvent.click(await screen.findByText(/^Oficiais de outras unidades/));
  return screen.getByRole('list', { name: 'Oficiais de outras unidades' });
};

describe('o bloco "Oficiais de outras unidades" da escala dos oficiais', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('lista o posto, o nome de guerra, a lotação e o período; sem fim, diz que não tem data de fim', async () => {
    abrirOficiais([EXTERNO, { ...EXTERNO, vinculoId: 'v-3', nomeGuerra: 'ABERTO', ate: null }]);
    const lista = await abrirBloco();
    expect(within(lista).getByText('CAP EXT · GB3 · desde 10/03/2027 até 31/03/2027')).toBeInTheDocument();
    expect(within(lista).getByText('CAP ABERTO · GB3 · desde 10/03/2027, sem data de fim')).toBeInTheDocument();
    expect(screen.getByText('Oficiais de outras unidades (2)')).toBeInTheDocument();
  });

  it('"Trazer oficial": a busca mostra só oficial de outra unidade; traz com o início e, sem o fim, o fim vai vazio', async () => {
    const f = abrirOficiais([]);
    await abrirBloco();
    await userEvent.type(screen.getByLabelText('Buscar oficial por nome ou matrícula'), 'novo');
    await userEvent.click(screen.getByRole('button', { name: 'Buscar' }));
    const achados = await screen.findByRole('list', { name: 'Resultado da busca' });
    // a praça, quem está sem quadro e quem já é da unidade não entram na lista
    expect(within(achados).getAllByRole('listitem')).toHaveLength(1);
    expect(within(achados).getByText('MAJ NOVO · lotado em GB3')).toBeInTheDocument();
    // sem o início, não traz
    expect(within(achados).getByRole('button', { name: 'Trazer oficial MAJ NOVO' })).toBeDisabled();
    await userEvent.type(screen.getByLabelText('Início'), '2027-03-10');
    await userEvent.click(within(achados).getByRole('button', { name: 'Trazer oficial MAJ NOVO' }));
    await waitFor(() => expect(chamadasA(f, `POST ${EXTERNOS}`)).toBe(1));
    expect(corpoEnviado(f, `POST ${EXTERNOS}`)).toEqual({ militarId: 'm-novo', desde: '2027-03-10', ate: null });
  });

  it('a busca diz quando há mais militares do que cabem na lista (o oficial pode ter ficado de fora)', async () => {
    abrirOficiais([], { status: 200, corpo: { militares: [BUSCA.militares[1]], haMais: true } });
    await abrirBloco();
    await userEvent.type(screen.getByLabelText('Buscar oficial por nome ou matrícula'), 'silva');
    await userEvent.click(screen.getByRole('button', { name: 'Buscar' }));
    // a lista veio só com praças e há mais: não diz "nenhum oficial", pede para refinar
    expect(await screen.findByText('Há mais militares. Refine a busca.')).toBeInTheDocument();
    expect(screen.queryByText(/Nenhum oficial de outra unidade encontrado/)).toBeNull();
  });

  it('o erro da busca (aqui, o limite de buscas por minuto) aparece', async () => {
    abrirOficiais([], { status: 429, corpo: { erro: 'Muitas buscas em pouco tempo. Espere um minuto e tente de novo.' } });
    await abrirBloco();
    await userEvent.type(screen.getByLabelText('Buscar oficial por nome ou matrícula'), 'silva');
    await userEvent.click(screen.getByRole('button', { name: 'Buscar' }));
    expect(await screen.findByText('Muitas buscas em pouco tempo. Espere um minuto e tente de novo.')).toBeInTheDocument();
  });

  it('"Mudar o fim" para uma data que já passou avisa que o oficial saiu da lista', async () => {
    abrirOficiais();
    const lista = await abrirBloco();
    await userEvent.click(within(lista).getByRole('button', { name: 'Mudar o fim de CAP EXT' }));
    const fim = within(lista).getByLabelText('Fim do período de CAP EXT');
    await userEvent.clear(fim);
    await userEvent.type(fim, '2020-01-05');
    await userEvent.click(within(lista).getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByText('Fim do período salvo. O período já terminou: CAP EXT saiu desta lista.')).toBeInTheDocument();
  });

  it('"Mudar o fim" manda só o fim; "Tirar" pergunta antes e apaga o vínculo', async () => {
    const f = abrirOficiais();
    const lista = await abrirBloco();
    await userEvent.click(within(lista).getByRole('button', { name: 'Mudar o fim de CAP EXT' }));
    const fim = within(lista).getByLabelText('Fim do período de CAP EXT');
    await userEvent.clear(fim);
    await userEvent.type(fim, '2027-03-20');
    await userEvent.click(within(lista).getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(chamadasA(f, `PATCH ${EXTERNOS}/v-1`)).toBe(1));
    expect(corpoEnviado(f, `PATCH ${EXTERNOS}/v-1`)).toEqual({ ate: '2027-03-20' });
    await userEvent.click(within(lista).getByRole('button', { name: 'Tirar CAP EXT' }));
    await responderConfirmacao('Tirar');
    await waitFor(() => expect(chamadasA(f, `DELETE ${EXTERNOS}/v-1`)).toBe(1));
  });
});
