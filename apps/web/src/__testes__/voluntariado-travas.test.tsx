import type { FaixaDeDisponibilidade, MeuVoluntariado, ServicoNoVoluntariado } from 'contratos';
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import type { EuDaApi } from '@/api/eu';
import { abrir, cartasProntas, chamadasA, corpoEnviado, EU_EXEMPLO, simularApi } from './apoio';
import { corDoFio, corLegivel, estiloDaMarca } from '@/lib/cores';
import { fixarHoje } from './relogio-fixo';

// 6.186.1, Tarefa 1: o calendário sem coleta: a janela de edição, os serviços que ocupam e travam. Dados fictícios: hoje é 13/12/2026.
fixarHoje('2026-12-13');
const MES = '2026-12';
const UNIDADE = EU_EXEMPLO.unidades[0]!;
const COMUM: EuDaApi = { ...EU_EXEMPLO, papeis: [], unidades: [UNIDADE], lotacao: UNIDADE };
const BLOCOS = [{ inicio: '00:00', fim: '08:00' }, { inicio: '08:00', fim: '16:00' }, { inicio: '16:00', fim: '24:00' }];
const dia = (n: number) => `${MES}-${String(n).padStart(2, '0')}`;
const faixa = (n: number, inicio: string, fim: string): FaixaDeDisponibilidade => ({ data: dia(n), inicio, fim });
const servico = (n: number, inicio: string, fim: string, rotulo: string, cor: string, consideraVoluntariado = false): ServicoNoVoluntariado => ({ data: dia(n), inicio, fim, servico: rotulo.split(' ')[0]!, cor, rotulo, consideraVoluntariado });
const SERVICOS = [
  servico(16, '08:00', '24:00', 'Pronto 8h às 8h', '#2F8F5B'),
  servico(17, '00:00', '08:00', 'Pronto até 8h', '#2F8F5B'),
  servico(18, '16:00', '24:00', 'PJES 16h às 24h', '#6E56A8', true),
  servico(30, '08:00', '16:00', 'PJES 8h às 16h', '#6E56A8', true),
];
const meu = (extra: Partial<MeuVoluntariado> = {}): MeuVoluntariado => ({
  militarId: 'm-eu', mes: MES, faixas: [faixa(10, '08:00', '16:00'), faixa(18, '16:00', '24:00'), faixa(20, '08:00', '16:00')], marcacoes: [], doMesAnterior: [], blocos: BLOCOS, folgas: null, servicos: SERVICOS,
  editavel: { de: dia(13), ate: dia(31) }, podeEditar: true, motivoDaEdicao: null, militar: { posto: 'Sd', nomeGuerra: 'FICTICIO', matricula: '100200-1', lotacao: '1ª SB / 2º GB' },
  podeMarcar: true, motivo: null, voluntarioPjes: true, lotacao: '1ª SB', ...extra,
});
function api(dados: MeuVoluntariado = meu(), extra: Parameters<typeof simularApi>[0] = {}) {
  return simularApi({ '/api/eu': { status: 200, corpo: COMUM }, [`GET /api/eu/voluntariado/${MES}`]: { status: 200, corpo: dados }, ...extra });
}
const abrirTela = async () => {
  abrir(`/meu-voluntariado?mes=${MES}`);
  return screen.findByRole('group', { name: 'Calendário do voluntariado' });
};
/** A cor como o jsdom a devolve em `style.backgroundColor` (rgb). */
const emRgb = (hex: string) => `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`;
const linha = (cal: HTMLElement, n: number) => cal.querySelector<HTMLElement>(`[data-linha-do-dia="${dia(n)}"]`)!;
const bloco = (cal: HTMLElement, n: number, de: string, ate: string, resto = '') => within(cal).getByRole('button', { name: `Dia ${n}, ${de} às ${ate}${resto}` });

afterEach(() => window.localStorage.clear());

