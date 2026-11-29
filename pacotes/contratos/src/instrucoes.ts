// O módulo Instruções, etapa 1 "Instrução do dia" (6.88): o cronograma da unidade, o material (arquivo ou link), a leitura, o registro do adjunto de dia e o painel.
import { z } from 'zod';
import { Data, Id } from './comum.ts';

const Titulo = z.string().trim().min(1, 'Informe o tema.').max(200, 'Use no máximo 200 caracteres.');

/** Uma instrução: tema e período livres (uma semana é o comum); quem ministra é texto livre (um militar, o adjunto de dia, alguém de fora…). */
export const NovaInstrucao = z.object({
  titulo: Titulo,
  objetivo: z.string().trim().max(1000, 'Use no máximo 1000 caracteres.').default(''),
  inicio: Data,
  fim: Data,
  quemMinistra: z.string().trim().min(2, 'Diga quem ministra.').max(200, 'Use no máximo 200 caracteres.'),
});
export type NovaInstrucao = z.infer<typeof NovaInstrucao>;
/** Mudar a instrução: só o que vier é mudado. */
export const AlteracaoDaInstrucao = z
  .object({ titulo: Titulo, objetivo: z.string().trim().max(1000, 'Use no máximo 1000 caracteres.'), inicio: Data, fim: Data, quemMinistra: NovaInstrucao.shape.quemMinistra })
  .partial()
  .strict()
  .refine((d) => Object.keys(d).length > 0, 'Informe o que mudar.');
export type AlteracaoDaInstrucao = z.infer<typeof AlteracaoDaInstrucao>;

/** Um material: um link ou (já enviado ao depósito) um arquivo; nunca os dois. */
export const MaterialNovo = z.union([z.object({ titulo: Titulo, link: z.string().trim().url('Use um endereço completo, com https://.').max(500) }), z.object({ titulo: Titulo, arquivoId: Id })]);
export type MaterialNovo = z.infer<typeof MaterialNovo>;

export type MaterialDaInstrucao = {
  id: string;
  titulo: string;
  link: string | null;
  arquivo: { id: string; nome: string; tipo: string; tamanho: number } | null;
  /** O arquivo foi apagado do depósito: o material fica, sem ele. */
  arquivoApagado: boolean;
};

export type Instrucao = {
  id: string;
  unidade: { id: string; sigla: string };
  titulo: string;
  objetivo: string;
  inicio: string;
  fim: string;
  quemMinistra: string;
  materiais: MaterialDaInstrucao[];
  /** Se o militar da conta já marcou que leu; nulo quando quem olha é o cronograma (não é leitura de ninguém). */
  lidaPorMim: boolean | null;
  /** "O período cruza com outra instrução desta unidade.", sem impedir de salvar. */
  avisos: string[];
};

export const AVISO_PERIODO_CRUZADO = 'O período cruza com outra instrução desta unidade.';

/** O que o militar vê (Esta semana): a vigente hoje (mais de uma, se os períodos se cruzam), as próximas e quantos materiais ele ainda não leu. */
export type MinhasInstrucoes = {
  vigentes: Instrucao[];
  proximas: { id: string; titulo: string; inicio: string; fim: string; quemMinistra: string }[];
  /** Quantas das instruções vigentes ele ainda não marcou como lidas (a marca âmbar do cartão). */
  naoLidas: number;
};

/** A função do adjunto de dia, por unidade; herdada da unidade de cima mais próxima que tenha escolhido. */
export const ConfigDoAdjuntoNova = z.object({ funcaoAdjuntoId: Id.nullable() });
export type ConfigDoAdjuntoNova = z.infer<typeof ConfigDoAdjuntoNova>;
export type ConfigDoAdjunto = {
  /** A função que vale (a própria, ou a herdada); nula sem nenhuma. */
  funcaoAdjuntoId: string | null;
  /** A que esta unidade escolheu; nula quando ela usa a de cima. */
  propria: string | null;
  /** De que unidade vem a que vale. */
  daUnidade: { id: string; sigla: string } | null;
};

/** "Registrar a leitura" por quem não criou o acesso (a SICT, por ele). */
export const LeituraPorOutro = z.object({ militarId: Id });
export type LeituraPorOutro = z.infer<typeof LeituraPorOutro>;
