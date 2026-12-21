import type { AlocacaoNoTrecho, EfetivoDoDia, GuarnicaoNoEfetivo, SemFuncaoNoEfetivo, TrechoNoEfetivo } from 'contratos';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { abrir, EU_EXEMPLO, simularApi } from './apoio';

// 6.287 (item 246): no Efetivo do dia, ← e → trocam o dia e o Espaço abre o calendário; as exceções (campo de texto, janela aberta, placa pega, área que rola de lado, botão focado). Dia fictício 3/12/2026.
const DIA = '2026-12-03';
const ANTES = '2026-12-02';
const DEPOIS = '2026-12-04';
const PRONTO = { id: 's-pronto', nome: 'Pronto', cor: '#2F8F5B' };
const aloc = (alocacaoId: string, inicio: string, fim: string): AlocacaoNoTrecho => ({ alocacaoId, escalaId: 'e1', acumuloId: null, inicio, fim, acumulaCom: [] });
const ocupado = (nome: string, inicio: number, fim: number, alocacoes: AlocacaoNoTrecho[]): TrechoNoEfetivo => ({
  inicio, fim, opcoes: [], ocupante: { militarId: `m-${nome}`, posto: 'SD', nomeGuerra: nome, matricula: '100001-1', servico: PRONTO, motorista: false, cnh: [], acumulo: false, alocacoes },
});
const vaga = (inicio: number, fim: number): TrechoNoEfetivo => ({ inicio, fim, ocupante: null, opcoes: [{ escalaId: 'e1', escala: 'Ordinário', inicio: '08:00', fim: '20:00' }] });
const ABT: GuarnicaoNoEfetivo = {
  guarnicaoId: 'g-abt', nome: 'ABT', viatura: 'ABT-01', ordem: 1, ativada: true, horarios: [{ inicio: '08:00', fim: '08:00' }], faltas: [], alocados: 1,
  funcoes: [{ funcaoId: 'f-chefe', funcao: 'Chefe', minimo: 1, cnhExigida: null, linhas: [[ocupado('MOTOR', 480, 1200, [aloc('a-M', '08:00', '20:00')]), vaga(1200, 1920)]] }],
};
const SOLTO: SemFuncaoNoEfetivo['militares'][number] = { alocacaoId: 'a-SOLTO', militarId: 'm-SOLTO', posto: 'SD', nomeGuerra: 'SOLTO', servico: PRONTO, motorista: false, cnh: [] };
const efetivo = (data: string): EfetivoDoDia => ({
  data, meta: { origem: 'padrao', total: 1, ativadas: 1 }, guarnicoes: [ABT], desativadas: [], cotas: [], semEscala: [],
  semFuncao: [{ escalaId: 'e1', escala: 'Ordinário', inicio: '08:00', fim: '20:00', militares: [SOLTO] }],
});
const showPicker = vi.fn();
function api() {
  return simularApi({
    '/api/eu': { status: 200, corpo: EU_EXEMPLO },
    ...Object.fromEntries([ANTES, DIA, DEPOIS].map((d) => [`GET /api/unidades/u-1sb/efetivo-do-dia/${d}`, { status: 200, corpo: efetivo(d) }])),
    'GET /api/unidades/u-1sb/guarnicoes': { status: 200, corpo: [] },
  });
}
const campo = () => document.getElementById('ed-data') as HTMLInputElement;
const tela = async () => {
  const router = abrir(`/efetivo-por-dia?data=${DIA}`);
  await screen.findByRole('region', { name: 'ABT' });
  return router;
};
const diaDaTela = (router: ReturnType<typeof abrir>) => (router.state.location.search as { data?: string }).data;

beforeEach(() => {
  showPicker.mockReset();
  (HTMLInputElement.prototype as unknown as { showPicker: () => void }).showPicker = showPicker;
});
afterEach(() => {
  delete (HTMLInputElement.prototype as unknown as { showPicker?: () => void }).showPicker;
  window.localStorage.clear();
});

