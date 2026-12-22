import type { DocumentoNoHistorico, EfetivoDoDia, EscalaDoMes, LinhaEscala } from 'contratos';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EuDaApi } from '@/api/eu';
import { mesAtual } from '@/lib/meses';
import { abrir, chamadasA, EU_EXEMPLO, simularApi } from './apoio';

// 6.229: o "Gerar PDF" mora na Confecção, na Escala do mês e no Efetivo por dia, e só aparece para quem confecciona (quem só consulta não o vê). Dados fictícios.
const MES = mesAtual();
const DIA = '2026-12-12';
const LISTA: LinhaEscala[] = [{ id: 'e1', nome: 'Ordinário', ativa: true, servicos: ['Pronto'], montaBlocosVoluntariado: true, distribuicao: 'pre_escala' }];
const escala = (estado: 'rascunho' | 'previa' | 'publicada'): EscalaDoMes =>
  ({
    escalaId: 'e1', unidadeId: 'u-1sb', nome: 'Ordinário', mes: MES, dias: [], resumo: { preenchidas: 0, obrigatorias: 0, obrigatoriasVazias: 0 },
    estado: { estado, emRetificacao: false, em: estado === 'rascunho' ? null : '2026-11-28T15:00:00.000Z', por: null }, podePublicar: false, podeAlterarPassado: false,
    documento: { titulo: 'Escala Ordinária Caruaru', militares: 'todos', dias: 'todos' },
  }) as EscalaDoMes;
const EFETIVO: EfetivoDoDia = { data: DIA, meta: { origem: 'padrao', total: 0, ativadas: 0 }, guarnicoes: [], desativadas: [], cotas: [], semEscala: [], semFuncao: [] };
const SO_CONSULTA: EuDaApi = { ...EU_EXEMPLO, papeis: [], unidades: [], unidadesSoConsulta: [{ id: 'u-1sb', sigla: '1ª SB', caminho: ['CBMPE', 'DGO', 'DInter/1', '2º GB', '1ª SB'], nivel: 4, tipo: 'secao', maeId: null }] };
const GERADO: DocumentoNoHistorico = { id: 'doc-novo', tipo: 'escala_do_mes', titulo: 'Escala Ordinária Caruaru', referencia: `${MES}-01`, previa: false, geradoEm: '2026-12-09T17:32:00.000Z', por: 'SD ANDRADE', desatualizado: false };
const GERADO_DO_DIA: DocumentoNoHistorico = { ...GERADO, id: 'doc-dia', tipo: 'efetivo_do_dia', titulo: 'Efetivo do dia · 1ª SB', referencia: DIA };
const ROTA_GERAR = 'POST /api/visualizacao/documentos';

function api(eu: EuDaApi = EU_EXEMPLO, estado: 'rascunho' | 'previa' | 'publicada' = 'publicada', extra: Parameters<typeof simularApi>[0] = {}) {
  return simularApi({
    '/api/eu': { status: 200, corpo: eu },
    'GET /api/unidades/u-1sb/escalas': { status: 200, corpo: LISTA },
    [`GET /api/escalas/e1/mes/${MES}`]: { status: 200, corpo: escala(estado) },
    [`GET /api/unidades/u-1sb/efetivo-do-dia/${DIA}`]: { status: 200, corpo: EFETIVO },
    'GET /api/unidades/u-1sb/guarnicoes': { status: 200, corpo: [] },
    [ROTA_GERAR]: { status: 201, corpo: GERADO },
    ...extra,
  });
}
const corpoDoPedido = (f: ReturnType<typeof simularApi>) => {
  const chamada = f.mock.calls.find(([e, init]) => (init as RequestInit | undefined)?.method === 'POST' && String(e).endsWith('/api/visualizacao/documentos'));
  return JSON.parse(String((chamada?.[1] as RequestInit).body));
};

/** O "Gerar PDF", já ligado (o botão espera a escala ou o dia chegar). */
async function botaoGerar() {
  const botao = await screen.findByRole('button', { name: 'Gerar PDF' });
  await waitFor(() => expect(botao).toBeEnabled());
  return botao;
}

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
  window.localStorage.clear();
});

