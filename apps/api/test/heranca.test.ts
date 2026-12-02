import { describe, expect, it } from 'vitest';
import { encobrir, paraLeitura, type Candidato } from '../src/cadastros/heranca.ts';

// 6.98.5: a regra do encobrimento, pura. `nivel` é o nível da dona na árvore (maior = mais próxima); `herdadoDe` nulo é o item da própria unidade.
const item = (id: string, nome: string, ativo: boolean, nivel: number, herdadoDe: string | null): Candidato => ({ id, nome, ativo, nivel, herdadoDe });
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
