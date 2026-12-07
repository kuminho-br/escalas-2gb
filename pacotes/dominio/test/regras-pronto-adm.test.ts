import { describe, expect, it } from 'vitest';
import { ehPronto, SERVICO_PRONTO, violacoesDeRegras, VERIFICACOES_ESCALA, violacoesProntoAdm } from '../src/regras.ts';

// 6.129: RN-03 nos dois sentidos. O militar do Adm não tira Pronto (só o Saldo é dele); o Pronto é do militar do Pronto.
// Matrículas e dias fictícios.
const adm = { '100001-1': true };
const no = (mat: string, servico: string, turno = 'A', dia = '2026-12-05') => ({ mat, dia, servico, turno });

describe('RN-03: o Adm não tira Pronto (6.129)', () => {
  it('o Adm no Pronto é violação RN-03, com a frase', () => {
    const v = violacoesProntoAdm([no('100001-1', 'Pronto')], { adm });
    expect(v).toHaveLength(1);
    expect(v[0]).toMatchObject({ rn: 'RN-03', mat: '100001-1', dia: '2026-12-05', servico: 'Pronto', turno: 'A', texto: 'Pronto não é para militar do Adm (RN-03)' });
  });

  it('o militar do Pronto no Pronto não é violação', () => {
    expect(violacoesProntoAdm([no('100002-2', 'Pronto')], { adm })).toEqual([]);
  });

  it('o Adm no Saldo não é violação (o Saldo é dele)', () => {
    expect(violacoesProntoAdm([no('100001-1', 'Saldo')], { adm })).toEqual([]);
  });

  it('o nome com caixa e espaços diferentes ainda é Pronto', () => {
    expect(ehPronto('Pronto')).toBe(true);
    expect(ehPronto('  PRONTO ')).toBe(true);
    expect(ehPronto('pronto')).toBe(true);
    expect(violacoesProntoAdm([no('100001-1', ' pronto ', 'B')], { adm })).toHaveLength(1);
    expect(ehPronto('Pronto B')).toBe(false);
    expect(ehPronto('Expediente')).toBe(false);
    expect(SERVICO_PRONTO).toBe('PRONTO');
  });

  it('sem informação de quem é do Adm, ninguém é apontado (contexto vazio)', () => {
    expect(violacoesProntoAdm([no('100001-1', 'Pronto')], {})).toEqual([]);
  });

  it('a regra é só do sistema novo: não entra na lista que o protótipo e os casos gravados conferem', () => {
    expect(VERIFICACOES_ESCALA).not.toContain(violacoesProntoAdm);
    expect(violacoesDeRegras([no('100001-1', 'Pronto')], { adm })).toEqual([]);
  });
});
