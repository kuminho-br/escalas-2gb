import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PASTA_MIGRACOES } from '../src/banco/migrar.ts';
import { inserir } from './banco-teste.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';

// 6.296, Task 1: a cota aceita quantidade 0 e o dia da cota aceita a meta 0 só quando o máximo também é 0 (o dia sem cota). Dados fictícios.
let api: ApiDeTeste;
let servico: string;
const sql = () => readFileSync(join(PASTA_MIGRACOES, '0127_cota_zero_e_dia_sem_cota.sql'), 'utf8');
let seq = 0;
const mesDa = new Map<string, string>();
const cota = async (quantidade: number) => {
  seq++;
  // um mês por cota: a chave da cota é (unidade, mês, serviço)
  const mes = `2040-${String(seq).padStart(2, '0')}`;
  const id = await inserir(api.banco, 'cota', { mes: `${mes}-01`, unidade_id: api.ids.secao, servico_id: servico, quantidade, prioridade: 1 });
  mesDa.set(id, mes);
  return id;
};
/** O dia `dd` do mês da cota (o gatilho do banco recusa dia de outro mês). */
const dia = (cotaId: string, dd: number, minimo: number, maximo: number | null) => inserir(api.banco, 'cota_dia', { cota_id: cotaId, data: `${mesDa.get(cotaId)}-${String(dd).padStart(2, '0')}`, minimo, maximo });
const verificacoes = async (tabela: string) => (await api.banco.query<{ conname: string; def: string }>("select conname, pg_get_constraintdef(oid) as def from pg_constraint where conrelid = $1::regclass and contype = 'c' order by conname", [tabela])).rows;

beforeAll(async () => {
  api = await montarApi();
  servico = ((await (await api.pedir('admin', 'POST', `/api/unidades/${api.ids.secao}/servicos`, { nome: 'Migração 0127', tipo: 'pjes', operacao: null, rotuloImpressao: null, cor: '#2F8F5B' })).json()) as { id: string }).id;
});
afterAll(async () => {
  await api.fechar();
});

describe('a migração 0127 (cota de quantidade 0 e o dia sem cota)', () => {
  it('a cota aceita quantidade 0 e continua recusando a negativa', async () => {
    const id = await cota(0);
    expect((await api.banco.query<{ quantidade: number }>('select quantidade from cota where id = $1', [id])).rows[0]!.quantidade).toBe(0);
    await expect(cota(-1)).rejects.toThrow(/violates check constraint/);
  });

  it('o dia sem cota (meta 0 e máximo 0) passa; a meta 0 sem o máximo 0 e a meta negativa falham', async () => {
    const id = await cota(5);
    await dia(id, 10, 0, 0);
    await dia(id, 11, 1, null);
    await dia(id, 12, 2, 3);
    await expect(dia(id, 13, 0, null)).rejects.toThrow(/violates check constraint/);
    await expect(dia(id, 14, 0, 3)).rejects.toThrow(/violates check constraint/);
    await expect(dia(id, 15, -1, 0)).rejects.toThrow(/violates check constraint/);
    // o máximo menor que a meta continua recusado
    await expect(dia(id, 16, 3, 2)).rejects.toThrow(/violates check constraint/);
  });

  it('rodar de novo o arquivo não falha nem duplica as restrições', async () => {
    const antes = [...(await verificacoes('cota')), ...(await verificacoes('cota_dia'))].map((x) => x.def).sort();
    await api.banco.exec(sql());
    await api.banco.exec(sql());
    const depois = [...(await verificacoes('cota')), ...(await verificacoes('cota_dia'))].map((x) => x.def).sort();
    expect(depois).toEqual(antes);
    // sobra uma única restrição de cada: a quantidade (>= 0), a meta (>= 0) e o dia sem cota (meta 0 só com máximo 0); a do máximo menor que a meta não muda
    const defs = (await verificacoes('cota_dia')).map((x) => x.def.replace(/[()\s]/g, ''));
    expect(defs.filter((d) => d.includes('minimo>=0'))).toHaveLength(1);
    expect(defs.filter((d) => d.startsWith('CHECKminimo>=1OR'))).toHaveLength(1);
    expect(defs.filter((d) => d.includes('maximo>=minimo'))).toHaveLength(1);
    expect((await verificacoes('cota')).filter((x) => x.def.includes('quantidade'))).toHaveLength(1);
  });

  it('o banco de antes (com os checks antigos) é consertado pelo arquivo', async () => {
    // refaz os checks antigos pelo nome que o banco deu e roda o arquivo
    for (const x of await verificacoes('cota')) if (x.def.includes('quantidade')) await api.banco.query(`alter table cota drop constraint ${x.conname}`);
    for (const x of await verificacoes('cota_dia')) if (x.def.includes('minimo') && !x.def.includes('maximo >= minimo')) await api.banco.query(`alter table cota_dia drop constraint ${x.conname}`);
    // as linhas dos testes de cima (quantidade 0, meta 0) não cabem nos checks antigos
    await api.banco.query('delete from cota_dia where minimo = 0');
    await api.banco.query('delete from cota where quantidade = 0');
    await api.banco.query('alter table cota add check (quantidade > 0)');
    await api.banco.query('alter table cota_dia add check (minimo >= 1)');
    await expect(cota(0)).rejects.toThrow(/violates check constraint/);
    await api.banco.exec(sql());
    const id = await cota(0);
    expect(id).toBeTruthy();
    await dia(await cota(4), 1, 0, 0);
    await expect(dia(await cota(4), 1, 0, null)).rejects.toThrow(/violates check constraint/);
  });
});
