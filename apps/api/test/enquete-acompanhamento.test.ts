import type { Acompanhamento } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { criarApp } from '../src/app.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';
import { militarSemConta, novaEnqueteDeTeste, pessoaDaEnquete, unidadesDaEnquete, type CenarioDaEnquete } from './apoio-enquete.ts';

// 6.122: o acompanhamento dos oficiais e a marca do visto. Cenário fictício (apoio-enquete): além dos três votantes de sempre, um sem conta, um com senha provisória e dois ativos. Os testes seguem
// um dia de votação, em ordem.
let api: ApiDeTeste;
let cenario: CenarioDaEnquete;
let e: { id: string; op: string; adm: string };
const relogio = new Date('2027-03-12T12:00:00-03:00');

const pedir = (quem: string, metodo: string, caminho: string, corpo?: unknown) => cenario.gente[quem]!.pedir(metodo, caminho, corpo);
const ver = async (quem = 'TENDELTA'): Promise<Acompanhamento> => (await pedir(quem, 'GET', `/api/enquetes/${e.id}/acompanhamento`)).json();
const visto = (ateOrdem: number, quem = 'TENDELTA') => pedir(quem, 'POST', `/api/enquetes/${e.id}/visto`, { ateOrdem });
async function votar(quem: string, op?: string, adm?: string) {
  const votos = [...(op ? [{ categoriaId: e.op, votadoId: cenario.militares[op]! }] : []), ...(adm ? [{ categoriaId: e.adm, votadoId: cenario.militares[adm]! }] : [])];
  expect((await pedir(quem, 'POST', `/api/enquetes/${e.id}/voto`, { votos })).status, quem).toBe(201);
}
const ranking = (a: { apuracao: Acompanhamento['apuracao'] }, categoriaId: string) => a.apuracao.find((x) => x.categoriaId === categoriaId)!.ranking.map((x) => [x.votado.nomeGuerra, x.votos]);

beforeAll(async () => {
  api = await montarApi(({ banco, auth }) => criarApp({ banco, auth, limiteDeBuscas: Infinity, agora: () => relogio }));
  cenario = await unidadesDaEnquete(api);
  const pronto = { posto: 'SD', quadro: 'QBMG', unidade: 'SB1', jornada: 'pronto' as const };
  await pessoaDaEnquete(api, cenario, 'SDALFA', pronto);
  await pessoaDaEnquete(api, cenario, 'CBBETA', { ...pronto, posto: 'CB' });
  await pessoaDaEnquete(api, cenario, 'SGTGAMA', { posto: '3º SGT', quadro: 'QBMG', unidade: 'SECADM', jornada: 'adm' });
  await pessoaDaEnquete(api, cenario, 'TENDELTA', { posto: '2º TEN', quadro: 'QOC', unidade: 'GB', jornada: 'adm' });
  await pessoaDaEnquete(api, cenario, 'CAPOMEGA', { posto: 'CAP', quadro: 'QOA', unidade: 'SB1', jornada: 'adm' });
  await militarSemConta(api, cenario, 'SEMCONTA', pronto);
  const provisoria = await pessoaDaEnquete(api, cenario, 'PROVISORIA', pronto);
  await api.banco.query("update usuario set senha_provisoria_ate = '2099-01-01T00:00:00Z' where id = $1", [provisoria.usuarioId]);
  await pessoaDaEnquete(api, cenario, 'SDETA', pronto);
  await pessoaDaEnquete(api, cenario, 'SDZETA', pronto);
  e = await novaEnqueteDeTeste(api, cenario, 'Destaques do 2º GB');
}, 120_000);
afterAll(async () => {
  await api.fechar();
});

describe('quem acompanha', () => {
  it('o QBMG não lê a apuração', async () => {
    for (const [metodo, caminho, corpo] of [['GET', 'acompanhamento', undefined], ['POST', 'visto', { ateOrdem: 0 }]] as const) {
      const r = await pedir('SDALFA', metodo, `/api/enquetes/${e.id}/${caminho}`, corpo);
      expect([r.status, await r.json()], caminho).toEqual([403, { erro: 'Só os oficiais acompanham a votação.' }]);
    }
  });

  it('antes é null na primeira visita', async () => {
    expect(await ver()).toMatchObject({ participacao: { votaram: 0, total: 7 }, ultimaOrdem: 0, votos: [], antes: null });
  });
});

