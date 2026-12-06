// A enquete dos destaques (6.122, docs/ideias/enquete-destaques.md): o militar do QBMG vota uma vez, um nome por categoria; os oficiais (QOC e QOA) acompanham tudo; o administrador cadastra.
// Só no sistema real: no Laboratório as rotas não existem.
import { z } from 'zod';
import { Id } from './comum.ts';
import { Jornada } from './militares.ts';

type JornadaDaCategoria = z.infer<typeof Jornada>;

export const ArteDaCategoria = z.enum(['operacional', 'administrativo']);
export type ArteDaCategoria = z.infer<typeof ArteDaCategoria>;

const Instante = z.iso.datetime({ offset: true, error: 'Informe a data e a hora.' });
const DEPOIS = { message: 'O encerramento precisa ser depois da abertura.', path: ['fechaEm'] };
const depois = (d: { abreEm: string; fechaEm: string }) => Date.parse(d.fechaEm) > Date.parse(d.abreEm);

const CategoriaNova = z.object({ nome: z.string().trim().min(1, 'Dê um nome à categoria.'), jornada: Jornada, arte: ArteDaCategoria }).strict();

/** O cadastro: sempre duas categorias (a tela de votar é a de duas missões). */
export const NovaEnquete = z
  .object({
    titulo: z.string().trim().min(1, 'Dê um título à enquete.'),
    unidadeId: Id,
    abreEm: Instante,
    fechaEm: Instante,
    /** Os oficiais (QOC e QOA) também votam; quem pode ser votado continua só o QBMG (6.123). */
    oficiaisVotam: z.boolean(),
    categorias: z.array(CategoriaNova).length(2, 'A enquete tem duas categorias.'),
  })
  .strict()
  .refine(depois, DEPOIS);
export type NovaEnquete = z.infer<typeof NovaEnquete>;

/**
 * A edição (6.123): o mesmo formato do cadastro. Sem voto, tudo muda; com algum voto, só o título e o prazo (a unidade, as categorias e `oficiaisVotam` têm de vir como estão, ou o servidor
 * responde 409). A enquete terminada não se edita.
 */
export const EditarEnquete = NovaEnquete;
export type EditarEnquete = NovaEnquete;
export const MSG_SO_TITULO_E_PRAZO = 'Já há votos: só o título e o prazo mudam.';

/** O voto: de uma vez, as escolhas das categorias que têm candidato. */
export const NovoVoto = z.object({ votos: z.array(z.object({ categoriaId: Id, votadoId: Id }).strict()).min(1).max(2) }).strict();
export type NovoVoto = z.infer<typeof NovoVoto>;

/** A marca do visto: o último voto que o oficial viu (a apuração "de antes" se recalcula até ele). */
export const MarcarVisto = z.object({ ateOrdem: z.number().int().nonnegative() }).strict();
export type MarcarVisto = z.infer<typeof MarcarVisto>;

/** `posto` sem o " BM"; `lotacao` é o rótulo da lotação (6.92) de hoje. `id` é o do militar. */
export type PessoaDaEnquete = { id: string; posto: string; nomeGuerra: string; lotacao: string };

export type CategoriaDaEnquete = { id: string; nome: string; ordem: number; jornada: JornadaDaCategoria; arte: ArteDaCategoria };

export type Participacao = { votaram: number; total: number };

export type Escolha = { categoriaId: string; votado: PessoaDaEnquete };

/** A enquete da pessoa (null quando não há). `sexo`: o da ficha, para a imagem do lado. */
export type MinhaEnquete = {
  enquete: { id: string; titulo: string; abreEm: string; fechaEm: string; aberta: boolean; encerrada: boolean };
  papel: 'votante' | 'oficial';
  categorias: CategoriaDaEnquete[];
  participacao: Participacao;
  meuVoto: { votadoEm: string; escolhas: Escolha[] } | null;
  sexo: 'M' | 'F' | null;
} | null;

/** Os candidatos de cada categoria, sem a própria pessoa; `foraDaLista`: ela seria candidata e foi tirada. */
export type CandidatosDaEnquete = { categoriaId: string; candidatos: PessoaDaEnquete[]; foraDaLista: boolean }[];

export type SituacaoDaConta = 'ativa' | 'sem-conta' | 'nao-ativada';

export type GrupoDaParticipacao = { nome: string; votaram: number; total: number };

export type ApuracaoDaCategoria = { categoriaId: string; ranking: { votado: PessoaDaEnquete; votos: number }[] };

export type VotoNominal = { votante: PessoaDaEnquete & { grupo: string }; escolhas: Escolha[]; votadoEm: string; ordem: number };

/** O acompanhamento dos oficiais. `antes`: o estado até a marca do visto deste oficial (null se nunca marcou). */
export type Acompanhamento = {
  participacao: Participacao;
  grupos: GrupoDaParticipacao[];
  apuracao: ApuracaoDaCategoria[];
  faltam: (PessoaDaEnquete & { grupo: string; conta: SituacaoDaConta })[];
  votos: VotoNominal[];
  ultimaOrdem: number;
  antes: { ultimaOrdem: number; participacao: Participacao; grupos: GrupoDaParticipacao[]; apuracao: ApuracaoDaCategoria[] } | null;
};

/** Uma enquete na lista do cadastro (administrador). `unidadeId` e `categorias` abrem a edição já preenchida (6.123). */
export type EnqueteNaLista = {
  id: string;
  titulo: string;
  unidadeId: string;
  unidadeSigla: string;
  abreEm: string;
  fechaEm: string;
  deTeste: boolean;
  oficiaisVotam: boolean;
  categorias: CategoriaDaEnquete[];
  votaram: number;
  total: number;
};
