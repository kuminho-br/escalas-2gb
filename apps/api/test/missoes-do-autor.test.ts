import type { MinhasMissoes, MissaoEnviada } from 'contratos';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { criarApp } from '../src/app.ts';
import { inserir } from './banco-teste.ts';
import { entrarComo, montarApi, type ApiDeTeste, type Pessoa } from './apoio-api.ts';
import { fixarHoje } from './relogio-fixo.ts';

// 9.4.4: o "hoje" do sistema fica em dezembro de 2026, antes do relógio deste arquivo (o `relogio` abaixo, de 2027), como era quando foi escrito: com o dia de verdade depois dele, as contas criadas "hoje" passavam a valer depois do relógio do teste (403 sem nível de acesso)
fixarHoje('2026-12-15');

// 6.102.4, Tarefa 3: o que o autor vê (quem cumpriu e quem falta) e muda (texto, prazo, tirar, cancelar). Cenário fictício (D7); o relógio é injetado, em 2027.
let api: ApiDeTeste;
let relogio = new Date('2027-03-10T15:00:00Z');
const dia = (d: string, hora = '12:00') => new Date(`${d}T${hora}:00-03:00`);
const ids: Record<string, string> = {};
const gente: Record<string, Pessoa> = {};
let seq = 0;
async function pessoa(nome: string, posto: string, nivel?: string) {
  seq++;
  const p = await entrarComo(api, { matricula: `100${String(760 + seq)}-${seq}`, nome, posto, nivel: nivel ? { papel: nivel, unidadeId: ids.SB! } : undefined });
  await api.banco.query('delete from rastreio where militar_id = $1', [p.militarId]);
  await inserir(api.banco, 'rastreio', { militar_id: p.militarId, unidade_id: ids.SB, jornada: 'adm', desde: '2020-01-01' });
  gente[nome] = p;
}
const m = (nome: string) => gente[nome]!.militarId;
const criar = async (quem: string, nomes: string[], extra: Record<string, unknown> = {}) => {
  const r = await gente[quem]!.pedir('POST', '/api/missoes', { unidadeId: ids.SB, texto: 'Conferir os extintores', prazo: null, modo: 'cada_um', destino: { tipo: 'lista', militarIds: nomes.map(m) }, ...extra });
  expect(r.status, await r.clone().text()).toBe(201);
  return ((await r.json()) as { id: string }).id;
};
const enviadas = async (quem: string) => (await (await gente[quem]!.pedir('GET', '/api/missoes/enviadas')).json()) as MissaoEnviada[];
const abertas = async (quem: string) => ((await (await gente[quem]!.pedir('GET', '/api/missoes')).json()) as MinhasMissoes).abertas;
const mudar = (quem: string, id: string, corpo: object) => gente[quem]!.pedir('PATCH', `/api/missoes/${id}`, corpo);
const cancelar = (quem: string, id: string) => gente[quem]!.pedir('POST', `/api/missoes/${id}/cancelar`);
const tirar = (quem: string, id: string, militar: string) => gente[quem]!.pedir('POST', `/api/missoes/${id}/destinatarios/${militar}/tirar`);
const marcar = (quem: string, id: string, militarId?: string) => gente[quem]!.pedir('POST', `/api/missoes/${id}/cumprir`, militarId ? { militarId } : {});
const erro = async (r: Response, status: number, frase: string) => {
  expect(r.status, await r.clone().text()).toBe(status);
  expect(((await r.json()) as { erro: string }).erro).toBe(frase);
};
const alteracoes = async (id: string) => (await api.banco.query<{ n: number }>("select count(*)::int as n from auditoria where tabela = 'missao' and registro_id = $1 and acao = 'update'", [id])).rows[0]!.n;

beforeAll(async () => {
  api = await montarApi(({ banco, auth }) => criarApp({ banco, auth, limiteDeBuscas: Infinity, agora: () => relogio }));
  ids.SB = api.ids.secao;
  await pessoa('CHEFE', '2º SGT', 'escalante');
  await pessoa('OUTROGESTOR', 'CAP', 'gestor');
  await pessoa('ZECA', 'CB');
  await pessoa('ANA', 'SD');
  await pessoa('BRUNO', 'CB');
}, 120000);
afterAll(async () => {
  await api.fechar();
});
beforeEach(async () => {
  relogio = new Date('2027-03-10T15:00:00Z');
  await api.banco.exec('delete from missao_destinatario; delete from missao');
});

