import type { CardDaGuarnicao, DiaDaEscala, DocumentoNoHistorico, EfetivoDaCorporacao, EscalaDoMes, FaixaDoDia, OcupanteDaVaga, UnidadeDaConsulta } from 'contratos';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { abrir, chamadasA, EU_EXEMPLO, simularApi } from './apoio';

// 6.229: "PDFs gerados" no Efetivo do dia e na escala aberta da Visualização: só a lista dos PDFs da escala e do mês, ou do dia, com "Abrir"; não há botão de gerar. A conta é a de um militar comum lotado na 1ª SB. Dados fictícios.
const LOTADO = { id: 'u-1sb', sigla: '1ª SB', caminho: ['CBMPE', 'DGO', 'DInter/1', '2º GB', '1ª SB'], nivel: 4, tipo: 'secao', maeId: null };
const COMUM = { ...EU_EXEMPLO, papeis: [], lotacao: LOTADO };
const UNIDADES: UnidadeDaConsulta[] = [{ id: 'u-gb', sigla: '2º GB', nivel: 3, maeId: null }, { id: 'u-1sb', sigla: '1ª SB', nivel: 4, maeId: 'u-gb' }];
const DIA_8: EfetivoDaCorporacao = {
  dia: '2026-12-08', unidadeId: 'u-1sb', unidadeSigla: '1ª SB',
  turnos: [{
    letra: 'A', inicio: '08:00', fim: '20:00', fimNoDiaSeguinte: false, desde: 0,
    guarnicoes: [{ guarnicaoId: 'g1', nome: 'ABT-01', descricao: 'Auto bomba tanque', viatura: 'ABT 01', ativada: true, escala: { escalaId: 'e1', nome: 'Escala ordinária', estado: 'publicada' }, linhas: [{ funcao: 'Chefe', vaga: false, posto: 'CB', nomeGuerra: 'BARRETO', matricula: '102300-0', servico: { nome: 'Pronto', cor: '#2F8F5B' } }] }],
  }],
  escalas: [{ escalaId: 'e1', nome: 'Escala ordinária', cor: '#2F8F5B', estado: 'publicada', emRetificacao: false }],
};
const SEM_NADA: EfetivoDaCorporacao = { dia: '2026-12-10', unidadeId: 'u-1sb', unidadeSigla: '1ª SB', turnos: [], escalas: [] };
const ocupante = (nome: string): OcupanteDaVaga => ({
  alocacaoId: `a-${nome}`, acumuloId: null, acumulaCom: [], militarId: `m-${nome}`, posto: 'SD', nomeGuerra: nome, motorista: false, cnh: [], matricula: '', servico: { id: 's1', nome: 'Pronto', cor: '#2F8F5B' }, letra: 'A',
});
const card: CardDaGuarnicao = { guarnicaoId: 'g1', nome: 'ABT', viatura: null, prioridade: 1, completa: true, faltam: [], funcoes: [{ funcaoId: 'f1', funcao: 'Motorista', minimo: 1, maximo: 1, cnhExigida: null, ocupantes: [ocupante('MOTOR')] }] };
const faixa: FaixaDoDia = { inicio: '08:00', fim: '20:00', noturna: false, turnos: [{ turnoId: 't1', servicoId: 's1', servico: 'Pronto', cor: '#2F8F5B', letra: 'A' }], guarnicoes: [card], semPosto: [], removidos: [] };
const dia: DiaDaEscala = { data: '2026-12-01', diaDaSemana: 2, feriado: null, faixas: [faixa], obrigatoriasVazias: 0, metasAbaixo: [] };
const ESCALA = {
  escalaId: 'e1', unidadeId: 'u-1sb', nome: 'Ordinária', mes: '2026-12', dias: [dia], resumo: { preenchidas: 0, obrigatorias: 0, obrigatoriasVazias: 0 },
  estado: { estado: 'publicada', emRetificacao: false, em: '2026-11-28T15:00:00.000Z', por: null }, podePublicar: false, podeAlterarPassado: false,
  documento: { titulo: 'Escala Ordinária Caruaru', militares: 'todos', dias: 'todos' },
} as EscalaDoMes;
// as horas são locais (a tela mostra a hora do navegador): "Gerado em 09/12 às 14:32"
const NOVO: DocumentoNoHistorico = { id: 'doc-novo', tipo: 'escala_do_mes', titulo: 'Escala Ordinária Caruaru', referencia: '2026-12-01', previa: false, geradoEm: new Date(2026, 11, 9, 14, 32).toISOString(), por: 'SD ANDRADE', desatualizado: false };
const ANTIGO: DocumentoNoHistorico = { id: 'doc-velho', tipo: 'escala_do_mes', titulo: 'Escala Ordinária Caruaru', referencia: '2026-12-01', previa: true, geradoEm: new Date(2026, 10, 27, 9, 5).toISOString(), por: '1º SGT COSTA', desatualizado: true };
const DO_DIA: DocumentoNoHistorico = { id: 'doc-dia', tipo: 'efetivo_do_dia', titulo: 'Efetivo do dia · 1ª SB', referencia: '2026-12-08', previa: false, geradoEm: new Date(2026, 11, 8, 7, 52).toISOString(), por: 'SD ANDRADE', desatualizado: false };
const ROTA_DA_ESCALA = 'GET /api/visualizacao/documentos';

