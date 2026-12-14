// As missões da tela inicial (6.102.4): as que o sistema junta sozinho e as que o gestor ou o auxiliar administrativo cadastram.
import { z } from 'zod';
import { Data, Id } from './comum.ts';

export const LIMITE_DA_MISSAO = 200;
/** A lista marcada na hora vai até este tamanho. */
export const LIMITE_DA_LISTA = 200;

export const MSG_NINGUEM_NO_DESTINO = 'Ninguém nesse destino hoje.';
export const MSG_FORA_DO_ALCANCE = 'Você não pode mandar missão para parte dessas pessoas.';
export const MSG_SEM_NIVEL_NA_UNIDADE = 'Você não tem nível de acesso nesta unidade.';
export const MSG_MISSAO_NAO_ENCONTRADA = 'Missão não encontrada.';
export const MSG_DATA_PASSADA = 'A data já passou.';
export const MSG_JA_CUMPRIDA = 'Esta missão já foi cumprida.';
export const MSG_PRAZO_PASSOU = 'O prazo já passou: não dá mais para desmarcar.';
export const MSG_SO_QUEM_MARCOU = 'Só quem marcou pode desmarcar.';
export const MSG_TIRAR_TODOS = 'Para tirar todos, cancele a missão.';

const Texto = z.string().trim().min(1, 'Escreva o que fazer.').max(LIMITE_DA_MISSAO, `Use no máximo ${LIMITE_DA_MISSAO} caracteres.`);
const NivelDoDestino = z.enum(['gestor', 'escalante']);
const SoAUnidade = z.boolean();

export const Destino = z.discriminatedUnion('tipo', [
  z.object({ tipo: z.literal('pessoa'), militarId: Id }),
  z.object({ tipo: z.literal('unidade'), unidadeId: Id, soAUnidade: SoAUnidade }),
  z.object({ tipo: z.literal('equipe'), unidadeId: Id, equipeId: Id, soAUnidade: SoAUnidade }),
  z.object({ tipo: z.literal('nivel'), unidadeId: Id, papel: NivelDoDestino, soAUnidade: SoAUnidade }),
  z.object({
    tipo: z.literal('lista'),
    militarIds: z
      .array(Id)
      .min(1, 'Escolha ao menos uma pessoa.')
      .max(LIMITE_DA_LISTA, `Escolha no máximo ${LIMITE_DA_LISTA} pessoas.`)
      .refine((l) => new Set(l).size === l.length, 'Há uma pessoa repetida na lista.'),
  }),
]);
export type Destino = z.infer<typeof Destino>;

export const ModoDaMissao = z.enum(['cada_um', 'uma_vez']);
export type ModoDaMissao = z.infer<typeof ModoDaMissao>;

/** Cadastrar: em nome de que unidade, o que fazer, até quando (null: sem prazo), como se cumpre e para quem. */
export const NovaMissao = z.object({ unidadeId: Id, texto: Texto, prazo: Data.nullable(), modo: ModoDaMissao, destino: Destino }).strict();
export type NovaMissao = z.infer<typeof NovaMissao>;

/** O autor muda só o texto e o prazo (`prazo: null` tira). */
export const MudarMissao = z.object({ texto: Texto, prazo: Data.nullable() }).partial().strict();
export type MudarMissao = z.infer<typeof MudarMissao>;

/** Marcar ou desmarcar: sem `militarId`, a própria pessoa; com ele, o autor marca por alguém da lista. */
export const MarcarMissao = z.object({ militarId: Id.optional() }).strict();
export type MarcarMissao = z.infer<typeof MarcarMissao>;

export type PessoaDaMissao = { militarId: string; posto: string; nomeGuerra: string };

/** Uma missão cadastrada, do ponto de vista de quem a recebe. */
export type MissaoCadastrada = {
  id: string;
  texto: string;
  prazo: string | null;
  atrasada: boolean;
  modo: ModoDaMissao;
  autor: { posto: string; nomeGuerra: string };
  /** instante em que foi cumprida (a minha, no "cada um"; a da missão, no "uma vez basta") */
  cumpridaEm: string | null;
  /** quem cumpriu, no "uma vez basta"; null se o militar foi apagado */
  cumpridaPor: PessoaDaMissao | null;
  possoDesmarcar: boolean;
};

export const SITUACOES_DAS_MISSOES = ['pendentes', 'atrasadas', 'cumpridas', 'todas'] as const;
export const PERIODOS_DAS_MISSOES = ['7d', '30d', 'mes', 'tudo'] as const;

/** O filtro da tela de Missões, aba "Para mim": a situação e o período (sem dizer nada, Pendentes nos últimos 30 dias). */
export const FiltroDasMissoes = z.object({ situacao: z.enum(SITUACOES_DAS_MISSOES).default('pendentes'), periodo: z.enum(PERIODOS_DAS_MISSOES).default('30d') }).strict();
export type FiltroDasMissoes = z.infer<typeof FiltroDasMissoes>;
export type SituacaoDasMissoes = (typeof SITUACOES_DAS_MISSOES)[number];
export type PeriodoDasMissoes = (typeof PERIODOS_DAS_MISSOES)[number];

/** A lista da situação pedida e a contagem das quatro, no período. `pendentes` inclui as atrasadas; `todas` é pendentes mais cumpridas. */
export type MissoesParaMim = { itens: MissaoCadastrada[]; contagens: Record<SituacaoDasMissoes, number> };

export type MinhasMissoes = { abertas: MissaoCadastrada[]; cumpridas: MissaoCadastrada[]; podeCadastrar: boolean; cadastrei: boolean };

/** Uma missão do ponto de vista do autor: para quem foi, quem cumpriu e quem falta. */
export type MissaoEnviada = {
  id: string;
  texto: string;
  prazo: string | null;
  atrasada: boolean;
  modo: ModoDaMissao;
  paraQuem: string;
  criadaEm: string;
  cumpridaEm: string | null;
  cumpridaPor: PessoaDaMissao | null;
  possoDesmarcar: boolean;
  destinatarios: (PessoaDaMissao & { cumpridaEm: string | null; possoDesmarcar: boolean })[];
};

/** As que o sistema junta sozinho: somem quando resolvidas. */
export type MissaoAutomatica =
  | { tipo: 'vagas'; mes: string; escalaId: string; preenchidas: number; obrigatorias: number }
  | { tipo: 'permuta'; permutaId: string; numero: number; mes: string }
  | { tipo: 'instrucao'; instrucaoId: string; titulo: string }
  | { tipo: 'telefone' };

/** Onde a pessoa pode mandar missão: as unidades (as do nível de acesso podem ser o "em nome de") e as equipes do Pronto. */
export type AlcanceDaMissao = {
  unidades: { id: string; rotulo: string; comNivel: boolean; alcancaAsDeBaixo: boolean }[];
  equipes: { id: string; nome: string }[];
};

/** `lotacao`: a lotação de hoje pelo rótulo da 6.92 ("1ª SB / 2º GB"); vazio sem lotação. */
export type PessoaDoAlcance = PessoaDaMissao & { lotacao: string };