describe('o calendário sem coleta: a janela e o que o serviço faz (6.186.1)', () => {
  it('a frase do alto diz até quando dá para mudar, e o cartão traz o posto, o nome e a lotação', async () => {
    api();
    await abrirTela();
    expect(screen.getByText('Marque os dias e horários em que você aceita tirar serviço extra. Dá para mudar de hoje, 13/12, até 31 de janeiro. Dia que passou não muda.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /SD ANDRADE/ })).toBeInTheDocument();
    expect(screen.queryByText(/coleta/i)).toBeNull();
  });

  it('o dia que passou fica apagado, sem a tecla do número e sem o "Outro horário", e o bloco não se marca; o de hoje leva o selo "hoje"', async () => {
    api();
    const cal = await abrirTela();
    const passado = linha(cal, 10);
    expect(passado).toHaveClass('opacity-50');
    expect(within(passado).queryByRole('button', { name: /marcar o dia inteiro/ })).toBeNull();
    expect(within(passado).queryByRole('button', { name: 'Outro horário do dia 10' })).toBeNull();
    expect(within(passado).queryByRole('button', { name: /^Dia 10, 08h/ })).toBeNull();
    expect(within(passado).getByRole('img', { name: 'Dia 10, 8h às 16h: marcado' })).toBeInTheDocument();
    const hoje = linha(cal, 13);
    expect(within(hoje).getByText('hoje')).toBeInTheDocument();
    expect(within(hoje).getByRole('button', { name: 'Dia 13: marcar o dia inteiro' })).toBeInTheDocument();
    expect(within(linha(cal, 12)).queryByText('hoje')).toBeNull();
  });

  it('os dias não trazem o texto dos serviços; a legenda no alto lista os serviços do mês, cada um na sua cor (6.207)', async () => {
    api();
    const cal = await abrirTela();
    expect(cal.querySelectorAll('[data-servico]')).toHaveLength(0);
    expect(within(cal).queryByText('Pronto 8h às 8h')).toBeNull();
    const legenda = screen.getByRole('list', { name: 'Serviços do mês' });
    const itens = within(legenda).getAllByRole('listitem');
    // um por serviço (e não um por dia nem por turno), em ordem de nome
    expect(itens.map((i) => i.textContent)).toEqual(['PJES', 'Pronto']);
    expect(itens.map((i) => i.querySelector<HTMLElement>('span[aria-hidden]')!.style.backgroundColor)).toEqual(['rgb(110, 86, 168)', emRgb(corLegivel('#2F8F5B').fundo)]);
    // a legenda vem antes do calendário
    expect(legenda.compareDocumentPosition(cal) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('a dica do bloco diz o serviço e o horário; com dois serviços no mesmo bloco, os dois, e o toque também', async () => {
    api(meu({ servicos: [...SERVICOS, servico(22, '08:00', '12:00', 'PJES 8h às 12h', '#6E56A8'), servico(22, '12:00', '16:00', 'Bioma 12h às 16h', '#C08A1E')] }));
    const cal = await abrirTela();
    expect(bloco(cal, 16, '8h', '16h', ': ocupado, Pronto 8h às 8h')).toHaveAttribute('title', 'Pronto 8h às 8h');
    expect(bloco(cal, 18, '16h', '24h', ': marcado e travado, PJES 16h às 24h')).toHaveAttribute('title', 'Escalado em PJES 16h às 24h');
    const dois = bloco(cal, 22, '8h', '16h', ': ocupado, PJES 8h às 12h');
    expect(dois).toHaveAttribute('title', 'PJES 8h às 12h e Bioma 12h às 16h');
    await userEvent.click(dois);
    expect(screen.getByRole('status', { name: 'Aviso do calendário' })).toHaveTextContent('Você já está escalado: PJES 8h às 12h e Bioma 12h às 16h. Este horário não se marca.');
  });

  it('no dia que passou, tocar no bloco ocupado ainda diz o serviço', async () => {
    api(meu({ servicos: [...SERVICOS, servico(11, '08:00', '16:00', 'PJES 8h às 16h', '#6E56A8')] }));
    const cal = await abrirTela();
    await userEvent.click(bloco(cal, 11, '8h', '16h', ': ocupado, PJES 8h às 16h'));
    expect(screen.getByRole('status', { name: 'Aviso do calendário' })).toHaveTextContent('PJES 8h às 16h');
    // o bloco sem serviço do dia que passou continua só de ver
    expect(within(linha(cal, 11)).getByRole('img', { name: 'Dia 11, 0h às 8h: não marcado' })).toBeInTheDocument();
  });

  it('Enter no bloco ocupado do dia que passou diz o serviço, e não salva', async () => {
    const f = api(meu({ servicos: [...SERVICOS, servico(11, '08:00', '16:00', 'PJES 8h às 16h', '#6E56A8')] }), { [`PATCH /api/eu/voluntariado/${MES}`]: { status: 200, corpo: meu() } });
    const cal = await abrirTela();
    await userEvent.click(screen.getByRole('button', { name: 'Limpar' }));
    bloco(cal, 11, '8h', '16h', ': ocupado, PJES 8h às 16h').focus();
    await userEvent.keyboard('{Enter}');
    expect(screen.getByRole('status', { name: 'Aviso do calendário' })).toHaveTextContent('PJES 8h às 16h');
    expect(chamadasA(f, `PATCH /api/eu/voluntariado/${MES}`)).toBe(0);
  });

  it('o selo de hoje vem sem o fundo vinho; o fio no alto do cartão do dia continua', async () => {
    api();
    const cal = await abrirTela();
    const hoje = linha(cal, 13);
    expect(within(hoje).getByText('hoje')).not.toHaveClass('bg-vinho');
    expect(hoje.className).toContain('shadow-[inset_0_3px_0_var(--color-vinho-texto)]');
  });

  it('o bloco que um serviço toca fica ocupado (cinza), com o nome do serviço no leitor de tela; clicar dá o recado e não marca', async () => {
    api();
    const cal = await abrirTela();
    for (const [n, de, ate] of [[16, '8h', '16h'], [16, '16h', '24h'], [17, '0h', '8h']] as const) {
      expect(bloco(cal, n, de, ate, ': ocupado, ' + (n === 17 ? 'Pronto até 8h' : 'Pronto 8h às 8h'))).toHaveAttribute('aria-disabled', 'true');
    }
    const ocupado = bloco(cal, 16, '8h', '16h', ': ocupado, Pronto 8h às 8h');
    await userEvent.click(ocupado);
    expect(screen.getByRole('status', { name: 'Aviso do calendário' })).toHaveTextContent('Você já está escalado: Pronto 8h às 8h. Este horário não se marca.');
    expect(screen.queryByText(/Alterações não salvas/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Salvar' })).toBeDisabled();
  });

  it('o bloco marcado que um serviço voluntário usa fica travado, com o cadeado; clicar dá o recado do próprio, e a marca continua', async () => {
    api();
    const cal = await abrirTela();
    const travado = bloco(cal, 18, '16h', '24h', ': marcado e travado, PJES 16h às 24h');
    expect(travado).toHaveAttribute('aria-pressed', 'true');
    expect(travado.querySelector('svg')).not.toBeNull();
    await userEvent.click(travado);
    expect(screen.getByRole('status', { name: 'Aviso do calendário' })).toHaveTextContent('Você está escalado em PJES 16h às 24h: a marca fica enquanto o serviço existir.');
    expect(bloco(cal, 18, '16h', '24h', ': marcado e travado, PJES 16h às 24h')).toBeInTheDocument();
    // escalado sem ter marcado: ocupado, sem marca
    expect(bloco(cal, 30, '8h', '16h', ': ocupado, PJES 8h às 16h')).toBeInTheDocument();
  });

  // 6.240: o fio do serviço nas amostras (e nos blocos) é a cor ajustada, a mesma da legenda do alto; a salva (#2F8F5B, que o texto branco não alcança) não aparece
  it('6.240: o fio da amostra "Ocupado por um serviço" leva a cor ajustada do serviço', async () => {
    api();
    await abrirTela();
    const amostra = screen.getByText('Ocupado por um serviço').firstElementChild as HTMLElement;
    expect(amostra.style.getPropertyValue('--serv')).toBe(corLegivel('#2F8F5B').fundo);
    expect(corLegivel('#2F8F5B').fundo).not.toBe('#2F8F5B');
  });

  it('a legenda explica as três marcas', async () => {
    api();
    await abrirTela();
    expect(screen.getByText('Ocupado por um serviço')).toBeInTheDocument();
    expect(screen.getByText('Marcado e travado pelo serviço')).toBeInTheDocument();
    expect(screen.getByText('Marcado')).toBeInTheDocument();
  });

  it('o número do dia marca só os blocos livres: o ocupado fica vazio e o travado fica', async () => {
    api(meu(), { [`PATCH /api/eu/voluntariado/${MES}`]: { status: 200, corpo: meu() } });
    const cal = await abrirTela();
    await userEvent.click(within(cal).getByRole('button', { name: 'Dia 18: marcar o dia inteiro' }));
    expect(bloco(cal, 18, '0h', '8h')).toHaveAttribute('aria-pressed', 'true');
    expect(bloco(cal, 18, '8h', '16h')).toHaveAttribute('aria-pressed', 'true');
    expect(bloco(cal, 18, '16h', '24h', ': marcado e travado, PJES 16h às 24h')).toBeInTheDocument();
    // o 16 só tem a madrugada livre
    await userEvent.click(within(cal).getByRole('button', { name: 'Dia 16: marcar o dia inteiro' }));
    expect(bloco(cal, 16, '0h', '8h')).toHaveAttribute('aria-pressed', 'true');
    expect(bloco(cal, 16, '8h', '16h', ': ocupado, Pronto 8h às 8h')).toBeInTheDocument();
  });

  it('"Limpar" só mexe nos dias que se editam: o passado e a marca travada ficam; o PATCH leva só o que mudou (Review Focus 2)', async () => {
    const f = api(meu(), { [`PATCH /api/eu/voluntariado/${MES}`]: { status: 200, corpo: meu() } });
    await abrirTela();
    await userEvent.click(screen.getByRole('button', { name: 'Limpar' }));
    expect(screen.getByRole('status', { name: 'Alterações' })).toHaveTextContent('Alterações não salvas: 1 dia');
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(chamadasA(f, `PATCH /api/eu/voluntariado/${MES}`)).toBe(1));
    expect(corpoEnviado(f, `PATCH /api/eu/voluntariado/${MES}`)).toEqual({ dias: [{ data: dia(20), faixas: [] }] });
  });

  it('"Todos os sábados e domingos" pula os blocos com serviço e os dias que passaram', async () => {
    const f = api(meu({ faixas: [] }), { [`PATCH /api/eu/voluntariado/${MES}`]: { status: 200, corpo: meu({ faixas: [] }) } });
    const cal = await abrirTela();
    await userEvent.click(screen.getByRole('button', { name: 'Todos os sábados e domingos' }));
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(chamadasA(f, `PATCH /api/eu/voluntariado/${MES}`)).toBe(1));
    const enviados = (corpoEnviado(f, `PATCH /api/eu/voluntariado/${MES}`) as { dias: { data: string }[] }).dias.map((d) => d.data);
    // sábados e domingos de dezembro de 2026 a partir do 13: 13, 19, 20, 26, 27
    expect(enviados).toEqual([13, 19, 20, 26, 27].map(dia));
    expect(cal).toBeInTheDocument();
  });

  it('salvar manda só os dias que mudaram e diz quantos', async () => {
    const f = api(meu(), { [`PATCH /api/eu/voluntariado/${MES}`]: { status: 200, corpo: meu({ faixas: [...meu().faixas, faixa(19, '08:00', '16:00')] }) } });
    const cal = await abrirTela();
    expect(screen.getByRole('button', { name: 'Salvar' })).toBeDisabled();
    await userEvent.click(bloco(cal, 19, '8h', '16h'));
    expect(screen.getByRole('status', { name: 'Alterações' })).toHaveTextContent('Alterações não salvas: 1 dia');
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByText('Voluntariado de dezembro salvo: 1 dia mudado.')).toBeInTheDocument();
    expect(corpoEnviado(f, `PATCH /api/eu/voluntariado/${MES}`)).toEqual({ dias: [{ data: dia(19), faixas: [{ inicio: '08:00', fim: '16:00' }] }] });
  });

  it('o "Outro horário" que bate com um serviço é recusado na própria janela (Review Focus 3)', async () => {
    api();
    await abrirTela();
    await userEvent.click(screen.getByRole('button', { name: 'Outro horário do dia 16' }));
    const painel = screen.getByRole('dialog', { name: 'Horários extras do dia 16' });
    await userEvent.click(within(painel).getByRole('button', { name: 'Adicionar horário' }));
    await userEvent.type(within(painel).getByLabelText('Início do horário 1'), '1000');
    await userEvent.type(within(painel).getByLabelText('Fim do horário 1'), '1200');
    await userEvent.tab();
    expect(within(painel).getByRole('alert')).toHaveTextContent('Você já está escalado: Pronto 8h às 8h. Este horário não se marca.');
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('status', { name: 'Alterações' })).toBeNull();
  });

  it('o mês que não se edita (a API diz o motivo) fica só para ver: sem teclas, atalhos, "Limpar" nem "Salvar"', async () => {
    api(meu({ editavel: null, podeMarcar: false, motivo: 'Dezembro já passou: fica só para ver.' }));
    const cal = await abrirTela();
    expect(screen.getByText('Dezembro já passou: fica só para ver.')).toBeInTheDocument();
    // sobra só o bloco com serviço, que diz qual é ao tocar (6.207)
    for (const b of within(cal).queryAllByRole('button')) expect(b).toHaveAccessibleName(/: (ocupado|marcado e travado), /);
    expect(screen.queryByRole('button', { name: 'Salvar' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Limpar' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Todos os sábados/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Como marcar' })).toBeNull();
  });

  it('arrastar com o mouse de um bloco livre por cima de um ocupado não marca o ocupado', async () => {
    const f = api(meu(), { [`PATCH /api/eu/voluntariado/${MES}`]: { status: 200, corpo: meu() } });
    const cal = await abrirTela();
    const mouse = { button: 0, pointerType: 'mouse' };
    fireEvent.pointerDown(bloco(cal, 16, '0h', '8h'), mouse);
    fireEvent.pointerEnter(bloco(cal, 16, '8h', '16h', ': ocupado, Pronto 8h às 8h'), mouse);
    fireEvent.pointerUp(window);
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(chamadasA(f, `PATCH /api/eu/voluntariado/${MES}`)).toBe(1));
    expect(corpoEnviado(f, `PATCH /api/eu/voluntariado/${MES}`)).toEqual({ dias: [{ data: dia(16), faixas: [{ inicio: '00:00', fim: '08:00' }] }] });
  });

  it('"Copiar de …" não põe marca em bloco com serviço nem tira a travada (Review Focus 2)', async () => {
    const doMesAnterior = [{ data: '2026-11-16', inicio: '00:00', fim: '24:00' }, { data: '2026-11-18', inicio: '00:00', fim: '08:00' }];
    const f = api(meu({ doMesAnterior }), { [`PATCH /api/eu/voluntariado/${MES}`]: { status: 200, corpo: meu({ doMesAnterior }) } });
    await abrirTela();
    await userEvent.click(screen.getByRole('button', { name: 'Copiar de novembro' }));
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(chamadasA(f, `PATCH /api/eu/voluntariado/${MES}`)).toBe(1));
    expect(corpoEnviado(f, `PATCH /api/eu/voluntariado/${MES}`)).toEqual({ dias: [
      // no 16 só a madrugada é livre; no 18 vem a do mês anterior e fica a travada; o 20 (sem nada em novembro) se esvazia
      { data: dia(16), faixas: [{ inicio: '00:00', fim: '08:00' }] },
      { data: dia(18), faixas: [{ inicio: '00:00', fim: '08:00' }, { inicio: '16:00', fim: '24:00' }] },
      { data: dia(20), faixas: [] },
    ] });
  });

  it('o horário extra que um serviço voluntário usa não se tira no "Outro horário"', async () => {
    api(meu({ faixas: [faixa(18, '17:00', '19:00'), faixa(21, '17:00', '19:00')] }));
    await abrirTela();
    await userEvent.click(screen.getByRole('button', { name: 'Outro horário do dia 18' }));
    expect(within(screen.getByRole('dialog', { name: 'Horários extras do dia 18' })).queryByRole('button', { name: 'Tirar o horário 1' })).toBeNull();
    await userEvent.keyboard('{Escape}');
    await userEvent.click(screen.getByRole('button', { name: 'Outro horário do dia 21' }));
    expect(within(screen.getByRole('dialog', { name: 'Horários extras do dia 21' })).getByRole('button', { name: 'Tirar o horário 1' })).toBeInTheDocument();
  });
});

// a API que muda de estado depois do primeiro PATCH: `depois` diz o que cada caminho passa a responder
function mudaDepoisDeGravar(f: ReturnType<typeof simularApi>, depois: Record<string, unknown>) {
  const antes = f.getMockImplementation()!;
  let gravou = false;
  f.mockImplementation(async (entrada, init) => {
    const caminho = new URL(String(entrada), 'http://localhost').pathname;
    if (init?.method === 'PATCH') gravou = true;
    else if (gravou && caminho in depois) return new Response(JSON.stringify(depois[caminho]), { status: 200, headers: { 'Content-Type': 'application/json' } });
    return antes(entrada, init);
  });
  return f;
}

describe('o que muda no servidor com a tela aberta (revisão final da 6.186.1)', () => {
  it('escalado enquanto marcava: depois da recusa, o que o serviço passou a ocupar volta atrás, o resto fica e dá para salvar', async () => {
    const comOServico = meu({ servicos: [...SERVICOS, servico(19, '08:00', '16:00', 'Pronto 8h às 16h', '#2F8F5B')] });
    const f = mudaDepoisDeGravar(api(meu(), { [`PATCH /api/eu/voluntariado/${MES}`]: { status: 409, corpo: { erro: 'Você já está escalado: Pronto 8h às 16h. Este horário não se marca.' } } }), { [`/api/eu/voluntariado/${MES}`]: comOServico });
    const cal = await abrirTela();
    await userEvent.click(bloco(cal, 19, '8h', '16h'));
    await userEvent.click(bloco(cal, 21, '8h', '16h'));
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Você já está escalado: Pronto 8h às 16h.');
    await waitFor(() => expect(bloco(cal, 19, '8h', '16h', ': ocupado, Pronto 8h às 16h')).toBeInTheDocument());
    expect(bloco(cal, 21, '8h', '16h')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('status', { name: 'Alterações' })).toHaveTextContent('Alterações não salvas: 1 dia');
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(chamadasA(f, `PATCH /api/eu/voluntariado/${MES}`)).toBe(2));
    const [, segundo] = f.mock.calls.filter(([, init]) => init?.method === 'PATCH');
    expect(JSON.parse(String(segundo![1]!.body))).toEqual({ dias: [{ data: dia(21), faixas: [{ inicio: '08:00', fim: '16:00' }] }] });
  });

  it('salvo o voluntariado, o lembrete some da tela inicial sem recarregar a página', async () => {
    const f = api(meu(), { '/api/eu': { status: 200, corpo: { ...COMUM, lembreteVoluntariado: '2027-01' } }, [`PATCH /api/eu/voluntariado/${MES}`]: { status: 200, corpo: meu() } });
    mudaDepoisDeGravar(f, { '/api/eu': { ...COMUM, lembreteVoluntariado: null } });
    const router = abrir(`/meu-voluntariado?mes=${MES}`);
    const cal = await screen.findByRole('group', { name: 'Calendário do voluntariado' });
    await userEvent.click(bloco(cal, 19, '8h', '16h'));
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    await screen.findByText(/salvo: 1 dia mudado/);
    await act(() => router.navigate({ to: '/' }));
    await cartasProntas();
    expect(screen.getByText('Meu voluntariado').closest('a')).toHaveTextContent('Marque os dias em que pode trabalhar');
  });

  it('o aviso "salvo" some na primeira mudança seguinte', async () => {
    api(meu(), { [`PATCH /api/eu/voluntariado/${MES}`]: { status: 200, corpo: meu({ faixas: [...meu().faixas, faixa(19, '08:00', '16:00')] }) } });
    const cal = await abrirTela();
    await userEvent.click(bloco(cal, 19, '8h', '16h'));
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByText('Voluntariado de dezembro salvo: 1 dia mudado.')).toBeInTheDocument();
    await userEvent.click(bloco(cal, 21, '8h', '16h'));
    expect(screen.queryByText(/salvo:/)).toBeNull();
  });
});

