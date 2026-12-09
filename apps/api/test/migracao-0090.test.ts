import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PASTA_MIGRACOES } from '../src/banco/migrar.ts';
import { inserir } from './banco-teste.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';

// 6.147, Task 3 (item 85): apagar a cota apaga os dias dela, e o histórico desses dias fica com a unidade da cota (antes, a cota já não existia quando o gatilho da auditoria dos dias rodava,
// e a unidade vinha nula). A auditoria é imutável: as linhas antigas sem unidade ficam como estão. Dados fictícios (D7).
let api: ApiDeTeste;
let servico: string;
let seq = 0;

beforeAll(async () => {
  api = await montarApi();
  servico = await inserir(api.banco, 'servico', { unidade_id: api.ids.secao, nome: 'JES', tipo: 'pjes', cor: '#2F8F5B' });
});
afterAll(async () => {
  await api.fechar();
});

/** Uma cota nova (cada uma num mês) com dois dias. */
async function cotaComDias(): Promise<{ id: string; mes: string }> {
  seq++;
  const mes = `2033-${String(seq).padStart(2, '0')}`;
  const r = await api.pedir('escalante', 'POST', `/api/unidades/${api.ids.secao}/cotas`, { mes, servicoId: servico, quantidade: 6, prioridade: 1 });
  expect(r.status).toBe(201);
  const id = ((await r.json()) as { id: string }).id;
  expect((await api.pedir('escalante', 'PUT', `/api/cotas/${id}/dias`, { dias: [{ data: `${mes}-10`, minimo: 2, maximo: null }, { data: `${mes}-11`, minimo: 1, maximo: 3 }] })).status).toBe(200);
  return { id, mes };
}
const apagadosDaAuditoria = async (cotaId: string) =>
  (await api.banco.query<{ unidade_id: string | null; data: string }>("select unidade_id, antes ->> 'data' as data from auditoria where tabela = 'cota_dia' and acao = 'delete' and antes ->> 'cota_id' = $1 order by id", [cotaId])).rows;

describe('o histórico dos dias da cota com a unidade (6.147, item 85)', () => {
  it('a 0090 roda duas vezes no mesmo banco', async () => {
    const sql = readFileSync(join(PASTA_MIGRACOES, '0090_cota_dia_antes_da_cota.sql'), 'utf8');
    await api.banco.exec(sql);
    await api.banco.exec(sql);
    const gatilhos = (await api.banco.query<{ n: string }>("select tgname as n from pg_trigger where tgrelid = 'cota'::regclass and tgname = 'cota_apaga_os_dias'")).rows;
    expect(gatilhos).toHaveLength(1);
  });

  it('apagar a cota grava os dias apagados no histórico com a unidade da cota (item 85)', async () => {
    const cota = await cotaComDias();
    expect((await api.pedir('escalante', 'DELETE', `/api/cotas/${cota.id}`)).status).toBe(204);
    const linhas = await apagadosDaAuditoria(cota.id);
    expect(linhas.map((l) => l.data)).toEqual([`${cota.mes}-10`, `${cota.mes}-11`]);
    expect(linhas.every((l) => l.unidade_id === api.ids.secao)).toBe(true);
    // a cota e os dias saíram mesmo
    expect((await api.banco.query('select 1 from cota where id = $1', [cota.id])).rows).toHaveLength(0);
    expect((await api.banco.query('select 1 from cota_dia where cota_id = $1', [cota.id])).rows).toHaveLength(0);
  });

  it('Review Focus 4: apagar um dia da cota sozinho (sem apagar a cota) continua com a unidade no histórico, como antes', async () => {
    const cota = await cotaComDias();
    expect((await api.pedir('escalante', 'PUT', `/api/cotas/${cota.id}/dias`, { dias: [{ data: `${cota.mes}-10`, minimo: 2, maximo: null }] })).status).toBe(200);
    const linhas = await apagadosDaAuditoria(cota.id);
    expect(linhas.length).toBeGreaterThan(0);
    expect(linhas.every((l) => l.unidade_id === api.ids.secao)).toBe(true);
    expect((await api.banco.query('select 1 from cota where id = $1', [cota.id])).rows).toHaveLength(1);
  });

  it('a cota apagada por qualquer caminho leva os dias antes: pelo banco também', async () => {
    const cota = await cotaComDias();
    await api.banco.query('delete from cota where id = $1', [cota.id]);
    const linhas = await apagadosDaAuditoria(cota.id);
    expect(linhas).toHaveLength(2);
    expect(linhas.every((l) => l.unidade_id === api.ids.secao)).toBe(true);
  });

  it('o histórico antigo não é corrigido: as linhas sem unidade que já estavam na auditoria ficam como estão (a auditoria é só de acréscimo)', async () => {
    await expect(api.banco.query("update auditoria set unidade_id = null where tabela = 'cota_dia'")).rejects.toThrow(/só de acréscimo/);
  });
});
