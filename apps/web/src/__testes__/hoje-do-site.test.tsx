import { describe, expect, it } from 'vitest';
import { rotuloDoDocumento } from '@/lib/documento-pdf';
import { hoje } from '@/lib/meses';

// 6.226: o "hoje" do site é um só, o dia de Recife, qualquer que seja o fuso do navegador.
describe('o ano "deste ano" no nome do documento é o de Recife, e não o do navegador', () => {
  const escala = { tipo: 'escala_do_mes', titulo: 'Escala JES', referencia: '2026-12-01' } as const;

  it('às 01h UTC de 1º de janeiro ainda é 31 de dezembro em Recife: dezembro de 2026 sai sem o ano', () => {
    const agora = new Date('2027-01-01T01:00:00Z');
    expect(hoje(agora)).toBe('2026-12-31');
    expect(rotuloDoDocumento(escala, agora)).toBe('Escala JES · dezembro');
  });

  it('depois da virada em Recife (03h UTC), dezembro de 2026 passa a levar o ano', () => {
    const agora = new Date('2027-01-01T03:00:00Z');
    expect(hoje(agora)).toBe('2027-01-01');
    expect(rotuloDoDocumento(escala, agora)).toBe('Escala JES · dezembro de 2026');
  });
});
