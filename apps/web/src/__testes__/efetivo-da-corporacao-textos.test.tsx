import { describe, expect, it } from 'vitest';
import { diaCurto, diaDeServicoEmCurso, diaPorExtenso, fimDoDiaDeServico, horaCurta, pluralDe, reguaDoTurno, textoDoEstado, textoDoTurno } from '@/lib/efetivo-da-corporacao';

// 6.158: os textos e as contas da tela Efetivo do dia, sem a tela.
describe('as horas e os dias', () => {
  it('a hora curta: 8h, 20h, 7h30 e 0h', () => {
    expect([horaCurta('08:00'), horaCurta('20:00'), horaCurta('07:30'), horaCurta('00:00')]).toEqual(['8h', '20h', '7h30', '0h']);
  });

  it('o dia por extenso e o curto: terça e sábado levam o dia da semana sem "-feira"', () => {
    expect(diaPorExtenso('2026-12-08')).toBe('Terça, 8 de dezembro de 2026');
    expect(diaPorExtenso('2026-12-12')).toBe('Sábado, 12 de dezembro de 2026');
    expect(diaCurto('2026-12-08')).toBe('ter 8 dez');
    expect(diaCurto('2027-01-01')).toBe('sex 1 jan');
  });

  it('o fim do dia de serviço: "das 8h às 8h de qua 9", e na virada do mês o mês do dia seguinte entra', () => {
    expect(fimDoDiaDeServico('2026-12-08')).toBe('das 8h às 8h de qua 9');
    expect(fimDoDiaDeServico('2026-12-31')).toBe('das 8h às 8h de sex 1 jan');
  });

  it('o turno: "8h às 20h" e, quando o fim cai no dia seguinte, "20h às 8h de qua 9"', () => {
    expect(textoDoTurno({ inicio: '08:00', fim: '20:00', fimNoDiaSeguinte: false, desde: 0 }, '2026-12-08')).toBe('8h às 20h');
    expect(textoDoTurno({ inicio: '20:00', fim: '08:00', fimNoDiaSeguinte: true, desde: 720 }, '2026-12-08')).toBe('20h às 8h de qua 9');
    expect(textoDoTurno({ inicio: '20:00', fim: '08:00', fimNoDiaSeguinte: true, desde: 720 }, '2026-12-31')).toBe('20h às 8h de sex 1 jan');
  });

  it('o turno que acaba à meia-noite diz "24h" e não leva o "de qua 9" (a API marca o fim como do dia seguinte, e é a meia-noite do mesmo dia)', () => {
    expect(textoDoTurno({ inicio: '16:00', fim: '00:00', fimNoDiaSeguinte: true, desde: 480 }, '2026-12-08')).toBe('16h às 24h');
    expect(textoDoTurno({ inicio: '08:00', fim: '00:00', fimNoDiaSeguinte: false, desde: 0 }, '2026-12-08')).toBe('8h às 24h');
  });

  it('o dia de serviço em curso: antes das 08h de Recife ainda é o dia anterior', () => {
    // 10:59 UTC = 07:59 em Recife; 11:00 UTC = 08:00
    expect(diaDeServicoEmCurso(new Date('2026-12-09T10:59:00Z'))).toBe('2026-12-08');
    expect(diaDeServicoEmCurso(new Date('2026-12-09T11:00:00Z'))).toBe('2026-12-09');
    // a virada do mês: 01/01 às 07:30 em Recife é ainda o dia de serviço de 31/12
    expect(diaDeServicoEmCurso(new Date('2027-01-01T10:30:00Z'))).toBe('2026-12-31');
  });
});

describe('a régua do turno nas 24 h do dia de serviço', () => {
  const regua = (desde: number, inicio: string, fim: string) => reguaDoTurno({ desde, inicio, fim });

  it('o A (8h às 20h) ocupa a primeira metade, o B (20h às 8h) a segunda', () => {
    expect(regua(0, '08:00', '20:00')).toEqual({ de: 0, ate: 50 });
    expect(regua(720, '20:00', '08:00')).toEqual({ de: 50, ate: 50 });
  });

  it('o turno que começa às 06h do dia seguinte fica no fim da régua, sem passar dela', () => {
    const r = regua(1320, '06:00', '18:00');
    expect(r.de).toBeCloseTo(91.67, 1);
    expect(r.de + r.ate).toBeLessThanOrEqual(100);
  });

  // 6.202: quem começa antes das 8h e é do próprio dia entra pela esquerda, cortado no começo da régua
  it('o das 07h às 19h do próprio dia começa no começo da régua e vai até as 19h', () => {
    const r = regua(-60, '07:00', '19:00');
    expect(r.de).toBe(0);
    expect(r.ate).toBeCloseTo((660 * 100) / 1440, 5);
  });

  it('o que vem da véspera diz de que dia vem', () => {
    expect(regua(-600, '22:00', '20:00')).toEqual({ de: 0, ate: 50 });
    expect(textoDoTurno({ inicio: '22:00', fim: '20:00', fimNoDiaSeguinte: false, desde: -600 }, '2026-12-08')).toBe('22h de seg 7 às 20h');
    expect(textoDoTurno({ inicio: '07:00', fim: '19:00', fimNoDiaSeguinte: false, desde: -60 }, '2026-12-08')).toBe('7h às 19h');
  });
});

describe('os rótulos', () => {
  it('o plural: 1 guarnição ativada, 2 guarnições ativadas', () => {
    expect(pluralDe(1, 'guarnição ativada', 'guarnições ativadas')).toBe('1 guarnição ativada');
    expect(pluralDe(2, 'guarnição ativada', 'guarnições ativadas')).toBe('2 guarnições ativadas');
    expect(pluralDe(0, 'vaga aberta', 'vagas abertas')).toBe('0 vagas abertas');
  });

  it('o estado da escala: prévia, em retificação, publicada, retificada e remessada', () => {
    expect(textoDoEstado('previa', false)).toBe('Prévia');
    expect(textoDoEstado('publicada', true)).toBe('Em retificação');
    expect(textoDoEstado('publicada', false)).toBe('Publicada');
    expect(textoDoEstado('retificada', false)).toBe('Retificada');
    expect(textoDoEstado('remessada', false)).toBe('Remessada');
  });
});
