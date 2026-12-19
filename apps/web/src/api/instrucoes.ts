import { queryOptions, type QueryClient } from '@tanstack/react-query';
import type { AlteracaoDaInstrucao, AplicacaoDoDia, ConfigDoAdjunto, FotosDaUnidade, Instrucao, MaterialNovo, MinhasInstrucoes, NovaInstrucao, NovoRegistroDoAdjunto, PainelDaSemana, RegistrosDoDia } from 'contratos';
import { baixarPorGet, buscar, enviarArquivo, ErroApi, pedir } from './cliente';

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
/** Os registros de uma instrução num dia (6.270), para a janela do Painel: só leitura. */
export const consultaRegistrosDoDia = (unidadeId: string, instrucaoId: string, data: string) =>
  queryOptions({ queryKey: ['instrucoes', 'registros-do-dia', unidadeId, instrucaoId, data], queryFn: () => pedir<RegistrosDoDia>('GET', `/api/unidades/${unidadeId}/instrucoes/${instrucaoId}/registros?data=${data}`), retry: false });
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
/** Junta à instrução um material do acervo (6.245.1): link solto e arquivo novo não entram mais. */
export const juntarMaterialDoAcervo = (qc: QueryClient, id: string, acervoMaterialId: string) => gravando(qc, pedir<Instrucao>('POST', `/api/instrucoes/${id}/materiais`, { acervoMaterialId }));
export const tirarMaterial = (qc: QueryClient, id: string) => gravando(qc, pedir<Instrucao>('DELETE', `/api/materiais/${id}`));
export const escolherFuncaoDoAdjunto = (qc: QueryClient, unidadeId: string, funcaoAdjuntoId: string | null) => gravando(qc, pedir<ConfigDoAdjunto>('PUT', `/api/unidades/${unidadeId}/instrucoes/config`, { funcaoAdjuntoId }));
export const enviarRegistro = (qc: QueryClient, unidadeId: string, d: NovoRegistroDoAdjunto) => gravando(qc, pedir<AplicacaoDoDia>('PUT', `/api/unidades/${unidadeId}/aplicacao`, d));

/** Baixa o arquivo de um material, com o nome dele. */
export const baixarMaterial = (arquivoId: string, nome: string) => baixarPorGet(`/api/arquivos/${arquivoId}`, nome);

// ---- as fotos do registro (6.204) ----
/** Sobe uma foto já reduzida; ela fica à espera do envio do registro, que a anexa. */
export const enviarFoto = (unidadeId: string, data: string, foto: Blob) => enviarArquivo<{ id: string }>(`/api/unidades/${unidadeId}/aplicacao/fotos`, new File([foto], 'foto.jpg', { type: 'image/jpeg' }), { data });
/** O conteúdo de uma foto guardada. Vem por `buscar`, e não por um endereço no `<img>`: no Laboratório o pedido leva um cabeçalho que a imagem não leva. A foto não muda, por isso não é buscada de novo. */
export const consultaFoto = (unidadeId: string, fotoId: string) =>
  queryOptions({
    queryKey: ['foto-da-instrucao', unidadeId, fotoId],
    queryFn: async () => {
      const r = await buscar(`/api/unidades/${unidadeId}/aplicacao/fotos/${fotoId}`, { credentials: 'include' });
      if (!r.ok) throw new ErroApi('Não deu para abrir a foto.', r.status);
      return r.blob();
    },
    staleTime: Infinity,
    retry: false,
  });
export const apagarFoto = (qc: QueryClient, unidadeId: string, fotoId: string) => gravando(qc, pedir<{ id: string }>('DELETE', `/api/unidades/${unidadeId}/aplicacao/fotos/${fotoId}`));
/** Os meses com fotos; só a SICT recebe (para os outros, 403: o quadro do zeramento não aparece). */
export const consultaFotosDaUnidade = (unidadeId: string) => queryOptions({ queryKey: ['instrucoes', 'fotos', unidadeId], queryFn: () => pedir<FotosDaUnidade>('GET', `/api/unidades/${unidadeId}/instrucoes/fotos`), retry: false });
export const apagarFotosDoMes = (qc: QueryClient, unidadeId: string, mes: string) => gravando(qc, pedir<{ apagadas: number }>('POST', `/api/unidades/${unidadeId}/instrucoes/fotos/apagar-mes`, { mes }));
