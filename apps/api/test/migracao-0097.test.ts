import { copyFileSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { bancoPglite } from '../src/banco/pglite.ts';
import { PASTA_MIGRACOES } from '../src/banco/migrar.ts';
import type { Banco } from '../src/banco/banco.ts';
import { inserir, migrarReal as migrar } from './banco-teste.ts';

// 6.178: a opção "Acumula para o mês seguinte" da cota. Dados fictícios (D7): cotas que já existiam antes da migração. Um banco só (a memória da máquina de teste é curta).
async function migrarAte(banco: Banco, limite: string) {
  const pasta = mkdtempSync(join(tmpdir(), 'migracoes-'));
  for (const f of readdirSync(PASTA_MIGRACOES).filter((f) => f.endsWith('.sql') && f < limite)) copyFileSync(join(PASTA_MIGRACOES, f), join(pasta, f));
  await migrar(banco, pasta);
}
let banco: Banco;
const antes: Record<string, string> = {};
const acumula = async (id: string) => (await banco.query<{ a: boolean }>('select acumula as a from cota where id = $1', [id])).rows[0]!.a;

beforeAll(async () => {
  banco = await bancoPglite();
  await migrarAte(banco, '0097');
  const unidade = (await banco.query<{ id: string }>('select id from unidade limit 1')).rows[0]!.id;
  const jes = await inserir(banco, 'servico', { unidade_id: unidade, nome: 'JES', tipo: 'pjes', cor: '#6E56A8' });
  for (const [chave, mes] of [['outubro', '2026-10-01'], ['novembro', '2026-11-01'], ['dezembro', '2026-12-01'], ['janeiro', '2027-01-01']] as const) {
    antes[chave] = await inserir(banco, 'cota', { mes, unidade_id: unidade, servico_id: jes, quantidade: 40, prioridade: 1 });
  }
  await migrarAte(banco, '9999');
});
afterAll(async () => {
  await banco.fechar();
});

describe('migração 0097: a cota acumula para o mês seguinte', () => {
  it('a cota de dezembro de 2026 em diante fica ligada, e a dos meses anteriores, desligada (esses meses não foram escalados no sistema)', async () => {
    expect(await acumula(antes.outubro!)).toBe(false);
    expect(await acumula(antes.novembro!)).toBe(false);
    expect(await acumula(antes.dezembro!)).toBe(true);
    expect(await acumula(antes.janeiro!)).toBe(true);
  });

  it('a cota inserida depois nasce ligada, em qualquer mês, e a opção não aceita nulo', async () => {
    const unidade = (await banco.query<{ id: string }>('select unidade_id as id from cota where id = $1', [antes.outubro])).rows[0]!.id;
    const outro = await inserir(banco, 'servico', { unidade_id: unidade, nome: 'Bioma', tipo: 'diaria', cor: '#C08A1E' });
    expect(await acumula(await inserir(banco, 'cota', { mes: '2026-09-01', unidade_id: unidade, servico_id: outro, quantidade: 5, prioridade: 2 }))).toBe(true);
    await expect(banco.query('update cota set acumula = null where id = $1', [antes.dezembro])).rejects.toMatchObject({ code: '23502' });
  });

  it('rodar a migração de novo não muda nada: o que o usuário ligou ou desligou depois fica como está', async () => {
    await banco.query('update cota set acumula = true where id = $1', [antes.outubro]);
    await banco.query('update cota set acumula = false where id = $1', [antes.dezembro]);
    await banco.exec(readFileSync(join(PASTA_MIGRACOES, '0097_cota_acumula.sql'), 'utf8'));
    expect(await acumula(antes.outubro!)).toBe(true);
    expect(await acumula(antes.dezembro!)).toBe(false);
    expect(await acumula(antes.novembro!)).toBe(false);
    expect(await acumula(antes.janeiro!)).toBe(true);
  });
});
