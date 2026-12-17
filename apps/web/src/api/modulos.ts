import { queryOptions, type QueryClient } from '@tanstack/react-query';
import type { IdDoModuloComSituacao, LiberarMatricula, ModuloNaConfiguracao, MudarSituacao } from 'contratos';
import { pedir } from './cliente';

// 6.244.1: a situação dos módulos (Configurações › Módulos, só o administrador). Mexer nela muda o que a pessoa vê: o `eu` (`modulos`) volta a ser lido na hora, junto com a lista.
const atualizar = async (queryClient: QueryClient) => {
  await Promise.all([queryClient.invalidateQueries({ queryKey: ['modulos'] }), queryClient.refetchQueries({ queryKey: ['eu'] })]);
};

/** A situação de cada módulo e quem está liberado. Sempre busca de novo. */
export const consultaModulos = queryOptions({ queryKey: ['modulos'], queryFn: () => pedir<ModuloNaConfiguracao[]>('GET', '/api/modulos'), staleTime: 0, gcTime: 0 });

export async function mudarSituacao(queryClient: QueryClient, modulo: IdDoModuloComSituacao, d: MudarSituacao): Promise<void> {
  try {
    await pedir('PUT', `/api/modulos/${modulo}/situacao`, d);
  } finally {
    await atualizar(queryClient);
  }
}

export async function liberarMatricula(queryClient: QueryClient, modulo: IdDoModuloComSituacao, d: LiberarMatricula): Promise<void> {
  try {
    await pedir('POST', `/api/modulos/${modulo}/liberados`, d);
  } finally {
    await atualizar(queryClient);
  }
}

export async function tirarLiberacao(queryClient: QueryClient, modulo: IdDoModuloComSituacao, militarId: string): Promise<void> {
  try {
    await pedir('DELETE', `/api/modulos/${modulo}/liberados/${militarId}`);
  } finally {
    await atualizar(queryClient);
  }
}
