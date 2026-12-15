import { z } from 'zod';

// 6.91: o botão de ajuda das telas de escalas (e, desde a 6.205, a do quiz). A lista de chaves é fixa; os textos são de cada unidade (herdam de cima) e o sistema traz um texto inicial.
/** A tela ou a função que cada texto explica. O "dar função arrastando" não tem chave: a ajuda da Escala do mês e a do Efetivo por dia o explicam. */
export const CHAVES_DE_AJUDA = [
  'grade',
  'escala-do-mes',
  'efetivo-por-dia',
  'oficiais',
  'voluntariado',
  'cotas',
  'militares',
  'turnos',
  'escalas',
  'feriados',
  'configuracoes-da-escala',
  'permutas',
  'lote',
  'pre-escala',
  'quiz',
  'ocorrencias',
] as const;
export type ChaveDeAjuda = (typeof CHAVES_DE_AJUDA)[number];

export const ROTULO_DA_AJUDA: Record<ChaveDeAjuda, string> = {
  grade: 'Grade geral',
  'escala-do-mes': 'Escala do mês',
  'efetivo-por-dia': 'Efetivo do dia',
  oficiais: 'Escala dos oficiais',
  voluntariado: 'Voluntariado',
  cotas: 'Cotas',
  militares: 'Militares',
  turnos: 'Turnos',
  escalas: 'Escalas',
  feriados: 'Feriados',
  'configuracoes-da-escala': 'Configurações da escala',
  permutas: 'Permutas',
  lote: 'Escalar e remover em lote',
  'pre-escala': 'Pré-escala',
  quiz: 'Quiz da instrução',
  ocorrencias: 'Ocorrências',
};

export const ChaveDeAjudaEsquema = z.enum(CHAVES_DE_AJUDA);
export const LIMITE_DO_TEXTO_DE_AJUDA = 4000;

/** O texto em vigor de uma chave numa unidade: o inicial do sistema, o herdado de uma unidade de cima (`deQuem`) ou o da própria unidade. */
export type TextoDeAjuda = { chave: ChaveDeAjuda; rotulo: string; texto: string; origem: 'inicial' | 'herdada' | 'propria'; deQuem: { id: string; sigla: string } | null };

/** Texto simples: linhas em branco separam parágrafos, e cada linha começando com "1.", "2." ou "- " é um item. Nada de HTML nem de Markdown. */
export const NovoTextoDeAjuda = z.object({
  texto: z.string({ message: 'Escreva o texto da ajuda.' }).trim().min(1, 'Escreva o texto da ajuda.').max(LIMITE_DO_TEXTO_DE_AJUDA, `O texto passa de ${LIMITE_DO_TEXTO_DE_AJUDA} caracteres.`),
});
export type NovoTextoDeAjuda = z.infer<typeof NovoTextoDeAjuda>;