describe('a marca do visto', () => {
  it('depois de marcar o visto, antes mostra o estado daquela marca', async () => {
    await votar('SDALFA', 'CBBETA', 'SGTGAMA');
    const primeiro = await ver();
    expect((await visto(primeiro.ultimaOrdem)).status).toBe(204);
    await votar('CBBETA', 'SDALFA', 'SGTGAMA');
    await votar('SGTGAMA', 'SDALFA');
    const agora = await ver();
    expect(agora.participacao).toEqual({ votaram: 3, total: 7 });
    expect(agora.antes!.participacao).toEqual({ votaram: 1, total: 7 });
    expect(agora.antes!.ultimaOrdem).toBe(primeiro.ultimaOrdem);
    expect(ranking(agora.antes!, e.op)).toEqual([['CBBETA', 1]]);
    expect(ranking(agora, e.op)).toEqual([['SDALFA', 2], ['CBBETA', 1]]);
    expect(agora.antes!.grupos.find((g) => g.nome === 'SB1 / GB')).toMatchObject({ votaram: 1 });
  });

  it('a marca é de cada oficial', async () => {
    expect((await ver('CAPOMEGA')).antes).toBeNull();
  });

  it('a marca nunca volta, e não passa do último voto', async () => {
    const agora = await ver();
    await visto(agora.ultimaOrdem);
    await visto(1);
    expect((await ver()).antes!.ultimaOrdem).toBe(agora.ultimaOrdem);
    await visto(999_999);
    expect((await ver()).antes!.ultimaOrdem).toBe(agora.ultimaOrdem);
  });
});

describe('a apuração', () => {
  it('ranking por votos e empate pelo nome', async () => {
    await votar('SDZETA', 'SDETA', 'SGTGAMA');
    await votar('SDETA', 'SDZETA', 'SGTGAMA');
    const a = await ver();
    expect(ranking(a, e.op)).toEqual([['SDALFA', 2], ['CBBETA', 1], ['SDETA', 1], ['SDZETA', 1]]);
    expect(ranking(a, e.adm)).toEqual([['SGTGAMA', 4]]);
    expect(a.apuracao[0]!.ranking[0]!.votado).toEqual({ id: cenario.militares.SDALFA, posto: 'SD', nomeGuerra: 'SDALFA', lotacao: 'SB1 / GB' });
  });

  it('os votos do mais novo para o mais velho, com quem votou e em quem', async () => {
    const a = await ver();
    expect(a.votos.map((v) => v.votante.nomeGuerra)).toEqual(['SDETA', 'SDZETA', 'SGTGAMA', 'CBBETA', 'SDALFA']);
    expect(a.votos[2]).toMatchObject({ votante: { grupo: 'Seções administrativas' }, escolhas: [{ categoriaId: e.op, votado: { nomeGuerra: 'SDALFA' } }] });
    expect(a.ultimaOrdem).toBe(a.votos[0]!.ordem);
  });

  it('quem falta, com a situação da conta', async () => {
    expect((await ver()).faltam.map((f) => [f.nomeGuerra, f.grupo, f.conta])).toEqual([['PROVISORIA', 'SB1 / GB', 'nao-ativada'], ['SEMCONTA', 'SB1 / GB', 'sem-conta']]);
    await pessoaDaEnquete(api, cenario, 'SDIOTA', { posto: 'SD', quadro: 'QBMG', unidade: 'SB1', jornada: 'pronto' });
    expect((await ver()).faltam.find((f) => f.nomeGuerra === 'SDIOTA')!.conta).toBe('ativa');
  });

  it('os grupos juntam as seções administrativas, na ordem da árvore', async () => {
    expect((await ver()).grupos).toEqual([{ nome: 'SB1 / GB', votaram: 4, total: 7 }, { nome: 'Seções administrativas', votaram: 1, total: 1 }]);
  });

  it('o candidato que mudou de jornada continua com os votos', async () => {
    await api.banco.query("update rastreio set jornada = 'adm' where militar_id = $1", [cenario.militares.CBBETA]);
    expect(ranking(await ver(), e.op)).toContainEqual(['CBBETA', 1]);
    const lista = (await (await pedir('SDIOTA', 'GET', `/api/enquetes/${e.id}/candidatos`)).json()) as { categoriaId: string; candidatos: { nomeGuerra: string }[] }[];
    expect(lista.find((x) => x.categoriaId === e.op)!.candidatos.map((x) => x.nomeGuerra)).not.toContain('CBBETA');
    expect(lista.find((x) => x.categoriaId === e.adm)!.candidatos.map((x) => x.nomeGuerra)).toContain('CBBETA');
  });

  it('quem votou e saiu da árvore continua contado, no grupo em que votou', async () => {
    await api.banco.query("update rastreio set ate = '2027-03-11' where militar_id = $1", [cenario.militares.SDZETA]);
    const a = await ver();
    expect(a.participacao).toEqual({ votaram: 5, total: 8 });
    expect(a.votos.find((v) => v.votante.nomeGuerra === 'SDZETA')!.votante.grupo).toBe('SB1 / GB');
    expect(a.faltam.map((f) => f.nomeGuerra)).not.toContain('SDZETA');
  });
});
