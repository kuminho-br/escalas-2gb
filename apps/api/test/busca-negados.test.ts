import type { ResultadoDaBusca } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hojeRecife } from '../src/datas.ts';
import { inserir } from './banco-teste.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';

// 6.135, Task 1 (item 23): "Possui / Não possui" nos filtros de valor da busca. O que é negado vira "não tem", e quem está sem o dado vem junto. Dados fictícios; matrículas 1006xx-x.
let api: ApiDeTeste;
let sb: string;
const hoje = hojeRecife();
const dia1 = `${hoje.slice(0, 7)}-01`;
const posto: Record<string, string> = {};
const quadro: Record<string, string> = {};
const alvo: Record<string, string> = {};
const ROTA = '/api/consulta/militares/buscar';
const noSb = [{ id: '', comAsDeBaixo: false }];

const buscar = async (corpo: Record<string, unknown>, quem: 'admin' | 'semPapel' = 'admin'): Promise<ResultadoDaBusca> => {
  const r = await api.pedir(quem, 'POST', ROTA, { unidades: [{ id: sb, comAsDeBaixo: false }], ...corpo });
  expect(r.status, JSON.stringify(corpo)).toBe(200);
  return r.json();
};
const nomes = (r: ResultadoDaBusca) => r.militares.map((m) => m.nomeGuerra).filter((n) => n in alvo).sort();

async function militar(chave: string, matricula: string, e: { posto?: string; equipe?: string | null; jornada?: string; quadro?: string | null; cnh?: string[]; funcao?: string } = {}) {
  const id = await inserir(api.banco, 'militar', { matricula, posto_grad_id: posto[e.posto ?? 'SD'], nome_guerra: chave, nome_completo: `Fulano ${chave}`, antiguidade: 1 + Object.keys(alvo).length, cnh: e.cnh ?? [], funcao_militar_id: e.funcao ?? null });
  const q = e.quadro === undefined ? 'QBMG' : e.quadro;
  await inserir(api.banco, 'rastreio', { militar_id: id, unidade_id: sb, jornada: e.jornada ?? 'pronto', desde: dia1, ...(q ? { quadro_id: quadro[q] } : {}), ...(e.equipe ? { equipe_id: e.equipe } : {}) });
  alvo[chave] = id;
}

beforeAll(async () => {
  api = await montarApi();
  sb = api.ids.secao;
  noSb[0]!.id = sb;
  for (const p of (await api.banco.query<{ id: string; sigla: string }>('select id, sigla from posto_grad')).rows) posto[p.sigla] = p.id;
  for (const q of (await api.banco.query<{ id: string; sigla: string }>('select id, sigla from quadro')).rows) quadro[q.sigla] = q.id;
  const alfa = await inserir(api.banco, 'equipe', { unidade_id: sb, nome: 'Alfa', tipo: 'pronto', posicao_ciclo: 1 });
  const bravo = await inserir(api.banco, 'equipe', { unidade_id: sb, nome: 'Bravo', tipo: 'pronto', posicao_ciclo: 2 });
  // 3 da Alfa, 2 da Bravo e 1 sem equipe (todos no Pronto); 1 do Adm
  for (const [i, nome] of ['ALFA1', 'ALFA2', 'ALFA3'].entries()) await militar(nome, `10060${i + 1}-${i + 1}`, { equipe: alfa });
  for (const [i, nome] of ['BRAVO1', 'BRAVO2'].entries()) await militar(nome, `10061${i + 1}-${i + 1}`, { equipe: bravo });
  await militar('SEMEQUIPE', '100621-1', {});
  await militar('DOADM', '100622-2', { jornada: 'adm' });
  // a CNH: quem tem E, D, C, B, A e ninguém
  for (const [i, c] of ['E', 'D', 'C', 'B', 'A'].entries()) await militar(`CNH${c}`, `10063${i + 1}-${i + 1}`, { jornada: 'adm', cnh: [c] });
  await militar('SEMCNH', '100641-1', { jornada: 'adm' });
  // a patente: dois coronéis e um major
  await militar('CEL1', '100651-1', { jornada: 'adm', posto: 'CEL' });
  await militar('CEL2', '100652-2', { jornada: 'adm', posto: 'CEL' });
  await militar('MAJ1', '100653-3', { jornada: 'adm', posto: 'MAJ' });
  // o quadro: um fora do QBMG e um sem quadro
  await militar('NOQOC', '100661-1', { jornada: 'adm', quadro: 'QOC' });
  await militar('SEMQUADRO', '100662-2', { jornada: 'adm', quadro: null });
}, 120000);
afterAll(async () => {
  await api.fechar();
});

