// O oficial de outra unidade na escala dos oficiais (6.313.2, spec 2.4): o gestor o traz por um vínculo próprio (`oficiais_externo`), com início e, se quiser, fim. Ele aparece só na escala dos oficiais;
// a lotação dele não muda. Não é o `vinculo_externo` das praças (externos.ts): são dois vínculos diferentes.
import { z } from 'zod';
import { Data, Id } from './comum.ts';

/** Até onde vai a observação do vínculo. */
export const LIMITE_DA_OBSERVACAO = 200;
const Observacao = z.string().trim().max(LIMITE_DA_OBSERVACAO, `Use no máximo ${LIMITE_DA_OBSERVACAO} caracteres.`).nullable();

/** Trazer um oficial para a escala dos oficiais (a escala vem na rota): `ate` ausente ou nulo é "até alguém tirar". */
export const NovoOficialExterno = z.object({ militarId: Id, desde: Data, ate: Data.nullable().optional(), observacao: Observacao.optional() });
export type NovoOficialExterno = z.infer<typeof NovoOficialExterno>;

/** Mudar o vínculo: só o que vem no corpo muda (a tela muda o fim). */
export const MudarOficialExterno = z
  .object({ desde: Data.optional(), ate: Data.nullable().optional(), observacao: Observacao.optional() })
  .refine((c) => c.desde !== undefined || c.ate !== undefined || c.observacao !== undefined, 'Diga o que mudar.');
export type MudarOficialExterno = z.infer<typeof MudarOficialExterno>;

/** Um oficial de outra unidade na escala dos oficiais: o vínculo, quem é, de onde é (`lotacao`, a de hoje ou a mais recente) e o período (`ate` null: até alguém tirar). */
export type OficialExterno = { vinculoId: string; militarId: string; posto: string; nomeGuerra: string; matricula: string; lotacao: string; desde: string; ate: string | null; observacao: string | null };
