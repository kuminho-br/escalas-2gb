import { queryOptions } from '@tanstack/react-query';
import type { AgrupamentoDaGrade, DocumentoNoHistorico, EfetivoDaCorporacao, EscalaDoMes, EscalaVisivel, GradeDoMes, LinhaDaGrade, MinhaEscala, PainelDoDiaVisto, PedidoDeDocumento, ProximosServicos } from 'contratos';
import { abrirPorGet, baixarPorGet, pedir } from './cliente';

/** Os serviços da própria conta no mês, nas escalas que já saíram do rascunho (7.3.1), com quem compõe cada guarnição. */
export const consultaMinhaEscala = (mes: string) => queryOptions({ queryKey: ['minha-escala', mes], queryFn: () => pedir<MinhaEscala>('GET', `/api/eu/escala/${mes}`) });

/** Os próximos serviços da conta (os que ainda não acabaram), atravessando o mês, para a tela inicial (6.55). Sem nova tentativa: a área some se a API não responde (404 de conta que não é de militar, ou erro). */
export const consultaProximosServicos = () => queryOptions({ queryKey: ['proximos-servicos'], queryFn: () => pedir<ProximosServicos>('GET', '/api/eu/proximos-servicos'), retry: false });

/** As escalas do mês que a conta pode ver (a prévia da unidade e das de baixo; a publicada, de toda a corporação). */
export const consultaEscalasVisiveis = (mes: string) => queryOptions({ queryKey: ['escalas-visiveis', mes], queryFn: () => pedir<EscalaVisivel[]>('GET', `/api/visualizacao/escalas/${mes}`) });

/** A escala do mês só para leitura; 404 se ela deixou de estar aberta para a conta. */
/** 6.98.4: `unidadeId` vem da lista (`EscalaVisivel.unidadeId`); sem ela, o mês é o da dona da escala. */
export const consultaEscalaEmLeitura = (escalaId: string, unidadeId: string | undefined, mes: string) =>
  queryOptions({ queryKey: ['escala-em-leitura', escalaId, unidadeId ?? null, mes], queryFn: () => pedir<EscalaDoMes>('GET', `/api/visualizacao/escalas/${escalaId}/mes/${mes}${unidadeId ? `?unidade=${unidadeId}` : ''}`), retry: false });

/** O efetivo do dia de serviço da unidade (6.158): o que a conta pode ver das escalas dela, por turno, guarnição e função. */
export const consultaEfetivoDaCorporacao = (unidadeId: string, dia: string) =>
  queryOptions({ queryKey: ['efetivo-da-corporacao', unidadeId, dia], queryFn: () => pedir<EfetivoDaCorporacao>('GET', `/api/visualizacao/unidades/${unidadeId}/efetivo/${dia}`) });

/** A Grade da unidade no mês só com o que a conta pode ver (6.159): a prévia marcada, o rascunho fora, sem saldo, choque, permuta e as contas do voluntariado. `deBaixo`: "Unidades subordinadas". */
export const consultaGradeDaCorporacao = (unidadeId: string, mes: string, deBaixo: AgrupamentoDaGrade | null = null) =>
  queryOptions({ queryKey: ['grade-da-corporacao', unidadeId, mes, deBaixo], queryFn: () => pedir<GradeDoMes>('GET', `/api/visualizacao/unidades/${unidadeId}/grade/${mes}${deBaixo ? `?abaixo=1&agrupar=${deBaixo}` : ''}`) });

/** Quem não está no mês da Grade da Visualização, pelo nome de guerra ou pela matrícula (6.159), com o mesmo filtro do que a conta vê. */
export const consultaBuscaNaGradeDaCorporacao = (unidadeId: string, mes: string, texto: string) =>
  queryOptions({
    queryKey: ['grade-da-corporacao', 'busca', unidadeId, mes, texto],
    queryFn: () => pedir<LinhaDaGrade[]>('GET', `/api/visualizacao/unidades/${unidadeId}/grade/${mes}/busca?texto=${encodeURIComponent(texto)}`),
  });

/** O dia de um militar na Grade da Visualização (6.159): o militar, se está afastado (sem o tipo) e os serviços que a conta pode ver. */
export const consultaPainelDoDiaVisto = (unidadeId: string, militarId: string, data: string) =>
  queryOptions({
    queryKey: ['grade-da-corporacao', 'dia', unidadeId, militarId, data],
    queryFn: () => pedir<PainelDoDiaVisto>('GET', `/api/visualizacao/unidades/${unidadeId}/grade/${data.slice(0, 7)}/militares/${militarId}/dias/${data}`),
  });

/** Gera o documento em PDF no servidor (6.161) e o guarda no histórico da unidade. */
export const gerarDocumento = (p: PedidoDeDocumento) => pedir<DocumentoNoHistorico>('POST', '/api/visualizacao/documentos', p);

/** Os documentos gerados da unidade que a conta pode ver, do mais novo para o mais velho (6.161). */
export const consultaHistoricoDeDocumentos = (unidadeId: string) =>
  queryOptions({ queryKey: ['documentos', unidadeId], queryFn: () => pedir<DocumentoNoHistorico[]>('GET', `/api/visualizacao/unidades/${unidadeId}/documentos`) });

/** Baixa o PDF de um documento gerado. */
export const baixarDocumento = (id: string, nome: string) => baixarPorGet(`/api/visualizacao/documentos/${id}/pdf`, nome);

/** Abre o PDF de um documento gerado numa aba nova (a busca da tela inicial, 6.102.8). */
export const abrirDocumento = (id: string) => abrirPorGet(`/api/visualizacao/documentos/${id}/pdf`);
