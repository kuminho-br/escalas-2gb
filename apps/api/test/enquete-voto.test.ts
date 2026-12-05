import type { CandidatosDaEnquete, MinhaEnquete } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { criarApp } from '../src/app.ts';
import { entrarComo, montarApi, type ApiDeTeste, type Pessoa } from './apoio-api.ts';
import { inserir } from './banco-teste.ts';

// 6.122: quem vota, quem é votado e o voto. Cenário fictício: o GB tem a SB1 (Pronto) e a SEC-ADM (seção administrativa, Adm); a FORA é de outro lugar. A enquete é do GB, de 10/03/2027 às 8h
// a 17/03/2027 às 18h. O relógio é injetado.
let api: ApiDeTeste;
let relogio = new Date('2027-03-12T12:00:00-03:00');
const ids: Record<string, string> = {};
const gente: Record<string, Pessoa> = {};
let seq = 0;
const DENTRO = new Date('2027-03-12T12:00:00-03:00');

async function pessoa(nome: string, d: { posto: string; quadro: string; unidade: string; jornada: 'pronto' | 'adm'; deTeste?: boolean }) {
  seq++;
  const p = await entrarComo(api, { matricula: `100${String(800 + seq)}-${seq % 10}`, nome, posto: d.posto });
  if (d.deTeste) await api.banco.query('update militar set de_teste = true where id = $1', [p.militarId]);
  const quadro = (await api.banco.query<{ id: string }>('select id from quadro where sigla = $1', [d.quadro])).rows[0]!.id;
  await inserir(api.banco, 'rastreio', { militar_id: p.militarId, unidade_id: ids[d.unidade], quadro_id: quadro, jornada: d.jornada, desde: '2020-01-01' });
  gente[nome] = p;
  return p;
}

async function novaEnquete(titulo: string, unidade: string, extra: { deTeste?: boolean; abre?: string; fecha?: string } = {}) {
  const id = await inserir(api.banco, 'enquete', {
    titulo, unidade_id: ids[unidade], abre_em: extra.abre ?? '2027-03-10T08:00:00-03:00', fecha_em: extra.fecha ?? '2027-03-17T18:00:00-03:00', de_teste: extra.deTeste ?? false, criada_por: api.usuarios.admin,
  });
  const op = await inserir(api.banco, 'enquete_categoria', { enquete_id: id, nome: 'Destaque operacional', ordem: 1, jornada: 'pronto', arte: 'operacional' });
  const adm = await inserir(api.banco, 'enquete_categoria', { enquete_id: id, nome: 'Destaque administrativo', ordem: 2, jornada: 'adm', arte: 'administrativo' });
  return { id, op, adm };
}

let e: { id: string; op: string; adm: string };
const minha = async (quem: string): Promise<MinhaEnquete> => (await gente[quem]!.pedir('GET', '/api/enquetes/minha')).json();
const candidatos = async (quem: string): Promise<CandidatosDaEnquete> => (await gente[quem]!.pedir('GET', `/api/enquetes/${e.id}/candidatos`)).json();
const votar = (quem: string, escolhas: [string, string][], enquete = e.id) =>
  gente[quem]!.pedir('POST', `/api/enquetes/${enquete}/voto`, { votos: escolhas.map(([categoriaId, nome]) => ({ categoriaId, votadoId: gente[nome]!.militarId })) });
const erro = async (r: Response) => [r.status, ((await r.json()) as { erro: string }).erro];

beforeAll(async () => {
  api = await montarApi(({ banco, auth }) => criarApp({ banco, auth, limiteDeBuscas: Infinity, agora: () => relogio }), { espelho: true });
  const tipoDoGb = (await api.banco.query<{ tipo: string }>('select tipo from unidade where id = $1', [api.ids.gb])).rows[0]!.tipo;
  ids.GB = await inserir(api.banco, 'unidade', { tipo: tipoDoGb, sigla: 'GB', nome: 'Grupamento', mae_id: api.ids.raiz, desde: '2020-01-01' });
  ids.SB1 = await inserir(api.banco, 'unidade', { tipo: 'secao', sigla: 'SB1', nome: 'Seção um', mae_id: ids.GB, desde: '2020-01-01' });
  ids.SECADM = await inserir(api.banco, 'unidade', { tipo: 'secao_administrativa', sigla: 'SEC-ADM', nome: 'Seção administrativa', mae_id: ids.GB, desde: '2020-01-01' });
  ids.FORA = await inserir(api.banco, 'unidade', { tipo: 'secao', sigla: 'FORA', nome: 'De fora', mae_id: api.ids.raiz, desde: '2020-01-01' });
  await pessoa('SDALFA', { posto: 'SD', quadro: 'QBMG', unidade: 'SB1', jornada: 'pronto' });
  await pessoa('CBBETA', { posto: 'CB', quadro: 'QBMG', unidade: 'SB1', jornada: 'pronto' });
  await pessoa('SGTGAMA', { posto: '3º SGT', quadro: 'QBMG', unidade: 'SECADM', jornada: 'adm' });
  await pessoa('TENDELTA', { posto: '2º TEN', quadro: 'QOC', unidade: 'GB', jornada: 'adm' });
  await pessoa('SDFORA', { posto: 'SD', quadro: 'QBMG', unidade: 'FORA', jornada: 'pronto' });
  await pessoa('SDTESTE', { posto: 'SD', quadro: 'QBMG', unidade: 'SB1', jornada: 'pronto', deTeste: true });
  e = await novaEnquete('Destaques do 2º GB', 'GB');
}, 120_000);
afterAll(async () => {
  await api.fechar();
});

