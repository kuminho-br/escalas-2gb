import type { EscalaVisivel, UnidadeDaConsulta } from 'contratos';
import { cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resumoDasRemessas, textoDoResumo } from '@/lib/remessas';
import { abrir, EU_EXEMPLO, simularApi } from './apoio';

// 6.274: as remessas vistas de cima, em Escalas da corporação: num mês já terminado, "Remessadas: N de M · faltam K (prazo dd/mm)" e o filtro "Só as que faltam remessar". Dados fictícios (D7); o relógio é fixo.
const MES = '2026-11';
const PRAZO = '2026-12-05';
const visivel = (escalaId: string, nome: string, unidadeId: string, unidadeSigla: string, extra: Partial<EscalaVisivel> = {}): EscalaVisivel => ({
  escalaId, nome, unidadeId, unidadeSigla, mes: MES, estado: 'publicada', emRetificacao: false, em: '2026-11-20T15:00:00.000Z', dosOficiais: false, prazoDaRemessa: PRAZO, ...extra,
});

describe('a conta das remessas (função pura)', () => {
  const cinco = [
    visivel('e1', 'Ordinário', 'u-a', 'A', { estado: 'remessada' }),
    visivel('e2', 'Oficiais', 'u-a', 'A', { estado: 'publicada' }),
    visivel('e3', 'Ordinário', 'u-b', 'B', { estado: 'previa' }),
    // a mesma escala em duas unidades (uma que desce): uma linha para cada
    visivel('e4', 'Desce', 'u-c', 'C', { estado: 'remessada' }),
    visivel('e4', 'Desce', 'u-d', 'D', { estado: 'retificada' }),
  ];

  it('conta por linha da lista: remessadas e as que faltam (a prévia e a retificada faltam)', () => {
    expect(resumoDasRemessas(cinco, MES, '2026-12-02')).toEqual({ total: 5, remessadas: 2, faltam: 3, prazo: PRAZO });
  });

  it('é nulo antes do fim do mês (no último dia ainda) e com a lista vazia; a partir do dia 1º do mês seguinte, conta', () => {
    expect(resumoDasRemessas(cinco, MES, '2026-11-30')).toBeNull();
    expect(resumoDasRemessas([], MES, '2026-12-02')).toBeNull();
    expect(resumoDasRemessas(cinco, MES, '2026-12-01')).not.toBeNull();
  });

  it('o prazo é o menor entre as escalas contadas', () => {
    const duas = [visivel('e1', 'A', 'u-a', 'A', { prazoDaRemessa: '2026-12-07' }), visivel('e2', 'B', 'u-b', 'B', { prazoDaRemessa: '2026-12-05' })];
    expect(resumoDasRemessas(duas, MES, '2026-12-02')!.prazo).toBe('2026-12-05');
  });

  it('o texto diz quantas faltam e o prazo; no dia 6 está atrasado; com tudo remessado não diz "faltam"', () => {
    const r = resumoDasRemessas(cinco, MES, '2026-12-02')!;
    expect(textoDoResumo(r, '2026-12-02')).toEqual({ texto: 'Remessadas: 2 de 5 · faltam 3 (prazo 05/12)', atrasado: false });
    expect(textoDoResumo(r, '2026-12-05').atrasado).toBe(false);
    expect(textoDoResumo(r, '2026-12-06')).toEqual({ texto: 'Remessadas: 2 de 5 · faltam 3 (prazo passou em 05/12)', atrasado: true });
    const todas = resumoDasRemessas([visivel('e1', 'A', 'u-a', 'A', { estado: 'remessada' }), visivel('e2', 'B', 'u-b', 'B', { estado: 'remessada' })], MES, '2026-12-09')!;
    expect(textoDoResumo(todas, '2026-12-09')).toEqual({ texto: 'Remessadas: 2 de 2', atrasado: false });
  });
});

