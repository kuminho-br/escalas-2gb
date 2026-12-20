import type { AlocacaoNoTrecho, EfetivoDoDia, GuarnicaoNoEfetivo, TrechoNoEfetivo } from 'contratos';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { abrir, EU_EXEMPLO, simularApi } from './apoio';

// 6.133 (item 139, forma B do mockup aprovado): no Efetivo por dia, quem vem do dia anterior fica numa linha fina e bem apagada, só com a patente e o nome, e o rótulo diz de que dia vem e até que horas.
// Dia fictício 07/12/2026; o turno das 20h às 08h começou em 06/12.
const DIA = '2026-12-07';
const ONTEM = '2026-12-06';
const PRONTO = { id: 's-pronto', nome: 'Pronto', cor: '#2F8F5B' };
const aloc = (alocacaoId: string, inicio: string, fim: string, vemDoDia?: string): AlocacaoNoTrecho => ({ alocacaoId, escalaId: 'e1', acumuloId: null, inicio, fim, acumulaCom: [], ...(vemDoDia ? { vemDoDia } : {}) });
const ocupado = (posto: string, nomeGuerra: string, matricula: string, inicio: number, fim: number, alocacoes: AlocacaoNoTrecho[], militarId = `m-${nomeGuerra}`): TrechoNoEfetivo => ({
  inicio, fim, opcoes: [], ocupante: { militarId, posto, nomeGuerra, matricula, servico: PRONTO, motorista: false, cnh: [], acumulo: false, alocacoes },
});
const vemDeOntem = (posto: string, nomeGuerra: string, matricula: string, fim = 480, militarId?: string) => ocupado(posto, nomeGuerra, matricula, 0, fim, [aloc(`a-${nomeGuerra}-ontem`, '00:00', `0${fim / 60}:00`, ONTEM)], militarId);
const deHoje = (posto: string, nomeGuerra: string, matricula: string, inicio = 480, fim = 1920, militarId?: string) => ocupado(posto, nomeGuerra, matricula, inicio, fim, [aloc(`a-${nomeGuerra}`, '08:00', '08:00')], militarId);
const guarnicao = (g: Partial<GuarnicaoNoEfetivo> & Pick<GuarnicaoNoEfetivo, 'guarnicaoId' | 'nome'>): GuarnicaoNoEfetivo => ({
  viatura: null, ordem: 1, ativada: true, horarios: [{ inicio: '08:00', fim: '08:00' }], faltas: [], funcoes: [], alocados: 0, ...g,
});
const funcao = (nome: string, linhas: TrechoNoEfetivo[][]) => ({ funcaoId: `f-${nome}`, funcao: nome, minimo: 1, cnhExigida: null, linhas });
const VAZIO: EfetivoDoDia = { data: DIA, meta: { origem: 'dia', total: 0, ativadas: 0 }, guarnicoes: [], desativadas: [], cotas: [], semEscala: [], semFuncao: [] };
const comIncendio = (extra: Partial<EfetivoDoDia> = {}, g: Partial<GuarnicaoNoEfetivo> = {}): EfetivoDoDia => ({
  ...VAZIO,
  meta: { origem: 'dia', total: 1, ativadas: 1 },
  // a Chefe tem gente de ontem até 08h e o serviço de hoje às 08h; o Motorista só tem o serviço de hoje
  guarnicoes: [guarnicao({ guarnicaoId: 'g-inc', nome: 'Incêndio', funcoes: [funcao('Chefe', [[vemDeOntem('2º SGT', 'VIEIRA', '102330-1'), deHoje('2º SGT', 'TEIXEIRA', '102145-9')]]), funcao('Motorista', [[deHoje('CB', 'BARRETO', '104211-3')]])], ...g })],
  ...extra,
});
const NO_DIA_ANTERIOR = `GET /api/unidades/u-1sb/efetivo-do-dia/${ONTEM}`;
function api(efetivo: EfetivoDoDia, eu = EU_EXEMPLO) {
  return simularApi({
    '/api/eu': { status: 200, corpo: eu },
    [`GET /api/unidades/u-1sb/efetivo-do-dia/${DIA}`]: { status: 200, corpo: efetivo },
    'GET /api/unidades/u-1sb/guarnicoes': { status: 200, corpo: [] },
    [NO_DIA_ANTERIOR]: { status: 200, corpo: { ...VAZIO, data: ONTEM } },
  });
}
const dataNaTela = (router: ReturnType<typeof abrir>) => (router.state.location.search as { data?: string }).data;
const NOME_DA_LINHA = 'Chefe: 2º SGT VIEIRA, vem do dia 6, até 08h, matrícula 102330-1';
afterEach(() => window.localStorage.clear());

