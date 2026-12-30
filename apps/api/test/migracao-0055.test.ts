import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PASTA_MIGRACOES } from '../src/banco/migrar.ts';
import { inserir } from './banco-teste.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';

// 6.85, Task 1: o banco das permutas e os três parâmetros. Dados fictícios (D7).
let api: ApiDeTeste;
let escala: string;
let servico: string;
let turno: string;
const militar: Record<string, string> = {};

async function alocacao(nome: string, dia: string): Promise<string> {
  return inserir(api.banco, 'alocacao', { militar_id: militar[nome], escala_id: escala, servico_id: servico, turno_id: turno, data: dia, origem: 'manual' });
}
async function permuta(a1: string, a2: string, extra: { vigente?: boolean; numero?: number } = {}): Promise<string> {
  return api.banco.transacao(async (tx) => {
    const p = await inserir(tx, 'permuta', { unidade_id: api.ids.secao, mes: '2026-12-01', numero: extra.numero ?? Math.floor(Math.random() * 1e6), ano: 2026, motivo: 'teste', situacao: 'autorizada', registrada_como: 'gestor' });
    for (const [alocacaoId, de, novo] of [[a1, 'A', 'B'], [a2, 'B', 'A']] as const) {
      const a = (await tx.query<{ data: string }>("select to_char(data, 'YYYY-MM-DD') as data from alocacao where id = $1", [alocacaoId])).rows[0]!;
      await inserir(tx, 'permuta_item', { permuta_id: p, alocacao_id: alocacaoId, militar_original_id: militar[de], militar_novo_id: militar[novo], data: a.data, servico_id: servico, turno_id: turno, vigente: extra.vigente ?? true });
    }
    return p;
  });
}

beforeAll(async () => {
  api = await montarApi();
  servico = await inserir(api.banco, 'servico', { unidade_id: api.ids.secao, nome: 'Pronto', tipo: 'ordinario', cor: '#2F8F5B' });
  turno = await inserir(api.banco, 'turno', { servico_id: servico, letra: 'A', inicio: '08:00', fim: '20:00' });
  escala = await inserir(api.banco, 'escala', { unidade_id: api.ids.secao, nome: 'Ordinário', titulo: 'ORDINÁRIO', militares_doc: 'escalados', dias_doc: 'com_escalados', distribuicao: 'pre_escala', monta_blocos_voluntariado: true });
  await api.banco.query('insert into escala_servico (escala_id, servico_id, ordem) values ($1, $2, 1)', [escala, servico]);
  const sd = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
  for (const [i, nome] of ['A', 'B', 'C', 'D'].entries()) militar[nome] = await inserir(api.banco, 'militar', { matricula: `100${700 + i}-${i}`, posto_grad_id: sd, nome_guerra: nome });
});
afterAll(async () => {
  await api.fechar();
});

describe('a migração 0055 (permutas)', () => {
  it('a 0055 roda duas vezes no mesmo banco', async () => {
    const sql = readFileSync(join(PASTA_MIGRACOES, '0055_permutas.sql'), 'utf8');
    await api.banco.exec(sql);
    await api.banco.exec(sql);
  });

  it('apagar a alocação deixa o item com alocacao_id nulo, e a permuta continua com os dois itens', async () => {
    const a1 = await alocacao('A', '2026-12-05');
    const a2 = await alocacao('B', '2026-12-07');
    const p = await permuta(a1, a2);
    await api.banco.query('delete from alocacao where id = $1', [a1]);
    const itens = (await api.banco.query<{ alocacao_id: string | null; data: string }>("select alocacao_id, to_char(data, 'YYYY-MM-DD') as data from permuta_item where permuta_id = $1 order by data", [p])).rows;
    expect(itens).toEqual([{ alocacao_id: null, data: '2026-12-05' }, { alocacao_id: a2, data: '2026-12-07' }]);
  });

  it('a mesma alocação não fica em dois itens vigentes, mas a de uma permuta desfeita pode entrar de novo', async () => {
    const a1 = await alocacao('A', '2026-12-08');
    const a2 = await alocacao('B', '2026-12-09');
    const a3 = await alocacao('C', '2026-12-10');
    await permuta(a1, a2);
    await expect(permuta(a1, a3)).rejects.toThrow();
    const b1 = await alocacao('A', '2026-12-11');
    const b2 = await alocacao('B', '2026-12-12');
    await permuta(b1, b2, { vigente: false });
    await permuta(b1, b2);
  });

  it('uma permuta não tem três itens', async () => {
    const a1 = await alocacao('A', '2026-12-13');
    const a2 = await alocacao('B', '2026-12-14');
    const a3 = await alocacao('C', '2026-12-15');
    await expect(
      api.banco.transacao(async (tx) => {
        const p = await inserir(tx, 'permuta', { unidade_id: api.ids.secao, mes: '2026-12-01', numero: 900001, ano: 2026, motivo: 'teste', situacao: 'autorizada', registrada_como: 'gestor' });
        for (const [alocacaoId, dia] of [[a1, '2026-12-13'], [a2, '2026-12-14'], [a3, '2026-12-15']] as const) {
          await inserir(tx, 'permuta_item', { permuta_id: p, alocacao_id: alocacaoId, militar_original_id: militar.A, militar_novo_id: militar.B, data: dia, servico_id: servico, turno_id: turno });
        }
      }),
    ).rejects.toThrow(/exatamente 2 itens/);
  });

  it('o número é único por unidade e ano', async () => {
    const a1 = await alocacao('A', '2026-12-16');
    const a2 = await alocacao('B', '2026-12-17');
    const a3 = await alocacao('C', '2026-12-18');
    const a4 = await alocacao('D', '2026-12-19');
    await permuta(a1, a2, { numero: 777 });
    await expect(permuta(a3, a4, { numero: 777 })).rejects.toThrow(/permuta_numero_do_ano|duplicate|único/i);
  });
});

describe('os três parâmetros das permutas', () => {
  // o do aceite saiu da lista na 6.140.1 (o aceite é sempre exigido)
  it('aparecem em Regras do processo, herdados e com vigência', async () => {
    const r = await api.pedir('escalante', 'GET', `/api/unidades/${api.ids.secao}/parametros?mes=2026-12`);
    expect(r.status).toBe(200);
    const lista = (await r.json()) as { chave: string; grupo: string; rotulo: string; tipo: string; valor: unknown; origem: string }[];
    // as chaves que a 6.324 acrescentou têm o teste próprio em configuracoes.test.ts
    const permutas = lista.filter((p) => ['PERMUTA_SERVICOS_DIFERENTES', 'PERMUTA_FUNCOES_DIFERENTES'].includes(p.chave));
    expect(permutas.map((p) => [p.chave, p.rotulo, p.tipo, p.valor, p.origem])).toEqual([
      ['PERMUTA_SERVICOS_DIFERENTES', 'Permitir permutas entre serviços diferentes (de mesma carga horária)?', 'simnao', false, 'padrao'],
      ['PERMUTA_FUNCOES_DIFERENTES', 'Permitir permutas entre funções diferentes da guarnição?', 'simnao', false, 'padrao'],
    ]);
    // muda a partir de um mês, como os outros
    const muda = await api.pedir('admin', 'POST', `/api/unidades/${api.ids.secao}/parametros`, { chave: 'PERMUTA_SERVICOS_DIFERENTES', valor: 'true', vigencia: '2027-02' });
    expect(muda.status).toBe(201);
  });
});
