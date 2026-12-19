import type { ConferenciaDoEse, EscalaDoMes, ExportacaoDoEse, ItemDoHistoricoDoEse, LinhaDoEse, LinhaEscala } from 'contratos';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { abrir, chamadasA, corpoEnviado, EU_EXEMPLO, simularApi } from './apoio';

// 6.264.2: a janela "Exportar para o ESE" na Escala do mês (conferência, script, tirar à mão, histórico). Dados fictícios: janeiro de 2027, a escala Ordinário.
const MES = '2027-01';
const ORDINARIO: LinhaEscala = { id: 'e1', nome: 'Ordinário', ativa: true, servicos: ['Pronto'], montaBlocosVoluntariado: true, distribuicao: 'pre_escala' };
const escala = (estado: 'rascunho' | 'previa' = 'previa'): EscalaDoMes => ({
  escalaId: 'e1', unidadeId: 'u-1sb', nome: 'Ordinário', mes: MES, dias: [], resumo: { preenchidas: 10, obrigatorias: 10, obrigatoriasVazias: 0 },
  estado: { estado, emRetificacao: false, em: null, por: null }, podePublicar: false, podeAlterarPassado: false, preEscala: { gerados: 10, zerar: { pode: false, motivo: 'Só dá para zerar em rascunho. Esta escala já tem prévia.' } },
});
const conferencia = (extra: Partial<ConferenciaDoEse> = {}): ConferenciaDoEse => ({
  tipo: 'completa', incluir: 12, blocos: 3, tirar: 0, anterior: null, avisoDaCompleta: null,
  deFora: [{ motivo: 'funcao', quantidade: 12 }, { motivo: 'categoria', quantidade: 2 }],
  faltando: [{ cadastro: 'servico', id: 's9', nome: 'Saldo de teste', campo: 'Categoria (ESE)', onde: '/servicos/s9' }],
  ...extra,
});
const linha = (extra: Partial<LinhaDoEse> = {}): LinhaDoEse => ({ dia: '2027-01-05', ome: 'OME', pontoBase: 'PB', grupo: 'INCÊNDIO', lancamento: 'UNIDADE TÁTICA DE INCÊNDIO', turno: '1º TURNO - 08:00 às 20:00', categoria: 'PRONTO', funcao: 'MOTORISTA', matricula: '1000011', ...extra });
const exportacao = (extra: Partial<ExportacaoDoEse> = {}): ExportacaoDoEse => ({ id: 'x1', tipo: 'completa', em: '2027-01-02T13:00:00.000Z', gravada: true, script: '(async function () { /* script de teste */ })();', incluir: [linha()], tirar: [], ...extra });
const item = (extra: Partial<ItemDoHistoricoDoEse> = {}): ItemDoHistoricoDoEse => ({ id: 'x1', tipo: 'completa', em: '2027-01-02T13:00:00.000Z', por: 'SD FULANO', estadoDaEscala: 'previa', incluir: 12, tirar: 0, ...extra });
const ESC = `/api/escalas/e1/mes/${MES}`;

