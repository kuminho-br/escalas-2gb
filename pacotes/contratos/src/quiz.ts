// O quiz da instrução (6.118): os baralhos (nas pastas do acervo, desde a 6.245.1), a carga por planilha, a sessão ao vivo e as deficiências. Só existe no Laboratório.
import { z } from 'zod';
import { Id } from './comum.ts';

const Texto = (limite: number, obrigatorio: string) => z.string().trim().min(1, obrigatorio).max(limite, `Use no máximo ${limite} caracteres.`);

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

export const NovoBaralho = z.object({ pastaId: Id, nome: Texto(120, 'Dê um nome ao baralho.'), unidadeId: Id.optional() });
export type NovoBaralho = z.infer<typeof NovoBaralho>;
export const NomeDoBaralho = z.object({ nome: Texto(120, 'Dê um nome ao baralho.') });
export const CopiaDeBaralho = z.object({ pastaId: Id, unidadeId: Id.optional() });

export type CartaoDoQuiz = { id: string; ordem: number; pergunta: string; tipo: TipoDoCartao; a: string; b: string; c: string | null; d: string | null; certa: LetraDoQuiz; tempoSegundos: number };
/** `copia`: de que unidade veio e quando (nulo no próprio); `usadoEm`: o dia da última sessão com ele. */
export type BaralhoDoQuiz = { id: string; pastaId: string; nome: string; unidadeId: string; unidadeSigla: string; cartoes: number; copia: { de: string | null; em: string } | null; usadoEm: string | null };
/** Os baralhos da unidade, por pasta do acervo: é de onde quem conduz escolhe. `pasta`: o caminho da pasta ("Primeiros socorros › Trauma"); `podeMexer`: quem pede cuida da Instrução da unidade. */
export type GrupoDeBaralhos = { pastaId: string; pasta: string; podeMexer: boolean; baralhos: BaralhoDoQuiz[] };
/** Um baralho de uma unidade de baixo; `mesmaPasta`: a pasta dele tem o nome da pasta em que se está. */
export type BaralhoDeBaixo = { id: string; nome: string; cartoes: number; unidadeSigla: string; pasta: string; mesmaPasta: boolean; jaCopiado: boolean };

export type LinhaDaPlanilha = { linha: number; pergunta: string; certa: string; tempo: string; erro: string | null };
export type PreviaDaPlanilha = { linhas: LinhaDaPlanilha[]; prontas: number; comErro: number };

// A sessão ao vivo. Os estados: sala_aberta → pergunta_no_ar → respostas → placar → (próxima pergunta ou) podio → encerrada. Só quem conduz muda.
export const EstadoDaSessao = z.enum(['sala_aberta', 'pergunta_no_ar', 'respostas', 'placar', 'podio', 'encerrada']);
export type EstadoDaSessao = z.infer<typeof EstadoDaSessao>;
export type TelaDoQuiz = 'conduzir' | 'militar' | 'projetar';
/** `substituir`: encerrar a sala que está aberta na unidade e abrir esta (quem conduz a aberta ou quem cuida da Instrução). */
export const NovaSessaoDoQuiz = z.object({ baralhoId: Id, instrucaoId: Id.nullable().optional(), substituir: z.boolean().optional() });
export type NovaSessaoDoQuiz = z.infer<typeof NovaSessaoDoQuiz>;
/** O avanço diz de onde sai (o estado e o cartão que a tela mostra): um toque repetido não pula pergunta. `encerrar`: fechar antes do fim. */
export const AvancoDaSessao = z.object({ de: EstadoDaSessao, cartaoId: Id.nullable(), encerrar: z.boolean().optional() });
export type AvancoDaSessao = z.infer<typeof AvancoDaSessao>;
export const RespostaDoQuiz = z.object({ cartaoId: Id, alternativa: LetraDoQuiz });
export type RespostaDoQuiz = z.infer<typeof RespostaDoQuiz>;

export const MSG_SALA_ABERTA = 'Já há uma sala aberta nesta unidade.';
export const MSG_SO_DE_SERVICO = 'Esta sala é de quem está de serviço no horário da instrução.';
/** 6.205: quem montou o baralho (ou o original, na cópia) sabe as respostas: conduz, mas não joga. */
export const MSG_AUTOR_NAO_COMPETE = 'Quem montou este baralho não compete nele. Você pode conduzir a sessão.';
/** 6.271: quem já conduziu uma sala do baralho, ou de uma cópia dele, também não compete. */
export const MSG_CONDUTOR_NAO_COMPETE = 'Quem já conduziu uma sala deste baralho não compete nele. Você pode conduzir a sessão.';
export const SEM_GUARNICAO = 'Sem guarnição';
/** Quantos aparecem no placar ao vivo: ninguém é exposto por errar. */
export const NO_PLACAR = 5;

export type CartaoNoAr = { id: string; pergunta: string; tipo: TipoDoCartao; alternativas: { letra: LetraDoQuiz; texto: string }[]; tempoSegundos: number; restanteMs: number; certa: LetraDoQuiz | null };
export type PosicaoNoPlacar = { posicao: number; nome: string; pontos: number; emLinha: boolean };
export type EquipeDoQuiz = { nome: string; jogadores: number; /** a média dos pontos dos jogadores */ pressao: number };
export type EuNoQuiz = {
  /** `acertos` e `perguntas` contam só as que já fecharam com ele na sala */
  equipe: string; pontos: number; posicao: number; acertos: number; perguntas: number; sequencia: number; respondida: LetraDoQuiz | null;
  /** o resultado da pergunta que fechou */
  ultima: { respondeu: boolean; acertou: boolean; pontos: number } | null;
};
export type EstadoDoQuiz = {
  id: string; estado: EstadoDaSessao; baralho: string; unidadeSigla: string; data: string; conduzo: boolean;
  numero: number | null; total: number; cartao: CartaoNoAr | null;
  jogadores: number; responderam: number; divisao: Record<LetraDoQuiz, number> | null;
  sala: { nome: string; equipe: string }[]; placar: PosicaoNoPlacar[]; equipes: EquipeDoQuiz[]; /** o máximo de pontos de um jogador (o fim do manômetro) */ teto: number;
  podio: PosicaoNoPlacar[]; eu: EuNoQuiz | null;
};
export type SalaAberta = { id: string; baralho: string; unidadeSigla: string; estado: EstadoDaSessao; conduzo: boolean; entrei: boolean };

// As deficiências (6.118, decisão 10): as vê o próprio militar, quem cuida da Instrução da lotação dele e o gestor.
export const MESES_DAS_DEFICIENCIAS = 3;
export type DeficienciasDoQuiz = {
  militar: { id: string; nome: string };
  meses: number;
  /** o acerto em porcentagem, do mais fraco ao mais forte */
  porTema: { tema: string; acerto: number; respostas: number }[];
  /** as cinco perguntas que mais erra */
  maisErra: { pergunta: string; tema: string; errou: number; de: number }[];
};
export type MilitarDoQuiz = { id: string; nome: string };
