import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Banco } from '../src/banco/banco.ts';
import { bancoDeTeste, inserir } from './banco-teste.ts';

// 6.122: as regras da enquete que moram no banco. Cenário fictício.
let banco: Banco;
let unidade: string;
let usuario: string;
let enquete: string;
let categoria: string;
let outraCategoria: string;
let seq = 0;

const militar = async () => {
  seq++;
  const posto = (await banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
  return inserir(banco, 'militar', { matricula: `10${String(7000 + seq).padStart(4, '0')}-${seq % 10}`, posto_grad_id: posto, nome_guerra: `ENQ${seq}`, de_teste: true });
};
const novaEnquete = (titulo: string, extra: Record<string, unknown> = {}) =>
  inserir(banco, 'enquete', { titulo, unidade_id: unidade, abre_em: '2027-03-10T11:00:00Z', fecha_em: '2027-03-17T21:00:00Z', criada_por: usuario, ...extra });
const novaCategoria = (e: string, ordem = 1) => inserir(banco, 'enquete_categoria', { enquete_id: e, nome: 'Destaque operacional', ordem, jornada: 'pronto', arte: 'operacional' });
const votar = async (extra: Record<string, unknown> = {}) =>
  inserir(banco, 'enquete_voto', { enquete_id: enquete, categoria_id: categoria, votante_id: await militar(), votado_id: await militar(), ...extra });

beforeAll(async () => {
  banco = await bancoDeTeste();
  unidade = (await banco.query<{ id: string }>('select id from unidade where mae_id is null')).rows[0]!.id;
  const dono = await militar();
  usuario = await inserir(banco, 'usuario', { nome: 'Cadastro', email: 'enquete@exemplo.test', militar_id: dono });
  enquete = await novaEnquete('Destaques');
  categoria = await novaCategoria(enquete);
  outraCategoria = await novaCategoria(await novaEnquete('Outra'));
});
afterAll(async () => {
  await banco.fechar();
});

describe('o voto no banco', () => {
  it('um voto por votante e categoria', async () => {
    const votante = await militar();
    await votar({ votante_id: votante });
    await expect(votar({ votante_id: votante })).rejects.toMatchObject({ code: '23505' });
  });

  it('ninguém vota em si mesmo', async () => {
    const eu = await militar();
    await expect(votar({ votante_id: eu, votado_id: eu })).rejects.toMatchObject({ code: '23514' });
  });

  it('o voto não muda nem se apaga', async () => {
    const voto = await votar();
    await expect(banco.query('update enquete_voto set votado_id = $2 where id = $1', [voto, await militar()])).rejects.toThrow('O voto não muda depois de confirmado.');
    await expect(banco.query('delete from enquete_voto where id = $1', [voto])).rejects.toThrow('O voto não muda depois de confirmado.');
  });

  it('o voto de uma enquete de teste pode sair (a limpeza dos dados de teste), mas não muda', async () => {
    const teste = await novaEnquete('De teste', { de_teste: true });
    const voto = await votar({ enquete_id: teste, categoria_id: await novaCategoria(teste) });
    await expect(banco.query('update enquete_voto set votado_id = $2 where id = $1', [voto, await militar()])).rejects.toThrow('O voto não muda depois de confirmado.');
    await banco.query('delete from enquete_voto where id = $1', [voto]);
  });

  it('a categoria é da mesma enquete', async () => {
    await expect(votar({ categoria_id: outraCategoria })).rejects.toThrow('A categoria não é desta enquete.');
  });

  it('o encerramento é depois da abertura', async () => {
    await expect(novaEnquete('Sem prazo', { fecha_em: '2027-03-10T11:00:00Z' })).rejects.toMatchObject({ code: '23514' });
  });

  it('a ordem cresce', async () => {
    const a = await votar();
    const b = await votar();
    const { rows } = await banco.query<{ id: string; ordem: string }>('select id, ordem from enquete_voto where id = any($1::uuid[]) order by ordem', [[b, a]]);
    expect(rows.map((r) => r.id)).toEqual([a, b]);
    expect(Number(rows[1]!.ordem)).toBeGreaterThan(Number(rows[0]!.ordem));
  });

  it('a auditoria guarda a enquete, as categorias e os votos, e não a marca do visto', async () => {
    const gatilhos = (await banco.query<{ relname: string }>("select c.relname from pg_trigger t join pg_class c on c.oid = t.tgrelid where t.tgname = 'auditoria_registro' and c.relname like 'enquete%' order by 1")).rows;
    expect(gatilhos.map((g) => g.relname)).toEqual(['enquete', 'enquete_categoria', 'enquete_voto']);
  });

  it('a migração roda de novo', async () => {
    const sql = readFileSync(new URL('../banco/migracoes/0078_enquete.sql', import.meta.url), 'utf8');
    await banco.exec(sql);
    await banco.exec(sql);
    expect((await banco.query<{ n: number }>("select count(*)::int as n from pg_trigger t join pg_class c on c.oid = t.tgrelid where c.relname = 'enquete_voto' and not t.tgisinternal")).rows[0]!.n).toBe(3);
  });
});
