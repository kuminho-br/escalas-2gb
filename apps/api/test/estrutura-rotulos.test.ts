import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Banco } from '../src/banco/banco.ts';
import { ROTULOS, tabelasQueApontamParaUnidade } from '../src/cadastros/estrutura.ts';
import { bancoDeTeste } from './banco-teste.ts';

// 9.4 (P10): o "Ligado a esta unidade" da Árvore diz cada coisa em palavras (a tabela `servico_do_papel` saía como "3 registros em servico_do_papel"). Toda tabela do banco que aponta para a unidade
// precisa de rótulo: quem cria uma tabela nova ligada à unidade é lembrado por este teste.
let banco: Banco;
beforeAll(async () => {
  banco = await bancoDeTeste();
});
afterAll(async () => {
  await banco.fechar();
});

describe('os rótulos do que está ligado a uma unidade', () => {
  it('toda tabela que aponta para a unidade tem o rótulo no singular e no plural', async () => {
    const tabelas = [...new Set((await tabelasQueApontamParaUnidade(banco)).map((t) => t.tabela))];
    expect(tabelas.length).toBeGreaterThan(10);
    const semRotulo = tabelas.filter((t) => !(t in ROTULOS));
    expect(semRotulo, `Falta o rótulo em ROTULOS (apps/api/src/cadastros/estrutura.ts) para: ${semRotulo.join(', ')}`).toEqual([]);
  });

  it('o serviço do papel diz o que é, no singular e no plural', () => {
    expect(ROTULOS.servico_do_papel).toEqual(['serviço do rodízio, do Administrativo ou do Operacional', 'serviços do rodízio, do Administrativo e do Operacional']);
  });
});
