// O militar externo (6.33): de outra unidade, trazido pelo gestor para tirar serviço extra na escala daqui. Guardado em `vinculo_externo`.
import { z } from 'zod';
import { Data, Id } from './comum.ts';

/** Trazer um militar para a escala da unidade (a unidade vem na rota). */
export const NovoExterno = z.object({ militarId: Id });
export type NovoExterno = z.infer<typeof NovoExterno>;

/** Mudar o período do vínculo (6.121): o "desde" e o "até" vão para qualquer dia, inclusive no passado; `ate` null é "até alguém tirar". O vínculo só muda a visibilidade. */
export const MudarPeriodoDoExterno = z.object({ desde: Data, ate: Data.nullable() });
export type MudarPeriodoDoExterno = z.infer<typeof MudarPeriodoDoExterno>;

/** Um militar externo na unidade: o vínculo, quem é, de onde ele é (`lotacao`) e o período em que está na escala daqui (`ate` null: até alguém tirar). */
export type MilitarExterno = { vinculoId: string; militarId: string; posto: string; nomeGuerra: string; matricula: string; lotacao: string; desde: string; ate: string | null };