describe('os atalhos do dia no Efetivo do dia (6.287, item 246)', () => {
  it('← vai ao dia anterior e → ao seguinte', async () => {
    api();
    const router = await tela();
    await userEvent.keyboard('{ArrowRight}');
    await waitFor(() => expect(diaDaTela(router)).toBe(DEPOIS));
    await userEvent.keyboard('{ArrowLeft}');
    await waitFor(() => expect(diaDaTela(router)).toBe(DIA));
    await userEvent.keyboard('{ArrowLeft}');
    await waitFor(() => expect(diaDaTela(router)).toBe(ANTES));
  });

  it('segurar a tecla (repeat) não troca de dia de novo, e Ctrl, Alt, Meta ou Shift não valem', async () => {
    api();
    const router = await tela();
    fireEvent.keyDown(document.body, { key: 'ArrowRight', repeat: true });
    fireEvent.keyDown(document.body, { key: 'ArrowRight', ctrlKey: true });
    fireEvent.keyDown(document.body, { key: 'ArrowRight', altKey: true });
    fireEvent.keyDown(document.body, { key: 'ArrowRight', metaKey: true });
    fireEvent.keyDown(document.body, { key: 'ArrowRight', shiftKey: true });
    fireEvent.keyDown(document.body, { key: ' ', repeat: true });
    await new Promise((r) => setTimeout(r, 30));
    expect(diaDaTela(router)).toBe(DIA);
    expect(showPicker).not.toHaveBeenCalled();
  });

  it('o Espaço, com o foco no body, foca o seletor do dia e abre o calendário', async () => {
    api();
    await tela();
    fireEvent.keyDown(document.body, { key: ' ' });
    expect(document.activeElement).toBe(campo());
    expect(showPicker).toHaveBeenCalledTimes(1);
  });

  it('o navegador que não deixa abrir o calendário só foca o campo', async () => {
    api();
    await tela();
    showPicker.mockImplementation(() => {
      throw new Error('NotAllowedError');
    });
    fireEvent.keyDown(document.body, { key: ' ' });
    expect(document.activeElement).toBe(campo());
  });

  it('o Espaço com o foco num botão aciona o botão, como sempre: não abre o calendário', async () => {
    api();
    await tela();
    const botao = screen.getByRole('button', { name: 'Adicionar guarnição' });
    botao.focus();
    const acontecido = fireEvent.keyDown(botao, { key: ' ' });
    expect(acontecido).toBe(true);
    expect(showPicker).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(botao);
  });

  it('nada acontece com o foco num campo de texto ou de data', async () => {
    api();
    const router = await tela();
    campo().focus();
    fireEvent.keyDown(campo(), { key: 'ArrowRight' });
    fireEvent.keyDown(campo(), { key: ' ' });
    await new Promise((r) => setTimeout(r, 30));
    expect(diaDaTela(router)).toBe(DIA);
    expect(showPicker).not.toHaveBeenCalled();
  });

  it('nada acontece com uma janela aberta', async () => {
    api();
    const router = await tela();
    await userEvent.click(screen.getByRole('button', { name: 'Adicionar guarnição' }));
    await screen.findByRole('dialog', { name: 'Adicionar guarnição' });
    document.body.focus();
    fireEvent.keyDown(document.body, { key: 'ArrowRight' });
    fireEvent.keyDown(document.body, { key: ' ' });
    await new Promise((r) => setTimeout(r, 30));
    expect(diaDaTela(router)).toBe(DIA);
    expect(showPicker).not.toHaveBeenCalled();
  });

  it('nada acontece com uma placa pega (o militar escolhido espera a vaga)', async () => {
    api();
    const router = await tela();
    await userEvent.click(screen.getByRole('group', { name: /^SD SOLTO/ }));
    await screen.findByText(/Escolha a vaga/);
    fireEvent.keyDown(document.body, { key: 'ArrowRight' });
    await new Promise((r) => setTimeout(r, 30));
    expect(diaDaTela(router)).toBe(DIA);
  });

  it('as setas dentro da área que rola de lado são dela e não trocam o dia', async () => {
    api();
    const router = await tela();
    const rola = document.createElement('div');
    rola.setAttribute('data-rola-de-lado', 'true');
    rola.innerHTML = '<button type="button">dentro</button>';
    document.body.append(rola);
    const dentro = within(rola).getByRole('button');
    dentro.focus();
    fireEvent.keyDown(dentro, { key: 'ArrowRight' });
    await new Promise((r) => setTimeout(r, 30));
    expect(diaDaTela(router)).toBe(DIA);
    rola.remove();
  });

  it('as setas dentro de um menu aberto ou de uma lista de abas são do menu', async () => {
    api();
    const router = await tela();
    const menu = document.createElement('div');
    menu.setAttribute('role', 'tablist');
    menu.innerHTML = '<button type="button" role="tab">aba</button>';
    document.body.append(menu);
    const aba = within(menu).getByRole('tab');
    aba.focus();
    fireEvent.keyDown(aba, { key: 'ArrowLeft' });
    await new Promise((r) => setTimeout(r, 30));
    expect(diaDaTela(router)).toBe(DIA);
    menu.remove();
  });

  it('os botões e o seletor dizem o atalho no nome e na dica', async () => {
    api();
    await tela();
    const anterior = screen.getByRole('button', { name: 'Dia anterior (←)' });
    const seguinte = screen.getByRole('button', { name: 'Dia seguinte (→)' });
    expect(anterior).toHaveAttribute('title', 'Dia anterior (←)');
    expect(seguinte).toHaveAttribute('title', 'Dia seguinte (→)');
    expect(campo()).toHaveAccessibleName('Abrir o calendário (Espaço)');
    expect(campo()).toHaveAttribute('title', 'Abrir o calendário (Espaço)');
  });
});
