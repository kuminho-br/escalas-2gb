// A função do adjunto de dia, por unidade (6.284): vive nas Configurações da escala, herdada da unidade de cima mais próxima que tenha escolhido. Antes morava nas Instruções.
import { z } from 'zod';
import { Id } from './comum.ts';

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