describe('Escalas da corporação: o resumo e o filtro (6.274)', () => {
  const UNIDADES: UnidadeDaConsulta[] = [{ id: 'u-gb', sigla: '2º GB', nivel: 3, maeId: null }, { id: 'u-1sb', sigla: '1ª SB', nivel: 4, maeId: 'u-gb' }, { id: 'u-2sb', sigla: '2ª SB', nivel: 4, maeId: 'u-gb' }];
  const LOTADO = { id: 'u-gb', sigla: '2º GB', caminho: ['CBMPE', 'DGO', 'DInter/1', '2º GB'], nivel: 3, tipo: 'grupamento', maeId: null };
  const COMUM = { ...EU_EXEMPLO, papeis: [], lotacao: LOTADO };
  const ESCALAS: EscalaVisivel[] = [
    visivel('e1', 'Ordinário da 1ª SB', 'u-1sb', '1ª SB', { estado: 'remessada' }),
    visivel('e2', 'Ordinário da 2ª SB', 'u-2sb', '2ª SB', { estado: 'publicada' }),
    visivel('e3', 'Prévia da 2ª SB', 'u-2sb', '2ª SB', { estado: 'previa' }),
  ];
  const api = (escalas: EscalaVisivel[] = ESCALAS, mes = MES) =>
    simularApi({
      '/api/eu': { status: 200, corpo: COMUM },
      'GET /api/consulta/unidades': { status: 200, corpo: UNIDADES },
      [`GET /api/visualizacao/escalas/${mes}`]: { status: 200, corpo: escalas },
      [`GET /api/visualizacao/escalas/${MES}`]: { status: 200, corpo: escalas },
    });
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-02T15:00:00.000Z'));
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('o mês terminado mostra "Remessadas: 1 de 3 · faltam 2 (prazo 05/12)", e a prévia leva "Não publicada"', async () => {
    api();
    abrir(`/escalas-da-corporacao?mes=${MES}`);
    expect(await screen.findByText('Remessadas: 1 de 3 · faltam 2 (prazo 05/12)')).toBeInTheDocument();
    const segunda = within(await screen.findByRole('region', { name: '2ª SB' }));
    expect(segunda.getByText('Não publicada')).toBeInTheDocument();
    expect(segunda.queryByText('Prévia')).toBeNull();
    expect(within(await screen.findByRole('region', { name: '1ª SB' })).getByText('Remessada')).toBeInTheDocument();
  });

  it('"Só as que faltam remessar" esconde as remessadas, e o resumo continua contando o conjunto todo', async () => {
    api();
    abrir(`/escalas-da-corporacao?mes=${MES}`);
    await userEvent.click(await screen.findByRole('checkbox', { name: 'Só as que faltam remessar' }));
    expect(screen.queryByText('Ordinário da 1ª SB')).toBeNull();
    expect(screen.getByText('Ordinário da 2ª SB')).toBeInTheDocument();
    expect(screen.getByText('Remessadas: 1 de 3 · faltam 2 (prazo 05/12)')).toBeInTheDocument();
  });

  it('depois do prazo, a linha fica no tom de atenção', async () => {
    vi.setSystemTime(new Date('2026-12-09T15:00:00.000Z'));
    api();
    abrir(`/escalas-da-corporacao?mes=${MES}`);
    const linha = await screen.findByText('Remessadas: 1 de 3 · faltam 2 (prazo passou em 05/12)');
    expect(linha.className).toMatch(/text-pendencia/);
  });

  it('com tudo remessado diz "Remessadas: 2 de 2", sem "faltam" e sem o filtro', async () => {
    api([visivel('e1', 'Ordinário da 1ª SB', 'u-1sb', '1ª SB', { estado: 'remessada' }), visivel('e2', 'Ordinário da 2ª SB', 'u-2sb', '2ª SB', { estado: 'remessada' })]);
    abrir(`/escalas-da-corporacao?mes=${MES}`);
    expect(await screen.findByText('Remessadas: 2 de 2')).toBeInTheDocument();
    expect(screen.queryByRole('checkbox', { name: 'Só as que faltam remessar' })).toBeNull();
  });

  it('trocar de mês desliga o filtro: o outro mês terminado abre com a caixa desmarcada e a lista inteira', async () => {
    const anterior = '2026-10';
    simularApi({
      '/api/eu': { status: 200, corpo: COMUM },
      'GET /api/consulta/unidades': { status: 200, corpo: UNIDADES },
      [`GET /api/visualizacao/escalas/${MES}`]: { status: 200, corpo: ESCALAS },
      [`GET /api/visualizacao/escalas/${anterior}`]: { status: 200, corpo: ESCALAS.map((e) => ({ ...e, mes: anterior, prazoDaRemessa: '2026-11-05' })) },
    });
    abrir(`/escalas-da-corporacao?mes=${MES}`);
    await userEvent.click(await screen.findByRole('checkbox', { name: 'Só as que faltam remessar' }));
    expect(screen.queryByText('Ordinário da 1ª SB')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Mês anterior' }));
    // outro mês já terminado: a caixa volta desmarcada, e a escala remessada aparece
    expect(await screen.findByText('Ordinário da 1ª SB')).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'Só as que faltam remessar' })).not.toBeChecked();
  });

  it('o mês corrente não tem resumo nem filtro, e a prévia continua "Prévia"', async () => {
    const corrente = '2026-12';
    const escalas = ESCALAS.map((e) => ({ ...e, mes: corrente }));
    api(escalas, corrente);
    abrir(`/escalas-da-corporacao?mes=${corrente}`);
    await screen.findByText('Ordinário da 2ª SB');
    expect(screen.queryByText(/Remessadas:/)).toBeNull();
    expect(screen.queryByRole('checkbox', { name: 'Só as que faltam remessar' })).toBeNull();
    expect(screen.getByText('Prévia')).toBeInTheDocument();
  });
});
