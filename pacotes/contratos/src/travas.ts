// A trava do tema (6.98.2): a unidade de cima trava um assunto da configuração para as unidades de baixo. Os doze assuntos são fixos (cada um é um conjunto de rotas que gravam).
import { z } from 'zod';
import { Id } from './comum.ts';
import type { Assunto } from './estrutura.ts';

export const ASSUNTOS_DA_CONFIGURACAO = ['servicos', 'guarnicoes', 'funcoes', 'equipes', 'regras', 'ajuda', 'endereco', 'escalas', 'feriados', 'cotas', 'voluntariado', 'cronograma'] as const;
export type AssuntoDaConfiguracao = (typeof ASSUNTOS_DA_CONFIGURACAO)[number];

/** Como o assunto aparece na tela. */
export const NOME_DO_ASSUNTO_DA_CONFIGURACAO: Record<AssuntoDaConfiguracao, string> = {
  servicos: 'Serviços e turnos',
  guarnicoes: 'Guarnições',
  funcoes: 'Funções da guarnição',
  equipes: 'Equipes',
  regras: 'Regras do processo',
  ajuda: 'Textos de ajuda',
  endereco: 'Endereço da unidade',
  escalas: 'Escalas',
  feriados: 'Feriados',
  cotas: 'Cotas',
  voluntariado: 'Voluntariado',
  cronograma: 'Cronograma de instruções',
};

/** A (configuração que desce, só leitura embaixo), C que desce (cada unidade pode somar o seu) e C que não desce (cada unidade lança o seu). */
export const GRUPO_DO_ASSUNTO: Record<AssuntoDaConfiguracao, 'A' | 'C_desce' | 'C_nao_desce'> = {
  servicos: 'A', guarnicoes: 'A', funcoes: 'A', equipes: 'A', regras: 'A', ajuda: 'A', endereco: 'A',
  escalas: 'C_desce', feriados: 'C_desce',
  cotas: 'C_nao_desce', voluntariado: 'C_nao_desce', cronograma: 'C_nao_desce',
};

/** A competência da unidade que rege o assunto: quem tem a competência sobre a unidade também trava o assunto nela. Ajuda e endereço só a hierarquia trava. */
export const COMPETENCIA_DO_ASSUNTO: Record<AssuntoDaConfiguracao, Assunto | null> = {
  servicos: 'escalas', guarnicoes: 'escalas', funcoes: 'escalas', equipes: 'escalas', regras: 'escalas', ajuda: null, endereco: null,
  escalas: 'escalas', feriados: 'escalas', cotas: 'escalas', voluntariado: 'escalas', cronograma: 'instrucao',
};

/**
 * O estado de um assunto numa unidade: `travadoPor` é a trava de uma unidade acima que alcança esta (a mais alta); `travaPropria`, se a unidade a travou para as de baixo; `podeTravar`, se
 * quem pergunta pode marcar ou tirar a trava nela.
 */
export type TravaDoAssunto = { assunto: AssuntoDaConfiguracao; travadoPor: { unidadeId: string; rotulo: string } | null; travaPropria: boolean; podeTravar: boolean };

/** Travar um assunto na unidade da rota. */
export const NovaTrava = z.object({ assunto: z.enum(ASSUNTOS_DA_CONFIGURACAO, { message: 'Escolha um assunto da lista.' }), /** 6.98.6: trava de um item só (serviço, guarnição ou escala da unidade da rota); sem ele, o tema inteiro */ itemId: Id.optional() });
export type NovaTrava = z.infer<typeof NovaTrava>;

export const MSG_TRAVADO = (rotulo: string) => `Travado por ${rotulo}.`;
