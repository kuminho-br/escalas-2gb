// Os dados fictícios dos testes da enquete (6.122).
import type { CandidatosDaEnquete, MinhaEnquete, PessoaDaEnquete } from 'contratos';

export const CAT_OP = '11111111-1111-4111-8111-111111111111';
export const CAT_ADM = '22222222-2222-4222-8222-222222222222';
export const ENQUETE_ID = '33333333-3333-4333-8333-333333333333';

export const pessoaFicticia = (id: string, posto: string, nomeGuerra: string, lotacao = '1ª SB / 2º GB'): PessoaDaEnquete => ({ id, posto, nomeGuerra, lotacao });

export const ENQUETE_PENDENTE: NonNullable<MinhaEnquete> = {
  enquete: { id: ENQUETE_ID, titulo: 'Destaques do 2º GB', abreEm: '2027-03-10T11:00:00.000Z', fechaEm: '2027-03-17T21:00:00.000Z', aberta: true, encerrada: false },
  papel: 'votante',
  categorias: [
    { id: CAT_OP, nome: 'Destaque operacional', ordem: 1, jornada: 'pronto', arte: 'operacional' },
    { id: CAT_ADM, nome: 'Destaque administrativo', ordem: 2, jornada: 'adm', arte: 'administrativo' },
  ],
  participacao: { votaram: 214, total: 312 },
  meuVoto: null,
  sexo: 'M',
};

export const ENQUETE_VOTADA: NonNullable<MinhaEnquete> = {
  ...ENQUETE_PENDENTE,
  participacao: { votaram: 215, total: 312 },
  meuVoto: {
    votadoEm: '2027-03-12T15:14:00.000Z',
    escolhas: [
      { categoriaId: CAT_OP, votado: pessoaFicticia('a1', 'CB', 'BETA') },
      { categoriaId: CAT_ADM, votado: pessoaFicticia('a2', '3º SGT', 'GAMA', 'Seção de Pessoal') },
    ],
  },
};

export const ENQUETE_OFICIAL: NonNullable<MinhaEnquete> = { ...ENQUETE_PENDENTE, papel: 'oficial', meuVoto: null };

export const CANDIDATOS: CandidatosDaEnquete = [
  { categoriaId: CAT_OP, candidatos: [pessoaFicticia('a1', 'CB', 'BETA'), pessoaFicticia('a3', '3º SGT', 'FALCÃO', '2ª SB / 2º GB')], foraDaLista: true },
  { categoriaId: CAT_ADM, candidatos: [pessoaFicticia('a2', '3º SGT', 'GAMA', 'Seção de Pessoal')], foraDaLista: false },
];
