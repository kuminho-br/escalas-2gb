import { describe, expect, it } from 'vitest';
import { BLOCO_MAXIMO_DE_PJES_MIN, DESCANSO_DEPOIS_DO_PJES_MIN, detectarChoques, montarHorarios } from '../src/choques.ts';

// 6.108 (RN-24 refeita): depois de um PJES, o Pronto, o Saldo e os outros ordinários (menos o Expediente) só começam 12h ou mais depois do fim dele; outro PJES pode vir
// colado, num bloco de no máximo 24h, ou só depois de 12h; a Diária e o Expediente podem vir a qualquer hora. O que vem antes do PJES não muda (decisão A).
// Regra só do sistema novo: sem caso gravado. Sem a opção `descansoDoPjes`, o motor segue a regra do protótipo (JES → PRONTO pelo nome, tipo `emenda`).
const { porChave } = montarHorarios([
  { servico: 'JES', turno: 'A', inicio: '08:00', fim: '20:00' },
  { servico: 'JES', turno: 'B', inicio: '20:00', fim: '08:00' },
  { servico: 'JES', turno: 'M', inicio: '02:00', fim: '08:00' },
  { servico: 'CPRH', turno: 'B', inicio: '20:00', fim: '08:00' },
  { servico: 'Pronto', turno: 'A', inicio: '20:00', fim: '08:00' },
  { servico: 'Pronto', turno: 'M', inicio: '02:00', fim: '14:00' },
  { servico: 'Pronto', turno: 'D', inicio: '08:00', fim: '08:00' },
  { servico: 'Pronto', turno: 'S', inicio: '07:00', fim: '19:00' },
  { servico: 'Diária', turno: 'N', inicio: '20:00', fim: '00:00' },
  { servico: 'Expediente', turno: 'E', inicio: '08:00', fim: '17:00' },
]);
const MAT = '100001-1';
const aloc = (servico: string, turno: string, dia: string, implicito = false) => ({ mat: MAT, dia, servico, turno, ...(implicito ? { implicito } : {}) });
const LISTAS = { tiramDoExpediente: [] as string[], descansoDoPjes: { pjes: ['JES', 'CPRH'], ordinarios: ['Pronto', 'Saldo'] } };
const choques = (alocs: ReturnType<typeof aloc>[], op: Parameters<typeof detectarChoques>[2] = LISTAS) => detectarChoques(alocs, porChave, op).choques;

