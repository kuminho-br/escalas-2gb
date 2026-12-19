import { describe, expect, it } from 'vitest';
import { motivoDaJornada, MSG_SO_ADM, MSG_SO_PRONTO, violacoesDaJornada, type QuemTira } from '../src/regras.ts';

// 6.265 (RN-174): a jornada do militar contra a marca "Quem tira" do serviço. Dados fictícios.
describe('motivoDaJornada', () => {
  it('o serviço do Adm recusa o militar do Pronto, e o do Pronto recusa o do Adm', () => {
    expect(motivoDaJornada('adm', 'pronto')).toBe(MSG_SO_ADM);
    expect(motivoDaJornada('pronto', 'adm')).toBe(MSG_SO_PRONTO);
  });

  it('a jornada que combina com a marca não é recusada', () => {
    expect(motivoDaJornada('adm', 'adm')).toBeNull();
    expect(motivoDaJornada('pronto', 'pronto')).toBeNull();
  });

  it('"as duas" não recusa ninguém', () => {
    expect(motivoDaJornada('ambas', 'pronto')).toBeNull();
    expect(motivoDaJornada('ambas', 'adm')).toBeNull();
  });

  it('sem jornada (o externo, o militar sem rastreio) não há o que recusar', () => {
    for (const q of ['pronto', 'adm', 'ambas'] as QuemTira[]) expect(motivoDaJornada(q, null)).toBeNull();
  });

  it('as frases são as da regra, com o ponto final', () => {
    expect(MSG_SO_ADM).toBe('Este serviço é só para militar do ADM.');
    expect(MSG_SO_PRONTO).toBe('Este serviço é só para militar do Pronto.');
  });
});

describe('violacoesDaJornada', () => {
  const a = (mat: string, servico: string, quemTira: QuemTira, jornada: 'pronto' | 'adm' | null) => ({ mat, dia: '2027-01-10', servico, turno: 'A', quemTira, jornada });

  it('devolve só as alocações que a violam, com a RN-174 e a frase', () => {
    const v = violacoesDaJornada([a('m1', 'Plantão fictício', 'adm', 'pronto'), a('m2', 'Plantão fictício', 'adm', 'adm'), a('m3', 'Ronda fictícia', 'pronto', 'adm'), a('m4', 'Ronda fictícia', 'ambas', 'adm')]);
    expect(v.map((x) => x.mat)).toEqual(['m1', 'm3']);
    expect(v.every((x) => x.rn === 'RN-174')).toBe(true);
    expect(v[0]).toMatchObject({ servico: 'Plantão fictício', turno: 'A', dia: '2027-01-10', texto: MSG_SO_ADM });
    expect(v[1]!.texto).toBe(MSG_SO_PRONTO);
  });

  it('sem violação, lista vazia', () => {
    expect(violacoesDaJornada([a('m1', 'X', 'ambas', 'pronto'), a('m2', 'X', 'adm', null)])).toEqual([]);
  });
});
