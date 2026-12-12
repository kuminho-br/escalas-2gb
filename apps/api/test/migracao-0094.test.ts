import { copyFileSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { bancoPglite } from '../src/banco/pglite.ts';
import { PASTA_MIGRACOES } from '../src/banco/migrar.ts';
import type { Banco } from '../src/banco/banco.ts';
import { inserir, migrarReal as migrar } from './banco-teste.ts';

// 6.174, Tarefa 1: a opção "Considera o voluntariado" do serviço. Dados fictícios (D7): serviços que já existiam antes da migração. Um banco só (a memória da máquina de teste é curta).
async function migrarAte(banco: Banco, limite: string) {
  const pasta = mkdtempSync(join(tmpdir(), 'migracoes-'));
  for (const f of readdirSync(PASTA_MIGRACOES).filter((f) => f.endsWith('.sql') && f < limite)) copyFileSync(join(PASTA_MIGRACOES, f), join(pasta, f));
  await migrar(banco, pasta);
}
let banco: Banco;
let unidade: string;
const antes: Record<string, string> = {};
const novo = (nome: string, tipo: string) => inserir(banco, 'servico', { unidade_id: unidade, nome, tipo, cor: '#2F8F5B' });
const marca = async (id: string) => (await banco.query<{ c: boolean }>('select considera_voluntariado as c from servico where id = $1', [id])).rows[0]!.c;

beforeAll(async () => {
  banco = await bancoPglite();
  await migrarAte(banco, '0094');
  unidade = (await banco.query<{ id: string }>('select id from unidade limit 1')).rows[0]!.id;
  for (const [nome, tipo] of [['JES', 'pjes'], ['Bioma', 'diaria'], ['Pronto', 'ordinario'], ['Saldo', 'ordinario'], ['Expediente', 'ordinario']] as const) antes[nome] = await novo(nome, tipo);
  await migrarAte(banco, '9999');
});
afterAll(async () => {
  await banco.fechar();
});

describe('migração 0094: o serviço considera o voluntariado', () => {
  it('o PJES e a diária que já existiam ficam ligados (a regra fixa de antes); o Pronto, o Saldo e o Expediente, desligados', async () => {
    expect(await marca(antes.JES!)).toBe(true);
    expect(await marca(antes.Bioma!)).toBe(true);
    expect(await marca(antes.Pronto!)).toBe(false);
    expect(await marca(antes.Saldo!)).toBe(false);
    expect(await marca(antes.Expediente!)).toBe(false);
  });

  it('o serviço inserido depois, sem a coluna, nasce desligado, mesmo sendo diária ou PJES', async () => {
    expect(await marca(await novo('Operação Nova', 'diaria'))).toBe(false);
    expect(await marca(await novo('CPRH', 'pjes'))).toBe(false);
  });

  it('rodar a migração de novo não religa o que o usuário desligou (a conversão pelo tipo é só desta vez)', async () => {
    await banco.query('update servico set considera_voluntariado = false where id = $1', [antes.Bioma]);
    await banco.exec(readFileSync(join(PASTA_MIGRACOES, '0094_servico_considera_voluntariado.sql'), 'utf8'));
    expect(await marca(antes.Bioma!)).toBe(false);
    expect(await marca(antes.JES!)).toBe(true);
  });

  it('a opção não aceita nulo', async () => {
    await expect(banco.query('update servico set considera_voluntariado = null where id = $1', [antes.JES])).rejects.toMatchObject({ code: '23502' });
  });
});
