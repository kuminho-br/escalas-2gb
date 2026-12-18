// Funções e guarnições: composição por versão (vigência), com viatura só informativa.
import type { Adaptacao, NaFicha } from './adaptacao.ts';
import { z } from 'zod';
import { Id, Mes, Nome } from './comum.ts';
import { CategoriaCnh } from './militares.ts';
import type { FuncaoDoEseDaGuarnicao } from './ese.ts';

const MSG_MAXIMO = 'O máximo precisa ser igual ou maior que o mínimo.';
const Inteiro0 = z.number().int('Use um número inteiro.').min(0, 'Use um número a partir de 0.');
/** Mínimo e máximo de militares de uma função: até 99 (cabe no banco e na tela). */
export const QuantidadeDeMilitares = Inteiro0.max(99, 'Use um número até 99.');
/** Ordem de ativação: de 1 a 1000, ou vazio (a guarnição vai por último). */
export const Prioridade = z
  .number()
  .int('Use um número inteiro.')
  .min(1, 'Use um número de 1 a 1000.')
  .max(1000, 'Use um número de 1 a 1000.')
  .nullable();
/** Os tamanhos máximos da sigla e do tipo da viatura (da tela e da importação). */
export const LIMITE_VIATURA = 40;
export const LIMITE_TIPO_VIATURA = 60;
const TextoOpcional = (limite: number) =>
  z
    .string()
    .trim()
    .max(limite, `Use no máximo ${limite} caracteres.`)
    .transform((v) => (v === '' ? null : v))
    .nullable();

export const LinhaComposicao = z
  // `maximo` nulo é a função "sem limite" (6.134, item 138): o escalante põe quantos militares precisar; com número, o máximo não fica abaixo do mínimo
  .object({ funcaoId: Id, minimo: QuantidadeDeMilitares, maximo: QuantidadeDeMilitares.nullable(), cnhExigida: CategoriaCnh.nullable() })
  .refine((l) => l.maximo === null || l.maximo >= l.minimo, { path: ['maximo'], message: MSG_MAXIMO });
export type LinhaComposicao = z.infer<typeof LinhaComposicao>;

export const VersaoGuarnicao = z
  .object({
    viatura: TextoOpcional(LIMITE_VIATURA),
    tipoViatura: TextoOpcional(LIMITE_TIPO_VIATURA),
    /** O telefone da viatura (6.210.1): sem vir, fica o que está gravado. */
    telefoneFuncional: TextoOpcional(40).optional(),
    prioridade: Prioridade,
    ativa: z.boolean(),
    composicao: z.array(LinhaComposicao),
  })
  .superRefine((v, ctx) => {
    const vistas = new Set<string>();
    v.composicao.forEach((l, i) => {
      if (vistas.has(l.funcaoId)) ctx.addIssue({ code: 'custom', path: ['composicao', i, 'funcaoId'], message: 'Esta função já está na composição.' });
      vistas.add(l.funcaoId);
    });
  });
export type VersaoGuarnicao = z.infer<typeof VersaoGuarnicao>;

export const NovaGuarnicao = z.object({ nome: Nome, vigencia: Mes, versao: VersaoGuarnicao });
export type NovaGuarnicao = z.infer<typeof NovaGuarnicao>;

export const EdicaoGuarnicao = z.object({ nome: Nome.optional() });
export type EdicaoGuarnicao = z.infer<typeof EdicaoGuarnicao>;

export const NovaFuncao = z.object({ nome: Nome });
export type NovaFuncao = z.infer<typeof NovaFuncao>;

export const EdicaoFuncao = z.object({
  nome: Nome,
  /** As marcas das ocorrências (6.210.1): sem vir, ficam como estão. */
  despachaOcorrencias: z.boolean().optional(),
  chefeDaGuarnicao: z.boolean().optional(),
});
export type EdicaoFuncao = z.infer<typeof EdicaoFuncao>;

export const SituacaoGuarnicao = z.object({ ativa: z.boolean(), aPartirDe: Mes });
export type SituacaoGuarnicao = z.infer<typeof SituacaoGuarnicao>;

export type Funcao = { id: string; nome: string; unidadeSigla: string; herdada: boolean; despachaOcorrencias?: boolean; chefeDaGuarnicao?: boolean };

/** `maximo` nulo: a função sem limite (6.134) */
export type ComposicaoSalva = { funcaoId: string; funcao: string; minimo: number; maximo: number | null; cnhExigida: string | null };
export type VersaoSalva = {
  /** aaaa-mm */
  vigencia: string;
  viatura: string | null;
  tipoViatura: string | null;
  telefoneFuncional?: string | null;
  prioridade: number | null;
  ativa: boolean;
  composicao: ComposicaoSalva[];
};

export type LinhaGuarnicao = {
  /** 6.98.5: a sigla da unidade dona quando o cadastro desce para quem o lê (só leitura); nulo ou ausente no da própria unidade */
  herdadoDe?: string | null;
  /** 6.98.6: presente quando o cadastro é a adaptação de um de cima */
  adaptacao?: Adaptacao | null;
  /** 6.98.6: a sigla da unidade cuja trava deixa este cadastro próprio guardado, sem valer */
  guardadoPor?: string | null;
  /** 6.98.7: há mudança de cima por ler nesta adaptação */
  mudouEmCima?: boolean;
  id: string;
  nome: string;
  viatura: string | null;
  prioridade: number | null;
  ativa: boolean;
  /** a soma dos mínimos da composição e a dos máximos, ou nulo quando alguma função é sem limite (6.134) */
  minimo: number;
  maximo: number | null;
  /** mês da primeira versão, quando nenhuma vale ainda no mês consultado */
  aPartirDe: string | null;
};

export type FichaGuarnicao = NaFicha & {
  /** 6.98.5: a sigla da unidade dona quando o cadastro desce para quem o lê (só leitura); nulo ou ausente no da própria unidade */
  herdadoDe?: string | null;
  id: string;
  nome: string;
  /** mais recente primeiro */
  versoes: VersaoSalva[];
  /** menor mês a partir do qual todas as versões estão inativas; null se a mais recente está ativa */
  desativadaAPartirDe: string | null;
  usadaEm: { escalaId: string; escala: string; faixas: { inicio: string; fim: string }[] }[];
  /** 6.264.1: o item "Grupo e lançamento (ESE)" (o lançamento; o grupo vem pelo item de cima); nulo quando a guarnição não vai ao ESE */
  eseLancamentoId?: string | null;
  /** 6.264.1: a "Função (ESE)" marcada em cada função da guarnição; as de outro lançamento ficam guardadas e deixam de valer quando o lançamento troca */
  funcoesEse?: FuncaoDoEseDaGuarnicao[];
};
