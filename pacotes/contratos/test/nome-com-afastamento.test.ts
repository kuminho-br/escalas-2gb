import { describe, expect, it } from 'vitest';
import { motivoDoAfastamento, nomeComAfastamento } from '../src/index.ts';

// 6.175.1: o texto do serviço mantido num afastamento é montado num lugar só; 6.181: o motivo, "(Curso)", também. Nomes fictícios.
describe('motivoDoAfastamento', () => {
  it('põe o tipo do afastamento entre parênteses, sem espaço', () => {
    expect(motivoDoAfastamento('Curso')).toBe('(Curso)');
    expect(motivoDoAfastamento('Licença para tratamento de saúde')).toBe('(Licença para tratamento de saúde)');
  });

  it('o nome com o afastamento usa o mesmo texto do motivo', () => {
    expect(nomeComAfastamento('FULANA', 'Curso')).toBe(`FULANA ${motivoDoAfastamento('Curso')}`);
  });
});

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
