import { queryOptions, type QueryClient } from '@tanstack/react-query';
import type { Acompanhamento, CandidatosDaEnquete, EditarEnquete, EnqueteNaLista, MinhaEnquete, NovaEnquete, NovoVoto } from 'contratos';
import { baixarPorGet, buscar, ErroApi, pedir } from './cliente';

/** A enquete dos destaques da pessoa (6.122). Só no sistema real; sem resposta (ou 404), não há carta. */
export const consultaMinhaEnquete = queryOptions({ queryKey: ['enquete', 'minha'], queryFn: () => pedir<MinhaEnquete>('GET', '/api/enquetes/minha'), staleTime: 30_000, retry: false });

export type EstadoDaCartaDaEnquete = 'pendente' | 'votado' | 'oficial';

/** A carta no mosaico: o votante sem voto a vê pendente, com voto a vê votada, e some para ele no encerramento; o oficial acompanha. Sem enquete, nada. */
export function estadoDaCarta(m: MinhaEnquete | undefined): EstadoDaCartaDaEnquete | null {
  if (!m?.enquete) return null;
  if (m.papel === 'oficial') return 'oficial';
  if (m.enquete.encerrada) return null;
  return m.meuVoto ? 'votado' : 'pendente';
}

export const consultaCandidatos = (enqueteId: string) => queryOptions({ queryKey: ['enquete', enqueteId, 'candidatos'], queryFn: () => pedir<CandidatosDaEnquete>('GET', `/api/enquetes/${enqueteId}/candidatos`), staleTime: 30_000 });

/** O voto, de uma vez; volta a enquete da pessoa, já com ele. */
export const votar = (enqueteId: string, votos: NovoVoto['votos']) => pedir<NonNullable<MinhaEnquete>>('POST', `/api/enquetes/${enqueteId}/voto`, { votos });

/** Ao vivo: de 30 em 30 segundos com a tela à vista (6.213: era de 5 em 5, e a participação da tropa não precisa de mais). Cada visita começa do zero (é a primeira resposta dela que diz de onde a tela anda). O 403 de quem não é oficial não se repete. */
export const consultaAcompanhamento = (enqueteId: string) =>
  queryOptions({
    queryKey: ['enquete', enqueteId, 'acompanhamento'],
    queryFn: () => pedir<Acompanhamento>('GET', `/api/enquetes/${enqueteId}/acompanhamento`),
    refetchInterval: (q) => (q.state.error instanceof ErroApi && q.state.error.status === 403 ? false : 30_000),
    refetchIntervalInBackground: false,
    gcTime: 0,
    retry: false,
  });

/** O relatório da enquete em PDF (6.233): o servidor o monta para quem vê o acompanhamento (403 para os outros) e o arquivo desce com o nome dado. */
export const baixarRelatorioDaEnquete = (enqueteId: string, nome: string) => baixarPorGet(`/api/enquetes/${enqueteId}/relatorio`, nome);

/** A marca do visto: o último voto mostrado, sem esperar resposta; vai mesmo se a página fechar logo depois. Falhar não muda nada na tela. */
export function marcarVisto(enqueteId: string, ateOrdem: number): void {
  void buscar(`/api/enquetes/${enqueteId}/visto`, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ateOrdem }), keepalive: true }).catch(() => {});
}

/** O cadastro (só o administrador). */
export const consultaEnquetes = queryOptions({ queryKey: ['enquetes'], queryFn: () => pedir<EnqueteNaLista[]>('GET', '/api/enquetes'), retry: false });
export const criarEnquete = (corpo: NovaEnquete) => pedir<{ id: string }>('POST', '/api/enquetes', corpo);
/** A edição geral (6.123): sem voto, tudo muda; com voto, só o título e o prazo (o servidor responde 409 se vier outra coisa). */
export const editarEnquete = (id: string, corpo: EditarEnquete) => pedir<EnqueteNaLista>('PUT', `/api/enquetes/${id}`, corpo);
/** Exclui a enquete com tudo (só o administrador; 6.123): as categorias e os votos, inclusive os confirmados, vão junto. */
export const excluirEnquete = (id: string) => pedir<null>('DELETE', `/api/enquetes/${id}`);

/** Depois de criar, editar ou excluir: a lista e a carta da tela inicial voltam a buscar. */
export function atualizarEnquetes(queryClient: QueryClient): void {
  void queryClient.invalidateQueries({ queryKey: consultaEnquetes.queryKey });
  void queryClient.invalidateQueries({ queryKey: ['enquete'] });
}
