import { CAMPOS_DA_EXPORTACAO_DAS_COTAS, type Cota } from 'contratos';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { abrir, EU_EXEMPLO, simularApi } from './apoio';

// 6.179: o botão "Exportar" da tela Cotas e a janela dos campos. Dados fictícios (D7), dezembro de 2026.
const MES = '2026-12';
const cota = (c: Partial<Cota>): Cota => ({ id: 'c1', mes: MES, servicoId: 'sv-jes', quantidade: 30, prioridade: 1, servico: 'JES', cor: '#6E56A8', distribuidas: 12, usadaPeloSeguinte: 0, dias: [], acumula: true, sobra: null, disponivel: c.quantidade ?? 30, ...c });
const COTAS: Cota[] = [cota({}), cota({ id: 'c2', servicoId: 'sv-pe', servico: 'PE Seguro', cor: '#3C5F9C', quantidade: 10, prioridade: 2, distribuidas: 13 })];
const EXPORTAR = '/api/unidades/u-1sb/cotas/exportar';
const SO_CONSULTA = { ...EU_EXEMPLO, unidadesSoConsulta: EU_EXEMPLO.unidades };
const PADRAO_A = ['POSTO/GRAD', 'MATRÍCULA', 'NOME COMPLETO', 'LOTAÇÃO', 'SERVIÇO', 'INÍCIO', 'TÉRMINO', 'QT. COTAS', 'AFASTADO NO DIA'];
const PADRAO_B = ['POSTO/GRAD', 'MATRÍCULA', 'NOME COMPLETO', 'LOTAÇÃO', 'SERVIÇO', 'TOTAL DE COTAS', 'SERVIÇOS'];
// a linha por militar em cada dia (6.235): Militar, Serviço e Dia, com a DATA marcada ao escolher a forma
const PADRAO_C = ['POSTO/GRAD', 'MATRÍCULA', 'NOME COMPLETO', 'LOTAÇÃO', 'SERVIÇO', 'DATA', 'QT. COTAS', 'AFASTADO NO DIA'];
const NOTA_MILITAR = 'Na linha por militar em cada cota, a data e o turno variam: saem o total de cotas e o número de serviços.';
const NOTA_SERVICO = 'O total de cotas e o número de serviços só saem na linha por militar em cada cota.';
const NOTA_DIA = 'Na linha por militar em cada dia, o turno varia e as somas são do mês: saem a data e as cotas do dia.';

