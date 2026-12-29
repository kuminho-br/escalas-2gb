import type { ConferenciaDoEse, EscalaDoMes, ExportacaoDoEse, ItemDoHistoricoDoEse, LinhaDoEse, LinhaEscala } from 'contratos';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { abrir, chamadasA, corpoEnviado, EU_EXEMPLO, simularApi } from './apoio';

// 6.264.2: a janela "Exportar para o ESE" na Escala do mês (conferência, script, tirar à mão, histórico). Dados fictícios: janeiro de 2027, a escala Ordinário.
// 6.292: sem modo ensaio; 6.302: "Lançar: o mês inteiro / alguns dias" (de... até).
const MES = '2027-01';
const ORDINARIO: LinhaEscala = { id: 'e1', nome: 'Ordinário', ativa: true, servicos: ['Pronto'], montaBlocosVoluntariado: true, distribuicao: 'pre_escala' };
const escala = (estado: 'rascunho' | 'previa' = 'previa'): EscalaDoMes => ({
  escalaId: 'e1', unidadeId: 'u-1sb', nome: 'Ordinário', mes: MES, dias: [], resumo: { preenchidas: 10, obrigatorias: 10, obrigatoriasVazias: 0 },
  estado: { estado, emRetificacao: false, em: null, por: null }, podePublicar: false, podeAlterarPassado: false, preEscala: { gerados: 10, zerar: { pode: false, motivo: 'Só dá para zerar em rascunho. Esta escala já tem prévia.' } },
});
const conferencia = (extra: Partial<ConferenciaDoEse> = {}): ConferenciaDoEse => ({
  tipo: 'completa', recorte: null, incluir: 12, blocos: 3, tirar: 0, anterior: null, avisoDaCompleta: null, combinadas: 0, acumuladas: [], avisos: [],
  deFora: [{ motivo: 'funcao', quantidade: 12 }, { motivo: 'categoria', quantidade: 2 }],
  faltando: [{ cadastro: 'servico', id: 's9', nome: 'Saldo de teste', campo: 'Categoria (ESE)', onde: '/servicos/s9' }],
  ...extra,
});
const linha = (extra: Partial<LinhaDoEse> = {}): LinhaDoEse => ({ dia: '2027-01-05', ome: 'OME', pontoBase: 'PB', grupo: 'INCÊNDIO', lancamento: 'UNIDADE TÁTICA DE INCÊNDIO', turno: '1º TURNO - 08:00 às 20:00', categoria: 'PRONTO', funcao: 'MOTORISTA', matricula: '1000011', ...extra });
const exportacao = (extra: Partial<ExportacaoDoEse> = {}): ExportacaoDoEse => ({ id: 'x1', tipo: 'completa', recorte: null, em: '2027-01-02T13:00:00.000Z', script: '(async function () { /* script de teste */ })();', incluir: [linha()], tirar: [], ...extra });
const item = (extra: Partial<ItemDoHistoricoDoEse> = {}): ItemDoHistoricoDoEse => ({ id: 'x1', tipo: 'completa', recorte: null, em: '2027-01-02T13:00:00.000Z', por: 'SD FULANO', estadoDaEscala: 'previa', incluir: 12, tirar: 0, ...extra });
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

  it('6.268.2: sem acúmulo, a conferência não tem as linhas da função combinada, da exportação acumulada nem dos avisos; o acúmulo não é mais um motivo de ficar de fora', async () => {
    api();
    abrirTela();
    await userEvent.click(await screen.findByRole('button', { name: 'Exportar para o ESE' }));
    const c = await within(await screen.findByRole('dialog', { name: 'Exportar para o ESE' })).findByRole('region', { name: 'Conferência' });
    expect(within(c).queryByText(/Com função combinada/)).toBeNull();
    expect(within(c).queryByText(/Na exportação acumulada/)).toBeNull();
    expect(c.textContent).not.toMatch(/acúmulo/i);
  });

  it('6.268.2: mostra as linhas com função combinada, as guarnições que foram na exportação acumulada, os avisos e o que falta marcar da combinação e da acumulada, com o link da ficha da guarnição', async () => {
    const aviso = 'APH 1 em 08/01, 1º TURNO - 08:00 às 20:00: as vagas foram acumuladas por militares de ABT 1 e ACO 1, e a APH 1 vai na exportação normal.';
    api({
      [`GET ${ESC}/ese/conferencia`]: {
        status: 200,
        corpo: conferencia({
          deFora: [], combinadas: 4, acumuladas: [{ guarnicao: 'ABT 1', dias: 3 }, { guarnicao: 'ACO 1', dias: 1 }], avisos: [aviso],
          faltando: [
            { cadastro: 'combinacao', id: 'g1:normal:f1+f2', nome: 'ABT 1', campo: 'Combinação (No ESE)', onde: '/guarnicoes/g1', texto: 'ABT 1: a combinação Chefe + Motorista no bloco Normal (vai como Chefe enquanto não marcar).' },
            { cadastro: 'acumulada', id: 'g2', nome: 'ACO 1', campo: 'Exportação acumulada (No ESE)', onde: '/guarnicoes/g2', texto: 'ACO 1: a exportação acumulada (foi na normal em 1 dia).' },
          ],
        }),
      },
    });
    abrirTela();
    await userEvent.click(await screen.findByRole('button', { name: 'Exportar para o ESE' }));
    const c = await within(await screen.findByRole('dialog', { name: 'Exportar para o ESE' })).findByRole('region', { name: 'Conferência' });
    expect(within(c).getByText('Com função combinada: 4')).toBeInTheDocument();
    expect(within(c).getByText('Na exportação acumulada: ABT 1 (3 dias), ACO 1 (1 dia)')).toBeInTheDocument();
    expect(within(c).getByText(aviso)).toBeInTheDocument();
    expect(within(c).queryByText(/Ficam de fora/)).toBeNull();
    expect(within(c).getByText('ABT 1: a combinação Chefe + Motorista no bloco Normal (vai como Chefe enquanto não marcar).')).toBeInTheDocument();
    expect(within(c).getByRole('link', { name: 'Marcar Combinação (No ESE) de ABT 1' })).toHaveAttribute('href', '/guarnicoes/g1');
    expect(within(c).getByText('ACO 1: a exportação acumulada (foi na normal em 1 dia).')).toBeInTheDocument();
    expect(within(c).getByRole('link', { name: 'Marcar Exportação acumulada (No ESE) de ACO 1' })).toHaveAttribute('href', '/guarnicoes/g2');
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
      [`GET ${ESC}/ese/conferencia`]: { status: 200, corpo: conferencia({ tipo: 'diferenca', incluir: 1, blocos: 1, tirar: 1, deFora: [], faltando: [], anterior: { em: '2027-01-02T13:00:00.000Z', por: 'SD FULANO', tipo: 'completa', recorte: null } }) },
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

  it('a frase da diferença concorda no singular e no plural (6.317)', async () => {
    const anterior = { em: '2027-01-02T13:00:00.000Z', por: 'SD FULANO', tipo: 'completa' as const, recorte: null };
    api({
      [`GET ${ESC}/ese/exportacoes`]: { status: 200, corpo: [item()] },
      [`GET ${ESC}/ese/conferencia`]: { status: 200, corpo: conferencia({ tipo: 'diferenca', incluir: 1, blocos: 1, tirar: 1, deFora: [], faltando: [], anterior }) },
    });
    abrirTela();
    await userEvent.click(await screen.findByRole('button', { name: 'Exportar para o ESE' }));
    const janela = await screen.findByRole('dialog');
    expect(await within(janela).findByText(/^1 militar a incluir fica em 1 bloco\. A diferença supõe/)).toBeInTheDocument();
    expect(janela.textContent).not.toMatch(/Os 1 militar/);
  });

  it('a frase da diferença no plural diz "3 militares a incluir ficam em 2 blocos" (6.317)', async () => {
    const anterior = { em: '2027-01-02T13:00:00.000Z', por: 'SD FULANO', tipo: 'completa' as const, recorte: null };
    api({
      [`GET ${ESC}/ese/exportacoes`]: { status: 200, corpo: [item()] },
      [`GET ${ESC}/ese/conferencia`]: { status: 200, corpo: conferencia({ tipo: 'diferenca', incluir: 3, blocos: 2, tirar: 0, deFora: [], faltando: [], anterior }) },
    });
    abrirTela();
    await userEvent.click(await screen.findByRole('button', { name: 'Exportar para o ESE' }));
    const janela = await screen.findByRole('dialog');
    expect(await within(janela).findByText(/^3 militares a incluir ficam em 2 blocos\. A diferença supõe/)).toBeInTheDocument();
    expect(janela.textContent).not.toMatch(/Os 3 militares/);
  });

  it('sem militar a incluir, a frase da diferença não aparece (6.317)', async () => {
    const anterior = { em: '2027-01-02T13:00:00.000Z', por: 'SD FULANO', tipo: 'completa' as const, recorte: null };
    api({
      [`GET ${ESC}/ese/exportacoes`]: { status: 200, corpo: [item()] },
      [`GET ${ESC}/ese/conferencia`]: { status: 200, corpo: conferencia({ tipo: 'diferenca', incluir: 0, blocos: 0, tirar: 1, deFora: [], faltando: [], anterior }) },
    });
    abrirTela();
    await userEvent.click(await screen.findByRole('button', { name: 'Exportar para o ESE' }));
    const janela = await screen.findByRole('dialog');
    expect(await within(janela).findByText('Incluir: 0 · Tirar à mão: 1')).toBeInTheDocument();
    expect(janela.textContent).not.toMatch(/A diferença supõe/);
  });

  it('o aviso da completa depois de outra aparece, e deixa gerar', async () => {
    const aviso = 'O ESE já recebeu esta escala em 02/01/2027. A completa lança tudo de novo e pode repetir militares no ESE: prefira Só a diferença.';
    api({ [`GET ${ESC}/ese/exportacoes`]: { status: 200, corpo: [item()] }, [`GET ${ESC}/ese/conferencia`]: { status: 200, corpo: conferencia({ avisoDaCompleta: aviso, anterior: { em: '2027-01-02T13:00:00.000Z', por: null, tipo: 'completa', recorte: null } }) } });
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

describe('Lançar: o mês inteiro ou alguns dias (6.302)', () => {
  const DIA = '2027-01-05';
  const UM = { de: DIA, ate: DIA };
  const abrirJanela = async () => {
    abrirTela();
    await userEvent.click(await screen.findByRole('button', { name: 'Exportar para o ESE' }));
    return screen.findByRole('dialog');
  };
  const escolherAlgunsDias = async (janela: HTMLElement) => {
    await userEvent.click(await within(janela).findByRole('radio', { name: 'Alguns dias' }));
    return { de: await within(janela).findByLabelText('Primeiro dia a lançar'), ate: await within(janela).findByLabelText('Último dia a lançar') };
  };

  it('"O mês inteiro" vem marcado; "Alguns dias" mostra de e até, limitados ao mês, já com o primeiro e o último dia', async () => {
    const f = api();
    const janela = await abrirJanela();
    const lancar = await within(janela).findByRole('group', { name: 'Lançar' });
    expect(within(lancar).getByRole('radio', { name: 'O mês inteiro' })).toBeChecked();
    expect(within(lancar).getByRole('radio', { name: 'Alguns dias' })).not.toBeChecked();
    expect(within(lancar).queryByRole('radio', { name: 'Um dia só' })).toBeNull();
    expect(within(janela).queryByLabelText('Primeiro dia a lançar')).toBeNull();
    await within(janela).findByRole('region', { name: 'Conferência' });
    await userEvent.click(within(lancar).getByRole('radio', { name: 'Alguns dias' }));
    const de = await within(lancar).findByLabelText('Primeiro dia a lançar');
    const ate = within(lancar).getByLabelText('Último dia a lançar');
    for (const campo of [de, ate]) {
      expect(campo).toHaveAttribute('type', 'date');
      expect(campo).toHaveAttribute('min', '2027-01-01');
      expect(campo).toHaveAttribute('max', '2027-01-31');
    }
    expect(de).toHaveValue('2027-01-01');
    expect(ate).toHaveValue('2027-01-31');
    expect(within(janela).getByText('Escolha dias de janeiro de 2027.')).toBeInTheDocument();
    // a conferência já sai com o mês todo, como intervalo
    await waitFor(() => expect(f.mock.calls.some(([u]) => String(u).includes('/ese/conferencia?') && String(u).includes('de=2027-01-01') && String(u).includes('ate=2027-01-31'))).toBe(true));
    // voltar ao mês inteiro tira os campos
    await userEvent.click(within(lancar).getByRole('radio', { name: 'O mês inteiro' }));
    expect(within(janela).queryByLabelText('Primeiro dia a lançar')).toBeNull();
    await within(janela).findByRole('region', { name: 'Conferência' });
  });

  it('com de e até escolhidos, a conferência e o gerar mandam os dois; a conferência diz "de 05/01 a 12/01"', async () => {
    const f = api({
      [`GET ${ESC}/ese/conferencia`]: { status: 200, corpo: conferencia({ recorte: { de: DIA, ate: '2027-01-12' }, incluir: 4, blocos: 1 }) },
      [`POST ${ESC}/ese/exportacoes`]: { status: 201, corpo: exportacao({ recorte: { de: DIA, ate: '2027-01-12' }, incluir: [linha(), linha({ matricula: '1000022' }), linha({ matricula: '1000033' }), linha({ matricula: '1000044' })] }) },
    });
    const janela = await abrirJanela();
    const { de, ate } = await escolherAlgunsDias(janela);
    fireEvent.change(de, { target: { value: DIA } });
    fireEvent.change(ate, { target: { value: '2027-01-12' } });
    const c = await within(janela).findByRole('region', { name: 'Conferência' });
    expect(within(c).getByText('Vão ao ESE: 4 militares em 1 bloco, de 05/01 a 12/01')).toBeInTheDocument();
    await waitFor(() => expect(f.mock.calls.some(([u]) => String(u).includes('/ese/conferencia?') && String(u).includes(`de=${DIA}`) && String(u).includes('ate=2027-01-12'))).toBe(true));
    await userEvent.click(within(janela).getByRole('button', { name: 'Gerar o script' }));
    await waitFor(() => expect(corpoEnviado(f, `POST ${ESC}/ese/exportacoes`)).toEqual({ tipo: 'completa', de: DIA, ate: '2027-01-12' }));
    expect(await within(janela).findByText('Exportação completa gravada: 4 militares a incluir, de 05/01 a 12/01.')).toBeInTheDocument();
  });

  it('de = até diz "só o dia 05/01"', async () => {
    api({
      [`GET ${ESC}/ese/conferencia`]: { status: 200, corpo: conferencia({ recorte: UM, incluir: 4, blocos: 1 }) },
      [`POST ${ESC}/ese/exportacoes`]: { status: 201, corpo: exportacao({ recorte: UM, incluir: [linha()] }) },
    });
    const janela = await abrirJanela();
    const { de, ate } = await escolherAlgunsDias(janela);
    fireEvent.change(de, { target: { value: DIA } });
    fireEvent.change(ate, { target: { value: DIA } });
    expect(await within(await within(janela).findByRole('region', { name: 'Conferência' })).findByText('Vão ao ESE: 4 militares em 1 bloco, só o dia 05/01')).toBeInTheDocument();
    await userEvent.click(within(janela).getByRole('button', { name: 'Gerar o script' }));
    expect(await within(janela).findByText('Exportação completa gravada: 1 militar a incluir, só o dia 05/01.')).toBeInTheDocument();
  });

  it('o mês inteiro não manda `de` nem `ate` na conferência', async () => {
    const f = api();
    const janela = await abrirJanela();
    await within(janela).findByRole('region', { name: 'Conferência' });
    expect(f.mock.calls.some(([u]) => String(u).includes('/ese/conferencia') && (String(u).includes('&de=') || String(u).includes('&ate=')))).toBe(false);
  });

  it('"até" antes de "de" mostra a frase e desliga o botão, sem pedir a conferência', async () => {
    const f = api();
    const janela = await abrirJanela();
    const { de, ate } = await escolherAlgunsDias(janela);
    await waitFor(() => expect(f.mock.calls.some(([u]) => String(u).includes('ate=2027-01-31'))).toBe(true));
    fireEvent.change(ate, { target: { value: '2027-01-10' } });
    fireEvent.change(de, { target: { value: '2027-01-20' } });
    expect(await within(janela).findByText('O último dia vem antes do primeiro.')).toBeInTheDocument();
    expect(within(janela).getByRole('button', { name: 'Gerar o script' })).toBeDisabled();
    expect(within(janela).queryByRole('region', { name: 'Conferência' })).toBeNull();
    expect(f.mock.calls.some(([u]) => String(u).includes('de=2027-01-20'))).toBe(false);
  });

  it('um campo vazio ou um dia de outro mês, digitado à mão, mostra a frase e não vai ao servidor', async () => {
    const f = api();
    const janela = await abrirJanela();
    const { de, ate } = await escolherAlgunsDias(janela);
    await waitFor(() => expect(f.mock.calls.some(([u]) => String(u).includes('ate=2027-01-31'))).toBe(true));
    // a conferência do mês inteiro (a da abertura) foi a única sem `&de=`: com um campo inválido, nenhuma outra sai
    const doMesInteiro = () => f.mock.calls.filter(([u]) => String(u).includes('/ese/conferencia?') && !String(u).includes('&de=')).length;
    const antes = doMesInteiro();
    fireEvent.change(de, { target: { value: '' } });
    expect(await within(janela).findByText('Escolha um dia do mês da escala.')).toBeInTheDocument();
    expect(de).toHaveAttribute('aria-invalid', 'true');
    expect(within(janela).getByRole('button', { name: 'Gerar o script' })).toBeDisabled();
    fireEvent.change(de, { target: { value: DIA } });
    fireEvent.change(ate, { target: { value: '2027-02-03' } });
    expect(await within(janela).findByText('Escolha um dia do mês da escala.')).toBeInTheDocument();
    expect(ate).toHaveAttribute('aria-invalid', 'true');
    expect(within(janela).getByRole('button', { name: 'Gerar o script' })).toBeDisabled();
    expect(f.mock.calls.some(([u]) => String(u).includes('ate=2027-02-03'))).toBe(false);
    expect(doMesInteiro()).toBe(antes);
  });

  it('o padrão segue o que já cobriu algum dia do intervalo: o mês inteiro, o mesmo dia, ou um cruzamento parcial', async () => {
    api({
      [`GET ${ESC}/ese/exportacoes`]: { status: 200, corpo: [item({ recorte: { de: '2027-01-05', ate: '2027-01-12' } })] },
      [`GET ${ESC}/ese/conferencia`]: { status: 200, corpo: conferencia() },
    });
    const janela = await abrirJanela();
    // o mês inteiro: já houve exportação, o padrão é só a diferença
    await waitFor(() => expect(within(janela).getByRole('radio', { name: /Só a diferença/ })).toBeChecked());
    const { de, ate } = await escolherAlgunsDias(janela);
    // de 13 a 20: nada o cobriu, o padrão volta a ser a completa
    fireEvent.change(de, { target: { value: '2027-01-13' } });
    fireEvent.change(ate, { target: { value: '2027-01-20' } });
    await waitFor(() => expect(within(janela).getByRole('radio', { name: /^Completa/ })).toBeChecked());
    // de 12 a 20: cruza só no dia 12, e já basta para a diferença
    fireEvent.change(de, { target: { value: '2027-01-12' } });
    await waitFor(() => expect(within(janela).getByRole('radio', { name: /Só a diferença/ })).toBeChecked());
  });

  it('a última exportação e a conferência dizem o recorte com a mesma frase', async () => {
    api({
      [`GET ${ESC}/ese/exportacoes`]: { status: 200, corpo: [item({ recorte: UM })] },
      [`GET ${ESC}/ese/conferencia`]: { status: 200, corpo: conferencia({ tipo: 'diferenca', recorte: UM, incluir: 1, blocos: 1, tirar: 1, deFora: [], faltando: [], anterior: { em: '2027-01-02T13:00:00.000Z', por: 'SD FULANO', tipo: 'completa', recorte: { de: DIA, ate: '2027-01-12' } } }) },
    });
    const janela = await abrirJanela();
    expect(await within(janela).findByText(/Última exportação: .* por SD FULANO \(completa, de 05\/01 a 12\/01\)/)).toBeInTheDocument();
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
    await waitFor(() => expect(corpoEnviado(f, `POST ${ESC}/ese/exportacoes`)).toEqual({ tipo: 'completa', de: null, ate: null }));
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
      [`GET ${ESC}/ese/exportacoes`]: { status: 200, corpo: [item({ id: 'x2', tipo: 'diferenca', recorte: { de: '2027-01-05', ate: '2027-01-05' }, incluir: 3, tirar: 1 }), item()] },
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

  it('o histórico mostra o recorte de cada exportação: "só o dia 05/01", "de 05/01 a 12/01" ou "mês inteiro"', async () => {
    api({ [`GET ${ESC}/ese/exportacoes`]: { status: 200, corpo: [item({ id: 'x3', recorte: { de: '2027-01-05', ate: '2027-01-12' } }), item({ id: 'x2', tipo: 'diferenca', recorte: { de: '2027-01-05', ate: '2027-01-05' } }), item()] } });
    abrirTela();
    await userEvent.click(await screen.findByRole('button', { name: 'Exportar para o ESE' }));
    const janela = await screen.findByRole('dialog');
    await userEvent.click(await within(janela).findByRole('tab', { name: /Histórico/ }));
    const linhas = await within(janela).findAllByRole('row');
    expect(within(linhas[1]!).getByText('de 05/01 a 12/01')).toBeInTheDocument();
    expect(within(linhas[2]!).getByText('só o dia 05/01')).toBeInTheDocument();
    expect(within(linhas[3]!).getByText('mês inteiro')).toBeInTheDocument();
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
      [`GET ${ESC}/ese/conferencia`]: { status: 200, corpo: conferencia({ tipo: 'diferenca', incluir: 1, blocos: 1, tirar: 0, deFora: [], faltando: [], anterior: { em: '2027-01-02T13:00:00.000Z', por: 'SD FULANO', tipo: 'completa', recorte: null } }) },
    });
    abrirTela();
    await userEvent.click(await screen.findByRole('button', { name: 'Exportar para o ESE' }));
    const janela = await screen.findByRole('dialog');
    expect(await within(janela).findByText(/Se o script dela parou no meio, copie o mesmo script no Histórico/)).toBeInTheDocument();
  });
});
