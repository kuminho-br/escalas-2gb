import { describe, expect, it } from 'vitest';
import { duracaoMinutos, indiceDoVoluntariado, normalizarHora, turnosPadraoExigidos } from '../src/voluntariado.ts';

describe('turnos padrão exigidos pelo horário', () => {
  it.each([
    ['08:00', '16:00', [{ dia: 0, turno: 'A' }]],
    ['16:00', '00:00', [{ dia: 0, turno: 'A' }, { dia: 0, turno: 'B' }]],
    ['00:00', '08:00', [{ dia: -1, turno: 'B' }]],
    ['07:00', '19:00', [{ dia: -1, turno: 'B' }, { dia: 0, turno: 'A' }]],
    ['08:00', '08:00', [{ dia: 0, turno: 'A' }, { dia: 0, turno: 'B' }]],
    ['20:00', '08:00', [{ dia: 0, turno: 'B' }]],
    ['20:00', '20:00', [{ dia: 0, turno: 'B' }, { dia: 1, turno: 'A' }]],
  ])('%s às %s', (i, f, esperado) => expect(turnosPadraoExigidos(i, f)).toEqual(esperado));

  it('horário inválido', () => expect(() => turnosPadraoExigidos('25:00', '08:00')).toThrow('Horário inválido: "25:00".'));
  it('duração de 24h', () => expect(duracaoMinutos('08:00', '08:00')).toBe(1440));
  it('duração que atravessa a meia-noite', () => expect(duracaoMinutos('16:00', '00:00')).toBe(480));

  it.each([
    ['8:00', '08:00'],
    ['24:00', '00:00'],
    ['07:30', '07:30'],
    ['8h', '08:00'],
    ['8 horas', null],
    ['', null],
  ])('normalizarHora(%s)', (t, esperado) => expect(normalizarHora(t)).toBe(esperado));
});

describe('indiceDoVoluntariado (6.320)', () => {
  it('as horas marcadas divididas pelas horas escaladas em PJES e Diárias', () => {
    expect(indiceDoVoluntariado(96 * 60, 24 * 60)).toBe(4);
    expect(indiceDoVoluntariado(30 * 60, 12 * 60)).toBe(2.5);
  });

  it('sem hora escalada, divide por 1: o índice é o total de horas marcadas', () => {
    expect(indiceDoVoluntariado(96 * 60, 0)).toBe(96);
  });

  it('sem hora marcada nem escalada, é 0 e não dá erro de divisão', () => {
    expect(indiceDoVoluntariado(0, 0)).toBe(0);
    expect(indiceDoVoluntariado(0, 24 * 60)).toBe(0);
  });

  it('usa os minutos exatos, sem arredondar', () => {
    expect(indiceDoVoluntariado(90, 60)).toBe(1.5);
  });
});
