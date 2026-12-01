import type { ResultadoDaBusca } from 'contratos';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { hojeRecife } from '../src/datas.ts';
import { rotuloDaLotacao } from '../src/cadastros/rotulo-da-lotacao.ts';
import { menorCaminhoUnico, rotulosDasUnidades, type UnidadeDoCaminho } from '../src/importacao/caminho-da-unidade.ts';
import { inserir } from './banco-teste.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';

// 6.62, Task 3 (rótulo trocado na 6.92): a unidade dos militares na busca pelo rótulo da lotação, as marcas do tipo ("1ª SB / 2º GB"). Dados fictícios (D7).
let api: ApiDeTeste;
const hoje = hojeRecife();
const dia1 = `${hoje.slice(0, 7)}-01`;
let extinta = '';
let gb4 = '';
const buscar = async (texto: string): Promise<ResultadoDaBusca> => (await api.pedir('admin', 'POST', '/api/consulta/militares/buscar', { texto })).json();

beforeAll(async () => {
  api = await montarApi();
  // um 3º GB, irmão do 2º GB, com uma "1ª SB" também: a sigla se repete na corporação
  const mae = (await api.banco.query<{ mae_id: string }>('select mae_id from unidade where id = $1', [api.ids.gb])).rows[0]!.mae_id;
  const gb3 = await inserir(api.banco, 'unidade', { tipo: 'grupamento', sigla: '3º GB', nome: 'Terceiro Grupamento', mae_id: mae, desde: '2020-01-01' });
  const sb3 = await inserir(api.banco, 'unidade', { tipo: 'secao', sigla: '1ª SB', nome: 'Primeira Seção do 3º GB', mae_id: gb3, desde: '2020-01-01' });
  const posto = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
  const militar = async (nome: string, matricula: string, unidade: string) => {
    const id = await inserir(api.banco, 'militar', { matricula, posto_grad_id: posto, nome_guerra: nome, antiguidade: 1 });
    await inserir(api.banco, 'rastreio', { militar_id: id, unidade_id: unidade, jornada: 'adm', desde: dia1 });
  };
  await militar('NOGB2', '100801-1', api.ids.secao);
  await militar('NOGB3', '100802-2', sb3);
  await militar('NOGB', '100803-3', api.ids.gb);
  // uma "1ª SB" extinta, no 4º GB (extinto também), com um militar que ainda aparece nela
  gb4 = await inserir(api.banco, 'unidade', { tipo: 'grupamento', sigla: '4º GB', nome: 'Quarto Grupamento', mae_id: mae, desde: '2019-01-01', ate: '2019-12-31' });
  extinta = await inserir(api.banco, 'unidade', { tipo: 'secao', sigla: '1ª SB', nome: 'Primeira Seção do 4º GB', mae_id: gb4, desde: '2019-01-01', ate: '2019-12-31' });
  await militar('NAEXTINTA', '100805-5', extinta);
  // a "9ª SB" em vigor (única) e uma "9ª SB" extinta com a mesma sigla: o rótulo da em vigor não depende de a extinta estar no resultado
  const sb9 = await inserir(api.banco, 'unidade', { tipo: 'secao', sigla: '9ª SB', nome: 'Nona Seção', mae_id: gb3, desde: '2020-01-01' });
  const sb9ext = await inserir(api.banco, 'unidade', { tipo: 'secao', sigla: '9ª SB', nome: 'Nona Seção extinta', mae_id: gb4, desde: '2019-01-01', ate: '2019-12-31' });
  await militar('NA9ATIVA', '100806-6', sb9);
  await militar('NA9EXT', '100807-7', sb9ext);
  const sem = await inserir(api.banco, 'militar', { matricula: '100804-4', posto_grad_id: posto, nome_guerra: 'SEMLOTA', antiguidade: 1 });
  expect(sem).toBeTruthy();
});
afterAll(async () => {
  await api.fechar();
});

describe('a unidade pelo menor caminho na busca', () => {
  it('Review Focus 4: duas "1ª SB" em GBs diferentes saem distintas ("1ª SB / 2º GB" e "1ª SB / 3º GB"); a unidade que não mostra a de cima é só a sigla', async () => {
    const r = await buscar('NOGB');
    const de = (n: string) => r.militares.find((m) => m.nomeGuerra === n)!;
    expect(de('NOGB2').lotacaoCaminho).toBe('1ª SB / 2º GB');
    expect(de('NOGB3').lotacaoCaminho).toBe('1ª SB / 3º GB');
    expect(de('NOGB').lotacaoCaminho).toBe('2º GB');
    // a `lotacao` de hoje continua como era (a sigla só)
    expect(de('NOGB2').lotacao).toBe('1ª SB');
  });

  it('sem lotação hoje, o caminho é null', async () => {
    const r = await buscar('SEMLOTA');
    expect(r.militares[0]).toMatchObject({ nomeGuerra: 'SEMLOTA', lotacao: null, lotacaoCaminho: null });
  });

  it('o rótulo é o mesmo de rotuloDaLotacao para cada unidade (o da planilha é outro contrato)', async () => {
    const r = await buscar('NOGB');
    const rotulos = await rotuloDaLotacao(api.banco, r.militares.map((m) => m.unidadeId), hoje);
    expect(r.militares.length).toBeGreaterThan(1);
    for (const m of r.militares) expect(m.lotacaoCaminho).toBe(rotulos.get(m.unidadeId!));
  });
});