describe('os acabamentos das telas (6.191)', () => {
  const abrirExtra = async (n: number) => {
    await userEvent.click(screen.getByRole('button', { name: `Outro horário do dia ${n}` }));
    return within(screen.getByRole('dialog', { name: `Horários extras do dia ${n}` }));
  };

  it('o "Outro horário" diz o que não dá para marcar no dia, e a hora de dentro de um serviço é acusada no campo assim que é digitada (Review Focus 3)', async () => {
    api();
    await abrirTela();
    const painel = await abrirExtra(16);
    expect(painel.getByText('Não dá para marcar: 8h às 24h (Pronto 8h às 8h).')).toBeInTheDocument();
    await userEvent.click(painel.getByRole('button', { name: 'Adicionar horário' }));
    // só o início, ainda sem o fim
    await userEvent.type(painel.getByLabelText('Início do horário 1'), '1000');
    expect(painel.getByRole('alert')).toHaveTextContent('Você já está escalado: Pronto 8h às 8h. Este horário não se marca.');
    expect(painel.getByLabelText('Início do horário 1')).toHaveAttribute('aria-invalid', 'true');
    // o começo do serviço pode ser o fim do horário: 06:00 às 08:00 é livre
    await userEvent.clear(painel.getByLabelText('Início do horário 1'));
    await userEvent.type(painel.getByLabelText('Início do horário 1'), '0600');
    await userEvent.type(painel.getByLabelText('Fim do horário 1'), '0800');
    expect(painel.queryByRole('alert')).toBeNull();
  });

  it('a marca antiga por baixo de um bloco cinza não entra na conta das horas', async () => {
    api(meu({ faixas: [...meu().faixas, faixa(16, '08:00', '16:00')] }));
    await abrirTela();
    expect(screen.getByText('24 horas em 3 dias.')).toBeInTheDocument();
  });

  it('o dia todo ocupado não oferece "marcar o dia inteiro": o botão diz que está ocupado e não marca', async () => {
    api(meu({ faixas: [], servicos: [...SERVICOS, servico(25, '00:00', '24:00', 'Guarda 0h às 24h', '#2F8F5B')] }));
    const cal = await abrirTela();
    const botao = within(cal).getByRole('button', { name: 'Dia 25: ocupado' });
    expect(botao).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(botao);
    expect(screen.queryByRole('status', { name: 'Alterações' })).toBeNull();
  });

  it('no celular, sem o texto dos serviços: os outros horários vão logo abaixo da barra, e o toque no bloco ocupado diz o serviço (6.207)', async () => {
    const original = window.matchMedia;
    window.matchMedia = ((consulta: string) => ({ matches: consulta === '(max-width: 767px)', media: consulta, onchange: null, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false })) as typeof window.matchMedia;
    try {
      api(meu({ faixas: [faixa(17, '09:00', '09:30')] }));
      const cal = await abrirTela();
      expect(within(cal).queryByText(/Pronto/)).toBeNull();
      expect(linha(cal, 17).querySelector('[data-outras]')).toHaveClass('row-start-2');
      await userEvent.click(bloco(cal, 16, '8h', '16h', ': ocupado, Pronto 8h às 8h'));
      const aviso = screen.getByRole('status', { name: 'Aviso do calendário' });
      expect(aviso).toHaveTextContent('Você já está escalado: Pronto 8h às 8h. Este horário não se marca.');
      // o recado vai na barra fixa de baixo: depois das 31 linhas, ele ficaria fora da tela
      expect(aviso.closest('[data-barra-de-salvar]')).not.toBeNull();
    } finally {
      window.matchMedia = original;
    }
  });
});


