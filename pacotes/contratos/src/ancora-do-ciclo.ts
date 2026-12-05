// A âncora do ciclo do Pronto (6.111): "a equipe da posição P trabalha no dia D". A unidade marca uma vez, e as de baixo a seguem, com a trava do assunto das equipes.
import { z } from 'zod';
import { Data } from './comum.ts';

export const NovaAncora = z.object({ posicao: z.number().int().min(1, 'Escolha a equipe.').max(8, 'Escolha a equipe.'), data: Data });
export type NovaAncora = z.infer<typeof NovaAncora>;

/**
 * A âncora como a tela das equipes a mostra, no mês atual. `propria`: a mais nova marcada nesta unidade; `vale`: a que a pré-escala usa, a própria ou a de uma unidade de cima, com o rótulo dela e o
 * nome da equipe; `cicloDiferente`: há âncora, mas nenhuma serve a esta unidade (o ciclo dela é outro). `equipes`: as do ciclo desta unidade, para escolher.
 */
export type AncoraDoCiclo = {
  propria: { posicao: number; data: string } | null;
  vale: { posicao: number; data: string; unidadeId: string; unidade: string; equipe: string } | null;
  cicloDiferente: boolean;
  equipes: { posicao: number; nome: string }[];
};
