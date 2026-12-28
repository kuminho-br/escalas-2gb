import { describe, expect, it } from 'vitest';
import { horaDoTurno, horarioDoTurno, textoFaixa, textoHora } from '../src/index.ts';

// 6.315.1: a regra do horário do turno mora aqui, num lugar só, e a API, os PDFs e o site a usam. "8h às 20h".
describe('horarioDoTurno', () => {
  it('sem zero à esquerda e com "às" entre os dois horários', () => {
    expect(horarioDoTurno('08:00', '20:00')).toBe('8h às 20h');
    expect(horarioDoTurno('07:30', '19:30')).toBe('7h30 às 19h30');
  });

  it('a meia-noite no fim é 24h e, no início, 0h', () => {
    expect(horarioDoTurno('16:00', '00:00')).toBe('16h às 24h');
    expect(horarioDoTurno('00:00', '08:00')).toBe('0h às 8h');
  });

  it('o turno que vira o dia aparece como é', () => {
    expect(horarioDoTurno('20:00', '08:00')).toBe('20h às 8h');
  });

  it('o horário com segundos sai igual ao sem segundos', () => {
    expect(horarioDoTurno('08:00:00', '20:00:00')).toBe(horarioDoTurno('08:00', '20:00'));
  });
});

describe('horaDoTurno', () => {
  it('uma hora só; a meia-noite é 0h, e 24h quando é o fim', () => {
    expect(horaDoTurno('08:00')).toBe('8h');
    expect(horaDoTurno('07:30')).toBe('7h30');
    expect(horaDoTurno('00:00')).toBe('0h');
    expect(horaDoTurno('00:00', true)).toBe('24h');
  });
});

describe('textoFaixa e textoHora (os nomes antigos) dão o formato novo', () => {
  it('textoFaixa("08:00","20:00") é "8h às 20h" e textoHora("07:30") é "7h30"', () => {
    expect(textoFaixa('08:00', '20:00')).toBe('8h às 20h');
    expect(textoFaixa('16:00', '00:00')).toBe('16h às 24h');
    expect(textoHora('07:30')).toBe('7h30');
    expect(textoHora('08:00')).toBe('8h');
  });
});
