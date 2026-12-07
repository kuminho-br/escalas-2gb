import { queryOptions } from '@tanstack/react-query';
import type { AlteracaoDeCompetencia, AlteracaoDeTipoDeUnidade, CompetenciaDaUnidade, ListaDeCompetencias, NovaCompetencia, AlteracaoDeUnidade, EfeitoDeMover, EnderecoDaUnidade, EnderecoDaUnidadeNaTela, NoDaArvore, NovaUnidade, NovoTipoDeUnidade, TipoDeUnidadeComUso } from 'contratos';
import { enviarFormulario, pedir } from './cliente';

/** A árvore de unidades a partir de `raiz`; sem ela, a API devolve a mais alta em que a pessoa tem nível de acesso. */
export const consultaEstrutura = (raiz?: string) =>
  queryOptions({ queryKey: ['estrutura', raiz ?? 'automatica'], queryFn: () => pedir<NoDaArvore>('GET', raiz ? `/api/estrutura?raiz=${raiz}` : '/api/estrutura') });

export const criarUnidade = (d: NovaUnidade) => pedir<NoDaArvore>('POST', '/api/unidades', d);
/** Renomeia (sigla, nome e tipo) e move (`maeId`, a unidade de cima nova). */
export const alterarUnidade = (id: string, d: AlteracaoDeUnidade) => pedir<NoDaArvore>('PATCH', `/api/unidades/${id}`, d);
export const extinguirUnidade = (id: string, ate: string) => pedir<{ id: string; ate: string }>('POST', `/api/unidades/${id}/extinguir`, { ate });
export const excluirUnidade = (id: string) => pedir<null>('DELETE', `/api/unidades/${id}`);
/** O aviso antes de mover: o que muda para quem alcança a unidade, o que ela herda e quem passa a ser irmã dela. */
export const consultaEfeitoDeMover = (id: string, maeId: string) =>
  queryOptions({ queryKey: ['estrutura', 'efeito', id, maeId], queryFn: () => pedir<EfeitoDeMover>('GET', `/api/unidades/${id}/efeito-de-mover?maeId=${maeId}`), staleTime: 0, gcTime: 0 });

/** Os tipos de unidade (qualquer conta lê): o nome de cada tipo e, para o administrador, quantas unidades usam. */
export const consultaTiposDeUnidade = queryOptions({ queryKey: ['tipos-de-unidade'], queryFn: () => pedir<TipoDeUnidadeComUso[]>('GET', '/api/tipos-de-unidade') });
export const criarTipoDeUnidade = (d: NovoTipoDeUnidade) => pedir<TipoDeUnidadeComUso>('POST', '/api/tipos-de-unidade', d);
export const alterarTipoDeUnidade = (id: string, d: AlteracaoDeTipoDeUnidade) => pedir<TipoDeUnidadeComUso>('PATCH', `/api/tipos-de-unidade/${id}`, d);
export const excluirTipoDeUnidade = (id: string) => pedir<null>('DELETE', `/api/tipos-de-unidade/${id}`);

/** O endereço da unidade (6.87): o próprio e o que vale (o da unidade de cima mais próxima, se ela não tem). */
export const consultaEnderecoDaUnidade = (id: string) => queryOptions({ queryKey: ['estrutura', 'endereco', id], queryFn: () => pedir<EnderecoDaUnidadeNaTela>('GET', `/api/unidades/${id}/endereco`), staleTime: 0 });
export const gravarEnderecoDaUnidade = (id: string, d: EnderecoDaUnidade) => pedir<EnderecoDaUnidadeNaTela>('PUT', `/api/unidades/${id}/endereco`, d);
export const tirarEnderecoDaUnidade = (id: string) => pedir<EnderecoDaUnidadeNaTela>('DELETE', `/api/unidades/${id}/endereco`);

/** As competências da unidade (6.93): as próprias e as das unidades de baixo, e se quem olha pode mudá-las. */
export const consultaCompetencias = (unidadeId: string) =>
  queryOptions({ queryKey: ['estrutura', 'competencias', unidadeId], queryFn: () => pedir<ListaDeCompetencias>('GET', `/api/unidades/${unidadeId}/competencias`), staleTime: 0 });
export const criarCompetencia = (unidadeId: string, d: NovaCompetencia) => pedir<CompetenciaDaUnidade>('POST', `/api/unidades/${unidadeId}/competencias`, d);
export const alterarCompetencia = (id: string, d: AlteracaoDeCompetencia) => pedir<CompetenciaDaUnidade>('PATCH', `/api/competencias/${id}`, d);
export const excluirCompetencia = (id: string) => pedir<null>('DELETE', `/api/competencias/${id}`);

/** A planilha da Estrutura (6.124): a prévia (sem gravar) ou a carga (tudo ou nada); o arquivo vai no formulário. */
export function enviarPlanilhaDaEstrutura<T>(arquivo: File, gravar: boolean): Promise<T> {
  const corpo = new FormData();
  corpo.append('arquivo', arquivo);
  return enviarFormulario<T>(gravar ? '/api/estrutura/planilha' : '/api/estrutura/planilha/previa', corpo);
}
