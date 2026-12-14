import type { CardDaGuarnicao, DiaDaEscala, DocumentoNoHistorico, EfetivoDaCorporacao, EscalaDoMes, FaixaDoDia, OcupanteDaVaga, UnidadeDaConsulta } from 'contratos';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { abrir, chamadasA, EU_EXEMPLO, simularApi } from './apoio';

// 6.161, Task 4: "Gerar PDF" no Efetivo do dia e na escala aberta, e o painel do documento. A conta é a de um militar comum lotado na 1ª SB (o SD ANDRADE do exemplo). Dados fictícios.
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
const GERADO: DocumentoNoHistorico = { id: 'doc-novo', tipo: 'efetivo_do_dia', titulo: 'Efetivo do dia · 1ª SB', referencia: '2026-12-08', previa: false, geradoEm: '2026-12-09T17:32:00.000Z', por: 'SD ANDRADE' };
const DA_ESCALA: DocumentoNoHistorico = { ...GERADO, id: 'doc-escala', tipo: 'escala_do_mes', titulo: 'Escala Ordinária Caruaru', referencia: '2026-12-01' };
const ANTIGO: DocumentoNoHistorico = { id: 'doc-velho', tipo: 'escala_do_mes', titulo: 'Escala JES', referencia: '2026-12-01', previa: true, geradoEm: '2026-11-27T12:31:00.000Z', por: '1º SGT COSTA' };
const ROTA_GERAR = 'POST /api/visualizacao/documentos';
const ROTA_HISTORICO = 'GET /api/visualizacao/unidades/u-1sb/documentos';

function api(extra: Parameters<typeof simularApi>[0] = {}) {
  return simularApi({
    '/api/eu': { status: 200, corpo: COMUM },
    'GET /api/consulta/unidades': { status: 200, corpo: UNIDADES },
    'GET /api/visualizacao/unidades/u-1sb/efetivo/2026-12-08': { status: 200, corpo: DIA_8 },
    'GET /api/visualizacao/unidades/u-1sb/efetivo/2026-12-10': { status: 200, corpo: SEM_NADA },
    'GET /api/visualizacao/escalas/e1/mes/2026-12': { status: 200, corpo: ESCALA },
    [ROTA_GERAR]: { status: 201, corpo: GERADO },
    [ROTA_HISTORICO]: { status: 200, corpo: [GERADO, ANTIGO] },
    ...extra,
  });
}
const corpoDoPedido = (f: ReturnType<typeof simularApi>) => {
  const chamada = f.mock.calls.find(([e, init]) => (init as RequestInit | undefined)?.method === 'POST' && String(e).endsWith('/api/visualizacao/documentos'));
  return JSON.parse(String((chamada?.[1] as RequestInit).body));
};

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

