import type { AlocacaoNoTrecho, EfetivoDoDia, GuarnicaoNoEfetivo, TrechoNoEfetivo } from 'contratos';
import { screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { janelaDoDia } from '@/lib/efetivo';
import { larguraQuePrecisa } from '@/lib/paineis-do-efetivo';
import { abrir, EU_EXEMPLO, simularApi } from './apoio';

// 6.281 (item 242): os painéis do Efetivo do dia ficam lado a lado, quantos couberem; o painel com faixa curta ocupa mais colunas e rola de lado quando nem a grade toda basta.
// A medida da grade e a largura da janela são simuladas (o jsdom não tem layout). Dia fictício 19/12/2026, janela das 00h às 08h do dia seguinte. Desde a 6.287 a placa mede o próprio texto (no jsdom, a
// estimativa): a faixa da Curta tem 5 h, para o painel caber em 3 colunas, e a largura esperada vem da mesma conta.
const tela = vi.hoisted(() => ({ largura: null as number | null, larga: true }));
vi.mock('@/lib/use-largura', () => ({
  useLarguraDe: () => [() => undefined, tela.largura],
  useTelaLarga: () => tela.larga,
}));

const DIA = '2026-12-19';
const SERVICO = { id: 's-pronto', nome: 'Pronto', cor: '#456789' };
const aloc = (extra: object = {}): AlocacaoNoTrecho => ({ alocacaoId: 'a1', escalaId: 'e1', acumuloId: null, inicio: '00:00', fim: '00:00', acumulaCom: [], ...extra });
const ocupado = (inicio: number, fim: number, nomeGuerra: string, extra: Partial<NonNullable<TrechoNoEfetivo['ocupante']>> = {}): TrechoNoEfetivo => ({
  inicio, fim, opcoes: [], ocupante: { militarId: `m-${nomeGuerra}`, posto: 'Sd', nomeGuerra, matricula: '100001-1', servico: SERVICO, motorista: false, cnh: [], acumulo: false, alocacoes: [aloc({ alocacaoId: `a-${nomeGuerra}` })], ...extra },
});
const funcao = (nome: string, linhas: TrechoNoEfetivo[][]) => ({ funcaoId: `f-${nome}`, funcao: nome, minimo: 1, cnhExigida: null, linhas });
const guarnicao = (guarnicaoId: string, nome: string, funcoes: GuarnicaoNoEfetivo['funcoes'], ordem: number): GuarnicaoNoEfetivo => ({
  guarnicaoId, nome, viatura: null, ordem, ativada: true, horarios: [{ inicio: '00:00', fim: '08:00' }], faltas: [], funcoes, alocados: 0,
});
const EFETIVO: EfetivoDoDia = {
  data: DIA, meta: { origem: 'dia', total: 2, ativadas: 2 }, desativadas: [], cotas: [], semEscala: [], semFuncao: [],
  guarnicoes: [
    // a Longa tem o dia todo (a janela vai de 00h a 08h do dia seguinte); a Curta, uma faixa de 5 h (03h às 08h do dia seguinte)
    guarnicao('g-longa', 'Longa', [funcao('Chefe', [[ocupado(0, 1920, 'ALFA')]])], 1),
    guarnicao('g-curta', 'Curta', [funcao('Motorista da viatura de resgate', [[ocupado(0, 1380, 'BRAVO'), ocupado(1380, 1680, 'CORDEIRO', { permutaDe: { posto: 'Sd', nomeGuerra: 'DUARTE' }, acumulo: true })]])], 2),
  ],
};
function api(efetivo = EFETIVO) {
  return simularApi({
    '/api/eu': { status: 200, corpo: EU_EXEMPLO },
    [`GET /api/unidades/u-1sb/efetivo-do-dia/${DIA}`]: { status: 200, corpo: efetivo },
    'GET /api/unidades/u-1sb/guarnicoes': { status: 200, corpo: [] },
  });
}
const grade = () => document.querySelector<HTMLElement>('[data-cards-do-efetivo]')!;
beforeEach(() => {
  tela.largura = 1408;
  tela.larga = true;
});
afterEach(() => window.localStorage.clear());

describe('os painéis do Efetivo do dia se ajustam à largura (6.281)', () => {
  it('com 1408 px, a grade tem 3 colunas e o fluxo dense', async () => {
    api();
    abrir(`/efetivo-por-dia?data=${DIA}`);
    await screen.findByRole('region', { name: 'Longa' });
    expect(grade().style.gridTemplateColumns).toBe('repeat(3, minmax(0px, 1fr))');
    expect(grade().style.gridAutoFlow).toContain('dense');
  });

  it('o painel com faixa curta ocupa mais colunas; o outro, uma só', async () => {
    api();
    abrir(`/efetivo-por-dia?data=${DIA}`);
    const longa = await screen.findByRole('region', { name: 'Longa' });
    const curta = await screen.findByRole('region', { name: 'Curta' });
    expect(curta.style.gridColumn).toBe('span 3');
    expect(longa.style.gridColumn).toBe('');
    expect(curta.querySelector('[data-rola-de-lado]')).toBeNull();
  });

  it('com 900 px, o painel que não cabe rola de lado, com o cabeçalho parado fora da área que rola', async () => {
    tela.largura = 900;
    api();
    abrir(`/efetivo-por-dia?data=${DIA}`);
    const curta = await screen.findByRole('region', { name: 'Curta' });
    expect(grade().style.gridTemplateColumns).toBe('repeat(2, minmax(0px, 1fr))');
    expect(curta.style.gridColumn).toBe('span 2');
    const rola = curta.querySelector<HTMLElement>('[data-rola-de-lado]')!;
    expect(rola).toHaveClass('overflow-x-auto', 'p-1', '[&_[data-pegavel]]:touch-pan-x');
    const curtaDoDia = EFETIVO.guarnicoes[1]!;
    expect((rola.firstElementChild as HTMLElement).style.minWidth).toBe(`${larguraQuePrecisa(curtaDoDia, janelaDoDia(EFETIVO.guarnicoes)!, false)}px`);
    expect(rola.contains(within(curta).getByRole('heading', { name: 'Curta' }))).toBe(false);
    expect(within(rola).getByText('CORDEIRO')).toBeInTheDocument();
  });

  it('sem largura medida, a grade fica como era (1 coluna, 2 a partir de lg) e nada ocupa colunas', async () => {
    tela.largura = null;
    api();
    abrir(`/efetivo-por-dia?data=${DIA}`);
    const curta = await screen.findByRole('region', { name: 'Curta' });
    expect(grade()).toHaveClass('grid-cols-1', 'lg:grid-cols-2');
    expect(grade().style.gridTemplateColumns).toBe('');
    expect(curta.style.gridColumn).toBe('');
    expect(curta.querySelector('[data-rola-de-lado]')).toBeNull();
  });

  it('na tela estreita, uma coluna só', async () => {
    tela.largura = 600;
    tela.larga = false;
    api();
    abrir(`/efetivo-por-dia?data=${DIA}`);
    await screen.findByRole('region', { name: 'Curta' });
    expect(grade().style.gridTemplateColumns).toBe('repeat(1, minmax(0px, 1fr))');
  });
});

describe('a placa não esconde nada e o nome da função quebra (6.281)', () => {
  it('o nome da função longo quebra, sem truncate', async () => {
    api();
    abrir(`/efetivo-por-dia?data=${DIA}`);
    const curta = await screen.findByRole('region', { name: 'Curta' });
    const nome = curta.querySelector<HTMLElement>('[data-funcao]')!;
    expect(nome).toHaveTextContent('Motorista da viatura de resgate');
    expect(nome).not.toHaveClass('truncate');
    expect(nome).toHaveClass('break-words');
  });

  it('a placa do trecho mostra a etiqueta do serviço, o "Saiu" e o acúmulo, sem classe que os esconda', async () => {
    api();
    abrir(`/efetivo-por-dia?data=${DIA}`);
    const curta = await screen.findByRole('region', { name: 'Curta' });
    const placa = within(curta).getByText('CORDEIRO').closest<HTMLElement>('[data-placa]')!;
    for (const sel of ['[data-selo-servico]', '[data-selo-saiu]']) {
      const el = placa.querySelector(sel)!;
      expect(el).not.toBeNull();
      expect(el.closest('.hidden')).toBeNull();
    }
    expect(within(placa).getByText('Saiu')).not.toHaveClass('hidden');
  });
});
