import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Banco } from '../src/banco/banco.ts';
import { PASTA_MIGRACOES } from '../src/banco/migrar.ts';
import { bancoDeTeste, inserir } from './banco-teste.ts';

// 6.98.7, Tarefa 1: a mudança de cima e a adaptação guardada por ela. Árvore fictícia (D7): CBMPE > 2º GB > 1ª SB. O mês M é 2027-01.
let banco: Banco;
let gb: string;
let sb1: string;
let usuario: string;
let militar: string;
let n = 0;
const origemECopia = async () => {
  const nome = `Serviço ${++n}`;
  const origem = await inserir(banco, 'servico', { unidade_id: gb, nome, tipo: 'ordinario', cor: '#2F8F5B' });
  const copia = await inserir(banco, 'servico', { unidade_id: sb1, nome, tipo: 'ordinario', cor: '#2F8F5B', adapta_id: origem, adaptacao_desde: '2027-01-01' });
  return { origem, copia };
};
const guardar = async (assunto: string, origem: string, copia: string, extra: Record<string, unknown> = {}) => {
  const mudanca = await inserir(banco, 'mudanca_de_cima', { assunto, item_id: origem, unidade_id: gb, o_que: '{os dados}', modo: 'forcar', feita_por: usuario, forcada_por: usuario, forcada_em: '2027-01-15T12:00:00-03:00' });
  return inserir(banco, 'adaptacao_guardada', { assunto, adaptacao_id: copia, unidade_id: sb1, mudanca_id: mudanca, desde: '2027-02-01', ...extra });
};
const emVigor = async (funcao: string, item: string, mes: string) => (await banco.query<{ id: string }>(`select ${funcao}($1, $2, $3::date) as id`, [item, sb1, mes])).rows[0]!.id;
const lancar = async (servico: string, mes: string) => {
  const turno = await inserir(banco, 'turno', { servico_id: servico, letra: 'A', inicio: '08:00', fim: '20:00' });
  const escala = await inserir(banco, 'escala', { unidade_id: sb1, nome: `Escala ${++n}`, titulo: 'X', militares_doc: 'todos', dias_doc: 'todos' });
  await banco.query('insert into escala_servico (escala_id, servico_id, ordem) values ($1, $2, 1)', [escala, servico]);
  await inserir(banco, 'alocacao', { militar_id: militar, escala_id: escala, unidade_id: sb1, servico_id: servico, turno_id: turno, data: mes.replace(/01$/, '05'), origem: 'manual' });
};

beforeAll(async () => {
  banco = await bancoDeTeste();
  const u = async (sql: string, p: unknown[] = []) => (await banco.query<{ id: string }>(sql, p)).rows[0]!.id;
  gb = await u("select id from unidade where sigla = '2º GB'");
  sb1 = await u("select id from unidade where sigla = '1ª SB' and mae_id = $1", [gb]);
  const sd = await u("select id from posto_grad where sigla = 'SD'");
  militar = await inserir(banco, 'militar', { matricula: '100870-1', posto_grad_id: sd, nome_guerra: 'M987' });
  usuario = await inserir(banco, 'usuario', { nome: 'Fulano M987', email: 'm987@exemplo.test', militar_id: militar });
});
afterAll(async () => {
  await banco.fechar();
});

describe('6.98.7: a mudança de cima no banco', () => {
  it('a migração roda duas vezes', async () => {
    const sql = readFileSync(join(PASTA_MIGRACOES, '0068_mudanca_de_cima.sql'), 'utf8');
    await banco.exec(sql);
    await banco.exec(sql);
  });

  it('com a guarda aberta desde M+1, servico_em_vigor devolve a origem em M+1 e a cópia em M', async () => {
    const { origem, copia } = await origemECopia();
    await guardar('servicos', origem, copia);
    expect(await emVigor('servico_em_vigor', origem, '2027-01-01')).toBe(copia);
    expect(await emVigor('servico_em_vigor', origem, '2027-02-01')).toBe(origem);
  });

  it('forçar não esconde o mês lançado com a adaptação', async () => {
    const { origem, copia } = await origemECopia();
    await lancar(copia, '2027-02-01');
    await guardar('servicos', origem, copia);
    expect(await emVigor('servico_em_vigor', origem, '2027-02-01')).toBe(copia);
    expect(await emVigor('servico_em_vigor', origem, '2027-03-01')).toBe(origem);
  });

  it('sem a trava, a guarda continua até a unidade voltar', async () => {
    const { origem, copia } = await origemECopia();
    await inserir(banco, 'trava', { assunto: 'servicos', unidade_id: gb, item_id: origem, marcada_por: usuario, marcada_em: '2027-01-15T12:00:00-03:00', retirada_por: usuario, retirada_em: '2027-02-10T12:00:00-03:00' });
    await guardar('servicos', origem, copia);
    expect(await emVigor('servico_em_vigor', origem, '2027-04-01')).toBe(origem);
  });

  it('guarda fechada (ate = M+2) devolve a cópia em M+3', async () => {
    const { origem, copia } = await origemECopia();
    await guardar('servicos', origem, copia, { ate: '2027-03-01' });
    expect(await emVigor('servico_em_vigor', origem, '2027-03-01')).toBe(origem);
    expect(await emVigor('servico_em_vigor', origem, '2027-04-01')).toBe(copia);
  });

  it('modelo_em_vigor e servicos_da_escala respeitam a guarda', async () => {
    const g = await inserir(banco, 'modelo_guarnicao', { unidade_id: gb, nome: 'ABT 987' });
    const gc = await inserir(banco, 'modelo_guarnicao', { unidade_id: sb1, nome: 'ABT 987', adapta_id: g, adaptacao_desde: '2027-01-01' });
    await guardar('guarnicoes', g, gc);
    expect(await emVigor('modelo_em_vigor', g, '2027-01-01')).toBe(gc);
    expect(await emVigor('modelo_em_vigor', g, '2027-02-01')).toBe(g);
    const { origem, copia } = await origemECopia();
    await guardar('servicos', origem, copia);
    const escala = await inserir(banco, 'escala', { unidade_id: gb, nome: 'Rotina 987', titulo: 'X', militares_doc: 'todos', dias_doc: 'todos' });
    await banco.query('insert into escala_servico (escala_id, servico_id, ordem) values ($1, $2, 1)', [escala, origem]);
    const daEscala = async (mes: string) => (await banco.query<{ servico_id: string }>('select servico_id from servicos_da_escala($1, $2, $3::date)', [escala, sb1, mes])).rows.map((r) => r.servico_id);
    expect(await daEscala('2027-01-01')).toEqual([copia]);
    expect(await daEscala('2027-02-01')).toEqual([origem]);
  });
});