describe('Gerar PDF na Escala do mês', () => {
  it('quem confecciona vê o botão; o clique pede a escala do mês na unidade e abre o PDF gerado, com "Baixar o PDF"', async () => {
    const f = api(EU_EXEMPLO, 'publicada', { 'GET /api/visualizacao/documentos/doc-novo/pdf': { status: 200, corpo: {} } });
    abrir(`/escala-do-mes?mes=${MES}`);
    await userEvent.click(await botaoGerar());
    expect(corpoDoPedido(f)).toEqual({ tipo: 'escala_do_mes', escalaId: 'e1', mes: MES, unidadeId: 'u-1sb' });
    const painel = within(await screen.findByRole('dialog', { name: 'PDF gerado' }));
    expect(painel.getByText(/^Escala Ordinária Caruaru · /)).toBeInTheDocument();
    expect(painel.getByText('Gerado agora. Fica na lista "PDFs gerados" da Visualização.')).toBeInTheDocument();
    await userEvent.click(painel.getByRole('button', { name: 'Baixar o PDF' }));
    await waitFor(() => expect(chamadasA(f, 'GET /api/visualizacao/documentos/doc-novo/pdf')).toBe(1));
    await waitFor(() => expect(baixados).toEqual([`escala-ordinaria-caruaru-${MES}.pdf`]));
  });

  // 6.161.4: gerando, o botão segue focável (aria-disabled) e a região de status anuncia
  it('enquanto gera, o botão continua com o foco, diz "Gerando…", anuncia "Gerando o PDF…" e o segundo clique não faz outro pedido', async () => {
    let soltar!: () => void;
    const f = api(EU_EXEMPLO, 'publicada', { [ROTA_GERAR]: { status: 201, corpo: GERADO, espera: new Promise<void>((r) => (soltar = r)) } });
    abrir(`/escala-do-mes?mes=${MES}`);
    await userEvent.click(await botaoGerar());
    const botao = await screen.findByRole('button', { name: 'Gerando…' });
    expect(botao).toHaveFocus();
    expect(botao).toHaveAttribute('aria-disabled', 'true');
    expect(botao).not.toBeDisabled();
    expect(screen.getByText('Gerando o PDF…').closest('[aria-live="polite"]')).not.toBeNull();
    await userEvent.click(botao);
    expect(f.mock.calls.filter(([e, init]) => (init as RequestInit | undefined)?.method === 'POST' && String(e).endsWith('/api/visualizacao/documentos'))).toHaveLength(1);
    soltar();
    await screen.findByRole('dialog', { name: 'PDF gerado' });
    await waitFor(() => expect(screen.queryByText('Gerando o PDF…')).toBeNull());
  });

  it('o erro ao gerar aparece e o painel não abre', async () => {
    api(EU_EXEMPLO, 'publicada', { [ROTA_GERAR]: { status: 403, corpo: { erro: 'Só quem confecciona a escala gera o PDF.' } } });
    abrir(`/escala-do-mes?mes=${MES}`);
    await userEvent.click(await botaoGerar());
    expect(await screen.findByText('Só quem confecciona a escala gera o PDF.')).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'PDF gerado' })).toBeNull();
  });

  it('quem só consulta não vê o botão', async () => {
    api(SO_CONSULTA);
    abrir(`/escala-do-mes?mes=${MES}`);
    await screen.findByRole('heading', { name: 'Escala do mês' });
    await screen.findByLabelText('Escala');
    expect(screen.queryByRole('button', { name: 'Gerar PDF' })).toBeNull();
  });

  // 6.161.4: o servidor não gera PDF de rascunho: o botão fica desligado, com o motivo ao lado
  it('em rascunho, o botão está desligado e o texto de apoio diz por quê, ligado ao botão; na prévia, está ligado', async () => {
    api(EU_EXEMPLO, 'rascunho');
    abrir(`/escala-do-mes?mes=${MES}`);
    const texto = await screen.findByText('O PDF sai quando a escala sair do rascunho.');
    const botao = screen.getByRole('button', { name: 'Gerar PDF' });
    expect(botao).toBeDisabled();
    expect(botao).toHaveAttribute('aria-describedby', texto.id);
    const { cleanup } = await import('@testing-library/react');
    cleanup();
    api(EU_EXEMPLO, 'previa');
    abrir(`/escala-do-mes?mes=${MES}`);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Gerar PDF' })).toBeEnabled());
    expect(screen.queryByText('O PDF sai quando a escala sair do rascunho.')).toBeNull();
  });
});

describe('Gerar PDF no Efetivo por dia', () => {
  it('quem confecciona vê o botão; o clique pede o efetivo do dia da unidade e abre o PDF gerado', async () => {
    const f = api(EU_EXEMPLO, 'publicada', { [ROTA_GERAR]: { status: 201, corpo: GERADO_DO_DIA }, 'GET /api/visualizacao/documentos/doc-dia/pdf': { status: 200, corpo: {} } });
    abrir(`/efetivo-por-dia?data=${DIA}`);
    await userEvent.click(await botaoGerar());
    expect(corpoDoPedido(f)).toEqual({ tipo: 'efetivo_do_dia', unidadeId: 'u-1sb', dia: DIA });
    const painel = within(await screen.findByRole('dialog', { name: 'PDF gerado' }));
    expect(painel.getByText('Efetivo do dia · sáb 12 dez')).toBeInTheDocument();
    await userEvent.click(painel.getByRole('button', { name: 'Baixar o PDF' }));
    await waitFor(() => expect(baixados).toEqual([`efetivo-1a-sb-${DIA}.pdf`]));
  });

  it('o erro ao gerar (o dia sem nada aberto) aparece e o painel não abre', async () => {
    api(EU_EXEMPLO, 'publicada', { [ROTA_GERAR]: { status: 400, corpo: { erro: 'Nenhuma escala está aberta para você neste dia.' } } });
    abrir(`/efetivo-por-dia?data=${DIA}`);
    await userEvent.click(await botaoGerar());
    expect(await screen.findByText('Nenhuma escala está aberta para você neste dia.')).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'PDF gerado' })).toBeNull();
  });

  it('quem só consulta não vê o botão', async () => {
    api(SO_CONSULTA);
    abrir(`/efetivo-por-dia?data=${DIA}`);
    await screen.findByRole('button', { name: 'Meta do dia' });
    expect(screen.queryByRole('button', { name: 'Gerar PDF' })).toBeNull();
  });
});
