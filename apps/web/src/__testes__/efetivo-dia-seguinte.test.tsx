import type { AlocacaoNoTrecho, EfetivoDoDia, GuarnicaoNoEfetivo, TrechoNoEfetivo } from 'contratos';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { amanhaDoCartao } from '@/lib/efetivo';
import { abrir, EU_EXEMPLO, simularApi } from './apoio';

// 6.280 (item 243, mockup da DESIGN): no Efetivo por dia, a ponta das 24h às 08h dos serviços de 00h às 24h mostra, apagados, os militares do dia seguinte, e o toque leva ao dia seguinte.
// Dia fictício 19/12/2026; o dia seguinte é 20/12.
const DIA = '2026-12-19';
const AMANHA = '2026-12-20';
const PLANTAO = { id: 's-plantao', nome: 'Plantão de 24h', cor: '#456789' };
const aloc = (alocacaoId: string, inicio: string, fim: string, vaiParaODia?: string): AlocacaoNoTrecho => ({ alocacaoId, escalaId: 'e1', acumuloId: null, inicio, fim, acumulaCom: [], ...(vaiParaODia ? { vaiParaODia } : {}) });
const ocupado = (posto: string, nomeGuerra: string, matricula: string, inicio: number, fim: number, alocacoes: AlocacaoNoTrecho[], militarId = `m-${nomeGuerra}`): TrechoNoEfetivo => ({
  inicio, fim, opcoes: [], ocupante: { militarId, posto, nomeGuerra, matricula, servico: PLANTAO, motorista: false, cnh: [], acumulo: false, alocacoes },
});
const deHoje = (posto: string, nomeGuerra: string, matricula: string) => ocupado(posto, nomeGuerra, matricula, 0, 1440, [aloc(`a-${nomeGuerra}`, '00:00', '00:00')]);
const deAmanha = (posto: string, nomeGuerra: string, matricula: string, inicio = 1440, relogio = '00:00', dia = AMANHA) => ocupado(posto, nomeGuerra, matricula, inicio, 1920, [aloc(`a-${nomeGuerra}-amanha`, relogio, '08:00', dia)]);
const funcao = (nome: string, linhas: TrechoNoEfetivo[][], extra: object = {}) => ({ funcaoId: `f-${nome}`, funcao: nome, minimo: 1, cnhExigida: null, linhas, ...extra });
const guarnicao = (g: Partial<GuarnicaoNoEfetivo> & Pick<GuarnicaoNoEfetivo, 'guarnicaoId' | 'nome'>): GuarnicaoNoEfetivo => ({
  viatura: null, ordem: 1, ativada: true, horarios: [{ inicio: '00:00', fim: '00:00' }], faltas: [], funcoes: [], alocados: 0, ...g,
});
const VAZIO: EfetivoDoDia = { data: DIA, meta: { origem: 'dia', total: 0, ativadas: 0 }, guarnicoes: [], desativadas: [], cotas: [], semEscala: [], semFuncao: [] };
const comFlorestal = (g: Partial<GuarnicaoNoEfetivo> = {}): EfetivoDoDia => ({
  ...VAZIO,
  meta: { origem: 'dia', total: 1, ativadas: 1 },
  // o Motorista tem o serviço de hoje (00h às 24h) e quem é do dia seguinte (00h às 08h); o Auxiliar só o serviço de hoje
  guarnicoes: [guarnicao({ guarnicaoId: 'g-flo', nome: 'Florestal', funcoes: [funcao('Motorista', [[deHoje('Sd', 'SOUZA', '102145-9'), deAmanha('Sd', 'CARDOSO', '104211-3')]]), funcao('Auxiliar', [[deHoje('Cb', 'LIMA', '103876-9')]])], ...g })],
});
function api(efetivo: EfetivoDoDia, eu = EU_EXEMPLO) {
  return simularApi({
    '/api/eu': { status: 200, corpo: eu },
    [`GET /api/unidades/u-1sb/efetivo-do-dia/${DIA}`]: { status: 200, corpo: efetivo },
    'GET /api/unidades/u-1sb/guarnicoes': { status: 200, corpo: [] },
    [`GET /api/unidades/u-1sb/efetivo-do-dia/${AMANHA}`]: { status: 200, corpo: { ...VAZIO, data: AMANHA } },
  });
}
const dataNaTela = (router: ReturnType<typeof abrir>) => (router.state.location.search as { data?: string }).data;
const NOME_DA_PLACA = 'Motorista: Sd CARDOSO, do dia 20, desde 00h, matrícula 104211-3';
afterEach(() => window.localStorage.clear());

