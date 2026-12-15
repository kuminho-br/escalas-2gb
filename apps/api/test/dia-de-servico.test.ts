import { describe, expect, it } from 'vitest';
import { diaDeServicoDe, diaDoServico, noDiaDeServico, turnoNoDiaDeServico } from '../src/escala/dia-de-servico.ts';

// 6.202 (item 166): o serviço entra no dia de serviço (das 08h às 08h) em que passa a maior parte das horas; no empate, no dia em que começa.
describe('diaDoServico', () => {
  const de = (inicio: string, fim: string) => diaDoServico('2027-01-10', inicio, fim);

  it('o que começa antes das 8h fica no dia em que passa mais horas', () => {
    expect(de('07:00', '19:00')).toBe('2027-01-10'); // 1 h antes das 8h, 11 h depois
    expect(de('02:00', '08:00')).toBe('2027-01-09'); // tudo antes das 8h
    expect(de('06:00', '08:00')).toBe('2027-01-09');
    expect(de('07:00', '07:00')).toBe('2027-01-10'); // 24 h
  });

  it('no empate, fica no dia de serviço em que começa', () => {
    expect(de('02:00', '14:00')).toBe('2027-01-09'); // 6 h antes das 8h, 6 h depois
  });

  it('o que começa a partir das 8h é do próprio dia, mesmo passando da meia-noite', () => {
    expect(de('08:00', '20:00')).toBe('2027-01-10');
    expect(de('20:00', '08:00')).toBe('2027-01-10');
    expect(de('08:00', '08:00')).toBe('2027-01-10');
  });

  it('o que começa tarde e vai muito além das 8h fica no dia seguinte', () => {
    expect(de('22:00', '20:00')).toBe('2027-01-11'); // 10 h até as 8h, 12 h depois
  });

  it('vira o mês e o ano', () => {
    expect(diaDoServico('2027-01-01', '02:00', '08:00')).toBe('2026-12-31');
  });
});

describe('turnoNoDiaDeServico (A das 8h às 20h, B das 20h às 8h)', () => {
  it('o turno é aquele em que o serviço passa mais tempo dentro do dia de serviço', () => {
    expect(turnoNoDiaDeServico('08:00', '20:00')).toEqual({ turno: 'A', desde: 0 });
    expect(turnoNoDiaDeServico('07:00', '19:00')).toEqual({ turno: 'A', desde: -60 });
    expect(turnoNoDiaDeServico('20:00', '08:00')).toEqual({ turno: 'B', desde: 720 });
    expect(turnoNoDiaDeServico('02:00', '08:00')).toEqual({ turno: 'B', desde: 1080 });
    expect(turnoNoDiaDeServico('02:00', '14:00')).toEqual({ turno: 'B', desde: 1080 });
    expect(turnoNoDiaDeServico('16:00', '00:00')).toEqual({ turno: 'A', desde: 480 }); // empate (4 h e 4 h): onde começa
  });
});

// 6.204: até quando o registro da instrução do dia vale para quem não é gestor. Os instantes são em UTC; Recife é UTC−3.
describe('o dia de serviço de agora (6.204)', () => {
  const em = (instante: string) => new Date(instante);

  it('vai das 08h do dia às 08h do dia seguinte, com as duas pontas', () => {
    expect(noDiaDeServico('2026-12-03', em('2026-12-03T10:59:00Z'))).toBe(false); // 07:59 do próprio dia
    expect(noDiaDeServico('2026-12-03', em('2026-12-03T11:00:00Z'))).toBe(true); // 08:00
    expect(noDiaDeServico('2026-12-03', em('2026-12-04T03:30:00Z'))).toBe(true); // 00:30 do dia 4
    expect(noDiaDeServico('2026-12-03', em('2026-12-04T11:00:00Z'))).toBe(true); // 08:00 do dia 4
    expect(noDiaDeServico('2026-12-03', em('2026-12-04T11:01:00Z'))).toBe(false); // 08:01
    expect(noDiaDeServico('2026-12-03', em('2026-12-02T15:00:00Z'))).toBe(false);
  });

  it('antes das 8h, o aberto é o de ontem', () => {
    expect(diaDeServicoDe(em('2026-12-04T10:59:00Z'))).toBe('2026-12-03');
    expect(diaDeServicoDe(em('2026-12-04T11:00:00Z'))).toBe('2026-12-04');
    expect(diaDeServicoDe(em('2027-01-01T03:30:00Z'))).toBe('2026-12-31');
  });
});
