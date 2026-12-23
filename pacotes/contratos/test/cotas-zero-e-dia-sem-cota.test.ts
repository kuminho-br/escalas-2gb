import { describe, expect, it } from 'vitest';
import { CopiaDeCotas, DiaDaCota, DiasDaCota, diaSemCota, NovaCota } from '../src/index.ts';

// 6.296: a cota de quantidade 0, o dia sem cota (meta 0 e máximo 0) e a cópia escolhida. Identificadores fictícios.
const SERVICO = '11111111-1111-4111-8111-111111111111';
const OUTRO = '22222222-2222-4222-8222-222222222222';
const cota = (quantidade: number) => NovaCota.safeParse({ mes: '2027-01', servicoId: SERVICO, quantidade, prioridade: 1 });

describe('a quantidade da cota', () => {
  it('aceita de 0 a 10000 e recusa a negativa, a fracionada e a acima do teto', () => {
    expect(cota(0).success).toBe(true);
    expect(cota(10000).success).toBe(true);
    expect(cota(-1).success).toBe(false);
    expect(cota(1.5).success).toBe(false);
    expect(cota(10001).success).toBe(false);
    const sem = cota(-1);
    expect(!sem.success && sem.error.issues[0]!.message).toBe('Use um número a partir de 0.');
  });
});

describe('o dia da cota', () => {
  const dia = (minimo: number, maximo: number | null) => DiaDaCota.safeParse({ data: '2027-01-10', minimo, maximo });

  it('o dia sem cota é meta 0 e máximo 0', () => {
    expect(dia(0, 0).success).toBe(true);
    expect(diaSemCota({ maximo: 0 })).toBe(true);
  });

  it('a meta 0 só vale com o máximo 0: sem máximo ou com outro máximo é recusada, com a frase no campo da reserva', () => {
    for (const r of [dia(0, null), dia(0, 3)]) {
      expect(r.success).toBe(false);
      expect(!r.success && r.error.issues[0]).toMatchObject({ message: 'A reserva só pode ser 0 no dia sem cota.', path: ['minimo'] });
    }
  });

  it('o dia com meta continua como era, e a meta ou o máximo negativos são recusados', () => {
    expect(dia(1, null).success).toBe(true);
    expect(dia(2, 3).success).toBe(true);
    expect(dia(-1, 0).success).toBe(false);
    expect(dia(1, -1).success).toBe(false);
  });

  it('diaSemCota só é verdadeiro com o máximo 0: dia sem máximo e dia com máximo não são "sem cota"', () => {
    expect(diaSemCota({ maximo: null })).toBe(false);
    expect(diaSemCota({ maximo: 1 })).toBe(false);
  });

  it('a lista dos dias aceita o dia sem cota misturado com os de meta', () => {
    const r = DiasDaCota.safeParse({ dias: [{ data: '2027-01-10', minimo: 0, maximo: 0 }, { data: '2027-01-11', minimo: 2, maximo: null }] });
    expect(r.success).toBe(true);
  });
});

describe('a cópia das cotas', () => {
  it('sem itens é a cópia de sempre; com itens aceita a quantidade 0', () => {
    expect(CopiaDeCotas.safeParse({ de: '2026-12', para: '2027-01' }).success).toBe(true);
    expect(CopiaDeCotas.safeParse({ de: '2026-12', para: '2027-01', itens: [{ servicoId: SERVICO, quantidade: 0 }, { servicoId: OUTRO, quantidade: 4 }] }).success).toBe(true);
    expect(CopiaDeCotas.safeParse({ de: '2026-12', para: '2027-01', itens: [] }).success).toBe(true);
  });

  it('recusa o item de quantidade negativa, o de serviço que não é identificador e a lista longa demais', () => {
    expect(CopiaDeCotas.safeParse({ de: '2026-12', para: '2027-01', itens: [{ servicoId: SERVICO, quantidade: -1 }] }).success).toBe(false);
    expect(CopiaDeCotas.safeParse({ de: '2026-12', para: '2027-01', itens: [{ servicoId: 'nada', quantidade: 1 }] }).success).toBe(false);
    expect(CopiaDeCotas.safeParse({ de: '2026-12', para: '2027-01', itens: Array.from({ length: 201 }, () => ({ servicoId: SERVICO, quantidade: 1 })) }).success).toBe(false);
  });
});
