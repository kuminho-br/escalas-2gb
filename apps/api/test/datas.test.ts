import { describe, expect, it } from 'vitest';
import { agoraRecife, dataEHoraRecife, hojeRecife, inicioDoMes } from '../src/datas.ts';

describe('datas', () => {
  it('hojeRecife usa o fuso de Recife', () => {
    expect(hojeRecife(new Date('2026-11-17T01:30:00Z'))).toBe('2026-11-16');
    expect(hojeRecife(new Date('2026-11-17T03:30:00Z'))).toBe('2026-11-17');
  });

  it('agoraRecife: o dia e os minutos desde a meia-noite, no fuso de Recife (UTC-3)', () => {
    expect(agoraRecife(new Date('2026-11-25T15:30:00Z'))).toEqual({ dia: '2026-11-25', minutos: 12 * 60 + 30 });
    expect(agoraRecife(new Date('2026-11-26T02:59:00Z'))).toEqual({ dia: '2026-11-25', minutos: 23 * 60 + 59 });
    expect(agoraRecife(new Date('2026-11-26T03:00:00Z'))).toEqual({ dia: '2026-11-26', minutos: 0 });
  });

  it('dataEHoraRecife (6.317): "dd/mm/aaaa às hh:mm" no fuso de Recife; à meia-noite é 00:00; o que não é instante volta como veio', () => {
    expect(dataEHoraRecife('2026-12-30T00:40:12.000Z')).toBe('29/12/2026 às 21:40');
    expect(dataEHoraRecife('2026-12-30T03:00:00.000Z')).toBe('30/12/2026 às 00:00');
    expect(dataEHoraRecife('2027-01-02T10:00:00.000Z')).toBe('02/01/2027 às 07:00');
    expect(dataEHoraRecife('x')).toBe('x');
  });

  it('inicioDoMes', () => {
    expect(inicioDoMes('2026-11-17')).toBe('2026-11-01');
  });
});
