import { queryOptions, type QueryClient } from '@tanstack/react-query';
import type { IdDoModuloComSituacao, LiberarMatricula, MatriculaLiberada, ModuloNaConfiguracao, MudarSituacao } from 'contratos';
import { pedir } from './cliente';

// 6.244.1: a situação dos módulos (Configurações › Módulos, só o administrador). Mexer nela muda o que a pessoa vê: o `eu` (`modulos`) volta a ser lido na hora, junto com a lista.
// 6.244.2: publicar ou recolher um módulo muda de onde vêm os dados dele (o real ou o espelho): as outras consultas da aba, guardadas com os dados de antes, são dadas como velhas e voltam a ser lidas.
const atualizar = async (queryClient: QueryClient) => {
  await Promise.all([queryClient.invalidateQueries({ predicate: (q) => q.queryKey[0] !== 'eu' }), queryClient.refetchQueries({ queryKey: ['eu'] })]);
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

/** Libera a matrícula. A resposta diz se ela já tem conta ativa: sem conta, a liberação é aceita e vale quando a pessoa entrar no sistema. */
export async function liberarMatricula(queryClient: QueryClient, modulo: IdDoModuloComSituacao, d: LiberarMatricula): Promise<MatriculaLiberada> {
  try {
    return await pedir<MatriculaLiberada>('POST', `/api/modulos/${modulo}/liberados`, d);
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