function api(extra: Parameters<typeof simularApi>[0] = {}) {
  return simularApi({
    '/api/eu': { status: 200, corpo: COMUM },
    'GET /api/consulta/unidades': { status: 200, corpo: UNIDADES },
    'GET /api/visualizacao/unidades/u-1sb/efetivo/2026-12-08': { status: 200, corpo: DIA_8 },
    'GET /api/visualizacao/unidades/u-1sb/efetivo/2026-12-10': { status: 200, corpo: SEM_NADA },
    'GET /api/visualizacao/escalas/e1/mes/2026-12': { status: 200, corpo: ESCALA },
    [ROTA_DA_ESCALA]: { status: 200, corpo: [NOVO, ANTIGO] },
    ...extra,
  });
}
const pedidosDaLista = (f: ReturnType<typeof simularApi>) => f.mock.calls.map(([e]) => String(e)).filter((u) => u.includes('/api/visualizacao/documentos?'));

let baixados: string[];
beforeEach(() => {
  baixados = [];
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:fake'), revokeObjectURL: vi.fn() }));
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    baixados.push(this.download);
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('"PDFs gerados" na escala aberta', () => {
  it('a tela não tem "Gerar PDF": só "PDFs gerados"', async () => {
    api();
    abrir('/escalas-da-corporacao/e1?mes=2026-12&unidade=u-1sb');
    await screen.findByText('SD MOTOR');
    expect(screen.getByRole('button', { name: 'PDFs gerados' })).toBeEnabled();
    expect(screen.queryByRole('button', { name: 'Gerar PDF' })).toBeNull();
  });

  // 16/12/2026: a Visualização da escala dos oficiais tem a mesma página, com "PDFs gerados" (o que quem confecciona gerou na Escala dos oficiais)
  it('a escala dos oficiais, aberta pela Visualização, também tem "PDFs gerados" e a lista dela', async () => {
    const f = api({
      'GET /api/visualizacao/escalas/e-of/mes/2026-12': { status: 200, corpo: { ...ESCALA, escalaId: 'e-of', nome: 'Oficiais', documento: { titulo: 'Escala dos oficiais', militares: 'escalados', dias: 'todos' } } },
    });
    abrir('/escalas-da-corporacao/e-of?mes=2026-12&unidade=u-1sb');
    await screen.findByRole('heading', { name: 'Escala dos oficiais' });
    await userEvent.click(screen.getByRole('button', { name: 'PDFs gerados' }));
    await within(await screen.findByRole('dialog', { name: 'PDFs gerados' })).findByRole('list', { name: 'PDFs gerados' });
    expect(pedidosDaLista(f)).toEqual(['/api/visualizacao/documentos?escala=e-of&mes=2026-12&unidade=u-1sb']);
    expect(screen.queryByRole('button', { name: 'Gerar PDF' })).toBeNull();
  });

  it('abre a lista da escala e do mês, na unidade do mês, e só então a pede', async () => {
    const f = api();
    abrir('/escalas-da-corporacao/e1?mes=2026-12&unidade=u-1sb');
    await screen.findByText('SD MOTOR');
    expect(pedidosDaLista(f)).toEqual([]);
    await userEvent.click(screen.getByRole('button', { name: 'PDFs gerados' }));
    const painel = within(await screen.findByRole('dialog', { name: 'PDFs gerados' }));
    const lista = within(await painel.findByRole('list', { name: 'PDFs gerados' }));
    expect(pedidosDaLista(f)).toEqual(['/api/visualizacao/documentos?escala=e1&mes=2026-12&unidade=u-1sb']);
    expect(lista.getAllByRole('listitem')).toHaveLength(2);
    expect(lista.getAllByRole('button', { name: /^Abrir/ })).toHaveLength(2);
  });

  it('cada item diz quando foi gerado e por quem, e a "Prévia" só aparece onde houver', async () => {
    api();
    abrir('/escalas-da-corporacao/e1?mes=2026-12&unidade=u-1sb');
    await screen.findByText('SD MOTOR');
    await userEvent.click(screen.getByRole('button', { name: 'PDFs gerados' }));
    const itens = within(await screen.findByRole('list', { name: 'PDFs gerados' })).getAllByRole('listitem');
    expect(within(itens[0]!).getByText('Gerado em 09/12 às 14:32 por SD ANDRADE')).toBeInTheDocument();
    expect(within(itens[0]!).queryByText('Prévia')).toBeNull();
    expect(within(itens[1]!).getByText('Gerado em 27/11 às 09:05 por 1º SGT COSTA')).toBeInTheDocument();
    expect(within(itens[1]!).getByText('Prévia')).toBeInTheDocument();
  });

  it('o PDF que ficou para trás leva "Desatualizado: a escala mudou depois"; o em dia, não', async () => {
    api();
    abrir('/escalas-da-corporacao/e1?mes=2026-12&unidade=u-1sb');
    await screen.findByText('SD MOTOR');
    await userEvent.click(screen.getByRole('button', { name: 'PDFs gerados' }));
    const itens = within(await screen.findByRole('list', { name: 'PDFs gerados' })).getAllByRole('listitem');
    expect(within(itens[0]!).queryByText('Desatualizado: a escala mudou depois')).toBeNull();
    expect(within(itens[1]!).getByText('Desatualizado: a escala mudou depois')).toBeInTheDocument();
  });

  it('a lista vazia diz "Ainda não há PDF desta escala neste mês."', async () => {
    api({ [ROTA_DA_ESCALA]: { status: 200, corpo: [] } });
    abrir('/escalas-da-corporacao/e1?mes=2026-12&unidade=u-1sb');
    await screen.findByText('SD MOTOR');
    await userEvent.click(screen.getByRole('button', { name: 'PDFs gerados' }));
    expect(await screen.findByText('Ainda não há PDF desta escala neste mês.')).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'PDFs gerados' })).toBeNull();
  });

  it('"Abrir" baixa o PDF daquele item, com o nome do arquivo', async () => {
    const f = api({ 'GET /api/visualizacao/documentos/doc-velho/pdf': { status: 200, corpo: {} } });
    abrir('/escalas-da-corporacao/e1?mes=2026-12&unidade=u-1sb');
    await screen.findByText('SD MOTOR');
    await userEvent.click(screen.getByRole('button', { name: 'PDFs gerados' }));
    const itens = within(await screen.findByRole('list', { name: 'PDFs gerados' })).getAllByRole('listitem');
    await userEvent.click(within(itens[1]!).getByRole('button', { name: /^Abrir/ }));
    await waitFor(() => expect(chamadasA(f, 'GET /api/visualizacao/documentos/doc-velho/pdf')).toBe(1));
    await waitFor(() => expect(baixados).toEqual(['escala-ordinaria-caruaru-2026-12.pdf']));
  });

  it('a lista que falha diz o que houve e oferece "Tentar de novo"', async () => {
    let bom = false;
    const f = api({ [ROTA_DA_ESCALA]: { status: 500, corpo: { erro: 'Falhou.' } } });
    const original = f.getMockImplementation()!;
    f.mockImplementation(async (entrada, init) => (bom && String(entrada).includes('/api/visualizacao/documentos?') ? new Response(JSON.stringify([NOVO]), { status: 200, headers: { 'Content-Type': 'application/json' } }) : original(entrada, init)));
    abrir('/escalas-da-corporacao/e1?mes=2026-12&unidade=u-1sb');
    await screen.findByText('SD MOTOR');
    await userEvent.click(screen.getByRole('button', { name: 'PDFs gerados' }));
    const painel = within(await screen.findByRole('dialog', { name: 'PDFs gerados' }));
    expect(await painel.findByText('Não deu para carregar os PDFs gerados.')).toBeInTheDocument();
    bom = true;
    await userEvent.click(painel.getByRole('button', { name: 'Tentar de novo' }));
    expect(await painel.findByRole('list', { name: 'PDFs gerados' })).toBeInTheDocument();
    expect(painel.queryByText('Não deu para carregar os PDFs gerados.')).toBeNull();
  });
});

