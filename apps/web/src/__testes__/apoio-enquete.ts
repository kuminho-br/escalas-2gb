// Os dados fictícios dos testes da enquete (6.122).
import type { Acompanhamento, CandidatosDaEnquete, MinhaEnquete, PessoaDaEnquete, VotoNominal } from 'contratos';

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

/** O oficial que vota (6.123), depois do voto: o papel dele passa de 'votante' para 'oficial', e o voto vem junto. */
export const ENQUETE_OFICIAL_QUE_VOTOU: NonNullable<MinhaEnquete> = { ...ENQUETE_VOTADA, papel: 'oficial' };

export const CANDIDATOS: CandidatosDaEnquete = [
  { categoriaId: CAT_OP, candidatos: [pessoaFicticia('a1', 'CB', 'BETA'), pessoaFicticia('a3', '3º SGT', 'FALCÃO', '2ª SB / 2º GB')], foraDaLista: true },
  { categoriaId: CAT_ADM, candidatos: [pessoaFicticia('a2', '3º SGT', 'GAMA', 'Seção de Pessoal')], foraDaLista: false },
];

const SB1 = '1ª SB / 2º GB';
const SECOES = 'Seções administrativas';
const p = pessoaFicticia;
const voto = (ordem: number, quem: PessoaDaEnquete, grupo: string, op: PessoaDaEnquete, adm: PessoaDaEnquete): VotoNominal => ({
  votante: { ...quem, grupo }, escolhas: [{ categoriaId: CAT_OP, votado: op }, { categoriaId: CAT_ADM, votado: adm }], votadoEm: `2027-03-12T1${ordem}:00:00.000Z`, ordem,
});

const BETA = p('a1', 'CB', 'BETA');
const FALCAO = p('a3', '3º SGT', 'FALCÃO', '2ª SB / 2º GB');
const GAMA = p('a2', '3º SGT', 'GAMA', 'Seção de Pessoal');

/** Três votos: FALCÃO na frente no operacional; na visita anterior (um voto só) BETA liderava. */
export const ACOMPANHAMENTO: Acompanhamento = {
  participacao: { votaram: 3, total: 8 },
  grupos: [{ nome: SB1, votaram: 2, total: 6 }, { nome: SECOES, votaram: 1, total: 2 }],
  apuracao: [
    { categoriaId: CAT_OP, ranking: [{ votado: FALCAO, votos: 2 }, { votado: BETA, votos: 1 }] },
    { categoriaId: CAT_ADM, ranking: [{ votado: GAMA, votos: 3 }] },
  ],
  faltam: [
    { ...p('f1', 'SD', 'DELTA'), grupo: SB1, conta: 'ativa' },
    { ...p('f2', 'SD', 'ÉPSILON'), grupo: SB1, conta: 'sem-conta' },
    { ...p('f3', 'CB', 'ZETA', 'Seção de Pessoal'), grupo: SECOES, conta: 'nao-ativada' },
  ],
  votos: [
    voto(3, p('v3', 'SD', 'IOTA'), SB1, FALCAO, GAMA),
    voto(2, p('v2', '3º SGT', 'KAPA', 'Seção de Pessoal'), SECOES, FALCAO, GAMA),
    voto(1, p('v1', 'SD', 'LAMBDA'), SB1, BETA, GAMA),
  ],
  ultimaOrdem: 3,
  antes: null,
};

export const ACOMPANHAMENTO_NA_VOLTA: Acompanhamento = {
  ...ACOMPANHAMENTO,
  antes: {
    ultimaOrdem: 1,
    participacao: { votaram: 1, total: 8 },
    grupos: [{ nome: SB1, votaram: 1, total: 6 }, { nome: SECOES, votaram: 0, total: 2 }],
    apuracao: [{ categoriaId: CAT_OP, ranking: [{ votado: BETA, votos: 1 }, { votado: FALCAO, votos: 0 }] }, { categoriaId: CAT_ADM, ranking: [{ votado: GAMA, votos: 1 }] }],
  },
};