const TODOS = () => Object.keys(alvo).sort();

describe('"Não possui" nos filtros de valor (6.135, item 23)', () => {
  // Review Focus 1
  it('"Equipe: não Alfa" com 3 da Alfa, 2 da Bravo e 1 sem equipe traz os 3 que não são da Alfa, o sem equipe incluído', async () => {
    const r = await buscar({ equipe: 'Alfa', negados: ['equipe'] });
    const doPronto = nomes(r).filter((n) => ['ALFA1', 'ALFA2', 'ALFA3', 'BRAVO1', 'BRAVO2', 'SEMEQUIPE'].includes(n));
    expect(doPronto).toEqual(['BRAVO1', 'BRAVO2', 'SEMEQUIPE']);
    // sem o "não", só a Alfa, como sempre
    expect(nomes(await buscar({ equipe: 'Alfa' }))).toEqual(['ALFA1', 'ALFA2', 'ALFA3']);
  });

  // Review Focus 2
  it('"CNH: não possui D" tira quem tem D e quem tem E (E habilita D); quem tem só B ou C vem, e quem tem só A vem (A é isolada)', async () => {
    const r = await buscar({ cnh: ['D'], negados: ['cnh'] });
    const cnhs = nomes(r).filter((n) => n.startsWith('CNH') || n === 'SEMCNH');
    expect(cnhs).toEqual(['CNHA', 'CNHB', 'CNHC', 'SEMCNH']);
    // sem o "não", D e E, pela hierarquia
    expect(nomes(await buscar({ cnh: ['D'] }))).toEqual(['CNHD', 'CNHE']);
  });

  it('"CNH: não possui" com várias categorias tira quem tem qualquer uma delas ou uma que a habilite', async () => {
    const r = await buscar({ cnh: ['B', 'A'], negados: ['cnh'] });
    // B é habilitada por B, C, D e E; A só por A: sobra quem não tem CNH
    expect(nomes(r).filter((n) => n.startsWith('CNH') || n === 'SEMCNH')).toEqual(['SEMCNH']);
  });

  // Review Focus 3
  it('"Jornada: Pronto" e "Equipe: não Alfa" juntos valem ao mesmo tempo', async () => {
    const r = await buscar({ jornada: 'pronto', equipe: 'Alfa', negados: ['equipe'] });
    expect(nomes(r)).toEqual(['BRAVO1', 'BRAVO2', 'SEMEQUIPE']);
    // a jornada também pode ser negada, e a negação de um não vira a do outro
    const adm = await buscar({ jornada: 'pronto', negados: ['jornada'] });
    expect(nomes(adm)).not.toContain('BRAVO1');
    expect(nomes(adm)).toContain('DOADM');
  });

  it('o negado sem o filtro preenchido é ignorado', async () => {
    const todos = nomes(await buscar({}));
    expect(todos).toEqual(TODOS());
    expect(nomes(await buscar({ negados: ['equipe', 'cnh', 'postoGrad', 'quadro', 'situacao', 'funcao', 'jornada'] }))).toEqual(todos);
    // o negado de um filtro que não está preenchido não mexe no que está
    expect(nomes(await buscar({ equipe: 'Alfa', negados: ['cnh'] }))).toEqual(['ALFA1', 'ALFA2', 'ALFA3']);
  });

  it('"Patente: não Cel" tira só os coronéis', async () => {
    const r = await buscar({ postoGradIds: [posto.CEL!], negados: ['postoGrad'] });
    const lista = nomes(r);
    expect(lista).not.toContain('CEL1');
    expect(lista).not.toContain('CEL2');
    expect(lista).toContain('MAJ1');
    expect(lista).toHaveLength(TODOS().length - 2);
    expect(nomes(await buscar({ postoGradIds: [posto.CEL!] }))).toEqual(['CEL1', 'CEL2']);
  });

  it('"Quadro: não QBMG" traz quem é de outro quadro e quem está sem quadro', async () => {
    const r = await buscar({ quadroIds: [quadro.QBMG!], negados: ['quadro'] });
    expect(nomes(r)).toEqual(['NOQOC', 'SEMQUADRO']);
  });

  it('quem só consulta não usa os filtros nem o "não": a API os ignora, como já ignora o resto', async () => {
    // sem nível de acesso, o filtro de equipe (e o seu "não") nem entra: vale só a lotação, como sempre
    const r = await buscar({ equipe: 'Alfa', negados: ['equipe'] }, 'semPapel');
    expect(nomes(r)).toEqual(TODOS());
  });
});