describe('"PDFs gerados" no Efetivo do dia', () => {
  it('a tela não tem "Gerar PDF"; "PDFs gerados" pede a lista da unidade e do dia', async () => {
    const f = api({ [ROTA_DA_ESCALA]: { status: 200, corpo: [DO_DIA] } });
    abrir('/efetivo-da-corporacao?dia=2026-12-08');
    await screen.findByText('BARRETO');
    expect(screen.queryByRole('button', { name: 'Gerar PDF' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'PDFs gerados' }));
    const lista = within(await screen.findByRole('list', { name: 'PDFs gerados' }));
    expect(pedidosDaLista(f)).toEqual(['/api/visualizacao/documentos?unidade=u-1sb&dia=2026-12-08']);
    expect(lista.getByText('Efetivo do dia · ter 8 dez')).toBeInTheDocument();
    expect(lista.getByText('Gerado em 08/12 às 07:52 por SD ANDRADE')).toBeInTheDocument();
  });

  it('a lista vazia diz "Ainda não há PDF deste dia."', async () => {
    api({ [ROTA_DA_ESCALA]: { status: 200, corpo: [] } });
    abrir('/efetivo-da-corporacao?dia=2026-12-08');
    await screen.findByText('BARRETO');
    await userEvent.click(screen.getByRole('button', { name: 'PDFs gerados' }));
    expect(await screen.findByText('Ainda não há PDF deste dia.')).toBeInTheDocument();
  });

  it('no dia sem nada aberto, "PDFs gerados" segue ligado: o que foi gerado antes continua na lista', async () => {
    api();
    abrir('/efetivo-da-corporacao?dia=2026-12-10');
    await screen.findByText('Nenhuma escala da 1ª SB está aberta para você neste dia.');
    expect(screen.getByRole('button', { name: 'PDFs gerados' })).toBeEnabled();
  });
});
