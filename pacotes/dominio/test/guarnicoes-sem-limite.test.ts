import { describe, expect, it } from 'vitest';
import { resolverGuarnicoes } from '../src/cnh.ts';

// 6.134 (item 138), regra só do sistema novo (não grava caso do protótipo): a coluna MÁXIMO aceita o texto "sem limite" e a função sai com `semLimite`; o vazio e os números seguem como eram.
const linha = (n: number, funcao: string, minimo: unknown, maximo: unknown) => ({ linha: n, vigencia: '', guarnicao: 'Expediente', funcao, minimo, maximo });
const funcoes = (maximo: unknown) => resolverGuarnicoes([linha(2, 'Auxiliar', 1, maximo)], '2026-12').guarnicoes[0]?.funcoes;

describe('resolverGuarnicoes: "sem limite" na coluna MÁXIMO (6.134)', () => {
  it.each(['sem limite', 'SEM LIMITE', '  Sem   Limite  ', 'Sem limite'])('o texto "%s" deixa a função aberta: máximo nulo e semLimite', (texto) => {
    expect(funcoes(texto)).toEqual([{ funcao: 'Auxiliar', minimo: 1, maximo: null, semLimite: true, cnh: [] }]);
  });

  it('o vazio segue como era (máximo nulo, sem a marca) e o número segue número; o 0 retira a função', () => {
    expect(funcoes('')).toEqual([{ funcao: 'Auxiliar', minimo: 1, maximo: null, cnh: [] }]);
    expect(funcoes(4)).toEqual([{ funcao: 'Auxiliar', minimo: 1, maximo: 4, cnh: [] }]);
    expect(funcoes(0) ?? []).toEqual([]);
  });

  it('outro texto continua sendo recusado com o aviso de sempre, e a linha é ignorada', () => {
    const r = resolverGuarnicoes([linha(2, 'Auxiliar', 1, 'muitos')], '2026-12');
    expect(r.avisos).toEqual(['GUARNIÇÕES, linha 2 (Expediente): MÍNIMO, MÁXIMO e PRIORIDADE precisam ser números inteiros; linha ignorada.']);
    expect(r.guarnicoes).toEqual([]);
  });

  it('a função sem limite convive com a de máximo fixo na mesma guarnição, cada uma com o seu', () => {
    const r = resolverGuarnicoes([linha(2, 'Chefe', 1, 1), linha(3, 'Auxiliar', 2, 'sem limite')], '2026-12');
    expect(r.guarnicoes[0]!.funcoes).toEqual([
      { funcao: 'Chefe', minimo: 1, maximo: 1, cnh: [] },
      { funcao: 'Auxiliar', minimo: 2, maximo: null, semLimite: true, cnh: [] },
    ]);
  });
});
