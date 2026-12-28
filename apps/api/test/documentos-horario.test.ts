import type { FaixaDoDia } from 'contratos';
import { describe, expect, it } from 'vitest';
import { horarioProprio } from '../src/documentos/efetivo-do-dia.ts';
import { textoDoTurno } from '../src/documentos/escala-do-mes.ts';

// 6.315.1: os PDFs escrevem o horário como o resto do sistema ("8h às 20h"): a meia-noite no fim é 24h e, no início, 0h.
const faixa = (inicio: string, fim: string): FaixaDoDia => ({ inicio, fim, noturna: false, turnos: [{ turnoId: 't1', servicoId: 's1', servico: 'Pronto', cor: '#2F8F5B', letra: 'A' }], guarnicoes: [], semPosto: [], removidos: [] });

describe('o horário nos PDFs', () => {
  it('o horário próprio da guarnição no Efetivo do dia: o fim à meia-noite é 24h e o início, 0h', () => {
    expect(horarioProprio('16:00', '00:00', 'A')).toBe('16h às 24h');
    expect(horarioProprio('00:00', '08:00', 'B')).toBe('0h às 8h');
    expect(horarioProprio('08:00', '16:00', 'A')).toBe('8h às 16h');
    expect(horarioProprio('07:30', '19:30', 'A')).toBe('7h30 às 19h30');
  });

  it('o turno de cada linha da Escala do mês: o fim à meia-noite é 24h e o início, 0h', () => {
    expect(textoDoTurno(faixa('16:00', '00:00'))).toBe('1º turno · 16h às 24h');
    expect(textoDoTurno(faixa('00:00', '08:00'))).toBe('1º turno · 0h às 8h');
    expect(textoDoTurno(faixa('07:00', '19:00'))).toBe('1º turno · 7h às 19h');
    expect(textoDoTurno(faixa('20:00', '08:00'))).toBe('1º turno · 20h às 8h');
  });
});
