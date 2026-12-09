import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PASTA_MIGRACOES } from '../src/banco/migrar.ts';
import { inserir } from './banco-teste.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';

// 6.140.2, Task 1: o banco do mural de ofertas de permuta. Dados fictícios (D7).
let api: ApiDeTeste;
let servico: string;
let turno: string;
let escala: string;
const militar: Record<string, string> = {};

const alocar = (nome: string, data: string) => inserir(api.banco, 'alocacao', { militar_id: militar[nome], escala_id: escala, servico_id: servico, turno_id: turno, data, origem: 'manual' });
const ofertar = (alocacaoId: string, nome: string, extra: Record<string, unknown> = {}) => inserir(api.banco, 'oferta_de_permuta', { alocacao_id: alocacaoId, motivo: 'Consulta médica', publicada_por: militar[nome], ...extra });
const responder = (ofertaId: string, nome: string, alocacaoId: string) => inserir(api.banco, 'resposta_a_oferta', { oferta_id: ofertaId, militar_id: militar[nome], alocacao_id: alocacaoId });
const quantas = async (tabela: string) => (await api.banco.query<{ n: number }>(`select count(*)::int as n from ${tabela}`)).rows[0]!.n;

beforeAll(async () => {
  api = await montarApi();
  servico = await inserir(api.banco, 'servico', { unidade_id: api.ids.secao, nome: 'Pronto', tipo: 'ordinario', cor: '#2F8F5B' });
  turno = await inserir(api.banco, 'turno', { servico_id: servico, letra: 'A', inicio: '08:00', fim: '20:00' });
  escala = await inserir(api.banco, 'escala', { unidade_id: api.ids.secao, nome: 'Ordinário', titulo: 'ORDINÁRIO', militares_doc: 'escalados', dias_doc: 'com_escalados', distribuicao: 'pre_escala', monta_blocos_voluntariado: true });
  await api.banco.query('insert into escala_servico (escala_id, servico_id, ordem) values ($1, $2, 1)', [escala, servico]);
  const sd = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
  for (const [i, nome] of ['A', 'B', 'C'].entries()) militar[nome] = await inserir(api.banco, 'militar', { matricula: `100${800 + i}-${i}`, posto_grad_id: sd, nome_guerra: nome });
});
afterAll(async () => {
  await api.fechar();
});

describe('a migração 0087 (mural de permutas)', () => {
  it('a 0087 roda duas vezes no mesmo banco', async () => {
    const sql = readFileSync(join(PASTA_MIGRACOES, '0087_mural_de_permutas.sql'), 'utf8');
    await api.banco.exec(sql);
    await api.banco.exec(sql);
  });

  it('um serviço só tem uma oferta aberta, e um militar responde uma vez por oferta', async () => {
    const a1 = await alocar('A', '2026-12-02');
    const o = await ofertar(a1, 'A');
    await expect(ofertar(a1, 'A')).rejects.toThrow();
    await ofertar(a1, 'A', { situacao: 'retirada', fechada_em: '2026-12-02T12:00:00Z' });
    const b1 = await alocar('B', '2026-12-03');
    const b2 = await alocar('B', '2026-12-04');
    await responder(o, 'B', b1);
    await expect(responder(o, 'B', b2)).rejects.toThrow();
  });

  it('tirar o serviço da Grade nunca esbarra numa oferta: a oferta e as respostas dele saem junto', async () => {
    const a1 = await alocar('A', '2026-12-05');
    const b1 = await alocar('B', '2026-12-07');
    const c1 = await alocar('C', '2026-12-08');
    const o = await ofertar(a1, 'A');
    await responder(o, 'B', b1);
    await responder(o, 'C', c1);
    const ofertas = await quantas('oferta_de_permuta');
    const respostas = await quantas('resposta_a_oferta');
    await api.banco.query('delete from alocacao where id = $1', [c1]);
    expect(await quantas('resposta_a_oferta')).toBe(respostas - 1);
    await api.banco.query('delete from alocacao where id = $1', [a1]);
    expect(await quantas('oferta_de_permuta')).toBe(ofertas - 1);
    expect(await quantas('resposta_a_oferta')).toBe(respostas - 2);
  });

  it('as duas tabelas entram na auditoria', async () => {
    const a1 = await alocar('A', '2026-12-09');
    await ofertar(a1, 'A');
    const { rows } = await api.banco.query<{ tabela: string }>("select distinct tabela from auditoria where tabela in ('oferta_de_permuta', 'resposta_a_oferta') order by tabela");
    expect(rows.map((r) => r.tabela)).toEqual(['oferta_de_permuta', 'resposta_a_oferta']);
  });
});