describe('Gerar PDF no Efetivo do dia', () => {
  it('o clique pede o efetivo do dia da unidade, e o botão diz "Gerando…" enquanto o servidor gera', async () => {
    let soltar!: () => void;
    const f = api({ [ROTA_GERAR]: { status: 201, corpo: GERADO, espera: new Promise<void>((r) => (soltar = r)) } });
    abrir('/efetivo-da-corporacao?dia=2026-12-08');
    await screen.findByText('BARRETO');
    await userEvent.click(screen.getByRole('button', { name: 'Gerar PDF' }));
    // 6.161.4: gerando, o botão segue focável (aria-disabled, e não disabled)
    expect(await screen.findByRole('button', { name: 'Gerando…' })).toHaveAttribute('aria-disabled', 'true');
    expect(corpoDoPedido(f)).toEqual({ tipo: 'efetivo_do_dia', unidadeId: 'u-1sb', dia: '2026-12-08' });
    soltar();
    expect(await screen.findByRole('dialog', { name: 'Documento em PDF' })).toBeInTheDocument();
  });

  // 6.161.4 (decisão F, Review Focus 5): "Gerando…" não tira o foco do botão, e a região de status anuncia
  it('enquanto gera, o botão continua com o foco, diz "Gerando…" e a região de status anuncia "Gerando o PDF…"; um segundo clique não faz um segundo pedido', async () => {
    let soltar!: () => void;
    const f = api({ [ROTA_GERAR]: { status: 201, corpo: GERADO, espera: new Promise<void>((r) => (soltar = r)) } });
    abrir('/efetivo-da-corporacao?dia=2026-12-08');
    await screen.findByText('BARRETO');
    expect(screen.queryByText('Gerando o PDF…')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Gerar PDF' }));
    const botao = await screen.findByRole('button', { name: 'Gerando…' });
    expect(botao).toHaveFocus();
    expect(botao).toHaveAttribute('aria-disabled', 'true');
    expect(botao).not.toBeDisabled();
    // o desenho aprovado: gerando, o botão tem a cara de desligado (cinza) e não reage ao mouse, mesmo focável (revisão final)
    expect(botao.className).toMatch(/aria-disabled:bg-linha/);
    expect(botao.className).toMatch(/aria-disabled:pointer-events-none/);
    expect(screen.getByText('Gerando o PDF…').closest('[role="status"]')).not.toBeNull();
    await userEvent.click(botao);
    expect(f.mock.calls.filter(([e, init]) => (init as RequestInit | undefined)?.method === 'POST' && String(e).endsWith('/api/visualizacao/documentos'))).toHaveLength(1);
    soltar();
    await screen.findByRole('dialog', { name: 'Documento em PDF' });
    // ao abrir o painel, a região fica vazia
    await waitFor(() => expect(screen.queryByText('Gerando o PDF…')).toBeNull());
  });

  // 6.161.4 (decisão G): o histórico que falha não some sem aviso
  it('o histórico que falha mostra "Não deu para carregar os documentos já gerados." e "Tentar de novo", e o documento recém-gerado segue em cima', async () => {
    let historicoBom = false;
    const f = api({ [ROTA_HISTORICO]: { status: 500, corpo: { erro: 'Falhou.' } } });
    const original = f.getMockImplementation()!;
    f.mockImplementation(async (entrada, init) => {
      const url = typeof entrada === 'string' ? entrada : entrada instanceof URL ? entrada.href : entrada.url;
      if (historicoBom && new URL(url, 'http://localhost').pathname === '/api/visualizacao/unidades/u-1sb/documentos') return new Response(JSON.stringify([GERADO, ANTIGO]), { status: 200, headers: { 'Content-Type': 'application/json' } });
      return original(entrada, init);
    });
    abrir('/efetivo-da-corporacao?dia=2026-12-08');
    await screen.findByText('BARRETO');
    await userEvent.click(screen.getByRole('button', { name: 'Gerar PDF' }));
    const painel = within(await screen.findByRole('dialog', { name: 'Documento em PDF' }));
    expect(await painel.findByText('Não deu para carregar os documentos já gerados.')).toBeInTheDocument();
    expect(painel.getByRole('region', { name: 'Documento gerado agora' })).toBeInTheDocument();
    expect(painel.queryByRole('list', { name: 'Já gerados da 1ª SB' })).toBeNull();
    historicoBom = true;
    await userEvent.click(painel.getByRole('button', { name: 'Tentar de novo' }));
    expect(await painel.findByRole('list', { name: 'Já gerados da 1ª SB' })).toBeInTheDocument();
    expect(painel.queryByText('Não deu para carregar os documentos já gerados.')).toBeNull();
  });

  it('o painel mostra o documento gerado agora e a lista dos já gerados da unidade, com "Prévia" e "Abrir"', async () => {
    const f = api();
    abrir('/efetivo-da-corporacao?dia=2026-12-08');
    await screen.findByText('BARRETO');
    await userEvent.click(screen.getByRole('button', { name: 'Gerar PDF' }));
    const painel = await screen.findByRole('dialog', { name: 'Documento em PDF' });
    const agora = within(painel).getByRole('region', { name: 'Documento gerado agora' });
    expect(within(agora).getByText('Efetivo do dia · ter 8 dez')).toBeInTheDocument();
    expect(within(agora).getByText('Gerado agora, por você. Fica guardado aqui e na unidade.')).toBeInTheDocument();
    const lista = within(painel).getByRole('list', { name: 'Já gerados da 1ª SB' });
    expect(await within(lista).findAllByRole('listitem')).toHaveLength(2);
    expect(within(lista).getByText('Escala JES · dezembro')).toBeInTheDocument();
    expect(within(lista).getByText('Prévia')).toBeInTheDocument();
    expect(within(lista).getAllByRole('button', { name: /^Abrir/ })).toHaveLength(2);
    expect(chamadasA(f, ROTA_HISTORICO)).toBeGreaterThan(0);
  });

  it('"Baixar o PDF" baixa o documento gerado; "Abrir" baixa o do histórico', async () => {
    const f = api({
      'GET /api/visualizacao/documentos/doc-novo/pdf': { status: 200, corpo: {} },
      'GET /api/visualizacao/documentos/doc-velho/pdf': { status: 200, corpo: {} },
    });
    abrir('/efetivo-da-corporacao?dia=2026-12-08');
    await screen.findByText('BARRETO');
    await userEvent.click(screen.getByRole('button', { name: 'Gerar PDF' }));
    const painel = await screen.findByRole('dialog', { name: 'Documento em PDF' });
    await userEvent.click(within(painel).getByRole('button', { name: 'Baixar o PDF' }));
    await waitFor(() => expect(chamadasA(f, 'GET /api/visualizacao/documentos/doc-novo/pdf')).toBe(1));
    await waitFor(() => expect(baixados).toEqual(['efetivo-1a-sb-2026-12-08.pdf']));
    await userEvent.click(within(painel).getByRole('button', { name: 'Abrir Escala JES · dezembro' }));
    await waitFor(() => expect(chamadasA(f, 'GET /api/visualizacao/documentos/doc-velho/pdf')).toBe(1));
  });

  it('no dia sem nada aberto para a pessoa, o botão fica desligado', async () => {
    api();
    abrir('/efetivo-da-corporacao?dia=2026-12-10');
    await screen.findByText('Nenhuma escala da 1ª SB está aberta para você neste dia.');
    expect(screen.getByRole('button', { name: 'Gerar PDF' })).toBeDisabled();
  });

  it('o erro ao gerar aparece e o painel não abre', async () => {
    api({ [ROTA_GERAR]: { status: 400, corpo: { erro: 'Nenhuma escala está aberta para você neste dia.' } } });
    abrir('/efetivo-da-corporacao?dia=2026-12-08');
    await screen.findByText('BARRETO');
    await userEvent.click(screen.getByRole('button', { name: 'Gerar PDF' }));
    expect(await screen.findByText('Nenhuma escala está aberta para você neste dia.')).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'Documento em PDF' })).toBeNull();
  });
});

