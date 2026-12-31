// Dados fictícios da Minha escala (6.140.1), pelo mockup: um militar comum da 1ª SB, hoje terça 8/12/2026.
import type { ItemDaPermuta, ListaDeTroca, MeuServico, MinhaEscala, MinhaOferta, MinhaPermuta, MinhaResposta, Mural, OfertaNoMural, ServicoDoMilitar, ServicoQuePodeTrocar } from 'contratos';
import { EU_EXEMPLO, simularApi } from './apoio';

export const COMUM = { ...EU_EXEMPLO, papeis: [] };
export const dia = (n: number) => `2026-12-${String(n).padStart(2, '0')}`;

export const servico = (id: string, d: number, extra: Partial<MeuServico> = {}): MeuServico => ({
  alocacaoId: id, data: dia(d), inicio: '08:00', fim: '20:00', servico: 'Pronto', cor: '#2F8F5B', turno: 'A', escala: 'Escala ordinária', unidadeSigla: '1ª SB', unidadeId: 'u-1sb', estado: 'publicada',
  emRetificacao: false, dosOficiais: false, guarnicao: 'ABT', funcao: 'Socorrista',
  composicao: [{ patente: '2º SGT', nomeGuerra: 'BARRETO', funcao: 'Chefe', eu: false }, { patente: 'SD', nomeGuerra: 'ANDRADE', funcao: 'Socorrista', eu: true }, { patente: 'CB', nomeGuerra: 'MORAES', funcao: 'Motorista', eu: false }],
  ...extra,
});

/** 2 e 5 já passaram; 9 (amanhã) é o próximo; 12 (JES em prévia), 15 e 19 (sem guarnição) vêm depois. */
export const SERVICOS: MeuServico[] = [
  servico('s1', 2),
  servico('s2', 5, { servico: 'JES', cor: '#6E56A8', inicio: '20:00', fim: '08:00', turno: 'B', escala: 'Escala JES' }),
  servico('s3', 9),
  servico('s4', 12, { servico: 'JES', cor: '#6E56A8', inicio: '20:00', fim: '08:00', turno: 'B', escala: 'Escala JES', estado: 'previa' }),
  servico('s5', 15),
  servico('s6', 19, { servico: 'PE Seguro', cor: '#3C5F9C', inicio: '16:00', fim: '00:00', escala: 'PE Seguro', guarnicao: null, funcao: null, composicao: [], estado: 'previa' }),
];

const item = (alocacaoId: string, d: number, deixa: [string, string], assume: [string, string], vaga: string | null = 'Socorrista da ABT'): ItemDaPermuta => ({
  alocacaoId, data: dia(d), letra: 'A', inicio: '08:00', fim: '20:00', servico: 'Pronto', cor: '#2F8F5B', vaga, deixa: { militarId: deixa[0], nome: deixa[1] }, assume: { militarId: assume[0], nome: assume[1] },
});

const EU_MILITAR = 'm-andrade';
const EU_NOME = 'SD ANDRADE';

/** Uma permuta do ponto de vista do militar: `meu` é o serviço que ele deixa (dia e alocação), `dele` o que ele assume. */
export const permuta = (
  id: string, numero: string, situacao: MinhaPermuta['situacao'], meu: [string, number], dele: [string, number], outro: [string, string] = ['m-vieira', '3º SGT VIEIRA'], extra: Partial<MinhaPermuta> = {},
): MinhaPermuta => ({
  id, numero, situacao, motivo: 'Consulta médica.', registradaPor: EU_NOME, registradaEm: '2026-12-01T12:00:00Z', decididaPor: null, decididaEm: null, motivoDaRecusa: null, avisos: [], numeroSei: null, unidade: { id: 'u-1sb', sigla: '1ª SB' },
  euId: EU_MILITAR, pediu: { militarId: EU_MILITAR, nome: EU_NOME }, esperaVoce: false,
  itens: [item(meu[0], meu[1], [EU_MILITAR, EU_NOME], outro), item(dele[0], dele[1], outro, [EU_MILITAR, EU_NOME], 'Chefe da ABT')],
  ...extra,
});

/** O pedido que o VIEIRA fez ao militar: ele deixa o dia 15 (s5) e assume o 17. */
export const ESPERANDO = permuta('p-1', '13/2026', 'aguardando_aceite', ['s5', 15], ['d17', 17], ['m-vieira', '3º SGT VIEIRA'], {
  pediu: { militarId: 'm-vieira', nome: '3º SGT VIEIRA' }, esperaVoce: true, motivo: 'Consulta médica da minha filha.',
});

