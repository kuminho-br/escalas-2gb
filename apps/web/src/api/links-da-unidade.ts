import { queryOptions, type QueryClient } from '@tanstack/react-query';
import type { LinkDaUnidade, MudarLinkDaUnidade, NovoLinkDaUnidade, UnidadeParaLink } from 'contratos';
import { ErroApi, enviarFormulario, pedir } from './cliente';

/**
 * Os links da unidade (6.128), na tela inicial: os que a conta vê (a unidade dela e as de cima). Ficam guardados enquanto a aba vive, como os pessoais: ao voltar de um módulo o painel já está no lugar.
 * Se a API não responde, a faixa mostra só os pessoais (sem mensagem).
 */
export const consultaLinksDaUnidade = queryOptions({
  queryKey: ['inicio', 'links-da-unidade'],
  queryFn: () => pedir<LinkDaUnidade[]>('GET', '/api/links-da-unidade'),
  retry: false,
  gcTime: Infinity,
});

/** As unidades em que a conta cadastra link da unidade (o alcance dela). Lista vazia: a conta não cadastra, e a faixa não oferece o botão. */
export const consultaUnidadesParaLink = queryOptions({
  queryKey: ['inicio', 'links-da-unidade', 'unidades'],
  queryFn: () => pedir<UnidadeParaLink[]>('GET', '/api/links-da-unidade/unidades'),
  retry: false,
  gcTime: Infinity,
});

const aoMudar = (queryClient: QueryClient) => queryClient.invalidateQueries({ queryKey: consultaLinksDaUnidade.queryKey, exact: true });

/** Cadastra o link na unidade (JSON, ou o formulário com o PNG e a unidade); a lista se refaz pelo servidor (o link da unidade que a conta não vê, por ser de baixo, não entra nela). */
export async function criarLinkDaUnidade(queryClient: QueryClient, dados: NovoLinkDaUnidade | FormData): Promise<LinkDaUnidade> {
  const novo = dados instanceof FormData ? await enviarFormulario<LinkDaUnidade>('/api/links-da-unidade', dados) : await pedir<LinkDaUnidade>('POST', '/api/links-da-unidade', dados);
  await queryClient.cancelQueries({ queryKey: consultaLinksDaUnidade.queryKey, exact: true });
  queryClient.setQueryData(consultaLinksDaUnidade.queryKey, (lista) => (Array.isArray(lista) && lista.some((l) => l.unidadeId === novo.unidadeId) ? [...lista.filter((l) => l.id !== novo.id), novo] : lista));
  await aoMudar(queryClient);
  return novo;
}

/** Edita o link (JSON, ou o formulário com o PNG novo); o link editado ocupa o lugar dele na hora. */
export async function mudarLinkDaUnidade(queryClient: QueryClient, id: string, dados: MudarLinkDaUnidade | FormData): Promise<LinkDaUnidade> {
  const mudado = dados instanceof FormData ? await enviarFormulario<LinkDaUnidade>(`/api/links-da-unidade/${id}`, dados, 'PUT') : await pedir<LinkDaUnidade>('PUT', `/api/links-da-unidade/${id}`, dados);
  queryClient.setQueryData(consultaLinksDaUnidade.queryKey, (lista) => (Array.isArray(lista) ? lista.map((l) => (l.id === id ? mudado : l)) : lista));
  await aoMudar(queryClient);
  return mudado;
}

/** Retira o link na hora; se a gravação falhar, ele volta para o lugar e o erro sobe. Um link que já não existe (retirado por outra pessoa) não é erro. */
export async function tirarLinkDaUnidade(queryClient: QueryClient, id: string): Promise<void> {
  await queryClient.cancelQueries({ queryKey: consultaLinksDaUnidade.queryKey, exact: true });
  const antes = queryClient.getQueryData(consultaLinksDaUnidade.queryKey) ?? [];
  queryClient.setQueryData(consultaLinksDaUnidade.queryKey, (lista) => lista?.filter((l) => l.id !== id));
  try {
    await pedir<void>('DELETE', `/api/links-da-unidade/${id}`);
  } catch (e) {
    if (!(e instanceof ErroApi && e.status === 404)) {
      // volta este, sem desfazer o que mudou nos outros enquanto isso
      queryClient.setQueryData(consultaLinksDaUnidade.queryKey, (agora = []) => [...antes.filter((l) => l.id === id || agora.some((a) => a.id === l.id)), ...agora.filter((a) => !antes.some((l) => l.id === a.id))]);
      throw e;
    }
  } finally {
    void aoMudar(queryClient);
  }
}
