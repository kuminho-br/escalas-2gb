import { describe, expect, it } from 'vitest';
import { encobrir, paraLeitura, type Candidato } from '../src/cadastros/heranca.ts';

// 6.98.5: a regra do encobrimento, pura. `nivel` é o nível da dona na árvore (maior = mais próxima); `herdadoDe` nulo é o item da própria unidade.
const item = (id: string, nome: string, ativo: boolean, nivel: number, herdadoDe: string | null, extra: Partial<Candidato> = {}): Candidato => ({ id, nome, ativo, nivel, herdadoDe, adaptaId: null, apto: ativo, travadoPor: null, ...extra });
const ids = (l: Candidato[]) => encobrir(l).map((x) => x.id).sort();

describe('o encobrimento pelo nome (6.98.5)', () => {
  it('o próprio ativo encobre o de cima, mesmo com outra grafia', () => {
    expect(ids([item('gb', 'Operação Verão', true, 3, '2º GB'), item('sb', 'operacao verao', true, 4, null)])).toEqual(['sb']);
  });
  it('o próprio inativo não encobre: aparecem os dois', () => {
    expect(ids([item('gb', 'Praia', true, 3, '2º GB'), item('sb', 'Praia', false, 4, null)])).toEqual(['gb', 'sb']);
  });
  it('o de cima inativo não aparece embaixo; o próprio, ativo ou não, aparece', () => {
    expect(ids([item('gb', 'Velho', false, 3, '2º GB')])).toEqual([]);
    expect(ids([item('sb', 'Novo', false, 4, null)])).toEqual(['sb']);
  });
  it('entre duas unidades de cima vence a mais próxima; sem a próxima ativa, a mais alta', () => {
    expect(ids([item('cb', 'Apoio', true, 1, 'CBMPE'), item('gb', 'Apoio', true, 3, '2º GB')])).toEqual(['gb']);
    expect(ids([item('cb', 'Apoio', true, 1, 'CBMPE'), item('gb', 'Apoio', false, 3, '2º GB')])).toEqual(['cb']);
  });
});

describe('as leituras que escolhem pelo nome (6.98.5)', () => {
  it('o próprio inativo sai quando há um de cima ativo com o mesmo nome; sozinho, fica', () => {
    const l = [item('gb', 'Praia', true, 3, '2º GB'), item('sb', 'praia', false, 4, null), item('so', 'Velho', false, 4, null)];
    expect(paraLeitura(l).map((x) => x.id).sort()).toEqual(['gb', 'so']);
  });
  it('as linhas repetidas do mesmo item (uma por turno) ficam todas', () => {
    expect(paraLeitura([item('gb', 'Praia', true, 3, '2º GB'), item('gb', 'Praia', true, 3, '2º GB')])).toHaveLength(2);
  });
});

describe('o encobrimento com a adaptação e a trava (6.98.6)', () => {
  const guardados = (l: Candidato[]) => encobrir(l).map((x) => [x.id, x.guardadoPor]).sort();
  const doGb = item('gb', 'Pronto', true, 3, '2º GB');

  it('a adaptação apta, com outro nome, encobre a origem pelo elo', () => {
    expect(ids([doGb, item('sb', 'Pronto da SB', true, 4, null, { adaptaId: 'gb' })])).toEqual(['sb']);
  });
  it('a adaptação que ainda não vale não encobre: aparecem as duas', () => {
    expect(ids([doGb, item('sb', 'Pronto da SB', true, 4, null, { adaptaId: 'gb', apto: false })])).toEqual(['gb', 'sb']);
  });
  it('a origem travada vence, e o próprio de mesmo nome sai guardado', () => {
    const travado = item('gb', 'Pronto', true, 3, '2º GB', { travadoPor: '2º GB' });
    expect(guardados([travado, item('sb', 'pronto', true, 4, null)])).toEqual([['gb', null], ['sb', '2º GB']]);
  });
  it('entre dois travados vence o mais alto', () => {
    const l = [item('cb', 'Apoio', true, 1, 'CBMPE', { travadoPor: 'CBMPE' }), item('gb', 'Apoio', true, 3, '2º GB', { travadoPor: '2º GB' })];
    expect(guardados(l)).toEqual([['cb', null]]);
  });
  it('a leitura de um grupo com o próprio guardado lê só o de cima', () => {
    const l = [item('gb', 'Pronto', true, 3, '2º GB', { travadoPor: '2º GB' }), item('sb', 'Pronto da SB', true, 4, null, { adaptaId: 'gb' })];
    expect(paraLeitura(l).map((x) => x.id)).toEqual(['gb']);
  });
  it('a leitura de um grupo com a adaptação que ainda não vale lê só a origem', () => {
    const l = [doGb, item('sb', 'Pronto da SB', true, 4, null, { adaptaId: 'gb', apto: false })];
    expect(paraLeitura(l).map((x) => x.id)).toEqual(['gb']);
  });
});

describe('a trava do tema numa unidade do meio (6.98.6)', () => {
  it('vence o que a unidade que travou enxerga, e não o de mais acima', () => {
    const doTema = { travadoPor: '2º GB', nivelDaTravaDoTema: 3 };
    const l = [item('cb', 'Apoio', true, 1, 'CBMPE', doTema), item('gb', 'Apoio', true, 3, '2º GB', doTema), item('sb', 'apoio', true, 4, null)];
    expect(encobrir(l).map((x) => [x.id, x.guardadoPor]).sort()).toEqual([['gb', null], ['sb', '2º GB']]);
  });
});