/** Um serviço de outro militar que pode trocar com o meu (a lista do caminho 2A, já conferida pela API). */
export const trocavel = (alocacaoId: string, d: number, militar: [string, string], extra: Partial<ServicoQuePodeTrocar> = {}): ServicoQuePodeTrocar => ({
  alocacaoId, data: dia(d), letra: 'A', inicio: '08:00', fim: '20:00', servico: 'Pronto', cor: '#2F8F5B', vaga: 'Chefe da ABT', avisos: [], militar: { id: militar[0], nome: militar[1] }, ...extra,
});

/** A lista do dia 9 (s3), em ordem de dia, como a API manda. */
export const LISTA: ListaDeTroca = {
  porQueNenhum: null,
  servicos: [
    trocavel('c11', 11, ['m-costa', 'SD COSTA'], { letra: 'B', inicio: '20:00', fim: '08:00', vaga: 'Socorrista da APH' }),
    trocavel('v17', 17, ['m-vieira', '3º SGT VIEIRA']),
    trocavel('v20', 20, ['m-vieira', '3º SGT VIEIRA'], { avisos: ['3º SGT VIEIRA entra no turno sem função: sem a CNH exigida.'] }),
    trocavel('l20', 20, ['m-lima', 'CB LIMA'], { vaga: 'Socorrista da ACO' }),
  ],
};
export const ROTA_DA_LISTA = 'GET /api/permutas/opcoes/s3/lista';

/** Um serviço como o mural o manda. */
export const noMural = (alocacaoId: string, d: number, extra: Partial<ServicoDoMilitar> = {}): ServicoDoMilitar => ({
  alocacaoId, data: dia(d), letra: 'A', inicio: '08:00', fim: '20:00', servico: 'Pronto', cor: '#2F8F5B', vaga: 'Socorrista da ABT', avisos: [], ...extra,
});

/** O LIMA oferece o dia 20; o militar pode atender com o 9 (s3) ou o 15 (s5). */
export const OFERTA_DO_LIMA: OfertaNoMural = {
  id: 'o-lima', de: { militarId: 'm-lima', nome: 'CB LIMA' }, motivo: 'Aniversário de casamento.', servico: noMural('l20', 20, { vaga: 'Socorrista da ACO' }), meus: [noMural('s3', 9), noMural('s5', 15)],
};

/** A oferta do militar (o JES do dia 12, s4), com duas respostas. */
export const MINHA_OFERTA: MinhaOferta = {
  id: 'o-eu', situacao: 'aberta', motivo: 'Viagem em família.', servico: noMural('s4', 12, { letra: 'B', inicio: '20:00', fim: '08:00', servico: 'JES', cor: '#6E56A8', vaga: 'Socorrista da APH' }), alcance: null, escolhida: null,
  respostas: [
    { id: 'r-farias', militar: { id: 'm-farias', nome: 'SD FARIAS' }, servico: noMural('f18', 18, { letra: 'B', inicio: '20:00', fim: '08:00', servico: 'JES', cor: '#6E56A8', vaga: 'Socorrista da APH' }) },
    { id: 'r-moraes', militar: { id: 'm-moraes', nome: 'CB MORAES' }, servico: noMural('m26', 26, { letra: 'B', inicio: '20:00', fim: '08:00', servico: 'JES', cor: '#6E56A8', vaga: 'Motorista da ABT' }) },
  ],
};

export const resposta = (id: string, situacao: MinhaResposta['situacao'], d = 22): MinhaResposta => ({
  id, ofertaId: `o-${id}`, situacao, de: { militarId: 'm-pinto', nome: 'SD PINTO' }, motivo: 'Prova no domingo.', servico: noMural(`p${d}`, d), meu: noMural('s3', 9),
});

export const MURAL_VAZIO: Mural = { ofertas: [], minhas: [], respostas: [] };
export const ROTA_DO_MURAL = 'GET /api/minhas-permutas/mural';

export const ROTA = 'GET /api/eu/escala/2026-12';

export function apiDaMinhaEscala(servicos: MeuServico[] = SERVICOS, permutas: MinhaPermuta[] = [], extra: Parameters<typeof simularApi>[0] = {}) {
  return simularApi({
    '/api/eu': { status: 200, corpo: COMUM },
    [ROTA]: { status: 200, corpo: { mes: '2026-12', servicos } satisfies MinhaEscala },
    'GET /api/minhas-permutas': { status: 200, corpo: permutas },
    [ROTA_DO_MURAL]: { status: 200, corpo: MURAL_VAZIO },
    ...extra,
  });
}