describe('o que o autor vê (6.102.4)', () => {
  it('o autor vê quem cumpriu e quem falta', async () => {
    const velha = await criar('CHEFE', ['ZECA'], { texto: 'Velha' });
    relogio = dia('2027-03-10', '13:00');
    const id = await criar('CHEFE', ['ANA', 'BRUNO', 'ZECA'], { prazo: '2027-03-11' });
    await marcar('BRUNO', id);
    await marcar('CHEFE', id, m('ANA'));
    const lista = await enviadas('CHEFE');
    expect(lista.map((x) => x.id)).toEqual([id, velha]);
    expect(lista[0]).toMatchObject({ texto: 'Conferir os extintores', prazo: '2027-03-11', atrasada: false, modo: 'cada_um', paraQuem: '3 pessoas', cumpridaEm: null, cumpridaPor: null, possoDesmarcar: false });
    // quem falta primeiro; depois quem cumpriu, por posto e nome
    expect(lista[0]!.destinatarios.map((d) => [d.nomeGuerra, d.cumpridaEm !== null, d.possoDesmarcar])).toEqual([['ZECA', false, false], ['BRUNO', true, false], ['ANA', true, true]]);
    expect(lista[0]!.criadaEm).toBe('2027-03-10T16:00:00.000Z');
    relogio = dia('2027-03-12');
    expect((await enviadas('CHEFE'))[0]!.atrasada).toBe(true);
    // de outra conta, nada
    expect(await enviadas('OUTROGESTOR')).toEqual([]);
  });

  it('na "uma vez basta", o cumprimento é da missão, e quem cumpriu aparece', async () => {
    const id = await criar('CHEFE', ['ANA', 'BRUNO'], { modo: 'uma_vez', prazo: '2027-03-11' });
    await marcar('CHEFE', id, m('BRUNO'));
    const [x] = await enviadas('CHEFE');
    expect(x).toMatchObject({ cumpridaPor: { militarId: m('BRUNO'), posto: 'CB', nomeGuerra: 'BRUNO' }, possoDesmarcar: true });
    expect(x!.cumpridaEm).not.toBeNull();
    expect(x!.destinatarios.map((d) => [d.nomeGuerra, d.cumpridaEm !== null, d.possoDesmarcar])).toEqual([['ANA', false, false], ['BRUNO', true, true]]);
    relogio = dia('2027-03-12');
    expect((await enviadas('CHEFE'))[0]).toMatchObject({ atrasada: false, possoDesmarcar: false });
  });
});

