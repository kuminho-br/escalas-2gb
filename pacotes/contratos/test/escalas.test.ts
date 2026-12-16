import { describe, expect, it } from 'vitest';
import { DadosEscala, LIMITE_NOME, ServicosDaEscala, tituloPadraoEscala } from '../src/index.ts';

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

describe('ServicosDaEscala: serviço repetido na lista', () => {
  const a = '11111111-1111-4111-8111-111111111111';
  const b = '22222222-2222-4222-8222-222222222222';

  it('o mesmo serviço duas vezes é recusado, com a frase e o campo certo', () => {
    const r = ServicosDaEscala.safeParse({ servicoIds: [a, b, a] });
    expect(r.success).toBe(false);
    const erro = !r.success ? r.error.issues[0]! : null;
    expect(erro?.message).toBe('Este serviço já está na escala.');
    expect(erro?.path).toEqual(['servicoIds']);
  });

  it('serviços diferentes e a lista vazia passam', () => {
    expect(ServicosDaEscala.safeParse({ servicoIds: [a, b] }).success).toBe(true);
    expect(ServicosDaEscala.safeParse({ servicoIds: [] }).success).toBe(true);
  });
});