function api(extra: Parameters<typeof simularApi>[0] = {}, eu: typeof EU_EXEMPLO = EU_EXEMPLO, estado: 'rascunho' | 'previa' = 'previa') {
  return simularApi({
    '/api/eu': { status: 200, corpo: eu },
    'GET /api/unidades/u-1sb/escalas': { status: 200, corpo: [ORDINARIO] },
    [`GET ${ESC}`]: { status: 200, corpo: escala(estado) },
    [`GET ${ESC}/ese/exportacoes`]: { status: 200, corpo: [] },
    [`GET ${ESC}/ese/conferencia`]: { status: 200, corpo: conferencia() },
    ...extra,
  });
}
const abrirTela = () => abrir(`/escala-do-mes?mes=${MES}`);
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('o botão "Exportar para o ESE"', () => {
  it('no rascunho fica desligado, com o motivo numa linha abaixo; na prévia liga', async () => {
    api({}, EU_EXEMPLO, 'rascunho');
    abrirTela();
    const botao = await screen.findByRole('button', { name: 'Exportar para o ESE' });
    await screen.findByText('Lance a prévia antes de exportar para o ESE.');
    expect(botao).toBeDisabled();
    expect(botao).toHaveAccessibleDescription('Lance a prévia antes de exportar para o ESE.');
    cleanup();
    api();
    abrirTela();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Exportar para o ESE' })).toBeEnabled());
    expect(screen.queryByText('Lance a prévia antes de exportar para o ESE.')).toBeNull();
  });

  it('quem só consulta não vê o botão; vê o link das exportações só quando houver alguma', async () => {
    const SO_CONSULTA = { ...EU_EXEMPLO, papeis: [], unidades: [], unidadesSoConsulta: [{ id: 'u-1sb', sigla: '1ª SB', caminho: ['CBMPE', 'DGO', 'DInter/1', '2º GB', '1ª SB'], nivel: 4, tipo: 'secao', maeId: null }] };
    api({}, SO_CONSULTA);
    abrirTela();
    await screen.findByRole('button', { name: 'Ocultar guarnições completas' });
    expect(screen.queryByRole('button', { name: 'Exportar para o ESE' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Exportações para o ESE' })).toBeNull();
    cleanup();
    api({ [`GET ${ESC}/ese/exportacoes`]: { status: 200, corpo: [item()] } }, SO_CONSULTA);
    abrirTela();
    await userEvent.click(await screen.findByRole('button', { name: 'Exportações para o ESE' }));
    const janela = await screen.findByRole('dialog', { name: 'Exportações para o ESE' });
    expect(within(janela).getByText('SD FULANO')).toBeInTheDocument();
    expect(within(janela).queryByRole('button', { name: 'Copiar o script de novo' })).toBeNull();
    expect(within(janela).queryByRole('tab', { name: 'Exportar' })).toBeNull();
  });
});

describe('a conferência', () => {
  it('mostra quanto vai, o que fica de fora por motivo e o que falta marcar, com o link do cadastro', async () => {
    api();
    abrirTela();
    await userEvent.click(await screen.findByRole('button', { name: 'Exportar para o ESE' }));
    const janela = await screen.findByRole('dialog', { name: 'Exportar para o ESE' });
    const c = await within(janela).findByRole('region', { name: 'Conferência' });
    expect(within(c).getByText('Vão ao ESE: 12 militares em 3 blocos')).toBeInTheDocument();
    expect(within(c).getByText('Ficam de fora: 14')).toBeInTheDocument();
    expect(within(c).getByText('12 sem função do ESE na guarnição')).toBeInTheDocument();
    expect(within(c).getByText('2 sem categoria do ESE no serviço')).toBeInTheDocument();
    expect(within(c).getByRole('link', { name: 'Marcar Categoria (ESE) de Saldo de teste' })).toHaveAttribute('href', '/servicos/s9');
    // o modo ensaio vem ligado
    expect(within(janela).getByRole('checkbox', { name: /Modo ensaio/ })).toBeChecked();
  });

  it('a primeira vez é a completa; depois de uma exportação, o padrão é só a diferença, e a completa avisa', async () => {
    const f = api({
      [`GET ${ESC}/ese/exportacoes`]: { status: 200, corpo: [item()] },
      [`GET ${ESC}/ese/conferencia`]: { status: 200, corpo: conferencia({ tipo: 'diferenca', incluir: 1, blocos: 1, tirar: 1, deFora: [], faltando: [], anterior: { em: '2027-01-02T13:00:00.000Z', por: 'SD FULANO', tipo: 'completa' } }) },
    });
    abrirTela();
    await userEvent.click(await screen.findByRole('button', { name: 'Exportar para o ESE' }));
    const janela = await screen.findByRole('dialog');
    const diferenca = await within(janela).findByRole('radio', { name: /Só a diferença/ });
    await waitFor(() => expect(diferenca).toBeChecked());
    expect(await within(janela).findByText('Incluir: 1 · Tirar à mão: 1')).toBeInTheDocument();
    expect(within(janela).getByText(/Última exportação: .* por SD FULANO \(completa\)/)).toBeInTheDocument();
    expect(f.mock.calls.some(([u]) => String(u).includes('tipo=diferenca'))).toBe(true);
  });

  it('o aviso da completa depois de outra aparece, e deixa gerar', async () => {
    const aviso = 'O ESE já recebeu esta escala em 02/01/2027. A completa lança tudo de novo e pode repetir militares no ESE: prefira Só a diferença.';
    api({ [`GET ${ESC}/ese/exportacoes`]: { status: 200, corpo: [item()] }, [`GET ${ESC}/ese/conferencia`]: { status: 200, corpo: conferencia({ avisoDaCompleta: aviso, anterior: { em: '2027-01-02T13:00:00.000Z', por: null, tipo: 'completa' } }) } });
    abrirTela();
    await userEvent.click(await screen.findByRole('button', { name: 'Exportar para o ESE' }));
    const janela = await screen.findByRole('dialog');
    await userEvent.click(await within(janela).findByRole('radio', { name: /^Completa/ }));
    expect(await within(janela).findByText(aviso)).toBeInTheDocument();
    expect(within(janela).getByRole('button', { name: 'Gerar o script' })).toBeEnabled();
  });

  it('sem nada a incluir nem a tirar, o botão fica desligado e diz por quê', async () => {
    api({ [`GET ${ESC}/ese/conferencia`]: { status: 200, corpo: conferencia({ incluir: 0, blocos: 0, deFora: [{ motivo: 'ponto_base', quantidade: 3 }] }) } });
    abrirTela();
    await userEvent.click(await screen.findByRole('button', { name: 'Exportar para o ESE' }));
    const janela = await screen.findByRole('dialog');
    const gerar = await within(janela).findByRole('button', { name: 'Gerar o script' });
    await waitFor(() => expect(gerar).toBeDisabled());
    expect(await within(janela).findByText('Nenhuma linha da escala vai ao ESE. Veja o que falta marcar.')).toBeInTheDocument();
  });
});

describe('o script', () => {
  it('"Gerar o script" manda o tipo e o ensaio, mostra o texto, e "Copiar o script" chama o clipboard', async () => {
    const escrever = vi.fn(async () => undefined);
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText: escrever } });
    const f = api({ [`POST ${ESC}/ese/exportacoes`]: { status: 201, corpo: exportacao() } });
    abrirTela();
    await userEvent.click(await screen.findByRole('button', { name: 'Exportar para o ESE' }));
    const janela = await screen.findByRole('dialog');
    await within(janela).findByRole('region', { name: 'Conferência' });
    await userEvent.click(within(janela).getByRole('button', { name: 'Gerar o script' }));
    await waitFor(() => expect(corpoEnviado(f, `POST ${ESC}/ese/exportacoes`)).toEqual({ tipo: 'completa', ensaio: true }));
    const area = await within(janela).findByRole('textbox', { name: 'Script' });
    expect(area).toHaveValue('(async function () { /* script de teste */ })();');
    expect(area).toHaveAttribute('readonly');
    expect(within(janela).getByText(/permitir colar/)).toBeInTheDocument();
    await userEvent.click(within(janela).getByRole('button', { name: 'Copiar o script' }));
    expect(escrever).toHaveBeenCalledWith('(async function () { /* script de teste */ })();');
  });

  it('o ensaio desligado vai ao servidor como ensaio: false', async () => {
    const f = api({ [`POST ${ESC}/ese/exportacoes`]: { status: 201, corpo: exportacao() } });
    abrirTela();
    await userEvent.click(await screen.findByRole('button', { name: 'Exportar para o ESE' }));
    const janela = await screen.findByRole('dialog');
    await within(janela).findByRole('region', { name: 'Conferência' });
    await userEvent.click(within(janela).getByRole('checkbox', { name: /Modo ensaio/ }));
    await userEvent.click(within(janela).getByRole('button', { name: 'Gerar o script' }));
    await waitFor(() => expect(corpoEnviado(f, `POST ${ESC}/ese/exportacoes`)).toEqual({ tipo: 'completa', ensaio: false }));
  });

  it('a diferença mostra a tabela "Tirar à mão no ESE", com o lembrete de que o script não exclui', async () => {
    api({
      [`GET ${ESC}/ese/exportacoes`]: { status: 200, corpo: [item()] },
      [`GET ${ESC}/ese/conferencia`]: { status: 200, corpo: conferencia({ tipo: 'diferenca', incluir: 1, blocos: 1, tirar: 1, deFora: [], faltando: [] }) },
      [`POST ${ESC}/ese/exportacoes`]: { status: 201, corpo: exportacao({ tipo: 'diferenca', tirar: [linha({ matricula: '1000099', funcao: 'CHEFE DE GRUPO' })] }) },
    });
    abrirTela();
    await userEvent.click(await screen.findByRole('button', { name: 'Exportar para o ESE' }));
    const janela = await screen.findByRole('dialog');
    await userEvent.click(await within(janela).findByRole('button', { name: 'Gerar o script' }));
    const tabela = await within(janela).findByRole('region', { name: 'Tirar à mão no ESE' });
    expect(within(tabela).getByText(/O script nunca exclui nada\. Tire estas linhas no ESE\. A próxima diferença conta que elas foram tiradas\./)).toBeInTheDocument();
    const celulas = within(tabela).getAllByRole('cell').map((c) => c.textContent);
    expect(celulas).toEqual(['05/01', '1º TURNO - 08:00 às 20:00', 'INCÊNDIO › UNIDADE TÁTICA DE INCÊNDIO', 'CHEFE DE GRUPO', '1000099']);
  });

  it('a recusa do servidor aparece (o rascunho, ou nada mudou) e não mostra script', async () => {
    api({ [`POST ${ESC}/ese/exportacoes`]: { status: 409, corpo: { erro: 'Nada mudou desde a última exportação.' } } });
    abrirTela();
    await userEvent.click(await screen.findByRole('button', { name: 'Exportar para o ESE' }));
    const janela = await screen.findByRole('dialog');
    await within(janela).findByRole('region', { name: 'Conferência' });
    await userEvent.click(within(janela).getByRole('button', { name: 'Gerar o script' }));
    expect(await within(janela).findByRole('alert')).toHaveTextContent('Nada mudou desde a última exportação.');
    expect(within(janela).queryByRole('textbox', { name: 'Script' })).toBeNull();
  });
});