describe('Gerar PDF na escala aberta', () => {
  it('o clique pede a escala do mês, na unidade do mês, e o painel abre com ela', async () => {
    const f = api({ [ROTA_GERAR]: { status: 201, corpo: DA_ESCALA } });
    abrir('/escalas-da-corporacao/e1?mes=2026-12&unidade=u-1sb');
    await screen.findByText('SD MOTOR'); // 6.160.1: o painel compacto escreve "posto nome"
    await userEvent.click(screen.getByRole('button', { name: 'Gerar PDF' }));
    expect(corpoDoPedido(f)).toEqual({ tipo: 'escala_do_mes', escalaId: 'e1', mes: '2026-12', unidadeId: 'u-1sb' });
    const painel = await screen.findByRole('dialog', { name: 'Documento em PDF' });
    expect(within(within(painel).getByRole('region', { name: 'Documento gerado agora' })).getByText('Escala Ordinária Caruaru · dezembro')).toBeInTheDocument();
  });
});

// 6.161.4 (decisão E, Review Focus 4): quem lê a escala pelo nível de acesso a vê em rascunho, mas o servidor não gera PDF de rascunho: o botão fica desligado, com o motivo ao lado
describe('Gerar PDF na escala aberta em rascunho (6.161.4)', () => {
  const MOTIVO = 'O PDF sai quando a escala sair do rascunho.';
  const comEstado = (estado: 'rascunho' | 'previa' | 'publicada') => api({ 'GET /api/visualizacao/escalas/e1/mes/2026-12': { status: 200, corpo: { ...ESCALA, estado: { estado, emRetificacao: false, em: estado === 'rascunho' ? null : '2026-11-28T15:00:00.000Z', por: null } } } });

  it('em rascunho, o botão está desligado e o texto de apoio diz por quê, ligado ao botão', async () => {
    comEstado('rascunho');
    abrir('/escalas-da-corporacao/e1?mes=2026-12&unidade=u-1sb');
    const texto = await screen.findByText(MOTIVO);
    const botao = screen.getByRole('button', { name: 'Gerar PDF' });
    expect(botao).toBeDisabled();
    expect(botao).toHaveAttribute('aria-describedby', texto.id);
    expect(texto.id).not.toBe('');
  });

  it('na prévia e na publicada, o botão está ligado e o texto não aparece', async () => {
    const { cleanup } = await import('@testing-library/react');
    for (const estado of ['previa', 'publicada'] as const) {
      cleanup();
      comEstado(estado);
      abrir('/escalas-da-corporacao/e1?mes=2026-12&unidade=u-1sb');
      await screen.findByRole('region', { name: 'Dia 1' });
      expect(screen.getByRole('button', { name: 'Gerar PDF' }), estado).toBeEnabled();
      expect(screen.queryByText(MOTIVO), estado).toBeNull();
    }
  });
});
