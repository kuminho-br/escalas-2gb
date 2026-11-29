import { queryOptions, type QueryClient } from '@tanstack/react-query';
import type { AlteracaoDaInstrucao, AplicacaoDoDia, ConfigDoAdjunto, Instrucao, MaterialNovo, MinhasInstrucoes, NovaInstrucao, NovoRegistroDoAdjunto, PainelDaSemana } from 'contratos';
import { baixarPorGet, enviarArquivo, pedir } from './cliente';

// O módulo Instruções (6.88). Toda gravação invalida `['instrucoes']`: o cartão da tela inicial, "Esta semana", o cronograma e o painel leem de novo.

/** O que o militar vê: as instruções vigentes, as próximas, a marca do cartão e o registro do adjunto. */
export const consultaMinhasInstrucoes = () => queryOptions({ queryKey: ['instrucoes', 'minhas'], queryFn: () => pedir<MinhasInstrucoes>('GET', '/api/minhas-instrucoes'), retry: false });
/** O cronograma de uma unidade (só as instruções dela). */
export const consultaCronograma = (unidadeId: string, de: string, ate: string) =>
  queryOptions({ queryKey: ['instrucoes', 'cronograma', unidadeId, de, ate], queryFn: () => pedir<Instrucao[]>('GET', `/api/unidades/${unidadeId}/instrucoes?de=${de}&ate=${ate}`) });
export const consultaConfigDoAdjunto = (unidadeId: string) => queryOptions({ queryKey: ['instrucoes', 'config', unidadeId], queryFn: () => pedir<ConfigDoAdjunto>('GET', `/api/unidades/${unidadeId}/instrucoes/config`) });
/** A tela do adjunto: sempre busca de novo (a escala muda), e mantém a lista anterior enquanto a nova chega. */
export const consultaAplicacao = (unidadeId: string, data: string, horario: string, instrucaoId: string) =>
  queryOptions({
    queryKey: ['instrucoes', 'aplicacao', unidadeId, data, horario, instrucaoId],
    queryFn: () => pedir<AplicacaoDoDia>('GET', `/api/unidades/${unidadeId}/aplicacao?data=${data}${horario ? `&horario=${horario}` : ''}${instrucaoId ? `&instrucaoId=${instrucaoId}` : ''}`),
    staleTime: 0,
    retry: false,
  });
export const consultaPainel = (unidadeId: string, semana: string) => queryOptions({ queryKey: ['instrucoes', 'painel', unidadeId, semana], queryFn: () => pedir<PainelDaSemana>('GET', `/api/unidades/${unidadeId}/instrucoes/painel?semana=${semana}`) });

async function gravando<T>(queryClient: QueryClient, pedido: Promise<T>): Promise<T> {
  try {
    return await pedido;
  } finally {
    void queryClient.invalidateQueries({ queryKey: ['instrucoes'] });
  }
}

export const marcarLeitura = (qc: QueryClient, id: string) => gravando(qc, pedir<Instrucao>('POST', `/api/instrucoes/${id}/leitura`));
export const desfazerLeitura = (qc: QueryClient, id: string) => gravando(qc, pedir<Instrucao>('DELETE', `/api/instrucoes/${id}/leitura`));
export const registrarLeituraDe = (qc: QueryClient, id: string, militarId: string) => gravando(qc, pedir<Instrucao>('POST', `/api/instrucoes/${id}/leituras`, { militarId }));

export const criarInstrucao = (qc: QueryClient, unidadeId: string, d: NovaInstrucao) => gravando(qc, pedir<Instrucao>('POST', `/api/unidades/${unidadeId}/instrucoes`, d));
export const alterarInstrucao = (qc: QueryClient, id: string, d: AlteracaoDaInstrucao) => gravando(qc, pedir<Instrucao>('PATCH', `/api/instrucoes/${id}`, d));
export const apagarInstrucao = (qc: QueryClient, id: string) => gravando(qc, pedir<{ id: string }>('DELETE', `/api/instrucoes/${id}`));
export const adicionarLink = (qc: QueryClient, id: string, d: Extract<MaterialNovo, { link: string }>) => gravando(qc, pedir<Instrucao>('POST', `/api/instrucoes/${id}/materiais`, d));
export const enviarMaterial = (qc: QueryClient, id: string, titulo: string, arquivo: File) => gravando(qc, enviarArquivo<Instrucao>(`/api/instrucoes/${id}/materiais`, arquivo, { titulo }));
export const tirarMaterial = (qc: QueryClient, id: string) => gravando(qc, pedir<Instrucao>('DELETE', `/api/materiais/${id}`));
export const escolherFuncaoDoAdjunto = (qc: QueryClient, unidadeId: string, funcaoAdjuntoId: string | null) => gravando(qc, pedir<ConfigDoAdjunto>('PUT', `/api/unidades/${unidadeId}/instrucoes/config`, { funcaoAdjuntoId }));
export const enviarRegistro = (qc: QueryClient, unidadeId: string, d: NovoRegistroDoAdjunto) => gravando(qc, pedir<AplicacaoDoDia>('PUT', `/api/unidades/${unidadeId}/aplicacao`, d));

/** Baixa o arquivo de um material, com o nome dele. */
export const baixarMaterial = (arquivoId: string, nome: string) => baixarPorGet(`/api/arquivos/${arquivoId}`, nome);
