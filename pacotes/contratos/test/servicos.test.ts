import { describe, expect, it } from 'vitest';
import { DadosServico, textoFaixa, textoHora } from '../src/index.ts';

describe('textoHora', () => {
  it('aceita hora sem minutos ou com minuto de um dígito, sem "undefined" no texto', () => {
    expect(textoHora('08:00')).toBe('08h');
    expect(textoHora('08:30')).toBe('08h30');
    expect(textoHora('8')).toBe('8h');
    expect(textoHora('8:5')).toBe('8h5');
  });

  it('a faixa usa o mesmo texto', () => {
    expect(textoFaixa('08:00', '20:00')).toBe('08h–20h');
  });
});

describe('DadosServico: "Considera o voluntariado" (6.174)', () => {
  const base = { nome: 'JES', tipo: 'pjes', operacao: null, rotuloImpressao: null, cor: '#6E56A8' };
  it('o campo é opcional: sem ele, a edição não muda a opção (Review Focus 4)', () => {
    const r = DadosServico.safeParse(base);
    expect(r.success).toBe(true);
    expect(r.success && 'consideraVoluntariado' in r.data).toBe(false);
  });
  it('aceita sim e não, e só isso', () => {
    expect(DadosServico.parse({ ...base, consideraVoluntariado: true }).consideraVoluntariado).toBe(true);
    expect(DadosServico.parse({ ...base, consideraVoluntariado: false }).consideraVoluntariado).toBe(false);
    expect(DadosServico.safeParse({ ...base, consideraVoluntariado: 'sim' }).success).toBe(false);
  });
});