describe('a madrugada no Efetivo por dia: a linha apagada de quem vem de ontem (6.133)', () => {
  it('quem vem de ontem mostra só a patente e o nome, sem matrícula, sem "até 08h" e sem "vem do dia"', async () => {
    api(comIncendio());
    abrir(`/efetivo-por-dia?data=${DIA}`);
    const card = await screen.findByRole('region', { name: 'Incêndio' });
    const linha = within(card).getByRole('button', { name: NOME_DA_LINHA });
    // 6.280 (segunda volta do mockup): três linhas, como a placa de hoje: a patente em cima, o nome de guerra e a matrícula embaixo, tudo em cinza claro
    expect([...linha.children].map((x) => x.textContent)).toEqual(['2º SGT', 'VIEIRA', '102330-1']);
    expect(within(linha).getByText('102330-1')).toHaveClass('text-ontem-patente');
    // o nome em cinza claro e sem negrito, a patente ainda mais clara (tokens `ontem`)
    expect(within(linha).getByText('VIEIRA')).toHaveClass('text-ontem');
    expect(within(linha).getByText('VIEIRA')).not.toHaveClass('font-semibold', 'font-bold');
    expect(within(linha).getByText('2º SGT')).toHaveClass('text-ontem-patente');
    // não é a placa do site (sem faixa de serviço, sem selo): o serviço de hoje continua com a placa inteira
    expect(linha.closest('[data-placa]')).toBeNull();
    expect(within(card).getByText('TEIXEIRA').closest('[data-placa]')).toHaveTextContent('102145-9');
    // a dica diz o que a linha não escreve
    expect(linha).toHaveAttribute('title', expect.stringContaining('vem do dia 6, até 08h'));
  });

  it('o rótulo diz "do dia 6, até 08h", no mesmo cinza, e o serviço de hoje começa no pontilhado', async () => {
    api(comIncendio());
    abrir(`/efetivo-por-dia?data=${DIA}`);
    const card = await screen.findByRole('region', { name: 'Incêndio' });
    const rotulo = within(card).getByText('do dia 6, até 08h');
    expect(rotulo).toHaveClass('text-ontem');
    expect(within(card).getAllByText('do dia 6, até 08h')).toHaveLength(1);
    expect(within(card).getByText('o serviço de hoje')).toBeInTheDocument();
    // o pontilhado em cada linha, onde o serviço de hoje começa: às 08h, um quarto da janela das 00h às 08h do dia seguinte
    const pontilhados = [...card.querySelectorAll<HTMLElement>('[data-comeca-hoje]')];
    expect(pontilhados).toHaveLength(2);
    expect(pontilhados.map((p) => p.style.left)).toEqual(['25%', '25%']);
  });

  it('a função sem ninguém de ontem tem a faixa vazia, sem texto, e a vaga de ontem não aparece', async () => {
    api(comIncendio());
    abrir(`/efetivo-por-dia?data=${DIA}`);
    const card = await screen.findByRole('region', { name: 'Incêndio' });
    const vazias = [...card.querySelectorAll<HTMLElement>('[data-ninguem-de-ontem]')];
    expect(vazias).toHaveLength(1);
    expect(vazias[0]).toHaveTextContent('');
    expect(vazias[0]).toHaveAttribute('title', 'Ninguém veio do dia 6 nesta função');
    expect(within(card).queryByText(/^vaga/)).toBeNull();
  });

  it('a linha de ontem não é alvo de soltar nem se pega; o serviço de hoje continua se pegando', async () => {
    api(comIncendio());
    abrir(`/efetivo-por-dia?data=${DIA}`);
    const card = await screen.findByRole('region', { name: 'Incêndio' });
    const linha = within(card).getByRole('button', { name: NOME_DA_LINHA });
    expect(linha.closest('[data-pegavel], [data-alvo]')).toBeNull();
    expect(linha).not.toHaveAttribute('draggable');
    // as duas placas de hoje (Chefe e Motorista) se pegam
    expect(card.querySelectorAll('[data-pegavel]')).toHaveLength(2);
  });

  it('o clique leva ao dia em que o turno começou, sem abrir as alocações (também só de consulta)', async () => {
    api(comIncendio());
    const router = abrir(`/efetivo-por-dia?data=${DIA}`);
    await userEvent.click(within(await screen.findByRole('region', { name: 'Incêndio' })).getByRole('button', { name: NOME_DA_LINHA }));
    await waitFor(() => expect(dataNaTela(router)).toBe(ONTEM));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('numa unidade só de consulta, a linha apagada também leva àquele dia', async () => {
    api(comIncendio(), { ...EU_EXEMPLO, unidadesSoConsulta: EU_EXEMPLO.unidades });
    const router = abrir(`/efetivo-por-dia?data=${DIA}`);
    const card = await screen.findByRole('region', { name: 'Incêndio' });
    expect(screen.queryByRole('button', { name: 'Adicionar guarnição' })).toBeNull();
    await userEvent.click(within(card).getByRole('button', { name: NOME_DA_LINHA }));
    await waitFor(() => expect(dataNaTela(router)).toBe(ONTEM));
  });

  // Review Focus 4: o mesmo militar ontem à noite e hoje às 08h
  it('o mesmo militar ontem à noite e hoje às 08h: a linha apagada e a placa de hoje convivem, sem se juntar', async () => {
    const mesmo = 'm-VIEIRA';
    api(comIncendio({}, { funcoes: [funcao('Chefe', [[vemDeOntem('2º SGT', 'VIEIRA', '102330-1', 480, mesmo), deHoje('2º SGT', 'VIEIRA', '102330-1', 480, 1200, mesmo)]])] }));
    abrir(`/efetivo-por-dia?data=${DIA}`);
    const card = await screen.findByRole('region', { name: 'Incêndio' });
    const apagada = card.querySelectorAll('[data-ontem]');
    expect(apagada).toHaveLength(1);
    expect([...apagada[0]!.children].map((x) => x.textContent)).toEqual(['2º SGT', 'VIEIRA', '102330-1']);
    const placas = card.querySelectorAll('[data-placa]');
    expect(placas).toHaveLength(1);
    expect(placas[0]).toHaveTextContent('102330-1');
    expect(apagada[0]!.contains(placas[0]!)).toBe(false);
  });

  it('com mais de um fim (07h e 08h), o rótulo diz os dois; sem gente de ontem, não há rótulo nem pontilhado', async () => {
    api(comIncendio({}, { funcoes: [funcao('Chefe', [[vemDeOntem('2º SGT', 'VIEIRA', '102330-1', 480), deHoje('2º SGT', 'TEIXEIRA', '102145-9')]]), funcao('Motorista', [[vemDeOntem('CB', 'LIMA', '103876-9', 420), deHoje('CB', 'BARRETO', '104211-3')]])] }));
    abrir(`/efetivo-por-dia?data=${DIA}`);
    expect(await screen.findByText('do dia 6, até 07h e 08h')).toBeInTheDocument();
  });

  it('um cartão sem ninguém vindo de ontem não tem rótulo, pontilhado nem faixa vazia', async () => {
    api(comIncendio({}, { funcoes: [funcao('Chefe', [[deHoje('2º SGT', 'TEIXEIRA', '102145-9')]])] }));
    abrir(`/efetivo-por-dia?data=${DIA}`);
    const card = await screen.findByRole('region', { name: 'Incêndio' });
    expect(within(card).queryByText(/^do dia/)).toBeNull();
    expect(within(card).queryByText('o serviço de hoje')).toBeNull();
    expect(card.querySelector('[data-comeca-hoje], [data-ninguem-de-ontem], [data-ontem]')).toBeNull();
  });

  it('a guarnição que entra às 00h no próprio dia aparece como qualquer serviço, sem pontilhado', async () => {
    // o PE-Seguro das 00h às 08h: o serviço de hoje começa às 00h, não há o que separar
    api(comIncendio({}, { funcoes: [funcao('Motorista', [[deHoje('SD', 'SOUZA', '106233-1', 0, 480)]])] }));
    abrir(`/efetivo-por-dia?data=${DIA}`);
    const card = await screen.findByRole('region', { name: 'Incêndio' });
    expect(within(card).getByText('SOUZA').closest('[data-placa]')).toHaveTextContent('106233-1');
    expect(card.querySelector('[data-comeca-hoje]')).toBeNull();
  });
});

describe('"Sem escala" com quem vem de ontem (6.133)', () => {
  const plantao = { alocacaoId: 'x-2', militarId: 'm-3', posto: 'SD', nomeGuerra: 'PLANTAO', lotacao: 'DA / 2º GB', motorista: false, cnh: [] };
  const expediente = { alocacaoId: 'x-1', militarId: 'm-1', posto: 'SD', nomeGuerra: 'ARAUJO', lotacao: 'DA / 2º GB', motorista: false, cnh: [] };
  // a API manda os grupos por hora de início: o de ontem (00h) vem primeiro
  const semEscala: EfetivoDoDia['semEscala'] = [
    { servico: { id: 's-sob', nome: 'Sobreaviso', cor: '#555555' }, inicio: '00:00', fim: '07:00', vemDoDia: ONTEM, militares: [plantao] },
    { servico: { id: 's-exp', nome: 'Expediente', cor: '#8A94A1' }, inicio: '08:00', fim: '16:00', militares: [expediente] },
  ];

  it('em "Sem escala", quem vem de ontem fica no fim da lista, apagado, só com a patente e o nome', async () => {
    api({ ...VAZIO, semEscala });
    abrir(`/efetivo-por-dia?data=${DIA}`);
    const bloco = await screen.findByRole('region', { name: 'Sem escala' });
    // o grupo de hoje primeiro; o de ontem no fim
    const servicos = [...bloco.querySelectorAll('[data-grupo-sem-escala]')].map((g) => g.getAttribute('data-grupo-sem-escala'));
    expect(servicos).toEqual(['Expediente', 'Sobreaviso']);
    const linha = within(bloco).getByRole('button', { name: 'SD PLANTAO, vem do dia 6, até 07h' });
    expect(linha.textContent).toBe('SD PLANTAO');
    expect(linha).not.toHaveTextContent('DA / 2º GB');
    expect(within(linha).getByText('PLANTAO')).toHaveClass('text-ontem');
    expect(linha.closest('[data-placa]')).toBeNull();
    expect(within(bloco).getByText('do dia 6, até 07h')).toHaveClass('text-ontem');
    // o de hoje segue com a placa inteira, e o número conta só quem é do dia
    expect(within(bloco).getByText('ARAUJO').closest('[data-placa]')).toHaveTextContent('DA / 2º GB');
    expect(within(bloco).getByText('1')).toBeInTheDocument();
  });

  it('em "Sem escala", o clique na linha apagada leva ao dia em que o turno começou', async () => {
    api({ ...VAZIO, semEscala });
    const router = abrir(`/efetivo-por-dia?data=${DIA}`);
    await userEvent.click(within(await screen.findByRole('region', { name: 'Sem escala' })).getByRole('button', { name: 'SD PLANTAO, vem do dia 6, até 07h' }));
    await waitFor(() => expect(dataNaTela(router)).toBe(ONTEM));
  });

  it('só com gente de ontem em "Sem escala", o título não conta ninguém', async () => {
    api({ ...VAZIO, semEscala: [semEscala[0]!] });
    abrir(`/efetivo-por-dia?data=${DIA}`);
    const bloco = await screen.findByRole('region', { name: 'Sem escala' });
    expect(within(bloco).queryByText('1')).toBeNull();
  });
});