describe('amanhaDoCartao (a lógica)', () => {
  const cartao = (...trechos: TrechoNoEfetivo[]) => guarnicao({ guarnicaoId: 'g', nome: 'G', funcoes: [funcao('Motorista', [trechos])] });
  it('o rótulo diz o dia e a hora em que o serviço do dia seguinte começa', () => {
    expect(amanhaDoCartao(cartao(deAmanha('Sd', 'A', '1-1')))).toEqual({ rotulo: 'do dia 20, desde 00h', semNinguem: 'Ninguém do dia 20 nesta função', amanhaComeca: 1440 });
  });
  it('com começos às 00h e às 04h, diz os dois', () => {
    expect(amanhaDoCartao(cartao(deAmanha('Sd', 'A', '1-1'), deAmanha('Sd', 'B', '2-2', 1680, '04:00')))!.rotulo).toBe('do dia 20, desde 00h e 04h');
  });
  it('no último dia do mês, o dia seguinte é o 1º do outro mês', () => {
    expect(amanhaDoCartao(cartao(deAmanha('Sd', 'A', '1-1', 1440, '00:00', '2027-01-01')))!.rotulo).toBe('do dia 1º, desde 00h');
  });
  it('sem ninguém no dia seguinte, é null', () => {
    expect(amanhaDoCartao(cartao(deHoje('Sd', 'A', '1-1')))).toBeNull();
  });
});

