import { CABECALHO_DA_CHAVE, type Ocorrencia } from 'contratos';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { reservarChave } from '../src/ocorrencias/repeticao.ts';
import { cenarioDeOcorrencias, type CenarioDeOcorrencias } from './apoio-ocorrencias.ts';
import { fixarHoje } from './relogio-fixo.ts';

// 6.210.5, Task 1: a fila sem sinal manda cada gravação com uma chave; a API grava uma vez só. Dados fictícios; o relógio fica às 12:00 (Recife) de 10/03/2027.
fixarHoje('2027-03-10');
let c: CenarioDeOcorrencias;
const AGORA = '2027-03-10T15:00:00Z';
const ANTES = '2027-03-10T14:50:00Z';
beforeAll(async () => {
  c = await cenarioDeOcorrencias();
});
afterAll(async () => {
  await c.api.fechar();
});

type Quem = keyof CenarioDeOcorrencias['p'];
const corpoDe = async <T>(r: Response, status: number): Promise<T> => {
  expect(r.status, JSON.stringify(await r.clone().json())).toBe(status);
  return (await r.json()) as T;
};
const comChave = (quem: Quem, metodo: string, caminho: string, corpo: unknown, chave: string = randomUUID()) => c.p[quem].pedir(metodo, caminho, corpo, { [CABECALHO_DA_CHAVE]: chave });
const nova = async (extra: Record<string, unknown> = {}) =>
  corpoDe<Ocorrencia>(await c.p.desp.pedir('POST', '/api/ocorrencias', { unidadeId: c.ids.sb, codigoIbge: '2600001', naturezaId: c.ids.natureza, ...extra }), 201);
const erroDe = async (r: Response, status: number) => ((await corpoDe<{ erro: string }>(r, status)).erro);
const quantos = async (tabela: string) => Number((await c.api.banco.query<{ n: string }>(`select count(*) as n from ${tabela}`)).rows[0]!.n);