describe('o descanso depois do PJES (6.108)', () => {
  it('os números da Portaria 314: 12h de descanso e no máximo 24h de PJES seguidas', () => {
    expect(DESCANSO_DEPOIS_DO_PJES_MIN).toBe(720);
    expect(BLOCO_MAXIMO_DE_PJES_MIN).toBe(1440);
  });

  it('JES 08–20 e Pronto 20–08 colado: descanso, com 0 min', () => {
    const c = choques([aloc('JES', 'A', '2026-12-10'), aloc('Pronto', 'A', '2026-12-10')]);
    expect(c.map((x) => [x.tipo, x.minutos, x.a.servico, x.b.servico])).toEqual([['descanso', 0, 'JES', 'Pronto']]);
  });

  it('JES 08–20 e Pronto no dia seguinte às 02h: descanso, com 360 min', () => {
    const c = choques([aloc('JES', 'A', '2026-12-10'), aloc('Pronto', 'M', '2026-12-11')]);
    expect(c.map((x) => [x.tipo, x.minutos])).toEqual([['descanso', 360]]);
    expect([c[0]!.a.dia, c[0]!.b.dia]).toEqual(['2026-12-10', '2026-12-11']);
  });

  it('JES 08–20 e Pronto no dia seguinte às 08h (12h depois): nenhum choque', () => {
    expect(choques([aloc('JES', 'A', '2026-12-10'), aloc('Pronto', 'D', '2026-12-11')])).toEqual([]);
  });

  it('o limite: JES até as 20h e Pronto às 08h do dia seguinte, sim; às 07h, não (Review Focus 5)', () => {
    expect(choques([aloc('JES', 'A', '2026-12-09'), aloc('Pronto', 'D', '2026-12-10')])).toEqual([]);
    expect(choques([aloc('JES', 'A', '2026-12-09'), aloc('Pronto', 'S', '2026-12-10')]).map((x) => [x.tipo, x.minutos])).toEqual([['descanso', 660]]);
  });

  it('JES 08–20 e JES 20–08 colado (bloco de 24h): nenhum choque', () => {
    expect(choques([aloc('JES', 'A', '2026-12-10'), aloc('JES', 'B', '2026-12-10')])).toEqual([]);
  });

  it('JES 08–20 e CPRH 20–08 colado: nenhum choque', () => {
    expect(choques([aloc('JES', 'A', '2026-12-10'), aloc('CPRH', 'B', '2026-12-10')])).toEqual([]);
  });

  it('três PJES colados (08–20, 20–08, 08–20): um bloco de 2160 min entre o 2º e o 3º (Review Focus 1)', () => {
    const c = choques([aloc('JES', 'A', '2026-12-10'), aloc('JES', 'B', '2026-12-10'), aloc('JES', 'A', '2026-12-11')]);
    expect(c.map((x) => [x.tipo, x.minutos])).toEqual([['bloco', 2160]]);
    expect([`${c[0]!.a.servico} ${c[0]!.a.turno} ${c[0]!.a.dia}`, `${c[0]!.b.servico} ${c[0]!.b.turno} ${c[0]!.b.dia}`]).toEqual(['JES B 2026-12-10', 'JES A 2026-12-11']);
  });

  it('o bloco leva as peças todas: o PJES posto antes de um par já colado também está no bloco que passa de 24h', () => {
    const c = choques([aloc('JES', 'A', '2026-12-10'), aloc('JES', 'B', '2026-12-10'), aloc('JES', 'A', '2026-12-11')]);
    expect(c[0]!.bloco).toEqual([`${MAT}|2026-12-10|JES|A`, `${MAT}|2026-12-10|JES|B`, `${MAT}|2026-12-11|JES|A`]);
  });

  it('JES 08–20 e JES no dia seguinte às 02h (não colado, 6h depois): descanso', () => {
    expect(choques([aloc('JES', 'A', '2026-12-10'), aloc('JES', 'M', '2026-12-11')]).map((x) => [x.tipo, x.minutos])).toEqual([['descanso', 360]]);
  });

  it('JES 08–20 e Diária 20–00 colada: nenhum choque', () => {
    expect(choques([aloc('JES', 'A', '2026-12-10'), aloc('Diária', 'N', '2026-12-10')])).toEqual([]);
  });

  it('JES 20–08 e o Expediente implícito das 08h: nenhum choque', () => {
    expect(choques([aloc('JES', 'B', '2026-12-10'), aloc('Expediente', 'E', '2026-12-11', true)])).toEqual([]);
  });

  it('Pronto 08–08 e JES colado depois: nenhum choque (o que vem antes do PJES não muda)', () => {
    expect(choques([aloc('Pronto', 'D', '2026-12-09'), aloc('JES', 'A', '2026-12-10')])).toEqual([]);
  });

  it('op.mes: a virada do mês relata o descanso nos dois meses (Review Focus 4)', () => {
    const alocs = [aloc('JES', 'B', '2026-12-31'), aloc('Pronto', 'D', '2027-01-01')];
    for (const mes of ['2026-12', '2027-01']) expect(choques(alocs, { ...LISTAS, mes }).map((x) => x.tipo)).toEqual(['descanso']);
    expect(choques(alocs, { ...LISTAS, mes: '2027-02' })).toEqual([]);
  });

  it('a sobreposição de verdade continua choque, e não descanso', () => {
    const c = choques([aloc('JES', 'A', '2026-12-10'), aloc('Pronto', 'S', '2026-12-10')]);
    expect(c.map((x) => x.tipo)).toEqual(['sobreposicao']);
  });

  it('descansoDoPjes: null não marca nada, nem o JES → Pronto do protótipo', () => {
    expect(choques([aloc('JES', 'A', '2026-12-10'), aloc('Pronto', 'A', '2026-12-10')], { descansoDoPjes: null })).toEqual([]);
  });

  it('sem a opção, continua a regra do protótipo: JES → PRONTO colado pelo nome dá emenda', () => {
    expect(choques([aloc('JES', 'A', '2026-12-10'), aloc('Pronto', 'A', '2026-12-10')], {}).map((x) => x.tipo)).toEqual(['emenda']);
    expect(choques([aloc('JES', 'A', '2026-12-10'), aloc('Pronto', 'M', '2026-12-11')], {})).toEqual([]);
  });
});