function api(cotas: Cota[] = COTAS, eu: unknown = EU_EXEMPLO, exportada: { status: number; corpo?: unknown } = { status: 200 }, abaixo: unknown[] = []) {
  const f = simularApi({
    '/api/eu': { status: 200, corpo: eu },
    'GET /api/unidades/u-1sb/cotas': { status: 200, corpo: cotas },
    'GET /api/unidades/u-1sb/cotas/abaixo': { status: 200, corpo: abaixo },
    'GET /api/unidades/u-1sb/servicos': { status: 200, corpo: [] },
  });
  const padrao = f.getMockImplementation()!;
  f.mockImplementation(async (entrada, init) => {
    if (String(entrada).endsWith(EXPORTAR)) {
      if (exportada.status !== 200) return new Response(JSON.stringify(exportada.corpo), { status: exportada.status, headers: { 'Content-Type': 'application/json' } });
      return new Response(new Uint8Array([80, 75, 3, 4]), { status: 200, headers: { 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' } });
    }
    return padrao(entrada, init);
  });
  return f;
}
const corpoExportado = (f: ReturnType<typeof simularApi>) => {
  const c = f.mock.calls.find(([e, i]) => String(e).endsWith(EXPORTAR) && i?.method === 'POST');
  return c ? JSON.parse(String(c[1]!.body)) : undefined;
};
const abrirJanela = async () => {
  await screen.findByText('PE Seguro');
  await userEvent.click(screen.getByRole('button', { name: 'Exportar' }));
  return screen.findByRole('dialog', { name: 'Exportar as cotas de dezembro de 2026' });
};
const grupo = (d: HTMLElement, nome: string) => within(d).getByRole('button', { name: new RegExp(`^${nome}\\b`) });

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

describe('o botão Exportar', () => {
  it('fica na tela Cotas, ao lado de "Copiar cotas de novembro"; sem cota no mês, desligado, com a dica "Não há cotas neste mês."', async () => {
    api([]);
    abrir(`/cotas?mes=${MES}`);
    const botao = await screen.findByRole('button', { name: 'Exportar' });
    expect(screen.getAllByRole('button', { name: 'Copiar cotas de novembro' }).length).toBeGreaterThan(0);
    await waitFor(() => expect(screen.getByText(/Nenhuma cota em dezembro de 2026/)).toBeInTheDocument());
    expect(botao).toBeDisabled();
    expect(botao).toHaveAttribute('title', 'Não há cotas neste mês.');
  });

  it('com cotas no mês, liga; quem só consulta também o vê (e não vê os botões de gravar)', async () => {
    api(COTAS, SO_CONSULTA);
    abrir(`/cotas?mes=${MES}`);
    await screen.findByText('PE Seguro');
    expect(screen.getByRole('button', { name: 'Exportar' })).toBeEnabled();
    expect(screen.queryByRole('button', { name: /^Copiar cotas de/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Adicionar cota' })).toBeNull();
  });
});

describe('a janela', () => {
  it('abre com o título do mês, a forma "Uma linha por serviço prestado" marcada, todas as cotas marcadas e os campos da planilha do PJES', async () => {
    const f = api();
    abrir(`/cotas?mes=${MES}`);
    const d = await abrirJanela();
    expect(within(d).getByRole('radio', { name: 'Uma linha por serviço prestado' })).toBeChecked();
    expect(within(d).getByRole('radio', { name: 'Uma linha por militar em cada cota' })).not.toBeChecked();
    expect(within(d).getByRole('radio', { name: 'Uma linha por militar em cada dia' })).not.toBeChecked();
    expect(within(d).getByRole('checkbox', { name: /JES/ })).toBeChecked();
    expect(within(d).getByRole('checkbox', { name: /PE Seguro/ })).toBeChecked();
    await userEvent.click(within(d).getByRole('button', { name: 'Baixar planilha' }));
    await waitFor(() => expect(corpoExportado(f)).toBeDefined());
    expect(corpoExportado(f)).toEqual({ mes: MES, forma: 'servico', servicoIds: ['sv-jes', 'sv-pe'], colunas: PADRAO_A });
  });

  it('cada grupo diz no título quantos campos estão marcados, abre e fecha, e marcar o CPF o acrescenta ao pedido', async () => {
    const f = api();
    abrir(`/cotas?mes=${MES}`);
    const d = await abrirJanela();
    const total = CAMPOS_DA_EXPORTACAO_DAS_COTAS.filter((c) => c.grupo === 'militar').length;
    expect(grupo(d, 'Militar')).toHaveTextContent(`Militar (4 de ${total})`);
    expect(grupo(d, 'Serviço')).toHaveTextContent('Serviço (1 de 3)');
    expect(grupo(d, 'Turno')).toHaveTextContent('Turno (2 de 4)');
    expect(grupo(d, 'Dia')).toHaveTextContent('Dia (2 de 3)');
    // fechado: as caixas do grupo não estão na janela; aberto, estão
    expect(grupo(d, 'Militar')).toHaveAttribute('aria-expanded', 'false');
    expect(within(d).queryByRole('checkbox', { name: 'CPF' })).toBeNull();
    await userEvent.click(grupo(d, 'Militar'));
    expect(grupo(d, 'Militar')).toHaveAttribute('aria-expanded', 'true');
    await userEvent.click(within(d).getByRole('checkbox', { name: 'CPF' }));
    expect(grupo(d, 'Militar')).toHaveTextContent(`Militar (5 de ${total})`);
    await userEvent.click(grupo(d, 'Militar'));
    expect(within(d).queryByRole('checkbox', { name: 'CPF' })).toBeNull();
    await userEvent.click(within(d).getByRole('button', { name: 'Baixar planilha' }));
    await waitFor(() => expect(corpoExportado(f)).toBeDefined());
    const { colunas } = corpoExportado(f);
    expect(colunas).toContain('CPF');
    // na ordem dos campos, e não na ordem em que foi marcado: o CPF vem antes da lotação
    expect(colunas.indexOf('CPF')).toBeLessThan(colunas.indexOf('LOTAÇÃO'));
    expect(colunas).toEqual(CAMPOS_DA_EXPORTACAO_DAS_COTAS.map((c) => c.rotulo).filter((r) => [...PADRAO_A, 'CPF'].includes(r)));
  });
});

describe('o botão de cada grupo de campos (6.179.1)', () => {
  it('aponta para o painel só quando ele está aberto: fechado, sem aria-controls; aberto, com o id do painel, que está na janela', async () => {
    api();
    abrir(`/cotas?mes=${MES}`);
    const d = await abrirJanela();
    expect(grupo(d, 'Militar')).not.toHaveAttribute('aria-controls');
    await userEvent.click(grupo(d, 'Militar'));
    const id = grupo(d, 'Militar').getAttribute('aria-controls');
    expect(id).toBeTruthy();
    const painel = document.getElementById(id!);
    expect(painel).not.toBeNull();
    expect(d.contains(painel)).toBe(true);
    await userEvent.click(grupo(d, 'Militar'));
    expect(grupo(d, 'Militar')).not.toHaveAttribute('aria-controls');
    expect(document.getElementById(id!)).toBeNull();
  });
});

describe('a linha por militar em cada cota', () => {
  it('desliga as caixas de Turno e de Dia e mostra a nota; o grupo Soma fica ligado; o pedido não leva campo de Turno nem de Dia', async () => {
    const f = api();
    abrir(`/cotas?mes=${MES}`);
    const d = await abrirJanela();
    expect(within(d).queryByText(NOTA_MILITAR)).toBeNull();
    await userEvent.click(within(d).getByRole('radio', { name: 'Uma linha por militar em cada cota' }));
    expect(within(d).getByText(NOTA_MILITAR)).toBeInTheDocument();
    for (const g of ['Turno', 'Dia']) {
      await userEvent.click(grupo(d, g));
      for (const caixa of within(d).getAllByRole('checkbox').filter((c) => ['INÍCIO', 'TÉRMINO', 'TURNO', 'HORAS', 'DATA', 'QT. COTAS', 'AFASTADO NO DIA'].includes(c.parentElement!.textContent!.trim()))) expect(caixa).toBeDisabled();
    }
    await userEvent.click(grupo(d, 'Soma'));
    expect(within(d).getByRole('checkbox', { name: 'TOTAL DE COTAS' })).toBeEnabled();
    expect(within(d).getByRole('checkbox', { name: 'TOTAL DE COTAS' })).toBeChecked();
    expect(within(d).getByRole('checkbox', { name: 'SERVIÇOS' })).toBeChecked();
    await userEvent.click(within(d).getByRole('button', { name: 'Baixar planilha' }));
    await waitFor(() => expect(corpoExportado(f)).toBeDefined());
    expect(corpoExportado(f)).toEqual({ mes: MES, forma: 'militar', servicoIds: ['sv-jes', 'sv-pe'], colunas: PADRAO_B });
  });

  it('na linha por serviço o grupo Soma fica desligado, com a frase; voltar à linha por serviço devolve as marcas de Turno e de Dia', async () => {
    const f = api();
    abrir(`/cotas?mes=${MES}`);
    const d = await abrirJanela();
    await userEvent.click(grupo(d, 'Soma'));
    expect(within(d).getByRole('checkbox', { name: 'TOTAL DE COTAS' })).toBeDisabled();
    expect(within(d).getByText(NOTA_SERVICO)).toBeInTheDocument();
    await userEvent.click(within(d).getByRole('radio', { name: 'Uma linha por militar em cada cota' }));
    await userEvent.click(within(d).getByRole('radio', { name: 'Uma linha por serviço prestado' }));
    await userEvent.click(within(d).getByRole('button', { name: 'Baixar planilha' }));
    await waitFor(() => expect(corpoExportado(f)).toBeDefined());
    expect(corpoExportado(f).colunas).toEqual(PADRAO_A);
  });
});

describe('a linha por militar em cada dia (6.235)', () => {
  it('Turno e Soma ficam desligados, Militar, Serviço e Dia ligados, a nota é a da forma e o pedido leva a DATA, sem INÍCIO, TÉRMINO e somas', async () => {
    const f = api();
    abrir(`/cotas?mes=${MES}`);
    const d = await abrirJanela();
    await userEvent.click(within(d).getByRole('radio', { name: 'Uma linha por militar em cada dia' }));
    expect(within(d).getByRole('radio', { name: 'Uma linha por militar em cada dia' })).toBeChecked();
    expect(within(d).getByText(NOTA_DIA)).toBeInTheDocument();
    expect(grupo(d, 'Turno')).toHaveTextContent('Turno (desligado)');
    expect(grupo(d, 'Soma')).toHaveTextContent('Soma (desligado)');
    expect(grupo(d, 'Militar')).not.toHaveTextContent('(desligado)');
    expect(grupo(d, 'Serviço')).not.toHaveTextContent('(desligado)');
    // a DATA vem marcada: o grupo Dia tem 3 de 3
    expect(grupo(d, 'Dia')).toHaveTextContent('Dia (3 de 3)');
    await userEvent.click(grupo(d, 'Turno'));
    for (const caixa of within(d).getAllByRole('checkbox').filter((c) => ['TURNO', 'INÍCIO', 'TÉRMINO', 'HORAS'].includes(c.parentElement!.textContent!.trim()))) expect(caixa).toBeDisabled();
    await userEvent.click(grupo(d, 'Soma'));
    expect(within(d).getByRole('checkbox', { name: 'TOTAL DE COTAS' })).toBeDisabled();
    await userEvent.click(within(d).getByRole('button', { name: 'Baixar planilha' }));
    await waitFor(() => expect(corpoExportado(f)).toBeDefined());
    expect(corpoExportado(f)).toEqual({ mes: MES, forma: 'dia', servicoIds: ['sv-jes', 'sv-pe'], colunas: PADRAO_C });
  });

  it('voltar à linha por serviço devolve INÍCIO e TÉRMINO como estavam, e a DATA fica marcada', async () => {
    const f = api();
    abrir(`/cotas?mes=${MES}`);
    const d = await abrirJanela();
    await userEvent.click(within(d).getByRole('radio', { name: 'Uma linha por militar em cada dia' }));
    await userEvent.click(within(d).getByRole('radio', { name: 'Uma linha por serviço prestado' }));
    expect(grupo(d, 'Turno')).toHaveTextContent('Turno (2 de 4)');
    await userEvent.click(within(d).getByRole('button', { name: 'Baixar planilha' }));
    await waitFor(() => expect(corpoExportado(f)).toBeDefined());
    expect(corpoExportado(f).colunas).toEqual(CAMPOS_DA_EXPORTACAO_DAS_COTAS.map((c) => c.rotulo).filter((r) => [...PADRAO_A, 'DATA'].includes(r)));
  });

  it('a DATA vem marcada ao escolher a forma, mas pode ser desmarcada depois', async () => {
    const f = api();
    abrir(`/cotas?mes=${MES}`);
    const d = await abrirJanela();
    await userEvent.click(within(d).getByRole('radio', { name: 'Uma linha por militar em cada dia' }));
    await userEvent.click(grupo(d, 'Dia'));
    await userEvent.click(within(d).getByRole('checkbox', { name: 'DATA' }));
    expect(grupo(d, 'Dia')).toHaveTextContent('Dia (2 de 3)');
    await userEvent.click(within(d).getByRole('button', { name: 'Baixar planilha' }));
    await waitFor(() => expect(corpoExportado(f)).toBeDefined());
    expect(corpoExportado(f).colunas).not.toContain('DATA');
  });
});

describe('Baixar planilha', () => {
  it('manda { mes, forma, servicoIds, colunas }, baixa cotas-2026-12.xlsx e fecha a janela', async () => {
    const f = api();
    abrir(`/cotas?mes=${MES}`);
    const d = await abrirJanela();
    await userEvent.click(within(d).getByRole('button', { name: 'Baixar planilha' }));
    await waitFor(() => expect(baixados).toEqual(['cotas-2026-12.xlsx']));
    expect(corpoExportado(f)).toMatchObject({ mes: MES, forma: 'servico' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('só as cotas marcadas saem', async () => {
    const f = api();
    abrir(`/cotas?mes=${MES}`);
    const d = await abrirJanela();
    await userEvent.click(within(d).getByRole('checkbox', { name: /JES/ }));
    await userEvent.click(within(d).getByRole('button', { name: 'Baixar planilha' }));
    await waitFor(() => expect(corpoExportado(f)).toBeDefined());
    expect(corpoExportado(f).servicoIds).toEqual(['sv-pe']);
  });

  it('sem nenhuma cota marcada ou sem nenhum campo marcado, o botão fica desligado', async () => {
    api();
    abrir(`/cotas?mes=${MES}`);
    const d = await abrirJanela();
    const baixar = within(d).getByRole('button', { name: 'Baixar planilha' });
    expect(baixar).toBeEnabled();
    await userEvent.click(within(d).getByRole('checkbox', { name: /JES/ }));
    await userEvent.click(within(d).getByRole('checkbox', { name: /PE Seguro/ }));
    expect(baixar).toBeDisabled();
    await userEvent.click(within(d).getByRole('checkbox', { name: /JES/ }));
    expect(baixar).toBeEnabled();
    // desmarca todos os campos que vêm marcados
    for (const g of ['Militar', 'Serviço', 'Turno', 'Dia']) {
      await userEvent.click(grupo(d, g));
      const marcadas = within(d).getAllByRole('checkbox', { checked: true }).filter((c) => !/JES|PE Seguro/.test(c.parentElement!.textContent!));
      for (const c of marcadas) await userEvent.click(c);
      await userEvent.click(grupo(d, g));
    }
    expect(baixar).toBeDisabled();
  });

  it('o erro da API aparece na janela, e a janela continua aberta', async () => {
    api(COTAS, EU_EXEMPLO, { status: 400, corpo: { erro: 'Escolha cotas deste mês.' } });
    abrir(`/cotas?mes=${MES}`);
    const d = await abrirJanela();
    await userEvent.click(within(d).getByRole('button', { name: 'Baixar planilha' }));
    expect(await within(d).findByRole('alert')).toHaveTextContent('Escolha cotas deste mês.');
    expect(baixados).toEqual([]);
    expect(screen.getByRole('dialog', { name: 'Exportar as cotas de dezembro de 2026' })).toBeInTheDocument();
  });
});

describe('a exportação com as cotas das unidades de baixo (6.202)', () => {
  const ABAIXO = [{ unidadeId: '8f9d2c4e-1111-4222-8333-000000000001', sigla: '1º PEL', cotas: [cota({ id: 'a1', quantidade: 12 })] }];

  it('a janela traz as cotas de cada unidade de baixo, marcadas, e o pedido as manda à parte', async () => {
    const f = api(COTAS, EU_EXEMPLO, { status: 200 }, ABAIXO);
    abrir('/cotas?mes=2026-12');
    await screen.findByRole('region', { name: '1º PEL' });
    const d = await abrirJanela();
    const grupo = within(d).getByRole('group', { name: 'Cotas de 1º PEL' });
    expect(within(grupo).getByRole('checkbox', { name: /JES/ })).toBeChecked();
    await userEvent.click(within(d).getByRole('button', { name: 'Baixar planilha' }));
    await waitFor(() => expect(corpoExportado(f)).toBeTruthy());
    expect(corpoExportado(f).abaixo).toEqual([{ unidadeId: ABAIXO[0]!.unidadeId, servicoIds: ['sv-jes'] }]);
    expect(corpoExportado(f).servicoIds).toEqual(['sv-jes', 'sv-pe']);
  });

  it('sem cota própria no mês, o botão fica ligado pelas de baixo', async () => {
    api([], EU_EXEMPLO, { status: 200 }, ABAIXO);
    abrir('/cotas?mes=2026-12');
    await screen.findByRole('region', { name: '1º PEL' });
    expect(screen.getByRole('button', { name: 'Exportar' })).toBeEnabled();
  });
});
