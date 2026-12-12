import { describe, expect, it } from 'vitest';
import { DadosEscala, LIMITE_NOME, tituloPadraoEscala } from '../src/index.ts';

describe('tituloPadraoEscala', () => {
  it('de um nome de 120 caracteres não passa de 120, e o título é aceito pelo contrato da escala', () => {
    const nome = 'a'.repeat(LIMITE_NOME);
    const titulo = tituloPadraoEscala(nome);
    expect(titulo.length).toBeLessThanOrEqual(LIMITE_NOME);
    expect(titulo.startsWith('ESCALA AAAA')).toBe(true);
    expect(DadosEscala.safeParse({ nome, titulo, militaresDoc: 'todos', diasDoc: 'todos' }).success).toBe(true);
  });

  it('um nome curto só ganha o prefixo e as maiúsculas', () => {
    expect(tituloPadraoEscala('  Ordinário ')).toBe('ESCALA ORDINÁRIO');
  });
});

describe('DadosEscala: o resumo por militar (6.173)', () => {
  const base = { nome: 'Ordinário', titulo: 'ESCALA ORDINÁRIO', militaresDoc: 'todos', diasDoc: 'todos' };
  it('o campo é opcional: sem ele, a edição não muda o resumo', () => {
    const r = DadosEscala.safeParse(base);
    expect(r.success).toBe(true);
    expect(r.success && 'resumoPorMilitar' in r.data).toBe(false);
  });
  it('aceita sim e não, e só isso', () => {
    expect(DadosEscala.parse({ ...base, resumoPorMilitar: false }).resumoPorMilitar).toBe(false);
    expect(DadosEscala.parse({ ...base, resumoPorMilitar: true }).resumoPorMilitar).toBe(true);
    expect(DadosEscala.safeParse({ ...base, resumoPorMilitar: 'sim' }).success).toBe(false);
  });
});
