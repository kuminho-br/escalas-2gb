import { describe, expect, it } from 'vitest';
import { EditarEnquete, MarcarVisto, NovaEnquete, NovoVoto } from '../src/index.ts';

const ID = '0f8b1c1e-6c1a-4a7e-9d2b-1a2b3c4d5e6f';
const nova = {
  titulo: 'Destaques do 2º GB',
  unidadeId: ID,
  abreEm: '2027-03-10T08:00:00-03:00',
  fechaEm: '2027-03-17T18:00:00-03:00',
  oficiaisVotam: false,
  categorias: [
    { nome: 'Destaque operacional', jornada: 'pronto', arte: 'operacional' },
    { nome: 'Destaque administrativo', jornada: 'adm', arte: 'administrativo' },
  ],
};

describe('a enquete', () => {
  it('aceita a enquete com as duas categorias', () => {
    expect(NovaEnquete.safeParse(nova).success).toBe(true);
  });

  it('o encerramento é depois da abertura', () => {
    const r = NovaEnquete.safeParse({ ...nova, fechaEm: nova.abreEm });
    expect(r.error?.issues.map((i) => [i.path.join('.'), i.message])).toEqual([['fechaEm', 'O encerramento precisa ser depois da abertura.']]);
    expect(EditarEnquete.safeParse({ ...nova, abreEm: nova.fechaEm, fechaEm: nova.abreEm }).error?.issues[0]?.message).toBe('O encerramento precisa ser depois da abertura.');
  });

  it('6.123: `oficiaisVotam` é obrigatório e o campo antigo `deTeste` é recusado', () => {
    expect(NovaEnquete.safeParse({ ...nova, oficiaisVotam: true }).success).toBe(true);
    expect(NovaEnquete.safeParse({ ...nova, oficiaisVotam: undefined }).success).toBe(false);
    expect(NovaEnquete.safeParse({ ...nova, deTeste: false }).success).toBe(false);
  });

  it('são sempre duas categorias', () => {
    expect(NovaEnquete.safeParse({ ...nova, categorias: [nova.categorias[0]] }).success).toBe(false);
  });

  it('o voto leva uma ou duas escolhas', () => {
    const escolha = { categoriaId: ID, votadoId: ID };
    expect(NovoVoto.safeParse({ votos: [] }).success).toBe(false);
    expect(NovoVoto.safeParse({ votos: [escolha, escolha] }).success).toBe(true);
    expect(NovoVoto.safeParse({ votos: [escolha, escolha, escolha] }).success).toBe(false);
  });

  it('a marca do visto não é negativa', () => {
    expect(MarcarVisto.safeParse({ ateOrdem: -1 }).success).toBe(false);
    expect(MarcarVisto.safeParse({ ateOrdem: 0 }).success).toBe(true);
  });
});
