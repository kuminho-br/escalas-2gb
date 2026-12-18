import { queryOptions } from '@tanstack/react-query';
import type { ArvoreDoEfetivo, DocumentoDaBusca, DocumentoNoHistorico, EfetivoDaCorporacao, EscalaDoMes, EscalaVisivel, MinhaEscala, PedidoDeDocumento, ProximosServicos } from 'contratos';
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

/** 6.255: as unidades de baixo da unidade no dia, com as guarnições de cada uma (só a árvore; o efetivo de cada uma vem ao abrir o bloco). */
export const consultaArvoreDoEfetivo = (unidadeId: string, dia: string) =>
  queryOptions({ queryKey: ['efetivo-arvore', unidadeId, dia], queryFn: () => pedir<ArvoreDoEfetivo>('GET', `/api/visualizacao/unidades/${unidadeId}/efetivo/${dia}/arvore`), retry: false });

/**
 * 6.255: o efetivo de uma unidade de baixo, lido só quando o bloco dela é aberto. A chave fica FORA de `['efetivo-do-dia']` de propósito: lançar na unidade de cima, pela tela do escalante, invalida esse
 * prefixo, e os blocos abertos das de baixo (só para ler) não devem ser lidos de novo por isso.
 */
export const consultaBlocoDoEfetivo = (unidadeId: string, dia: string) =>
  queryOptions({ queryKey: ['efetivo-do-dia-bloco', unidadeId, dia], queryFn: () => pedir<EfetivoDaCorporacao>('GET', `/api/visualizacao/unidades/${unidadeId}/efetivo/${dia}`) });

/** Gera o documento em PDF no servidor (6.161) e o guarda; só quem confecciona gera (6.229). */
export const gerarDocumento = (p: PedidoDeDocumento) => pedir<DocumentoNoHistorico>('POST', '/api/visualizacao/documentos', p);

/** Os PDFs gerados da escala no mês (a unidade do mês, quando a escala é lida pela de baixo) ou do efetivo do dia da unidade, do mais novo ao mais velho (6.229). */
export type AlvoDosPdfs = { tipo: 'escala'; escalaId: string; mes: string; unidadeId?: string } | { tipo: 'dia'; unidadeId: string; dia: string };
export const consultaPdfsGerados = (alvo: AlvoDosPdfs) =>
  queryOptions({
    queryKey: alvo.tipo === 'escala' ? ['documentos', 'escala', alvo.escalaId, alvo.mes, alvo.unidadeId ?? null] : ['documentos', 'dia', alvo.unidadeId, alvo.dia],
    queryFn: () =>
      pedir<DocumentoNoHistorico[]>(
        'GET',
        alvo.tipo === 'escala'
          ? `/api/visualizacao/documentos?escala=${alvo.escalaId}&mes=${alvo.mes}${alvo.unidadeId ? `&unidade=${alvo.unidadeId}` : ''}`
          : `/api/visualizacao/documentos?unidade=${alvo.unidadeId}&dia=${alvo.dia}`,
      ),
    retry: false,
  });

/** Os documentos da unidade que a conta abre, do mais novo ao mais velho, só para a busca da tela inicial (6.102.8). */
export const consultaHistoricoDeDocumentos = (unidadeId: string) =>
  queryOptions({ queryKey: ['documentos', unidadeId], queryFn: () => pedir<DocumentoDaBusca[]>('GET', `/api/visualizacao/unidades/${unidadeId}/documentos`) });

/** Baixa o PDF de um documento gerado. */
export const baixarDocumento = (id: string, nome: string) => baixarPorGet(`/api/visualizacao/documentos/${id}/pdf`, nome);

/** Abre o PDF de um documento gerado numa aba nova (a busca da tela inicial, 6.102.8). */
export const abrirDocumento = (id: string) => abrirPorGet(`/api/visualizacao/documentos/${id}/pdf`);