describe('a chave do pedido', () => {
  it('o andamento repetido com a mesma chave grava um só', async () => {
    const o = await nova();
    const chave = randomUUID();
    const corpo = { quando: ANTES, situacao: 'Fogo no telhado' };
    const primeira = await corpoDe<Ocorrencia>(await comChave('desp', 'POST', `/api/ocorrencias/${o.id}/andamentos`, corpo, chave), 200);
    expect(primeira.andamentos).toHaveLength(1);
    expect(await corpoDe(await comChave('desp', 'POST', `/api/ocorrencias/${o.id}/andamentos`, corpo, chave), 200)).toEqual({ repetido: true });
    expect((await c.api.banco.query('select 1 from ocorrencia_andamento where ocorrencia_id = $1', [o.id])).rows).toHaveLength(1);
  });

  it('o horário repetido não volta como recusa, e o desfazer repetido não tira o horário anterior', async () => {
    const o = await nova();
    const e = (await corpoDe<Ocorrencia>(await c.p.desp.pedir('POST', `/api/ocorrencias/${o.id}/empenhos`, { guarnicaoId: c.ids.abt, empenhadaEm: '2027-03-10T14:00:00Z' }), 201)).empenhos[0]!;
    const horario = (h: string, em: string, chave: string) => comChave('chefe', 'POST', `/api/empenhos/${e.id}/horarios`, { horario: h, em }, chave);
    const k1 = randomUUID();
    await corpoDe(await horario('saiu_do_quartel', '2027-03-10T14:10:00Z', k1), 200);
    expect(await corpoDe(await horario('saiu_do_quartel', '2027-03-10T14:10:00Z', k1), 200)).toEqual({ repetido: true });
    await corpoDe(await horario('chegou_ao_local', '2027-03-10T14:20:00Z', randomUUID()), 200);
    const k3 = randomUUID();
    const desfeito = await corpoDe<Ocorrencia>(await comChave('chefe', 'DELETE', `/api/empenhos/${e.id}/horarios/chegou_ao_local`, undefined, k3), 200);
    expect(desfeito.empenhos[0]!.tempos.chegou_ao_local).toBeNull();
    expect(await corpoDe(await comChave('chefe', 'DELETE', `/api/empenhos/${e.id}/horarios/chegou_ao_local`, undefined, k3), 200)).toEqual({ repetido: true });
    const depois = (await c.api.banco.query<{ saiu_do_quartel: string | null }>('select saiu_do_quartel from ocorrencia_empenho where id = $1', [e.id])).rows[0]!;
    expect(depois.saiu_do_quartel).not.toBeNull();
  });

  it('a recusa não guarda a chave: depois do motivo resolvido, o mesmo pedido grava', async () => {
    const o = await nova();
    const motivo = (await c.api.banco.query<{ id: string }>("select id from ocorrencia_motivo where nome = 'Trote'")).rows[0]!.id;
    await corpoDe(await c.p.desp.pedir('POST', `/api/ocorrencias/${o.id}/finalizar`, { motivoId: motivo, encerradaEm: AGORA }), 200);
    const chave = randomUUID();
    const corpo = { quando: ANTES, situacao: 'Depois de finalizada' };
    expect((await comChave('desp', 'POST', `/api/ocorrencias/${o.id}/andamentos`, corpo, chave)).status).toBe(409);
    expect((await c.api.banco.query('select 1 from pedido_da_fila where chave = $1', [chave])).rows).toHaveLength(0);
    await corpoDe(await c.p.desp.pedir('POST', `/api/ocorrencias/${o.id}/reabrir`), 200);
    const gravou = await corpoDe<Ocorrencia>(await comChave('desp', 'POST', `/api/ocorrencias/${o.id}/andamentos`, corpo, chave), 200);
    expect(gravou.andamentos).toHaveLength(1);
  });

  it('a ocorrência, o andamento e o empenho aceitam o id do aparelho, e o horário cai no empenho criado assim', async () => {
    const ocorrenciaId = randomUUID();
    const empenhoId = randomUUID();
    const andamentoId = randomUUID();
    const criada = await corpoDe<Ocorrencia>(await comChave('desp', 'POST', '/api/ocorrencias', { id: ocorrenciaId, unidadeId: c.ids.sb, codigoIbge: '2600001', naturezaId: c.ids.natureza, acionadaEm: '2027-03-10T14:00:00Z' }), 201);
    expect(criada.id).toBe(ocorrenciaId);
    const comEmpenho = await corpoDe<Ocorrencia>(await comChave('desp', 'POST', `/api/ocorrencias/${ocorrenciaId}/empenhos`, { id: empenhoId, guarnicaoId: c.ids.ur, empenhadaEm: '2027-03-10T14:05:00Z' }), 201);
    expect(comEmpenho.empenhos[0]!.id).toBe(empenhoId);
    await corpoDe(await comChave('socorro', 'POST', `/api/empenhos/${empenhoId}/horarios`, { horario: 'saiu_do_quartel', em: '2027-03-10T14:08:00Z' }), 200);
    const comAndamento = await corpoDe<Ocorrencia>(await comChave('desp', 'POST', `/api/ocorrencias/${ocorrenciaId}/andamentos`, { id: andamentoId, quando: '2027-03-10T14:30:00Z', situacao: 'Controlado' }), 200);
    expect(comAndamento.andamentos[0]!.id).toBe(andamentoId);
  });

  it('a chave de outra pessoa é recusada, e a chave inválida também', async () => {
    const o = await nova();
    const chave = randomUUID();
    await corpoDe(await comChave('desp', 'POST', `/api/ocorrencias/${o.id}/andamentos`, { quando: ANTES, situacao: 'Um' }, chave), 200);
    const alheia = await comChave('folga', 'POST', `/api/ocorrencias/${o.id}/andamentos`, { quando: ANTES, situacao: 'Dois' }, chave);
    expect(alheia.status).toBe(409);
    expect(((await alheia.json()) as { erro: string }).erro).toBe('Chave do pedido já usada.');
    const invalida = await comChave('desp', 'POST', `/api/ocorrencias/${o.id}/andamentos`, { quando: ANTES, situacao: 'Três' }, 'nao-e-uuid');
    expect(invalida.status).toBe(400);
    expect(((await invalida.json()) as { erro: string }).erro).toBe('Chave do pedido inválida.');
  });

  it('as chaves de mais de 7 dias são apagadas na próxima reserva', async () => {
    const usuario = c.p.desp.usuarioId;
    const velha = randomUUID();
    const recente = randomUUID();
    await c.api.banco.transacao((tx) => reservarChave(tx, velha, usuario, '/x', new Date('2027-03-01T12:00:00Z')));
    await c.api.banco.transacao((tx) => reservarChave(tx, recente, usuario, '/x', new Date('2027-03-08T12:00:00Z')));
    await c.api.banco.transacao((tx) => reservarChave(tx, randomUUID(), usuario, '/x', new Date('2027-03-10T12:00:00Z')));
    const guardadas = (await c.api.banco.query<{ chave: string }>('select chave from pedido_da_fila where chave = any($1)', [[velha, recente]])).rows.map((r) => r.chave);
    expect(guardadas).toEqual([recente]);
  });

  it('a mesma chave ao mesmo tempo grava uma vez só', async () => {
    const o = await nova();
    const chave = randomUUID();
    const respostas = await Promise.all([1, 2].map(() => comChave('desp', 'POST', `/api/ocorrencias/${o.id}/andamentos`, { quando: ANTES, situacao: 'Ao mesmo tempo' }, chave)));
    expect(respostas.map((r) => r.status)).toEqual([200, 200]);
    expect((await c.api.banco.query('select 1 from ocorrencia_andamento where ocorrencia_id = $1', [o.id])).rows).toHaveLength(1);
  });

  it('a baixa e a volta levam a hora do toque, e não a do envio; no futuro é recusada', async () => {
    // a guarnição de apoio está livre (a ABT está empenhada em ocorrências de outros testes); quem despacha baixa e dá a volta
    const baixa = (corpo: unknown, chave = randomUUID()) => comChave('desp', 'POST', `/api/guarnicoes/${c.ids.apoio}/baixa`, corpo, chave);
    expect(await erroDe(await baixa({ motivo: 'Pane na bomba', em: '2027-03-10T16:00:00Z' }), 400)).toBe('A hora não pode ser no futuro.');
    await corpoDe(await baixa({ motivo: 'Pane na bomba', em: '2027-03-10T13:00:00Z' }), 200);
    const l = (await c.api.banco.query<{ desde: Date }>('select desde from guarnicao_baixa where guarnicao_id = $1 and voltou_em is null', [c.ids.apoio])).rows[0]!;
    expect(l.desde.toISOString()).toBe('2027-03-10T13:00:00.000Z');
    const volta = (corpo: unknown) => comChave('desp', 'POST', `/api/guarnicoes/${c.ids.apoio}/voltou`, corpo);
    expect(await erroDe(await volta({ em: '2027-03-10T16:00:00Z' }), 400)).toBe('A hora não pode ser no futuro.');
    await corpoDe(await volta({ em: '2027-03-10T14:00:00Z' }), 200);
    const v = (await c.api.banco.query<{ voltou_em: Date }>('select voltou_em from guarnicao_baixa where guarnicao_id = $1 order by desde desc limit 1', [c.ids.apoio])).rows[0]!;
    expect(v.voltou_em.toISOString()).toBe('2027-03-10T14:00:00.000Z');
    // sem corpo, vale a hora do servidor, como antes
    await corpoDe(await baixa({ motivo: 'Outra' }), 200);
    await corpoDe(await comChave('desp', 'POST', `/api/guarnicoes/${c.ids.apoio}/voltou`, undefined), 200);
  });

  it('um cabeçalho que não é uuid também é recusado nas rotas sem o middleware (nada de erro 500)', async () => {
    const r = await c.p.desp.pedir('POST', '/api/ocorrencias/despacho/assumir', undefined, { [CABECALHO_DA_CHAVE]: 'nao-e-uuid' });
    expect(r.status).toBe(400);
  });

  it('sem o cabeçalho tudo segue como antes, e a tabela só guarda a chave, quem, a rota e a hora', async () => {
    const antes = await quantos('pedido_da_fila');
    await nova();
    expect(await quantos('pedido_da_fila')).toBe(antes);
    const colunas = (await c.api.banco.query<{ column_name: string }>("select column_name from information_schema.columns where table_name = 'pedido_da_fila' order by ordinal_position")).rows.map((r) => r.column_name);
    expect(colunas).toEqual(['chave', 'usuario_id', 'rota', 'feito_em']);
  });
});
