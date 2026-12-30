import type { Banco } from '../src/banco/banco.ts';
import { criarApp } from '../src/app.ts';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { montarApi, SEGREDO_DE_TESTE, type ApiDeTeste } from './apoio-api.ts';
import { equipePadrao, inserir } from './banco-teste.ts';
import { fixarHoje } from './relogio-fixo.ts';

fixarHoje('2026-12-17');

// 6.322 (a pedido da PLANEJAMENTO): duas pessoas desligando ao mesmo tempo. Cada uma lê "ninguém desligou" antes de a outra gravar, e o índice único do desligamento aberto barra a segunda com 23505:
// isso vira o 409 legível, e não um erro 500. No PGlite as transações andam em fila e a corrida não acontece sozinha: a API do teste "cega" a leitura que confere o desligamento aberto, como se
// ela tivesse sido feita antes da gravação da outra. Cenário fictício (D7).
const MES = '2026-12';
let api: ApiDeTeste;
let escala: string;
let alfa: string;

/** O banco que, dentro da transação, responde "nenhum desligamento aberto" à conferência da rota (o resto passa direto). */
function cego(banco: Banco): Banco {
  return {
    ...banco,
    transacao: (fn) => banco.transacao((tx) => fn({ ...tx, query: ((sql: string, params?: unknown[]) => (/from (escala|equipe)_desligada where \w+ = \$1 and unidade_id = \$2/.test(sql) ? Promise.resolve({ rows: [] }) : tx.query(sql, params))) as typeof tx.query })),
  };
}

beforeAll(async () => {
  api = await montarApi(({ banco, auth }) => criarApp({ banco: cego(banco), auth, limiteDeBuscas: Infinity, segredo: SEGREDO_DE_TESTE }));
  escala = await inserir(api.banco, 'escala', { unidade_id: api.ids.raiz, nome: 'Ordinário Simultâneo T322', titulo: 'ORDINÁRIO', militares_doc: 'todos', dias_doc: 'todos' });
  alfa = await equipePadrao(api.banco, 'Alfa');
});
afterAll(async () => {
  await api.fechar();
});

describe('6.322: desligar ao mesmo tempo dá 409 legível, e não 500', () => {
  it('a escala herdada: a segunda chamada que grava depois da primeira responde "já está desligada"', async () => {
    const url = `/api/unidades/${api.ids.secao}/escalas/${escala}/desligar`;
    expect((await api.pedir('admin', 'POST', url, { aPartirDe: MES })).status).toBe(200);
    const segunda = await api.pedir('admin', 'POST', url, { aPartirDe: MES });
    expect(segunda.status).toBe(409);
    expect(((await segunda.json()) as { erro: string }).erro).toBe('Esta escala já está desligada nesta unidade.');
    expect((await api.banco.query('select 1 from escala_desligada where escala_id = $1 and unidade_id = $2', [escala, api.ids.secao])).rows).toHaveLength(1);
  });

  it('a equipe do Pronto herdada, que tem a mesma rota, responde igual', async () => {
    const url = `/api/unidades/${api.ids.secao}/equipes/${alfa}/desligar`;
    expect((await api.pedir('admin', 'POST', url, { aPartirDe: MES })).status).toBe(200);
    const segunda = await api.pedir('admin', 'POST', url, { aPartirDe: MES });
    expect(segunda.status).toBe(409);
    expect(((await segunda.json()) as { erro: string }).erro).toBe('Esta equipe já está desligada nesta unidade.');
    expect((await api.banco.query('select 1 from equipe_desligada where equipe_id = $1 and unidade_id = $2', [alfa, api.ids.secao])).rows).toHaveLength(1);
  });
});
