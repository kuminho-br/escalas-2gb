// O quiz da instrução (6.118): o acervo de temas e baralhos, a carga por planilha, a sessão ao vivo e as deficiências. Só existe no Laboratório.
import { z } from 'zod';
import { Id } from './comum.ts';

const Texto = (limite: number, obrigatorio: string) => z.string().trim().min(1, obrigatorio).max(limite, `Use no máximo ${limite} caracteres.`);

export const NovoTema = z.object({ nome: Texto(80, 'Dê um nome ao tema.'), temaPaiId: Id.nullable().optional(), unidadeId: Id.optional() });
export type NovoTema = z.infer<typeof NovoTema>;

/** Um tema do acervo da unidade; `baralhos`: quantos ele tem. */
export type TemaDoQuiz = { id: string; nome: string; temaPaiId: string | null; baralhos: number };

export const LetraDoQuiz = z.enum(['A', 'B', 'C', 'D']);
export type LetraDoQuiz = z.infer<typeof LetraDoQuiz>;
export const LETRAS_DO_QUIZ = LetraDoQuiz.options;
export type TipoDoCartao = 'multipla' | 'vf';
export const TEMPO_DO_CARTAO = { min: 5, max: 120, padrao: 20 } as const;
export const MSG_TEMPO_DO_CARTAO = 'O tempo precisa ser um número inteiro de 5 a 120 segundos.';

const Opcional = z.string().trim().max(120, 'Use no máximo 120 caracteres.').nullable().default(null).transform((v) => v || null);

export const DadosCartao = z
  .object({
    pergunta: Texto(300, 'Escreva a pergunta.'),
    a: Texto(120, 'Preencha a alternativa A.'),
    b: Texto(120, 'Preencha a alternativa B.'),
    c: Opcional,
    d: Opcional,
    certa: LetraDoQuiz,
    tempoSegundos: z.number().int(MSG_TEMPO_DO_CARTAO).min(TEMPO_DO_CARTAO.min, MSG_TEMPO_DO_CARTAO).max(TEMPO_DO_CARTAO.max, MSG_TEMPO_DO_CARTAO),
  })
  .superRefine((x, ctx) => {
    if (x.d && !x.c) ctx.addIssue({ code: 'custom', path: ['c'], message: 'Preencha a C antes da D.' });
    if ((x.certa === 'C' && !x.c) || (x.certa === 'D' && !x.d)) ctx.addIssue({ code: 'custom', path: ['certa'], message: 'A certa precisa ser uma alternativa preenchida.' });
  });
export type DadosCartao = z.infer<typeof DadosCartao>;

/** Verdadeiro ou falso é A "Verdadeiro", B "Falso", sem C nem D (a mesma regra da planilha). */
export const tipoDoCartao = (x: { a: string; b: string; c: string | null; d: string | null }): TipoDoCartao =>
  !x.c && !x.d && x.a.toLowerCase() === 'verdadeiro' && x.b.toLowerCase() === 'falso' ? 'vf' : 'multipla';

export const NovoBaralho = z.object({ temaId: Id, nome: Texto(120, 'Dê um nome ao baralho.') });
export type NovoBaralho = z.infer<typeof NovoBaralho>;
export const NomeDoTema = z.object({ nome: Texto(80, 'Dê um nome ao tema.') });
export const NomeDoBaralho = z.object({ nome: Texto(120, 'Dê um nome ao baralho.') });
export const CopiaDeBaralho = z.object({ temaId: Id });

export type CartaoDoQuiz = { id: string; ordem: number; pergunta: string; tipo: TipoDoCartao; a: string; b: string; c: string | null; d: string | null; certa: LetraDoQuiz; tempoSegundos: number };
/** `copia`: de que unidade veio e quando (nulo no próprio); `usadoEm`: o dia da última sessão com ele. */
export type BaralhoDoQuiz = { id: string; temaId: string; nome: string; unidadeId: string; unidadeSigla: string; cartoes: number; copia: { de: string | null; em: string } | null; usadoEm: string | null };
export type TemaDoQuizComBaralhos = { id: string; nome: string; temaPaiId: string | null; unidadeId: string; unidadeSigla: string; podeMexer: boolean; baralhos: BaralhoDoQuiz[] };
/** Um baralho de uma unidade de baixo; `mesmoTema`: o tema dele tem o nome do tema em que se está. */
export type BaralhoDeBaixo = { id: string; nome: string; cartoes: number; unidadeSigla: string; tema: string; mesmoTema: boolean; jaCopiado: boolean };

export type LinhaDaPlanilha = { linha: number; pergunta: string; certa: string; tempo: string; erro: string | null };
export type PreviaDaPlanilha = { linhas: LinhaDaPlanilha[]; prontas: number; comErro: number };
