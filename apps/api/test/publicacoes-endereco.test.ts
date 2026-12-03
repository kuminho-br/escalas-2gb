import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Banco } from '../src/banco/banco.ts';
import { enderecoDoTitulo, enderecoLivre } from '../src/publicacoes/endereco.ts';
import { bancoPglite } from '../src/banco/pglite.ts';
import { inserir, migrarReal } from './banco-teste.ts';

// 6.102.5, Tarefa 1: o endereço curto da publicação, tirado do título (escolha 3). Dados fictícios (D7).
describe('o endereço da publicação', () => {
  it('o endereço sai do título', () => {
    expect(enderecoDoTitulo('Operação Verão 2027!')).toBe('operacao-verao-2027');
    expect(enderecoDoTitulo('???')).toBe('publicacao');
    expect(enderecoDoTitulo('  ')).toBe('publicacao');
    expect(enderecoDoTitulo('Ordem do 2º GB: "nós & amarrações"')).toBe('ordem-do-2o-gb-nos-amarracoes');
    const longo = enderecoDoTitulo(`${'palavra '.repeat(40)}fim`);
    expect(longo.length).toBeLessThanOrEqual(80);
    expect(longo.endsWith('-')).toBe(false);
    expect(enderecoDoTitulo('a'.repeat(200))).toBe('a'.repeat(80));
  });

  describe('o livre', () => {
    let banco: Banco;
    let autor: string;
    let sb: string;
    const usar = (endereco: string) => inserir(banco, 'publicacao', { unidade_id: sb, autor_id: autor, titulo: 't', resumo: 'r', texto: 'x', endereco });
    beforeAll(async () => {
      banco = await bancoPglite();
      await migrarReal(banco);
      sb = (await banco.query<{ id: string }>("select id from unidade where sigla = '1ª SB'")).rows[0]!.id;
      const sd = (await banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
      const militar = await inserir(banco, 'militar', { matricula: '100850-1', posto_grad_id: sd, nome_guerra: 'ENDERECO' });
      autor = await inserir(banco, 'usuario', { nome: 'Endereço', email: 'endereco@exemplo.test', militar_id: militar });
    }, 120000);
    afterAll(async () => {
      await banco.fechar();
    });

    it('repetido ganha -2, -3, e o retirado guarda o dele', async () => {
      expect(await enderecoLivre(banco, 'operacao')).toBe('operacao');
      await usar('operacao');
      expect(await enderecoLivre(banco, 'operacao')).toBe('operacao-2');
      await usar('operacao-2');
      await usar('operacao-4');
      expect(await enderecoLivre(banco, 'operacao')).toBe('operacao-3');
      await banco.query("update publicacao set retirada_em = now() where endereco = 'operacao'");
      expect(await enderecoLivre(banco, 'operacao')).toBe('operacao-3');
      // outro título que começa igual não conta
      await usar('operacao-verao');
      expect(await enderecoLivre(banco, 'operacao')).toBe('operacao-3');
      // com a base no limite, o sufixo cabe nos 80
      const base = 'b'.repeat(80);
      await usar(base);
      const segundo = await enderecoLivre(banco, base);
      expect(segundo).toBe(`${'b'.repeat(78)}-2`);
    });
  });
});
