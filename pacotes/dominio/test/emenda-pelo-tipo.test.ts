import { describe, expect, it } from 'vitest';
import { detectarChoques, montarHorarios } from '../src/choques.ts';

// 6.83, Tarefa 1: a emenda proibida (RN-24) pela lista de serviços. Sem a opção `emenda`, o motor segue a regra do protótipo (JES → PRONTO pelo nome), para os casos
// gravados passarem; com as listas (o que a API monta pelo tipo do serviço), vale o tipo, e não o nome; com `null`, não há emenda. Regra só do sistema novo: sem caso gravado.
const { porChave } = montarHorarios([
  { servico: 'JES', turno: 'A', inicio: '07:00', fim: '19:00' },
  { servico: 'Bioma', turno: 'A', inicio: '07:00', fim: '19:00' },
  { servico: 'Bioma', turno: 'B', inicio: '19:00', fim: '07:00' },
  { servico: 'Pronto', turno: 'A', inicio: '19:00', fim: '07:00' },
  { servico: 'Pronto', turno: 'B', inicio: '07:00', fim: '19:00' },
  { servico: 'Saldo', turno: 'A', inicio: '19:00', fim: '07:00' },
  { servico: 'Expediente', turno: 'A', inicio: '19:00', fim: '07:00' },
]);
const MAT = '100001-1';
const aloc = (servico: string, turno: string, dia: string) => ({ mat: MAT, dia, servico, turno });
const POR_TIPO = { emenda: { de: ['JES', 'Bioma'], para: ['Pronto', 'Saldo'] } };

describe('a emenda proibida pela lista de serviços (6.83)', () => {
  it('sem a opção, continua JES → PRONTO pelo nome', () => {
    const jesDepoisPronto = detectarChoques([aloc('JES', 'A', '2026-12-10'), aloc('Pronto', 'A', '2026-12-10')], porChave).choques;
    expect(jesDepoisPronto.map((c) => c.tipo)).toEqual(['emenda']);
    // o que não é JES (um PJES com outro nome) e o Saldo não entram na regra do protótipo
    expect(detectarChoques([aloc('Bioma', 'A', '2026-12-10'), aloc('Pronto', 'A', '2026-12-10')], porChave).choques).toEqual([]);
    expect(detectarChoques([aloc('JES', 'A', '2026-12-10'), aloc('Saldo', 'A', '2026-12-10')], porChave).choques).toEqual([]);
  });

  it('com as listas, um PJES qualquer antes do Saldo é emenda (e o mesmo vale para o Pronto)', () => {
    const bioma = detectarChoques([aloc('Bioma', 'A', '2026-12-10'), aloc('Saldo', 'A', '2026-12-10')], porChave, POR_TIPO).choques;
    expect(bioma.map((c) => c.tipo)).toEqual(['emenda']);
    expect([bioma[0]!.a.servico, bioma[0]!.b.servico]).toEqual(['Bioma', 'Saldo']);
    expect(detectarChoques([aloc('Bioma', 'A', '2026-12-10'), aloc('Pronto', 'A', '2026-12-10')], porChave, POR_TIPO).choques.map((c) => c.tipo)).toEqual(['emenda']);
    // o nome é comparado sem acento nem caixa
    expect(detectarChoques([aloc('JES', 'A', '2026-12-10'), aloc('Saldo', 'A', '2026-12-10')], porChave, { emenda: { de: ['jes'], para: ['SALDO'] } }).choques).toHaveLength(1);
  });

  it('o PJES da noite (19h às 7h) e o Pronto das 7h do dia seguinte é emenda, nos dois dias', () => {
    const { choques } = detectarChoques([aloc('Bioma', 'B', '2026-12-10'), aloc('Pronto', 'B', '2026-12-11')], porChave, POR_TIPO);
    expect(choques.map((c) => c.tipo)).toEqual(['emenda']);
    expect([choques[0]!.a.dia, choques[0]!.b.dia]).toEqual(['2026-12-10', '2026-12-11']);
  });

  it('Saldo ou Pronto antes do PJES não é emenda', () => {
    expect(detectarChoques([aloc('Saldo', 'A', '2026-12-09'), aloc('Bioma', 'A', '2026-12-10')], porChave, POR_TIPO).choques).toEqual([]);
    expect(detectarChoques([aloc('Pronto', 'A', '2026-12-09'), aloc('JES', 'A', '2026-12-10')], porChave, POR_TIPO).choques).toEqual([]);
  });

  it('o serviço fora das listas (o Expediente, que não está em "para") não entra', () => {
    expect(detectarChoques([aloc('Bioma', 'B', '2026-12-10'), aloc('Expediente', 'A', '2026-12-11')], porChave, POR_TIPO).choques).toEqual([]);
  });

  it('emenda: null não marca nada, nem o JES → Pronto do protótipo', () => {
    expect(detectarChoques([aloc('JES', 'A', '2026-12-10'), aloc('Pronto', 'A', '2026-12-10')], porChave, { emenda: null }).choques).toEqual([]);
    expect(detectarChoques([aloc('Bioma', 'A', '2026-12-10'), aloc('Saldo', 'A', '2026-12-10')], porChave, { emenda: null }).choques).toEqual([]);
  });

  it('a sobreposição de verdade continua choque com as listas e com null', () => {
    const horarios = montarHorarios([{ servico: 'Bioma', turno: 'A', inicio: '08:00', fim: '12:00' }, { servico: 'Saldo', turno: 'A', inicio: '10:00', fim: '14:00' }]).porChave;
    for (const emenda of [POR_TIPO.emenda, null]) {
      expect(detectarChoques([aloc('Bioma', 'A', '2026-12-10'), aloc('Saldo', 'A', '2026-12-10')], horarios, { emenda }).choques.map((c) => c.tipo)).toEqual(['sobreposicao']);
    }
  });
});
