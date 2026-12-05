import { describe, expect, it } from 'vitest';
import { CICLO_EQUIPES } from '../src/pre-escala.ts';
import { conferirEquipeEJornada, equipeNoDia, rotuloDoCiclo, TIPOS_DE_EQUIPE } from '../src/equipes.ts';

describe('equipes como cadastro (6.64)', () => {
  it('os tipos são três e fixos no código: cada um tem comportamento no motor', () => {
    expect([...TIPOS_DE_EQUIPE]).toEqual(['pronto', 'adm', 'externa']);
  });

  it('a equipe do Pronto só combina com a jornada Pronto, e a do ADM só com a ADM', () => {
    expect(conferirEquipeEJornada('pronto', 'pronto')).toBeNull();
    expect(conferirEquipeEJornada('adm', 'adm')).toBeNull();
    expect(conferirEquipeEJornada('pronto', 'adm')).toBe('A equipe do Pronto só vale para quem é do Pronto.');
    expect(conferirEquipeEJornada('adm', 'pronto')).toBe('A equipe do ADM só vale para quem é do ADM.');
  });

  it('a Externa nunca vai para o rastreio: só se põe pelo botão Trazer, qualquer que seja a jornada', () => {
    expect(conferirEquipeEJornada('externa', 'pronto')).toBe('A Externa só se põe pelo botão Trazer.');
    expect(conferirEquipeEJornada('externa', 'adm')).toBe('A Externa só se põe pelo botão Trazer.');
  });

  it('o rótulo do ciclo vem da posição (1 a 4), nunca do nome cadastrado', () => {
    expect(rotuloDoCiclo(1)).toBe(CICLO_EQUIPES[0]);
    expect(rotuloDoCiclo(4)).toBe(CICLO_EQUIPES[3]);
    expect([1, 2, 3, 4].map((p) => rotuloDoCiclo(p))).toEqual(CICLO_EQUIPES);
  });

  it('posição fora de 1 a 8 não tem rótulo: lança', () => {
    expect(() => rotuloDoCiclo(9)).toThrow();
    expect(() => rotuloDoCiclo(0)).toThrow();
  });

  it('rotuloDoCiclo(5) é ECHO (6.98.1) e a posição acima do tamanho informado lança', () => {
    expect(rotuloDoCiclo(5)).toBe('ECHO');
    expect(rotuloDoCiclo(8)).toBe('HOTEL');
    expect(() => rotuloDoCiclo(5, 4)).toThrow();
    expect(rotuloDoCiclo(4, 4)).toBe('DELTA');
  });
});

// 6.111: a âncora do ciclo ("a equipe da posição P trabalha no dia D"); as outras seguem o ciclo, um dia cada
describe('equipeNoDia (6.111)', () => {
  const ancora = { posicao: 1, data: '2026-12-01' };
  it('conta por dias corridos a partir da âncora, para a frente e para trás', () => {
    expect(['2026-12-01', '2026-12-02', '2026-12-05', '2026-11-30', '2026-11-27'].map((d) => equipeNoDia(ancora, d, 4))).toEqual([1, 2, 1, 4, 1]);
  });
  it('a âncora no meio do mês anterior dá a equipe certa no dia 1 (Review Focus 4)', () => {
    expect(equipeNoDia({ posicao: 2, data: '2026-11-20' }, '2026-12-01', 4)).toBe(1);
    expect(equipeNoDia({ posicao: 2, data: '2027-01-10' }, '2026-12-01', 4)).toBe(2);
    expect(equipeNoDia({ posicao: 3, data: '2026-11-30' }, '2026-12-01', 3)).toBe(1);
  });
});