describe('o histórico', () => {
  it('lista data, quem, tipo, estado, incluídos e tirados; "Copiar o script de novo" lê a exportação e copia', async () => {
    const escrever = vi.fn(async () => undefined);
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText: escrever } });
    const f = api({
      [`GET ${ESC}/ese/exportacoes`]: { status: 200, corpo: [item({ id: 'x2', tipo: 'diferenca', incluir: 3, tirar: 1 }), item()] },
      'GET /api/ese/exportacoes/x2': { status: 200, corpo: exportacao({ id: 'x2', script: 'SCRIPT DO X2' }) },
    });
    abrirTela();
    await userEvent.click(await screen.findByRole('button', { name: 'Exportar para o ESE' }));
    const janela = await screen.findByRole('dialog');
    await userEvent.click(await within(janela).findByRole('tab', { name: /Histórico/ }));
    const linhas = await within(janela).findAllByRole('row');
    expect(within(linhas[1]!).getByText('Só a diferença')).toBeInTheDocument();
    expect(within(linhas[1]!).getAllByText('SD FULANO')).toHaveLength(1);
    expect(within(linhas[2]!).getByText('Completa')).toBeInTheDocument();
    await userEvent.click(within(linhas[1]!).getByRole('button', { name: 'Copiar o script de novo' }));
    await waitFor(() => expect(escrever).toHaveBeenCalledWith('SCRIPT DO X2'));
    // o modo ensaio da cópia segue a caixa: ligada por padrão
    expect(f.mock.calls.some(([u]) => String(u).endsWith('/api/ese/exportacoes/x2'))).toBe(true);
    await userEvent.click(within(janela).getByRole('checkbox', { name: 'Copiar com o modo ensaio ligado' }));
    await userEvent.click(within(linhas[1]!).getByRole('button', { name: 'Copiar o script de novo' }));
    await waitFor(() => expect(f.mock.calls.some(([u]) => String(u).endsWith('/api/ese/exportacoes/x2?ensaio=nao'))).toBe(true));
    expect(chamadasA(f, `POST ${ESC}/ese/exportacoes`)).toBe(0);
  });

  it('se o navegador não deixa copiar, o script aparece numa caixa (gerar de novo gravaria outra exportação)', async () => {
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText: vi.fn(async () => { throw new DOMException('negado', 'NotAllowedError'); }) } });
    const f = api({
      [`GET ${ESC}/ese/exportacoes`]: { status: 200, corpo: [item()] },
      'GET /api/ese/exportacoes/x1': { status: 200, corpo: exportacao({ script: 'SCRIPT DO X1' }) },
    });
    abrirTela();
    await userEvent.click(await screen.findByRole('button', { name: 'Exportar para o ESE' }));
    const janela = await screen.findByRole('dialog');
    await userEvent.click(await within(janela).findByRole('tab', { name: /Histórico/ }));
    await userEvent.click(await within(janela).findByRole('button', { name: 'Copiar o script de novo' }));
    expect(await within(janela).findByRole('textbox', { name: 'Script' })).toHaveValue('SCRIPT DO X1');
    expect(chamadasA(f, `POST ${ESC}/ese/exportacoes`)).toBe(0);
  });

  it('a conferência lembra que, se o script parou no meio, se copia o mesmo script no Histórico', async () => {
    api({
      [`GET ${ESC}/ese/exportacoes`]: { status: 200, corpo: [item()] },
      [`GET ${ESC}/ese/conferencia`]: { status: 200, corpo: conferencia({ tipo: 'diferenca', incluir: 1, blocos: 1, tirar: 0, deFora: [], faltando: [], anterior: { em: '2027-01-02T13:00:00.000Z', por: 'SD FULANO', tipo: 'completa' } }) },
    });
    abrirTela();
    await userEvent.click(await screen.findByRole('button', { name: 'Exportar para o ESE' }));
    const janela = await screen.findByRole('dialog');
    expect(await within(janela).findByText(/Se o script dela parou no meio, copie o mesmo script no Histórico/)).toBeInTheDocument();
  });
});