describe('acabamento da busca (6.65, pool 52)', () => {
  it('(c) uma busca lê as unidades uma vez só, mesmo com militares em várias unidades', async () => {
    const espiao = vi.spyOn(api.banco, 'query');
    await buscar('NOGB');
    const leituras = espiao.mock.calls.filter(([sql]) => String(sql).includes('nlevel(a.caminho)')).length;
    espiao.mockRestore();
    expect(leituras).toBe(1);
  });

  it('(f) o militar numa unidade extinta tem o caminho dela, não a sigla pura: a extinta entra no cálculo do rótulo', async () => {
    const r = await buscar('NAEXTINTA');
    expect(r.militares[0]!.unidadeId).toBe(extinta);
    // a sigla "1ª SB" se repete (as duas em vigor e a extinta): o grupamento de cima, mesmo extinto, a distingue
    expect(r.militares[0]!.lotacaoCaminho).toBe('1ª SB / 4º GB');
    // as unidades em vigor não mudam de rótulo por causa da extinta
    const outros = await buscar('NOGB');
    expect(outros.militares.find((m) => m.nomeGuerra === 'NOGB2')!.lotacaoCaminho).toBe('1ª SB / 2º GB');
  });

  it('(f, revisão) a unidade em vigor tem o mesmo rótulo com ou sem a extinta no resultado; a extinta se distingue da em vigor', async () => {
    const sozinha = await buscar('NA9ATIVA');
    const junto = await buscar('NA9');
    const de = (r: ResultadoDaBusca, n: string) => r.militares.find((m) => m.nomeGuerra === n)!.lotacaoCaminho;
    expect(de(sozinha, 'NA9ATIVA')).toBe('9ª SB / 3º GB');
    expect(de(junto, 'NA9ATIVA')).toBe('9ª SB / 3º GB'); // a extinta não muda o rótulo da em vigor
    expect(de(junto, 'NA9EXT')).toBe('9ª SB / 4º GB');
    // a mesma conta na ficha de consulta e na busca simples
    const simples = (await (await api.pedir('admin', 'GET', '/api/consulta/militares?texto=NA9')).json()) as { militares: { nomeGuerra: string; lotacaoCaminho: string | null }[] };
    expect(simples.militares.find((m) => m.nomeGuerra === 'NA9ATIVA')!.lotacaoCaminho).toBe('9ª SB / 3º GB');
  });

  it('(g) a busca simples (GET /api/consulta/militares) também traz o caminho, e a ficha de consulta', async () => {
    const lista = (await (await api.pedir('admin', 'GET', '/api/consulta/militares?texto=NOGB')).json()) as { militares: { nomeGuerra: string; lotacaoCaminho: string | null; id: string }[] };
    const de = (n: string) => lista.militares.find((m) => m.nomeGuerra === n)!;
    expect(de('NOGB2').lotacaoCaminho).toBe('1ª SB / 2º GB');
    expect(de('NOGB3').lotacaoCaminho).toBe('1ª SB / 3º GB');
    expect(de('NOGB').lotacaoCaminho).toBe('2º GB');
    const ficha = (await (await api.pedir('admin', 'GET', `/api/consulta/militares/${de('NOGB3').id}`)).json()) as { lotacaoCaminho: string | null };
    expect(ficha.lotacaoCaminho).toBe('1ª SB / 3º GB');
    const sem = (await (await api.pedir('admin', 'GET', '/api/consulta/militares?texto=SEMLOTA')).json()) as { militares: { lotacaoCaminho: string | null }[] };
    expect(sem.militares[0]!.lotacaoCaminho).toBeNull();
  });
});

describe('rotulosDasUnidades (o menorCaminhoUnico de todas de uma vez)', () => {
  const u = (id: string, ...siglas: string[]): UnidadeDoCaminho => ({ id, siglas });
  const TODAS = [
    u('r', 'CBMPE'), u('d', 'CBMPE', 'DGO'), u('i', 'CBMPE', 'DGO', 'DInter/1'), u('g2', 'CBMPE', 'DGO', 'DInter/1', '2º GB'), u('s2', 'CBMPE', 'DGO', 'DInter/1', '2º GB', '1ª SB'),
    u('c2', 'CBMPE', 'DGO', 'DInter/1', '2º GB', '1ª SB', '1ª Seção'), u('g3', 'CBMPE', 'DGO', 'DInter/1', '3º GB'), u('s3', 'CBMPE', 'DGO', 'DInter/1', '3º GB', '1ª SB'),
    u('c3', 'CBMPE', 'DGO', 'DInter/1', '3º GB', '1ª SB', '1ª Seção'), u('x', 'CBMPE', 'DGO', 'DInter/1', '3º GB', '1ª sb', 'Outra'),
  ];

  it('dá a cada unidade o mesmo rótulo que menorCaminhoUnico daria', () => {
    const rotulos = rotulosDasUnidades(TODAS);
    expect(rotulos.size).toBe(TODAS.length);
    for (const unidade of TODAS) expect(rotulos.get(unidade.id), unidade.id).toBe(menorCaminhoUnico(unidade, TODAS));
    expect(rotulos.get('s2')).toBe('2º GB / 1ª SB');
    expect(rotulos.get('r')).toBe('CBMPE');
  });
});
