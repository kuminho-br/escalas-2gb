import { describe, expect, it } from 'vitest';
import { emOrdemDeDia } from '../src/grade/grade.ts';

// 6.219: a Grade monta os dias de cada linha por fonte (da unidade, de baixo, de outra unidade), cada fonte na ordem do id da alocação; o objeto `dias` tem de sair sempre em ordem de data,
// seja qual for a ordem em que o banco devolve as alocações (sem ORDER BY a ordem é indefinida).
describe('a ordem dos dias da linha da Grade', () => {
  const bloco = (n: number) => [{ alocacaoId: `a${n}` }];

  it('as chaves saem em ordem de data, mesmo com a entrada embaralhada', () => {
    const embaralhado: Record<string, { alocacaoId: string }[]> = {};
    for (const [i, d] of ['2026-12-25', '2026-12-05', '2026-12-17', '2026-12-01'].entries()) embaralhado[d] = bloco(i);
    expect(Object.keys(emOrdemDeDia(embaralhado))).toEqual(['2026-12-01', '2026-12-05', '2026-12-17', '2026-12-25']);
  });

  it('o conteúdo de cada dia fica como estava, na mesma ordem', () => {
    const entrada = { '2026-12-25': [{ alocacaoId: 'x' }, { alocacaoId: 'y' }], '2026-12-05': [{ alocacaoId: 'z' }] };
    const saida = emOrdemDeDia(entrada);
    expect(saida['2026-12-25']!.map((b) => b.alocacaoId)).toEqual(['x', 'y']);
    expect(saida['2026-12-05']!.map((b) => b.alocacaoId)).toEqual(['z']);
  });

  it('sem dias, objeto vazio', () => {
    expect(emOrdemDeDia({})).toEqual({});
  });
});
