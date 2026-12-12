import type { CSSProperties } from 'react';

/** O estado de um grupo da tela inicial na chegada pela animação do login: escondido até o pouso, entrando, ou (sem animação) sem marca nenhuma. */
export type Chegada = 'entrando' | 'escondida' | undefined;

/**
 * Quanto cada grupo espera, contado do pouso da câmera na foto, para entrar (6.102.10, spec da tela inicial v4, seção 3). A saudação e a busca entram no pouso, sem atraso.
 * A duração de cada entrada não muda (estilo.css).
 */
export const ATRASO_DA_CHEGADA = {
  avisos: 150,
  proximos: 300,
  links: 450,
  /** a primeira carta de módulo; cada uma das outras entra `PASSO_DAS_CARTAS` depois da anterior */
  cartas: 450,
  /** as missões e as publicações, a gestão à vista e o rodapé */
  resto: 450,
} as const;
export const PASSO_DAS_CARTAS = 135;

/** O atraso de um grupo, na variável que o estilo.css lê. Sem a chegada pela animação (`undefined`), o grupo não leva atraso nenhum. */
export const atrasoDaChegada = (ms: number, chegada: Chegada): CSSProperties | undefined => (chegada ? ({ '--atraso-da-chegada': `${ms}ms` } as CSSProperties) : undefined);
