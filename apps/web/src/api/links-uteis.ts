import { queryOptions, type QueryClient } from '@tanstack/react-query';
import type { LinkUtil, NovoLink } from 'contratos';
import { ErroApi, enviarFormulario, pedir } from './cliente';

/**
 * Os links úteis da pessoa (6.102.3), na tela inicial. Ficam guardados enquanto a aba vive (sair do sistema limpa tudo): ao voltar de um módulo, o painel já está no lugar e a tela não pula.
 */
export const consultaLinks = queryOptions({
  queryKey: ['inicio', 'links'],
  queryFn: () => pedir<LinkUtil[]>('GET', '/api/eu/links'),
  retry: false,
  gcTime: Infinity,
});

/** Cria um link (JSON, ou o formulário com o PNG); o novo entra no fim da lista na hora. */
export async function criarLink(queryClient: QueryClient, dados: NovoLink | FormData): Promise<LinkUtil> {
  const novo = dados instanceof FormData ? await enviarFormulario<LinkUtil>('/api/eu/links', dados) : await pedir<LinkUtil>('POST', '/api/eu/links', dados);
  await queryClient.cancelQueries({ queryKey: consultaLinks.queryKey });
  queryClient.setQueryData(consultaLinks.queryKey, (lista) => (Array.isArray(lista) ? [...lista.filter((l) => l.id !== novo.id), novo] : lista));
  void queryClient.invalidateQueries({ queryKey: consultaLinks.queryKey });
  return novo;
}

/** Tira o link na hora; se a gravação falhar, ele volta para o lugar e o erro sobe. Um link que já não existe (tirado em outro aparelho) não é erro. */
export async function tirarLink(queryClient: QueryClient, id: string): Promise<void> {
  await queryClient.cancelQueries({ queryKey: consultaLinks.queryKey });
  const antes = queryClient.getQueryData(consultaLinks.queryKey) ?? [];
  queryClient.setQueryData(consultaLinks.queryKey, (lista) => lista?.filter((l) => l.id !== id));
  try {
    await pedir<void>('DELETE', `/api/eu/links/${id}`);
  } catch (e) {
    if (!(e instanceof ErroApi && e.status === 404)) {
      // volta este, sem desfazer o que mudou nos outros enquanto isso
      queryClient.setQueryData(consultaLinks.queryKey, (agora = []) => [...antes.filter((l) => l.id === id || agora.some((a) => a.id === l.id)), ...agora.filter((a) => !antes.some((l) => l.id === a.id))]);
      throw e;
    }
  } finally {
    void queryClient.invalidateQueries({ queryKey: consultaLinks.queryKey });
  }
}