// 6.276: o serviço de uma escala em rascunho aparece no calendário, só para ver: um fio tracejado e a dica; não ocupa, não trava e não muda o que se pode marcar.
describe('o serviço em rascunho no calendário (6.276)', () => {
  const rascunho = (n: number, inicio: string, fim: string, rotulo: string, cor = '#B5482A', considera = false) => servico(n, inicio, fim, rotulo, cor, considera);
  const DICA = 'Em rascunho: ainda pode mudar. Plantão 8h às 16h';
  const comRascunho = (extra: Partial<MeuVoluntariado> = {}, ...r: ServicoNoVoluntariado[]) => meu({ servicosEmRascunho: r.length ? r : [rascunho(22, '08:00', '16:00', 'Plantão 8h às 16h')], ...extra });
  const doRascunho = (cal: HTMLElement, n: number, de = '8h', ate = '16h') => within(cal).getByRole('button', { name: new RegExp(`^Dia ${n}, ${de} às ${ate}`) });

  it('o bloco leva o fio tracejado na cor do serviço e a dica; segue um bloco comum de marcar: sem aria-disabled, e o clique marca', async () => {
    api(comRascunho());
    const cal = await abrirTela();
    const b = doRascunho(cal, 22);
    expect(b.querySelector('[data-rascunho]')).not.toBeNull();
    expect(b.querySelector('[data-rascunho]')).toHaveClass('border-dashed');
    expect(b).toHaveAttribute('title', expect.stringContaining(DICA));
    expect(b).toHaveAccessibleName(expect.stringContaining(DICA));
    expect(b).not.toHaveAttribute('aria-disabled');
    expect(b).toHaveAttribute('aria-pressed', 'false');
    await userEvent.click(b);
    expect(doRascunho(cal, 22)).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByRole('status', { name: 'Aviso do calendário' })).toBeNull();
    // o fio não aparece nos outros blocos do dia
    expect(within(cal).getByRole('button', { name: /^Dia 22, 16h às 24h/ }).querySelector('[data-rascunho]')).toBeNull();
  });

  // 6.294 (item 255): o fio é tracejado, de 2 px, na cor do serviço, com um traço de apoio (um contorno de 1 px por cima e por baixo) na cor que contrasta com a do serviço, para se ler no bloco claro e no escuro
  describe('o fio e o traço de apoio (6.294)', () => {
    // o navegador devolve as cores já normalizadas (rgb): compara pelo mesmo caminho
    const normalizada = (cor: string) => {
      const e = document.createElement('i');
      e.style.borderColor = cor;
      return e.style.borderColor;
    };
    const CASOS = [['amarelo', '#FFE14D'], ['vinho', '#8E1B1B'], ['azul-escuro', '#1E3A8A'], ['ciano claro', '#7DD3FC']] as const;

    it.each(CASOS)('o fio do serviço %s tem 2 px tracejado na cor do serviço e o apoio que contrasta com ela', async (_nome, cor) => {
      api(comRascunho({}, rascunho(22, '08:00', '16:00', 'Plantão 8h às 16h', cor)));
      const cal = await abrirTela();
      const fio = doRascunho(cal, 22).querySelector<HTMLElement>('[data-rascunho]')!;
      const daCor = estiloDaMarca(cor).backgroundColor;
      expect(fio).toHaveClass('border-b-2', 'border-dashed');
      expect(fio.style.borderColor).toBe(normalizada(daCor));
      expect(fio.style.getPropertyValue('--apoio-do-fio')).toBe(corDoFio(daCor));
      // o contorno de apoio é feito com a cor do apoio, por cima e por baixo do fio
      expect(fio.className).toContain('drop-shadow(0_1px_0_var(--apoio-do-fio))');
      expect(fio.className).toContain('drop-shadow(0_-1px_0_var(--apoio-do-fio))');
    });

    it('o apoio do amarelo é escuro e o do vinho é claro', async () => {
      api(comRascunho({}, rascunho(22, '08:00', '16:00', 'Plantão 8h às 16h', '#FFE14D'), rascunho(23, '08:00', '16:00', 'Guarda 8h às 16h', '#8E1B1B')));
      const cal = await abrirTela();
      expect(doRascunho(cal, 22).querySelector<HTMLElement>('[data-rascunho]')!.style.getPropertyValue('--apoio-do-fio')).toBe('#1C2430');
      expect(doRascunho(cal, 23).querySelector<HTMLElement>('[data-rascunho]')!.style.getPropertyValue('--apoio-do-fio')).toBe('#FFFFFF');
    });

    it('a legenda "Em rascunho (ainda pode mudar)" desenha o mesmo fio e o mesmo apoio do bloco, dentro de uma amostra sem contorno próprio', async () => {
      api(comRascunho({}, rascunho(22, '08:00', '16:00', 'Plantão 8h às 16h', '#8E1B1B')));
      const cal = await abrirTela();
      const bloco = doRascunho(cal, 22).querySelector<HTMLElement>('[data-rascunho]')!;
      const amostra = within(cal.parentElement as HTMLElement).getByText('Em rascunho (ainda pode mudar)').firstElementChild as HTMLElement;
      // o contorno de apoio acompanha a silhueta do que tem o filtro: na amostra (que tem fundo) ele contornaria a caixa inteira, e não os traços; por isso o fio é um filho sem fundo, como no bloco
      expect(amostra.className).not.toContain('drop-shadow');
      expect(amostra).not.toHaveClass('border-dashed');
      const fio = amostra.querySelector<HTMLElement>('[data-amostra-do-rascunho]')!;
      expect(fio).not.toBeNull();
      expect(fio).toHaveClass('border-b-2', 'border-dashed');
      expect(fio.className).toContain('drop-shadow(0_1px_0_var(--apoio-do-fio))');
      expect(fio.className).toContain('drop-shadow(0_-1px_0_var(--apoio-do-fio))');
      expect(fio.style.borderColor).toBe(bloco.style.borderColor);
      expect(fio.style.getPropertyValue('--apoio-do-fio')).toBe(bloco.style.getPropertyValue('--apoio-do-fio'));
    });
  });

  it('o rascunho que considera o voluntariado, sobre uma marca: sem cadeado, e o clique desmarca', async () => {
    api(comRascunho({ faixas: [faixa(22, '08:00', '16:00')] }, rascunho(22, '08:00', '16:00', 'Plantão 8h às 16h', '#6E56A8', true)));
    const cal = await abrirTela();
    const b = doRascunho(cal, 22);
    expect(b.querySelector('[data-cadeado]')).toBeNull();
    expect(b.querySelector('[data-rascunho]')).not.toBeNull();
    expect(b).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(b);
    expect(doRascunho(cal, 22)).toHaveAttribute('aria-pressed', 'false');
  });

  it('"Limpar" apaga também a marca do dia com rascunho, e "Todos os sábados e domingos" marca o sábado com rascunho', async () => {
    const f = api(comRascunho({ faixas: [faixa(22, '08:00', '16:00')] }), { [`PATCH /api/eu/voluntariado/${MES}`]: { status: 200, corpo: meu() } });
    const cal = await abrirTela();
    await userEvent.click(screen.getByRole('button', { name: 'Limpar' }));
    expect(doRascunho(cal, 22)).toHaveAttribute('aria-pressed', 'false');
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(corpoEnviado(f, `PATCH /api/eu/voluntariado/${MES}`)).toMatchObject({ dias: expect.arrayContaining([{ data: dia(22), faixas: [] }]) }));
  });

  it('"Todos os sábados e domingos": o sábado com rascunho é marcado', async () => {
    api(comRascunho({}, rascunho(26, '08:00', '16:00', 'Plantão 8h às 16h')));
    const cal = await abrirTela();
    await userEvent.click(screen.getByRole('button', { name: 'Todos os sábados e domingos' }));
    expect(doRascunho(cal, 26)).toHaveAttribute('aria-pressed', 'true');
  });

  it('com o mesmo horário também em um serviço que vale, o bloco é ocupado e não leva o fio: vale o desenho do que vale', async () => {
    api(comRascunho({ servicos: [...SERVICOS, rascunho(22, '08:00', '16:00', 'Guarda 8h às 16h', '#2F8F5B')] }));
    const cal = await abrirTela();
    const b = within(cal).getByRole('button', { name: /^Dia 22, 8h às 16h: ocupado, Guarda 8h às 16h/ });
    expect(b.querySelector('[data-rascunho]')).toBeNull();
    expect(b.getAttribute('title')).not.toContain('Em rascunho');
  });

  it('a legenda do alto traz o serviço em rascunho uma vez só (sem repetir o que vale), e a de baixo explica o fio só quando há rascunho no mês', async () => {
    api(comRascunho({}, rascunho(22, '08:00', '16:00', 'PJES 8h às 16h', '#6E56A8'), rascunho(23, '08:00', '16:00', 'PJES 8h às 16h', '#6E56A8'), rascunho(24, '08:00', '16:00', 'Plantão 8h às 16h')));
    const cal = await abrirTela();
    const itens = within(screen.getByRole('list', { name: 'Serviços do mês' })).getAllByRole('listitem').map((i) => i.textContent);
    expect(itens).toEqual(['PJES', 'Plantão', 'Pronto']);
    expect(within(cal.parentElement as HTMLElement).getByText('Em rascunho (ainda pode mudar)')).toBeInTheDocument();
    cleanup();
    api();
    await abrirTela();
    expect(screen.queryByText('Em rascunho (ainda pode mudar)')).toBeNull();
  });

  it('só para ver, o bloco com rascunho é um botão, e o toque diz a frase no recado; com marca do escalante, o recado junta as duas', async () => {
    api(comRascunho({ editavel: null, podeMarcar: false, motivo: 'Dezembro já passou: fica só para ver.' }, rascunho(22, '08:00', '16:00', 'Plantão 8h às 16h')));
    const cal = await abrirTela();
    const b = doRascunho(cal, 22);
    expect(b.querySelector('[data-rascunho]')).not.toBeNull();
    await userEvent.click(b);
    expect(screen.getByRole('status', { name: 'Aviso do calendário' })).toHaveTextContent('Em rascunho: ainda pode mudar. Plantão 8h às 16h.');
    // o bloco sem rascunho segue sem botão
    expect(within(cal).queryByRole('button', { name: /^Dia 23, 08h/ })).toBeNull();
  });

  it('só para ver, com marca do escalante no bloco, o recado junta as duas frases, a segunda com maiúscula', async () => {
    const marca = { data: dia(22), inicio: '08:00', fim: '16:00', por: 'escalante' as const, quem: 'Cb FONSECA', em: '2026-12-05' };
    api(comRascunho({ editavel: null, podeMarcar: false, motivo: 'Dezembro já passou: fica só para ver.', faixas: [faixa(22, '08:00', '16:00')], marcacoes: [marca] }, rascunho(22, '08:00', '16:00', 'Plantão 8h às 16h')));
    const cal = await abrirTela();
    await userEvent.click(doRascunho(cal, 22));
    const recado = screen.getByRole('status', { name: 'Aviso do calendário' }).textContent ?? '';
    expect(recado).toContain('Em rascunho: ainda pode mudar. Plantão 8h às 16h. ');
    expect(recado).toMatch(/Plantão 8h às 16h\. [A-ZÀ-Ý].*Cb FONSECA/);
  });

  it('um rascunho que só cai em bloco com serviço que vale não entra nas legendas: elas não explicam o fio que não aparece', async () => {
    api(comRascunho({ servicos: [...SERVICOS, rascunho(22, '08:00', '16:00', 'Guarda 8h às 16h', '#2F8F5B')] }));
    const cal = await abrirTela();
    expect(within(screen.getByRole('list', { name: 'Serviços do mês' })).queryByText('Plantão')).toBeNull();
    expect(within(cal.parentElement as HTMLElement).queryByText('Em rascunho (ainda pode mudar)')).toBeNull();
  });

  it('o Meu voluntariado mostra a marca e a dica (o próprio militar)', async () => {
    api(comRascunho());
    const cal = await abrirTela();
    expect(doRascunho(cal, 22).querySelector('[data-rascunho]')).not.toBeNull();
  });
});
