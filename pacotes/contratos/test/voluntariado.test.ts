import { describe, expect, it } from 'vitest';
import { AlteracaoDoVoluntariado } from '../src/index.ts';

// 6.186: gravar só os dias que mudaram (nomes e datas fictícios).
const dia = (data: string, ...faixas: [string, string][]) => ({ data, faixas: faixas.map(([inicio, fim]) => ({ inicio, fim })) });
const problemas = (corpo: unknown) => AlteracaoDoVoluntariado.safeParse(corpo).error?.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));

describe('AlteracaoDoVoluntariado', () => {
  it('pede pelo menos um dia', () => {
    expect(AlteracaoDoVoluntariado.safeParse({ dias: [] }).success).toBe(false);
  });

  it('lista vazia de faixas num dia é aceita (apaga o dia)', () => {
    expect(AlteracaoDoVoluntariado.parse({ dias: [dia('2027-01-05')] })).toEqual({ dias: [{ data: '2027-01-05', faixas: [] }] });
  });

  it('aceita faixas até o fim do dia ("24:00")', () => {
    expect(AlteracaoDoVoluntariado.safeParse({ dias: [dia('2027-01-05', ['00:00', '08:00'], ['16:00', '24:00'])] }).success).toBe(true);
  });

  it('recusa fim que não passa do início, no dia e na faixa certos', () => {
    for (const faixa of [['16:00', '08:00'], ['08:00', '08:00']] as [string, string][]) {
      expect(problemas({ dias: [dia('2027-01-05', faixa)] })).toEqual([{ path: 'dias.0.faixas.0.fim', message: 'O fim precisa ser depois do início.' }]);
    }
  });

  it('recusa o mesmo dia duas vezes', () => {
    expect(problemas({ dias: [dia('2027-01-05'), dia('2027-01-06'), dia('2027-01-05', ['08:00', '16:00'])] })).toEqual([{ path: 'dias', message: 'Cada dia aparece uma vez só.' }]);
  });
});
