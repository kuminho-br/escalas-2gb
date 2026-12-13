import { queryOptions, type QueryClient } from '@tanstack/react-query';
import type { AlcanceDaMissao, FiltroDasMissoes, MinhasMissoes, MissaoAutomatica, MissaoEnviada, MissoesParaMim, MudarMissao, NovaMissao, PessoaDoAlcance } from 'contratos';
import { pedir } from './cliente';

/** As missões cadastradas que a pessoa recebeu (6.102.4). Guardadas enquanto a aba vive: ao voltar de um módulo, o painel já está no lugar. */
export const consultaMissoes = queryOptions({ queryKey: ['missoes', 'minhas'], queryFn: () => pedir<MinhasMissoes>('GET', '/api/missoes'), retry: false, gcTime: Infinity });

/** As que o sistema junta sozinho, para a unidade de trabalho: à parte, porque montar o mês das escalas demora mais. */
export const consultaMissoesAutomaticas = (unidadeId: string) =>
  queryOptions({
    queryKey: ['missoes', 'automaticas', unidadeId],
    queryFn: () => pedir<MissaoAutomatica[]>('GET', `/api/missoes/automaticas?unidade=${encodeURIComponent(unidadeId)}`),
    retry: false,
    gcTime: Infinity,
  });

/** A tela de Missões, aba "Para mim" (6.183.1): as da situação e do período pedidos, com as contagens das quatro situações. */
export const consultaMissoesParaMim = (filtro: FiltroDasMissoes) =>
  queryOptions({
    queryKey: ['missoes', 'todas', filtro.situacao, filtro.periodo],
    queryFn: () => pedir<MissoesParaMim>('GET', `/api/missoes/todas?situacao=${filtro.situacao}&periodo=${filtro.periodo}`),
    retry: false,
  });

const doMilitar = (militarId?: string) => (militarId ? { militarId } : {});
export const marcarMissao = (id: string, militarId?: string) => pedir<void>('POST', `/api/missoes/${id}/cumprir`, doMilitar(militarId));
export const desmarcarMissao = (id: string, militarId?: string) => pedir<void>('POST', `/api/missoes/${id}/desmarcar`, doMilitar(militarId));

/** As que a pessoa cadastrou, para acompanhar (a tela "Missões que cadastrei"). */
export const consultaMissoesEnviadas = queryOptions({ queryKey: ['missoes', 'enviadas'], queryFn: () => pedir<MissaoEnviada[]>('GET', '/api/missoes/enviadas'), retry: false });
/** Onde a pessoa pode mandar missão: as unidades e as equipes do alcance. */
export const consultaAlcanceDaMissao = queryOptions({ queryKey: ['missoes', 'alcance'], queryFn: () => pedir<AlcanceDaMissao>('GET', '/api/missoes/alcance'), staleTime: 60_000 });
/** Os militares do alcance, a partir de 3 letras. */
export const consultaPessoasDoAlcance = (busca: string) =>
  queryOptions({
    queryKey: ['missoes', 'pessoas', busca],
    queryFn: () => pedir<PessoaDoAlcance[]>('GET', `/api/missoes/alcance/militares?busca=${encodeURIComponent(busca)}`),
    enabled: busca.length >= 3,
    staleTime: 30_000,
  });

export const cadastrarMissao = (corpo: NovaMissao) => pedir<{ id: string; destinatarios: number }>('POST', '/api/missoes', corpo);
export const mudarMissao = (id: string, corpo: MudarMissao) => pedir<void>('PATCH', `/api/missoes/${id}`, corpo);
export const cancelarMissao = (id: string) => pedir<void>('POST', `/api/missoes/${id}/cancelar`);
export const tirarDestinatario = (id: string, militarId: string) => pedir<void>('POST', `/api/missoes/${id}/destinatarios/${militarId}/tirar`);

/** Depois de qualquer gravação (e de uma recusa: a lista pode ter mudado), as listas voltam a buscar. */
export const atualizarMissoes = (queryClient: QueryClient) => queryClient.invalidateQueries({ queryKey: ['missoes'] });