describe('o dia seguinte na ponta das 24h às 08h do Efetivo por dia (6.280)', () => {
  it('a placa mostra só a patente e o nome, apagada, com o nome acessível e a dica do mockup', async () => {
    api(comFlorestal());
    abrir(`/efetivo-por-dia?data=${DIA}`);
    const card = await screen.findByRole('region', { name: 'Florestal' });
    const placa = within(card).getByRole('button', { name: NOME_DA_PLACA });
    // a patente em cima, o nome de guerra e a matrícula embaixo, como a placa de hoje, em cinza claro e sem a cor nem a etiqueta do serviço
    expect([...placa.children].map((x) => x.textContent)).toEqual(['Sd', 'CARDOSO', '104211-3']);
    expect(within(placa).getByText('104211-3')).toHaveClass('text-ontem-patente');
    expect(placa.closest('[data-placa]')).toBeNull();
    expect(placa).toHaveAttribute('data-ontem');
    expect(placa).toHaveAttribute('title', 'Sd CARDOSO, do dia 20, desde 00h. Toque para ver aquele dia.');
    expect(within(placa).getByText('CARDOSO')).toHaveClass('text-ontem');
    // o serviço de hoje continua com a placa inteira
    expect(within(card).getByText('SOUZA').closest('[data-placa]')).toHaveTextContent('102145-9');
  });

  it('só se vê: não se pega, não é alvo de soltar e o toque leva ao dia seguinte, sem abrir as alocações', async () => {
    api(comFlorestal());
    const router = abrir(`/efetivo-por-dia?data=${DIA}`);
    const card = await screen.findByRole('region', { name: 'Florestal' });
    const placa = within(card).getByRole('button', { name: NOME_DA_PLACA });
    expect(placa.closest('[data-pegavel], [data-alvo]')).toBeNull();
    await userEvent.click(placa);
    await waitFor(() => expect(dataNaTela(router)).toBe(AMANHA));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('numa unidade só de consulta, o toque também leva ao dia seguinte', async () => {
    api(comFlorestal(), { ...EU_EXEMPLO, unidadesSoConsulta: EU_EXEMPLO.unidades });
    const router = abrir(`/efetivo-por-dia?data=${DIA}`);
    const card = await screen.findByRole('region', { name: 'Florestal' });
    await userEvent.click(within(card).getByRole('button', { name: NOME_DA_PLACA }));
    await waitFor(() => expect(dataNaTela(router)).toBe(AMANHA));
  });

  it('o rótulo tem "o serviço de hoje" à esquerda e "do dia 20, desde 00h" à direita, no cinza apagado', async () => {
    api(comFlorestal());
    abrir(`/efetivo-por-dia?data=${DIA}`);
    const card = await screen.findByRole('region', { name: 'Florestal' });
    expect(within(card).getByText('o serviço de hoje')).toBeInTheDocument();
    expect(within(card).getAllByText('do dia 20, desde 00h')).toHaveLength(1);
    expect(within(card).getByText('do dia 20, desde 00h')).toHaveClass('text-ontem');
  });

  it('o pontilhado marca onde o dia seguinte começa (24h), em cada linha, e a função sem ninguém amanhã tem a faixa vazia, sem texto', async () => {
    api(comFlorestal());
    abrir(`/efetivo-por-dia?data=${DIA}`);
    const card = await screen.findByRole('region', { name: 'Florestal' });
    // a janela vai de 00h a 08h do dia seguinte (0 a 1920): as 24h ficam a 75%
    const pontilhados = [...card.querySelectorAll<HTMLElement>('[data-comeca-amanha]')];
    expect(pontilhados).toHaveLength(2);
    expect(pontilhados.map((p) => p.style.left)).toEqual(['75%', '75%']);
    const vazias = [...card.querySelectorAll<HTMLElement>('[data-ninguem-de-amanha]')];
    expect(vazias).toHaveLength(1);
    expect(vazias[0]).toHaveTextContent('');
    expect(vazias[0]).toHaveAttribute('title', 'Ninguém do dia 20 nesta função');
    expect(vazias[0]!.style.left).toBe('75%');
    // a vaga do dia seguinte não aparece
    expect(within(card).queryByText(/^vaga/)).toBeNull();
  });

  it('quando o dia seguinte só começa depois da meia-noite (04h), a faixa vazia vai das 24h até o começo dele, como no mockup', async () => {
    api(comFlorestal({ funcoes: [funcao('Motorista', [[deHoje('Sd', 'SOUZA', '102145-9'), deAmanha('Sd', 'PRADO', '105000-1', 1680, '04:00')]])] }));
    abrir(`/efetivo-por-dia?data=${DIA}`);
    const card = await screen.findByRole('region', { name: 'Florestal' });
    const vazias = [...card.querySelectorAll<HTMLElement>('[data-ninguem-de-amanha]')];
    expect(vazias).toHaveLength(1);
    // das 24h (75%) às 04h do dia seguinte: 4 em 32 horas da janela, 12,5%
    expect(vazias[0]!.style.left).toBe('75%');
    expect(vazias[0]!.style.width).toBe('12.5%');
  });

  it('a linha só com a vaga opcional não ganha a faixa vazia', async () => {
    const fina: TrechoNoEfetivo = { inicio: 0, fim: 1440, ocupante: null, opcoes: [], opcional: 'linha' };
    api(comFlorestal({ funcoes: [funcao('Motorista', [[deHoje('Sd', 'SOUZA', '102145-9'), deAmanha('Sd', 'CARDOSO', '104211-3')]]), funcao('Auxiliar', [[fina]])] }));
    abrir(`/efetivo-por-dia?data=${DIA}`);
    const card = await screen.findByRole('region', { name: 'Florestal' });
    expect(card.querySelectorAll('[data-ninguem-de-amanha]')).toHaveLength(0);
  });

  it('a conta da função sem limite não conta quem é do dia seguinte', async () => {
    api(comFlorestal({ funcoes: [funcao('Motorista', [[deHoje('Sd', 'SOUZA', '102145-9'), deAmanha('Sd', 'CARDOSO', '104211-3')]], { semLimite: true })] }));
    abrir(`/efetivo-por-dia?data=${DIA}`);
    const card = await screen.findByRole('region', { name: 'Florestal' });
    expect(card.querySelector('[data-conta]')).toHaveTextContent('1 militar');
  });

  it('um cartão sem ninguém no dia seguinte não tem rótulo, pontilhado nem faixa vazia', async () => {
    api(comFlorestal({ funcoes: [funcao('Motorista', [[deHoje('Sd', 'SOUZA', '102145-9')]])] }));
    abrir(`/efetivo-por-dia?data=${DIA}`);
    const card = await screen.findByRole('region', { name: 'Florestal' });
    expect(within(card).queryByText(/^do dia/)).toBeNull();
    expect(card.querySelectorAll('[data-comeca-amanha], [data-ninguem-de-amanha]')).toHaveLength(0);
  });
});