describe('quem vê a enquete', () => {
  it('o votante vê a enquete com papel votante e sem voto', async () => {
    const m = await minha('SDALFA');
    expect(m).toMatchObject({ papel: 'votante', meuVoto: null, participacao: { votaram: 0, total: 3 }, sexo: null, enquete: { id: e.id, titulo: 'Destaques do 2º GB', aberta: true, encerrada: false } });
    expect(m!.categorias.map((c) => [c.id, c.nome, c.jornada, c.arte])).toEqual([[e.op, 'Destaque operacional', 'pronto', 'operacional'], [e.adm, 'Destaque administrativo', 'adm', 'administrativo']]);
  });

  it('o oficial vê a enquete com papel oficial', async () => {
    expect(await minha('TENDELTA')).toMatchObject({ papel: 'oficial', meuVoto: null });
  });

  it('quem está fora da árvore não vê', async () => {
    expect(await minha('SDFORA')).toBeNull();
  });

  it('o militar de teste não entra na enquete real, e a de teste só tem militares de teste', async () => {
    expect(await minha('SDTESTE')).toBeNull();
    const teste = await novaEnquete('Teste', 'GB', { deTeste: true });
    expect(await minha('SDTESTE')).toMatchObject({ papel: 'votante', participacao: { total: 1 }, enquete: { id: teste.id } });
    expect(await minha('SDALFA')).toMatchObject({ enquete: { id: e.id } });
  });
});

describe('os candidatos', () => {
  it('a pessoa não aparece na própria lista', async () => {
    const lista = await candidatos('SDALFA');
    expect(lista.map((x) => [x.categoriaId, x.candidatos.map((p) => p.nomeGuerra), x.foraDaLista])).toEqual([[e.op, ['CBBETA'], true], [e.adm, ['SGTGAMA'], false]]);
  });

  it('o candidato mostra posto sem BM e o rótulo da lotação', async () => {
    const lista = await candidatos('SDALFA');
    expect(lista[0]!.candidatos[0]).toEqual({ id: gente.CBBETA!.militarId, posto: 'CB', nomeGuerra: 'CBBETA', lotacao: 'SB1 / GB' });
  });

  it('só o votante da enquete lê os candidatos', async () => {
    for (const quem of ['TENDELTA', 'SDFORA']) expect(await erro(await gente[quem]!.pedir('GET', `/api/enquetes/${e.id}/candidatos`)), quem).toEqual([403, 'Esta votação não é da sua unidade.']);
  });
});