describe('o que o autor muda (6.102.4)', () => {
  it('só o autor muda, cancela e tira', async () => {
    const id = await criar('CHEFE', ['ANA', 'BRUNO']);
    for (const r of [await mudar('OUTROGESTOR', id, { texto: 'Outro' }), await cancelar('OUTROGESTOR', id), await tirar('OUTROGESTOR', id, m('ANA')), await tirar('ANA', id, m('BRUNO')), await cancelar('ANA', id)]) await erro(r, 404, 'Missão não encontrada.');
    await erro(await mudar('CHEFE', 'nao-e-id', { texto: 'x' }), 404, 'Missão não encontrada.');
    expect((await mudar('CHEFE', id, { texto: 'Conferir os hidrantes', prazo: '2027-03-20' })).status).toBe(204);
    expect((await abertas('ANA'))[0]).toMatchObject({ texto: 'Conferir os hidrantes', prazo: '2027-03-20' });
    expect((await mudar('CHEFE', id, { prazo: null })).status).toBe(204);
    expect((await abertas('ANA'))[0]).toMatchObject({ prazo: null });
    const r = await mudar('CHEFE', id, { prazo: '2027-03-09' });
    expect(r.status).toBe(400);
    expect(((await r.json()) as { campos: Record<string, string> }).campos).toEqual({ prazo: 'A data já passou.' });
    expect((await mudar('CHEFE', id, { texto: '' })).status).toBe(400);
    expect((await mudar('CHEFE', id, { modo: 'uma_vez' })).status).toBe(400);
    // sem mudança, nada se grava
    const antes = await alteracoes(id);
    expect((await mudar('CHEFE', id, {})).status).toBe(204);
    expect((await mudar('CHEFE', id, { texto: 'Conferir os hidrantes', prazo: null })).status).toBe(204);
    expect(await alteracoes(id)).toBe(antes);
  });

  it('editar a atrasada sem mudar o prazo grava', async () => {
    const id = await criar('CHEFE', ['ANA'], { prazo: '2027-03-10' });
    relogio = dia('2027-03-15');
    expect((await mudar('CHEFE', id, { texto: 'Novo texto', prazo: '2027-03-10' })).status).toBe(204);
    expect((await abertas('ANA'))[0]).toMatchObject({ texto: 'Novo texto', prazo: '2027-03-10', atrasada: true });
    expect((await mudar('CHEFE', id, { prazo: '2027-03-11' })).status).toBe(400);
  });

  it('cancelada some para todos e continua no banco', async () => {
    const id = await criar('CHEFE', ['ANA']);
    expect((await cancelar('CHEFE', id)).status).toBe(204);
    expect(await abertas('ANA')).toEqual([]);
    expect(await enviadas('CHEFE')).toEqual([]);
    expect(((await (await gente.CHEFE!.pedir('GET', '/api/missoes')).json()) as MinhasMissoes).cadastrei).toBe(false);
    expect((await api.banco.query('select cancelada_por from missao where id = $1', [id])).rows).toEqual([{ cancelada_por: gente.CHEFE!.usuarioId }]);
    await erro(await cancelar('CHEFE', id), 404, 'Missão não encontrada.');
    await erro(await mudar('CHEFE', id, { texto: 'x' }), 404, 'Missão não encontrada.');
  });

  it('a pessoa tirada deixa de ver e continua no banco', async () => {
    const id = await criar('CHEFE', ['ANA', 'BRUNO']);
    expect((await tirar('CHEFE', id, m('ANA'))).status).toBe(204);
    expect(await abertas('ANA')).toEqual([]);
    expect((await enviadas('CHEFE'))[0]).toMatchObject({ paraQuem: '1 pessoa' });
    expect((await enviadas('CHEFE'))[0]!.destinatarios.map((d) => d.nomeGuerra)).toEqual(['BRUNO']);
    expect((await api.banco.query('select tirado_por from missao_destinatario where missao_id = $1 and militar_id = $2', [id, m('ANA')])).rows).toEqual([{ tirado_por: gente.CHEFE!.usuarioId }]);
    await erro(await tirar('CHEFE', id, m('ANA')), 404, 'Missão não encontrada.');
    await erro(await tirar('CHEFE', id, m('ZECA')), 404, 'Missão não encontrada.');
  });

  it('não dá para tirar o último', async () => {
    const id = await criar('CHEFE', ['ANA', 'BRUNO']);
    const dois = await Promise.all([tirar('CHEFE', id, m('ANA')), tirar('CHEFE', id, m('BRUNO'))]);
    expect(dois.map((r) => r.status).sort()).toEqual([204, 409]);
    const ficou = (await enviadas('CHEFE'))[0]!.destinatarios[0]!.militarId;
    await erro(await tirar('CHEFE', id, ficou), 409, 'Para tirar todos, cancele a missão.');
  });

  it('marcar missão cancelada ou de quem foi tirado é 404', async () => {
    const cancelada = await criar('CHEFE', ['ANA']);
    await cancelar('CHEFE', cancelada);
    await erro(await marcar('ANA', cancelada), 404, 'Missão não encontrada.');
    await erro(await marcar('CHEFE', cancelada, m('ANA')), 404, 'Missão não encontrada.');
    const tirada = await criar('CHEFE', ['ANA', 'BRUNO']);
    await tirar('CHEFE', tirada, m('ANA'));
    await erro(await marcar('ANA', tirada), 404, 'Missão não encontrada.');
    await erro(await marcar('CHEFE', tirada, m('ANA')), 404, 'Missão não encontrada.');
  });
});
