import { queryOptions, type QueryClient } from '@tanstack/react-query';
import type { ListaDePublicacoes, MudarPublicacao, NovaPublicacao, OrigemNoMural, PublicacaoAberta } from 'contratos';
import { buscar, enviarArquivo, ErroApi, pedir } from './cliente';
import { textoDasOrigens } from './mural';

/** As publicações que a pessoa vê (6.102.5), as mais novas primeiro; a tela inicial pede 4, a tela "Publicações", até 100. Guardadas enquanto a aba vive: ao voltar, o painel já está no lugar. */
export const consultaPublicacoes = (limite: number, origens?: OrigemNoMural[]) =>
  queryOptions({ queryKey: ['publicacoes', 'lista', limite, origens ? textoDasOrigens(origens) : 'da-conta'], queryFn: () => pedir<ListaDePublicacoes>('GET', `/api/publicacoes?limite=${limite}${origens ? `&origem=${textoDasOrigens(origens)}` : ''}`), retry: false, gcTime: Infinity });

export const consultaPublicacao = (endereco: string) => queryOptions({ queryKey: ['publicacoes', 'aberta', endereco], queryFn: () => pedir<PublicacaoAberta>('GET', `/api/publicacoes/${encodeURIComponent(endereco)}`), retry: false });

/** A capa como arquivo, para o Laboratório (a imagem direta não leva o cabeçalho do modo). */
export const consultaCapa = (id: string) =>
  queryOptions({
    queryKey: ['publicacoes', 'capa', id],
    queryFn: async () => {
      const r = await buscar(`/api/publicacoes/${id}/capa`, { credentials: 'include' });
      if (!r.ok) throw new ErroApi('Não deu para carregar a capa.', r.status);
      return r.blob();
    },
    retry: false,
    staleTime: 300_000,
  });

export const publicar = (dados: NovaPublicacao) => pedir<{ id: string; endereco: string }>('POST', '/api/publicacoes', dados);
export const mudarPublicacao = (id: string, dados: MudarPublicacao) => pedir<void>('PATCH', `/api/publicacoes/${id}`, dados);
export const retirarPublicacao = (id: string) => pedir<void>('POST', `/api/publicacoes/${id}/retirar`);
export const marcarAberta = (id: string) => pedir<void>('POST', `/api/publicacoes/${id}/aberta`);
export const enviarCapa = (id: string, arquivo: File) => enviarArquivo<void>(`/api/publicacoes/${id}/capa`, arquivo);
export const enviarAnexo = (id: string, arquivo: File) => enviarArquivo<void>(`/api/publicacoes/${id}/anexo`, arquivo);

/** Depois de publicar, alterar, retirar ou abrir: as listas e a aberta voltam a buscar. */
export const atualizarPublicacoes = (queryClient: QueryClient) => queryClient.invalidateQueries({ queryKey: ['publicacoes'] });
