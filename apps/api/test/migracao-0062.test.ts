import { copyFileSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PASTA_MIGRACOES } from '../src/banco/migrar.ts';
import type { Banco } from '../src/banco/banco.ts';
import { bancoPglite } from '../src/banco/pglite.ts';
import { inserir, migrarReal as migrar } from './banco-teste.ts';

// 6.94, Tarefa 7: o Coordenador (gestor_lateral) sai. Migra até a 0061, cria linhas com o nível antigo e aplica a 0062. Dados fictícios (D7).
async function migrarAte(banco: Banco, limite: string) {
  const pasta = mkdtempSync(join(tmpdir(), 'migracoes-'));
  for (const f of readdirSync(PASTA_MIGRACOES).filter((f) => f.endsWith('.sql') && f < limite)) copyFileSync(join(PASTA_MIGRACOES, f), join(pasta, f));
  await migrar(banco, pasta);
}

let banco: Banco;
let unidade: string;
const pessoa: Record<'so' | 'duplo' | 'depois' | 'parcial', string> = { so: '', duplo: '', depois: '', parcial: '' };
let linhaSo: string;
let linhaDupla: string;
let camadasAntes: number;
const papeisDe = async (usuario: string) =>
  (await banco.query<{ papel: string; desde: string; ate: string | null }>("select papel, to_char(desde, 'YYYY-MM-DD') as desde, to_char(ate, 'YYYY-MM-DD') as ate from papel_usuario where usuario_id = $1 order by desde, papel", [usuario])).rows;

beforeAll(async () => {
  banco = await bancoPglite();
  await migrarAte(banco, '0062');
  const raiz = (await banco.query<{ id: string }>('select id from unidade where mae_id is null')).rows[0]!.id;
  const gb = await inserir(banco, 'unidade', { tipo: 'grupamento', sigla: 'GB-M62', nome: 'Grupamento M62', mae_id: raiz, desde: '2026-01-01' });
  unidade = await inserir(banco, 'unidade', { tipo: 'divisao', sigla: 'DIV-M62', nome: 'Divisão M62', mae_id: gb, desde: '2026-01-01' });
  const posto = (await banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
  let n = 0;
  const nova = async (chave: keyof typeof pessoa) => {
    n++;
    const militar = await inserir(banco, 'militar', { matricula: `10062${n}-${n}`, posto_grad_id: posto, nome_guerra: `M62${n}` });
    pessoa[chave] = await inserir(banco, 'usuario', { nome: `SD M62${n}`, email: `m62${n}@exemplo.test`, militar_id: militar });
  };
  for (const k of ['so', 'duplo', 'depois', 'parcial'] as const) await nova(k);
  const dar = (usuario: string, papel: string, desde: string, ate: string | null = null) => inserir(banco, 'papel_usuario', { usuario_id: usuario, unidade_id: unidade, papel, desde, ate });
  linhaSo = await dar(pessoa.so, 'gestor_lateral', '2026-11-01');
  // já era gestor na mesma unidade e no mesmo período: fica só com a linha de gestor
  linhaDupla = await dar(pessoa.duplo, 'gestor_lateral', '2026-11-01');
  await dar(pessoa.duplo, 'gestor', '2026-10-01');
  // Coordenador até novembro e gestor a partir de dezembro: não se sobrepõem, as duas linhas ficam (as duas de gestor)
  await dar(pessoa.depois, 'gestor_lateral', '2026-11-01', '2026-11-30');
  await dar(pessoa.depois, 'gestor', '2026-12-01');
  // foi gestor até 15/11 e é Coordenador desde 01/11, sem fim: o gestor cobre só uma parte, e o resto do período não pode se perder
  await dar(pessoa.parcial, 'gestor', '2026-10-01', '2026-11-15');
  await dar(pessoa.parcial, 'gestor_lateral', '2026-11-01');
  camadasAntes = (await banco.query<{ n: number }>("select count(*)::int as n from visao_bloco where camada = 'gestor_lateral'")).rows[0]!.n;
  await migrarAte(banco, '9999');
});
afterAll(async () => {
  await banco.fechar();
});

describe('a migração 0062 (o Coordenador sai)', () => {
  it('a 0062 converte o Coordenador em gestor na mesma unidade e no mesmo período', async () => {
    expect(await papeisDe(pessoa.so)).toEqual([{ papel: 'gestor', desde: '2026-11-01', ate: null }]);
    expect((await banco.query<{ unidade_id: string }>('select unidade_id from papel_usuario where id = $1', [linhaSo])).rows[0]!.unidade_id).toBe(unidade);
    expect(await papeisDe(pessoa.depois)).toEqual([{ papel: 'gestor', desde: '2026-11-01', ate: '2026-11-30' }, { papel: 'gestor', desde: '2026-12-01', ate: null }]);
    expect((await banco.query("select 1 from papel_usuario where papel = 'gestor_lateral'")).rows).toHaveLength(0);
  });

  it('quem já era gestor cobrindo o período inteiro não ganha linha duplicada; o gestor que cobre só uma parte não faz o resto se perder', async () => {
    expect(await papeisDe(pessoa.parcial)).toEqual([{ papel: 'gestor', desde: '2026-10-01', ate: '2026-11-15' }, { papel: 'gestor', desde: '2026-11-01', ate: null }]);
    expect(await papeisDe(pessoa.duplo)).toEqual([{ papel: 'gestor', desde: '2026-10-01', ate: null }]);
    expect((await banco.query('select 1 from papel_usuario where id = $1', [linhaDupla])).rows).toHaveLength(0);
  });

  it('a 0062 roda duas vezes', async () => {
    const sql = readFileSync(join(PASTA_MIGRACOES, '0062_sem_coordenador.sql'), 'utf8');
    await banco.exec(sql);
    await banco.exec(sql);
    expect(sql).not.toMatch(/public\./);
    expect(await papeisDe(pessoa.so)).toHaveLength(1);
  });

  it('o nível gestor_lateral não pode mais ser gravado', async () => {
    await expect(inserir(banco, 'papel_usuario', { usuario_id: pessoa.so, unidade_id: unidade, papel: 'gestor_lateral', desde: '2027-01-01' })).rejects.toThrow();
    const { rows } = await banco.query("select 1 from pg_trigger where tgname = 'papel_gestor_lateral'");
    expect(rows).toHaveLength(0);
  });

  it('Quem vê o quê não tem mais a camada do quinto nível', async () => {
    expect(camadasAntes).toBeGreaterThan(0);
    expect((await banco.query("select 1 from visao_bloco where camada = 'gestor_lateral'")).rows).toHaveLength(0);
    await expect(banco.query("insert into visao_bloco (bloco, camada, ve) values ('contato', 'gestor_lateral', true)")).rejects.toThrow();
    expect((await banco.query("select distinct camada from visao_bloco order by 1")).rows).toEqual([{ camada: 'oficial' }, { camada: 'todos' }]);
  });
});
