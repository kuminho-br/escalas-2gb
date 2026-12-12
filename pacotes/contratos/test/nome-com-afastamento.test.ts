import { describe, expect, it } from 'vitest';
import { nomeComAfastamento } from '../src/index.ts';

// 6.175.1: o texto do serviço mantido num afastamento é montado num lugar só. Nomes fictícios.
describe('nomeComAfastamento', () => {
  it('põe o tipo do afastamento entre parênteses, depois do nome e de um espaço', () => {
    expect(nomeComAfastamento('3º Sgt FULANA', 'Curso')).toBe('3º Sgt FULANA (Curso)');
    expect(nomeComAfastamento('FULANA', 'Férias')).toBe('FULANA (Férias)');
  });

  it('sem tipo, devolve o nome como veio', () => {
    expect(nomeComAfastamento('3º Sgt FULANA')).toBe('3º Sgt FULANA');
    expect(nomeComAfastamento('3º Sgt FULANA', undefined)).toBe('3º Sgt FULANA');
  });
});
