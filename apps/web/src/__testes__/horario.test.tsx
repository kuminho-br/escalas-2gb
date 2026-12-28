import { describe, expect, it } from 'vitest';
import { horaDoTurno, horarioDoTurno } from '@/lib/horario';

// 6.315 (item 46): um formato só para o horário do turno em todo o site: "8h às 20h".
describe('horarioDoTurno', () => {
  it('sem zero à esquerda e com "às" entre os dois horários', () => {
    expect(horarioDoTurno('08:00', '20:00')).toBe('8h às 20h');
    expect(horarioDoTurno('07:00', '19:00')).toBe('7h às 19h');
  });

  it('os minutos aparecem quando houver', () => {
    expect(horarioDoTurno('07:30', '19:30')).toBe('7h30 às 19h30');
    expect(horarioDoTurno('08:05', '17:00')).toBe('8h05 às 17h');
  });

  it('a meia-noite no fim é 24h e, no início, 0h', () => {
    expect(horarioDoTurno('16:00', '00:00')).toBe('16h às 24h');
    expect(horarioDoTurno('00:00', '08:00')).toBe('0h às 8h');
    expect(horarioDoTurno('00:00', '00:00')).toBe('0h às 24h');
  });

  it('o turno que vira o dia aparece como é', () => {
    expect(horarioDoTurno('20:00', '08:00')).toBe('20h às 8h');
    expect(horarioDoTurno('08:00', '08:00')).toBe('8h às 8h');
  });

  it('o horário com segundos sai igual ao sem segundos', () => {
    expect(horarioDoTurno('08:00:00', '20:00:00')).toBe('8h às 20h');
    expect(horarioDoTurno('07:30:00', '00:00:00')).toBe('7h30 às 24h');
  });
});

describe('horaDoTurno', () => {
  it('uma hora só: "8h", "7h30"; a meia-noite é 0h, e 24h quando é o fim', () => {
    expect(horaDoTurno('08:00')).toBe('8h');
    expect(horaDoTurno('07:30')).toBe('7h30');
    expect(horaDoTurno('00:00')).toBe('0h');
    expect(horaDoTurno('00:00', true)).toBe('24h');
    expect(horaDoTurno('08:00:00')).toBe('8h');
  });
});
