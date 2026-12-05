import { queryOptions, type QueryClient } from '@tanstack/react-query';
import type { MilitarExterno, MudarPeriodoDoExterno } from 'contratos';
import { pedir } from './cliente';

/** Os militares de outras unidades na escala da unidade, vigentes ou por começar (6.36; 6.96: a aba "De outras unidades" de Militares; 6.121). */
export const consultaExternos = (unidadeId: string) =>
  queryOptions({ queryKey: ['externos', unidadeId], queryFn: () => pedir<MilitarExterno[]>('GET', `/api/unidades/${unidadeId}/externos`) });

/** Depois de trazer, mudar o período ou tirar um externo: a lista dos externos, a lista de Militares, a Grade e as escolhas de militar de uma vaga voltam a buscar. */
function atualizarExternos(queryClient: QueryClient) {
  for (const queryKey of [['externos'], ['militares'], ['candidatos'], ['grade']]) void queryClient.invalidateQueries({ queryKey });
}

/** Quem escala na unidade traz um militar de outra unidade para a escala de `unidadeId`: ele passa a poder ser escalado à mão em qualquer serviço daqui, até alguém tirar. */
export async function trazerExterno(queryClient: QueryClient, unidadeId: string, militarId: string): Promise<MilitarExterno> {
  const externo = await pedir<MilitarExterno>('POST', `/api/unidades/${unidadeId}/externos`, { militarId });
  atualizarExternos(queryClient);
  return externo;
}

/** Muda o "desde" e o "até" do vínculo (6.121): só a visibilidade muda; os serviços lançados ficam. */
export async function mudarPeriodoDoExterno(queryClient: QueryClient, unidadeId: string, vinculoId: string, periodo: MudarPeriodoDoExterno): Promise<MilitarExterno> {
  const externo = await pedir<MilitarExterno>('PATCH', `/api/unidades/${unidadeId}/externos/${vinculoId}`, periodo);
  atualizarExternos(queryClient);
  return externo;
}

/** Tira o vínculo: os serviços já lançados ficam. */
export async function tirarExterno(queryClient: QueryClient, unidadeId: string, vinculoId: string): Promise<void> {
  await pedir<null>('DELETE', `/api/unidades/${unidadeId}/externos/${vinculoId}`);
  atualizarExternos(queryClient);
}
