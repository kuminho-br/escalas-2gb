import type { ConferenciaDoEse, EscalaDoMes, ExportacaoDoEse, ItemDoHistoricoDoEse, LinhaDoEse, LinhaEscala } from 'contratos';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { abrir, chamadasA, corpoEnviado, EU_EXEMPLO, simularApi } from './apoio';

// 6.264.2: a janela "Exportar para o ESE" na Escala do mês (conferência, script, tirar à mão, histórico). Dados fictícios: janeiro de 2027, a escala Ordinário.
// 6.292: sem modo ensaio; "Lançar: o mês inteiro / um dia só".
const MES = '2027-01';
const ORDINARIO: LinhaEscala = { id: 'e1', nome: 'Ordinário', ativa: true, servicos: ['Pronto'], montaBlocosVoluntariado: true, distribuicao: 'pre_escala' };
const escala = (estado: 'rascunho' | 'previa' = 'previa'): EscalaDoMes => ({
  escalaId: 'e1', unidadeId: 'u-1sb', nome: 'Ordinário', mes: MES, dias: [], resumo: { preenchidas: 10, obrigatorias: 10, obrigatoriasVazias: 0 },
  estado: { estado, emRetificacao: false, em: null, por: null }, podePublicar: false, podeAlterarPassado: false, preEscala: { gerados: 10, zerar: { pode: false, motivo: 'Só dá para zerar em rascunho. Esta escala já tem prévia.' } },
});
const conferencia = (extra: Partial<ConferenciaDoEse> = {}): ConferenciaDoEse => ({
  tipo: 'completa', dia: null, incluir: 12, blocos: 3, tirar: 0, anterior: null, avisoDaCompleta: null,
  deFora: [{ motivo: 'funcao', quantidade: 12 }, { motivo: 'categoria', quantidade: 2 }],
  faltando: [{ cadastro: 'servico', id: 's9', nome: 'Saldo de teste', campo: 'Categoria (ESE)', onde: '/servicos/s9' }],
  ...extra,
});
const linha = (extra: Partial<LinhaDoEse> = {}): LinhaDoEse => ({ dia: '2027-01-05', ome: 'OME', pontoBase: 'PB', grupo: 'INCÊNDIO', lancamento: 'UNIDADE TÁTICA DE INCÊNDIO', turno: '1º TURNO - 08:00 às 20:00', categoria: 'PRONTO', funcao: 'MOTORISTA', matricula: '1000011', ...extra });
const exportacao = (extra: Partial<ExportacaoDoEse> = {}): ExportacaoDoEse => ({ id: 'x1', tipo: 'completa', dia: null, em: '2027-01-02T13:00:00.000Z', script: '(async function () { /* script de teste */ })();', incluir: [linha()], tirar: [], ...extra });
const item = (extra: Partial<ItemDoHistoricoDoEse> = {}): ItemDoHistoricoDoEse => ({ id: 'x1', tipo: 'completa', dia: null, em: '2027-01-02T13:00:00.000Z', por: 'SD FULANO', estadoDaEscala: 'previa', incluir: 12, tirar: 0, ...extra });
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
  });

  it('não há modo ensaio: nem a caixa nem o texto, em nenhuma das abas', async () => {
    api({ [`GET ${ESC}/ese/exportacoes`]: { status: 200, corpo: [item()] } });
    abrirTela();
    await userEvent.click(await screen.findByRole('button', { name: 'Exportar para o ESE' }));
    const janela = await screen.findByRole('dialog');
    await within(janela).findByRole('region', { name: 'Conferência' });
    expect(within(janela).queryByRole('checkbox')).toBeNull();
    expect(janela.textContent).not.toMatch(/ensaio/i);
    await userEvent.click(within(janela).getByRole('tab', { name: /Histórico/ }));
    await within(janela).findByRole('button', { name: 'Copiar o script de novo' });
    expect(within(janela).queryByRole('checkbox')).toBeNull();
    expect(janela.textContent).not.toMatch(/ensaio/i);
  });

  it('a primeira vez é a completa; depois de uma exportação, o padrão é só a diferença, e a completa avisa', async () => {
    const f = api({
      [`GET ${ESC}/ese/exportacoes`]: { status: 200, corpo: [item()] },
      [`GET ${ESC}/ese/conferencia`]: { status: 200, corpo: conferencia({ tipo: 'diferenca', incluir: 1, blocos: 1, tirar: 1, deFora: [], faltando: [], anterior: { em: '2027-01-02T13:00:00.000Z', por: 'SD FULANO', tipo: 'completa', dia: null } }) },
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
    api({ [`GET ${ESC}/ese/exportacoes`]: { status: 200, corpo: [item()] }, [`GET ${ESC}/ese/conferencia`]: { status: 200, corpo: conferencia({ avisoDaCompleta: aviso, anterior: { em: '2027-01-02T13:00:00.000Z', por: null, tipo: 'completa', dia: null } }) } });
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

describe('Lançar: o mês inteiro ou um dia só (6.292)', () => {
  const DIA = '2027-01-05';
  const abrirJanela = async () => {
    abrirTela();
    await userEvent.click(await screen.findByRole('button', { name: 'Exportar para o ESE' }));
    return screen.findByRole('dialog');
  };

  it('"O mês inteiro" vem marcado; "Um dia só" mostra o campo do dia, limitado ao mês da escala, e espera a escolha', async () => {
    const f = api();
    const janela = await abrirJanela();
    const lancar = await within(janela).findByRole('group', { name: 'Lançar' });
    expect(within(lancar).getByRole('radio', { name: 'O mês inteiro' })).toBeChecked();
    expect(within(lancar).getByRole('radio', { name: 'Um dia só' })).not.toBeChecked();
    expect(within(janela).queryByLabelText('Dia a lançar')).toBeNull();
    await within(janela).findByRole('region', { name: 'Conferência' });
    const antes = chamadasA(f, `GET ${ESC}/ese/conferencia`);
    await userEvent.click(within(lancar).getByRole('radio', { name: 'Um dia só' }));
    const campo = await within(lancar).findByLabelText('Dia a lançar');
    expect(campo).toHaveAttribute('type', 'date');
    expect(campo).toHaveAttribute('min', '2027-01-01');
    expect(campo).toHaveAttribute('max', '2027-01-31');
    expect(campo).toHaveValue('');
    // sem o dia, não há conferência a mostrar nem o que gerar
    expect(within(janela).queryByRole('region', { name: 'Conferência' })).toBeNull();
    expect(within(janela).getByText('Escolha um dia de janeiro de 2027.')).toBeInTheDocument();
    expect(within(janela).getByRole('button', { name: 'Gerar o script' })).toBeDisabled();
    expect(chamadasA(f, `GET ${ESC}/ese/conferencia`)).toBe(antes);
    // voltar ao mês inteiro tira o campo
    await userEvent.click(within(lancar).getByRole('radio', { name: 'O mês inteiro' }));
    expect(within(janela).queryByLabelText('Dia a lançar')).toBeNull();
    await within(janela).findByRole('region', { name: 'Conferência' });
  });

  it('com um dia escolhido, a conferência e o gerar mandam o dia; a conferência diz o recorte', async () => {
    const f = api({
      [`GET ${ESC}/ese/conferencia`]: { status: 200, corpo: conferencia({ dia: DIA, incluir: 4, blocos: 1 }) },
      [`POST ${ESC}/ese/exportacoes`]: { status: 201, corpo: exportacao({ dia: DIA, incluir: [linha(), linha({ matricula: '1000022' }), linha({ matricula: '1000033' }), linha({ matricula: '1000044' })] }) },
    });
    const janela = await abrirJanela();
    await userEvent.click(await within(janela).findByRole('radio', { name: 'Um dia só' }));
    fireEvent.change(await within(janela).findByLabelText('Dia a lançar'), { target: { value: DIA } });
    const c = await within(janela).findByRole('region', { name: 'Conferência' });
    expect(within(c).getByText('Vão ao ESE: 4 militares em 1 bloco, só o dia 05/01')).toBeInTheDocument();
    await waitFor(() => expect(f.mock.calls.some(([u]) => String(u).includes(`/ese/conferencia?`) && String(u).includes(`dia=${DIA}`))).toBe(true));
    await userEvent.click(within(janela).getByRole('button', { name: 'Gerar o script' }));
    await waitFor(() => expect(corpoEnviado(f, `POST ${ESC}/ese/exportacoes`)).toEqual({ tipo: 'completa', dia: DIA }));
    expect(await within(janela).findByText('Exportação completa gravada: 4 militares a incluir, só o dia 05/01.')).toBeInTheDocument();
  });

  it('o mês inteiro não manda `dia` na conferência; o dia volta a ser pedido ao mudar', async () => {
    const f = api();
    const janela = await abrirJanela();
    await within(janela).findByRole('region', { name: 'Conferência' });
    expect(f.mock.calls.some(([u]) => String(u).includes('/ese/conferencia') && String(u).includes('dia='))).toBe(false);
    await userEvent.click(within(janela).getByRole('radio', { name: 'Um dia só' }));
    const campo = await within(janela).findByLabelText('Dia a lançar');
    fireEvent.change(campo, { target: { value: DIA } });
    await waitFor(() => expect(f.mock.calls.some(([u]) => String(u).includes(`dia=${DIA}`))).toBe(true));
    fireEvent.change(campo, { target: { value: '2027-01-06' } });
    await waitFor(() => expect(f.mock.calls.some(([u]) => String(u).includes('dia=2027-01-06'))).toBe(true));
  });

  it('um dia de outro mês digitado à mão não vai ao servidor: a tela pede um dia do mês', async () => {
    const f = api();
    const janela = await abrirJanela();
    await userEvent.click(await within(janela).findByRole('radio', { name: 'Um dia só' }));
    fireEvent.change(await within(janela).findByLabelText('Dia a lançar'), { target: { value: '2027-02-03' } });
    expect(await within(janela).findByText('Escolha um dia do mês da escala.')).toBeInTheDocument();
    expect(within(janela).getByRole('button', { name: 'Gerar o script' })).toBeDisabled();
    expect(f.mock.calls.some(([u]) => String(u).includes('dia=2027-02-03'))).toBe(false);
  });

  it('a diferença de um dia: o padrão segue o que já cobriu aquele dia (um dia exportado antes, ou o mês inteiro)', async () => {
    api({
      [`GET ${ESC}/ese/exportacoes`]: { status: 200, corpo: [item({ dia: '2027-01-05' })] },
      [`GET ${ESC}/ese/conferencia`]: { status: 200, corpo: conferencia() },
    });
    const janela = await abrirJanela();
    // o mês inteiro: já houve exportação, o padrão é só a diferença
    await waitFor(() => expect(within(janela).getByRole('radio', { name: /Só a diferença/ })).toBeChecked());
    await userEvent.click(within(janela).getByRole('radio', { name: 'Um dia só' }));
    // outro dia: nada o cobriu, o padrão volta a ser a completa
    fireEvent.change(await within(janela).findByLabelText('Dia a lançar'), { target: { value: '2027-01-06' } });
    await waitFor(() => expect(within(janela).getByRole('radio', { name: /^Completa/ })).toBeChecked());
    // o dia que a exportação cobriu: a diferença
    fireEvent.change(within(janela).getByLabelText('Dia a lançar'), { target: { value: '2027-01-05' } });
    await waitFor(() => expect(within(janela).getByRole('radio', { name: /Só a diferença/ })).toBeChecked());
  });

  it('a última exportação, na conferência de um dia, diz o dia dela', async () => {
    api({
      [`GET ${ESC}/ese/exportacoes`]: { status: 200, corpo: [item({ dia: DIA })] },
      [`GET ${ESC}/ese/conferencia`]: { status: 200, corpo: conferencia({ tipo: 'diferenca', dia: DIA, incluir: 1, blocos: 1, tirar: 1, deFora: [], faltando: [], anterior: { em: '2027-01-02T13:00:00.000Z', por: 'SD FULANO', tipo: 'completa', dia: DIA } }) },
    });
    const janela = await abrirJanela();
    expect(await within(janela).findByText(/Última exportação: .* por SD FULANO \(completa, só o dia 05\/01\)/)).toBeInTheDocument();
    expect(await within(janela).findByText('Incluir: 1 · Tirar à mão: 1 · só o dia 05/01')).toBeInTheDocument();
  });
});

describe('o script', () => {
  it('"Gerar o script" manda o tipo e o recorte, mostra o texto, e "Copiar o script" chama o clipboard', async () => {
    const escrever = vi.fn(async () => undefined);
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText: escrever } });
    const f = api({ [`POST ${ESC}/ese/exportacoes`]: { status: 201, corpo: exportacao() } });
    abrirTela();
    await userEvent.click(await screen.findByRole('button', { name: 'Exportar para o ESE' }));
    const janela = await screen.findByRole('dialog');
    await within(janela).findByRole('region', { name: 'Conferência' });
    await userEvent.click(within(janela).getByRole('button', { name: 'Gerar o script' }));
    await waitFor(() => expect(corpoEnviado(f, `POST ${ESC}/ese/exportacoes`)).toEqual({ tipo: 'completa', dia: null }));
    const area = await within(janela).findByRole('textbox', { name: 'Script' });
    expect(area).toHaveValue('(async function () { /* script de teste */ })();');
    expect(area).toHaveAttribute('readonly');
    expect(within(janela).getByText('Exportação completa gravada: 1 militar a incluir, o mês inteiro.')).toBeInTheDocument();
    await userEvent.click(within(janela).getByRole('button', { name: 'Copiar o script' }));
    expect(escrever).toHaveBeenCalledWith('(async function () { /* script de teste */ })();');
  });

  it('os passos curtos falam da grade de escalas do ESE e do allow pasting no Firefox', async () => {
    api({ [`POST ${ESC}/ese/exportacoes`]: { status: 201, corpo: exportacao() } });
    abrirTela();
    await userEvent.click(await screen.findByRole('button', { name: 'Exportar para o ESE' }));
    const janela = await screen.findByRole('dialog');
    await within(janela).findByRole('region', { name: 'Conferência' });
    await userEvent.click(within(janela).getByRole('button', { name: 'Gerar o script' }));
    await within(janela).findByRole('textbox', { name: 'Script' });
    const passos = within(janela).getAllByRole('listitem').map((li) => li.textContent);
    expect(passos).toEqual([
      'No ESE, abra a grade de escalas.',
      'Abra o Console (F12).',
      'Na primeira vez, digite allow pasting (Firefox) ou permitir colar (Chrome).',
      'Cole o script e aperte Enter.',
    ]);
    expect(janela.textContent).not.toMatch(/ensaio/i);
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
      [`GET ${ESC}/ese/exportacoes`]: { status: 200, corpo: [item({ id: 'x2', tipo: 'diferenca', dia: '2027-01-05', incluir: 3, tirar: 1 }), item()] },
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
    // lê a exportação gravada, sem pergunta de ensaio, e não grava outra
    expect(f.mock.calls.some(([u]) => String(u).endsWith('/api/ese/exportacoes/x2'))).toBe(true);
    expect(chamadasA(f, `POST ${ESC}/ese/exportacoes`)).toBe(0);
  });

  it('o histórico mostra o recorte de cada exportação: "só o dia 05/01" ou "mês inteiro"', async () => {
    api({ [`GET ${ESC}/ese/exportacoes`]: { status: 200, corpo: [item({ id: 'x2', tipo: 'diferenca', dia: '2027-01-05' }), item()] } });
    abrirTela();
    await userEvent.click(await screen.findByRole('button', { name: 'Exportar para o ESE' }));
    const janela = await screen.findByRole('dialog');
    await userEvent.click(await within(janela).findByRole('tab', { name: /Histórico/ }));
    const linhas = await within(janela).findAllByRole('row');
    expect(within(linhas[1]!).getByText('só o dia 05/01')).toBeInTheDocument();
    expect(within(linhas[2]!).getByText('mês inteiro')).toBeInTheDocument();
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
      [`GET ${ESC}/ese/conferencia`]: { status: 200, corpo: conferencia({ tipo: 'diferenca', incluir: 1, blocos: 1, tirar: 0, deFora: [], faltando: [], anterior: { em: '2027-01-02T13:00:00.000Z', por: 'SD FULANO', tipo: 'completa', dia: null } }) },
    });
    abrirTela();
    await userEvent.click(await screen.findByRole('button', { name: 'Exportar para o ESE' }));
    const janela = await screen.findByRole('dialog');
    expect(await within(janela).findByText(/Se o script dela parou no meio, copie o mesmo script no Histórico/)).toBeInTheDocument();
  });
});