describe('o voto', () => {
  it('vota nas duas categorias e o voto aparece em meuVoto', async () => {
    const r = await votar('SDALFA', [[e.op, 'CBBETA'], [e.adm, 'SGTGAMA']]);
    expect(r.status).toBe(201);
    const m = (await r.json()) as NonNullable<MinhaEnquete>;
    expect(m.participacao).toEqual({ votaram: 1, total: 3 });
    expect(m.meuVoto!.escolhas.map((x) => [x.categoriaId, x.votado.nomeGuerra])).toEqual([[e.op, 'CBBETA'], [e.adm, 'SGTGAMA']]);
    expect(m.meuVoto!.votadoEm).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(await minha('SDALFA')).toEqual(m);
  });

  it('voto já dado', async () => {
    expect(await erro(await votar('SDALFA', [[e.op, 'CBBETA'], [e.adm, 'SGTGAMA']]))).toEqual([409, 'Você já votou.']);
  });

  it('votar em si mesmo', async () => {
    expect(await erro(await votar('CBBETA', [[e.op, 'CBBETA'], [e.adm, 'SGTGAMA']]))).toEqual([400, 'Este militar não pode ser votado nesta categoria.']);
  });

  it('quem não é candidato daquela categoria', async () => {
    expect(await erro(await votar('CBBETA', [[e.op, 'SGTGAMA'], [e.adm, 'SGTGAMA']]))).toEqual([400, 'Este militar não pode ser votado nesta categoria.']);
  });

  it('falta uma categoria', async () => {
    expect(await erro(await votar('CBBETA', [[e.op, 'SDALFA']]))).toEqual([400, 'Escolha um militar em cada categoria.']);
    expect(await erro(await votar('CBBETA', [[e.op, 'SDALFA'], [e.op, 'SDALFA']]))).toEqual([400, 'Escolha um militar em cada categoria.']);
  });

  it('categoria sem candidatos', async () => {
    const lista = await candidatos('SGTGAMA');
    expect(lista[1]).toEqual({ categoriaId: e.adm, candidatos: [], foraDaLista: true });
    expect((await votar('SGTGAMA', [[e.op, 'SDALFA']])).status).toBe(201);
  });

  it('o oficial não vota', async () => {
    expect(await erro(await votar('TENDELTA', [[e.op, 'SDALFA'], [e.adm, 'SGTGAMA']]))).toEqual([403, 'Esta votação não é da sua unidade.']);
  });

  it('dois votos ao mesmo tempo: o segundo recebe que já votou', async () => {
    await pessoa('SDEPSILON', { posto: 'SD', quadro: 'QBMG', unidade: 'SB1', jornada: 'pronto' });
    const duas = await Promise.all([votar('SDEPSILON', [[e.op, 'CBBETA'], [e.adm, 'SGTGAMA']]), votar('SDEPSILON', [[e.op, 'SDALFA'], [e.adm, 'SGTGAMA']])]);
    expect(duas.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(((await duas.find((r) => r.status === 409)!.json()) as { erro: string }).erro).toBe('Você já votou.');
  });
});

describe('o prazo', () => {
  afterAll(() => {
    relogio = DENTRO;
  });

  it('fora do prazo', async () => {
    relogio = new Date('2027-03-10T07:59:00-03:00');
    expect(await minha('CBBETA')).toBeNull();
    expect(await minha('TENDELTA')).toBeNull();
    expect(await erro(await votar('CBBETA', [[e.op, 'SDALFA'], [e.adm, 'SGTGAMA']]))).toEqual([409, 'A votação não está aberta.']);
    relogio = new Date('2027-03-17T18:00:00-03:00');
    expect(await minha('CBBETA')).toMatchObject({ papel: 'votante', enquete: { aberta: false, encerrada: true } });
    expect(await minha('TENDELTA')).toMatchObject({ papel: 'oficial', enquete: { encerrada: true } });
    expect(await erro(await votar('CBBETA', [[e.op, 'SDALFA'], [e.adm, 'SGTGAMA']]))).toEqual([409, 'A votação não está aberta.']);
    expect(await erro(await gente.CBBETA!.pedir('GET', `/api/enquetes/${e.id}/candidatos`))).toEqual([409, 'A votação não está aberta.']);
  });

  it('a encerrada fica 30 dias, e uma aberta vale mais que uma encerrada', async () => {
    relogio = new Date('2027-04-16T17:00:00-03:00');
    expect(await minha('TENDELTA')).toMatchObject({ enquete: { id: e.id, encerrada: true } });
    relogio = new Date('2027-04-16T19:00:00-03:00');
    expect(await minha('TENDELTA')).toBeNull();
    const longa = await novaEnquete('Aberta', 'GB', { abre: '2027-03-01T08:00:00-03:00', fecha: '2027-03-31T18:00:00-03:00' });
    relogio = new Date('2027-03-20T12:00:00-03:00');
    expect(await minha('TENDELTA')).toMatchObject({ enquete: { id: longa.id, aberta: true } });
  });
});

describe('só no sistema real', () => {
  it('no Laboratório a rota não existe', async () => {
    const perfis = (await (await api.pedir('admin', 'GET', '/api/laboratorio/perfis')).json()) as { perfilId: string }[];
    expect((await api.pedir('admin', 'PUT', '/api/laboratorio/perfil', { perfilId: perfis[0]!.perfilId })).status).toBe(200);
    const noLab = { 'x-laboratorio': '1' };
    expect((await api.pedir('admin', 'GET', '/api/lab/avisos', undefined, noLab)).status).toBe(200);
    expect((await api.pedir('admin', 'GET', '/api/lab/enquetes/minha', undefined, noLab)).status).toBe(404);
  });
});
