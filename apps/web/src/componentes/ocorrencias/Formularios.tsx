// O formulário aberto sobre o serviço (6.210.2), num lugar só, para a tela do despachante e o celular do chefe.
import type { CatalogosDeOcorrencias, ServicoDeOcorrencias } from 'contratos';
import type { Acoes } from '@/api/ocorrencias';
import { Andamento } from './Andamento';
import { Empenhar } from './Empenhar';
import { Finalizar } from './Finalizar';
import { NovaOcorrencia } from './NovaOcorrencia';

export type JanelaAberta = { tipo: 'nova' } | { tipo: 'editar' | 'andamento' | 'finalizar' | 'empenho'; ocorrenciaId: string };

export function Formularios({ janela, servico, catalogos, quem, acoes, aoFechar, aoRegistrar }: {
  janela: JanelaAberta | null;
  servico: ServicoDeOcorrencias;
  catalogos: CatalogosDeOcorrencias | undefined;
  /** quem está com a tela aberta, no rodapé da nova ocorrência */
  quem: string;
  acoes: Acoes;
  aoFechar: () => void;
  /** A nova ocorrência foi registrada. */
  aoRegistrar?: (ocorrenciaId: string) => void;
}) {
  if (!janela) return null;
  const da = janela.tipo === 'nova' ? undefined : servico.ocorrencias.find((o) => o.id === janela.ocorrenciaId);
  if (janela.tipo !== 'nova' && !da) return null;
  if (janela.tipo === 'empenho') return <Empenhar ocorrencia={da!} guarnicoes={servico.guarnicoes} ocorrencias={servico.ocorrencias} acoes={acoes} aoFechar={aoFechar} />;
  if (janela.tipo === 'andamento') return <Andamento ocorrencia={da!} acoes={acoes} aoFechar={aoFechar} />;
  // os que dependem das listas esperam o catálogo, que é buscado junto com a tela
  if (!catalogos) return null;
  if (janela.tipo === 'finalizar') return <Finalizar ocorrencia={da!} catalogos={catalogos} acoes={acoes} aoFechar={aoFechar} />;
  return <NovaOcorrencia ocorrencia={da} catalogos={catalogos} sbSugerida={servico.eu.unidadeSugeridaId} quem={quem} acoes={acoes} aoFechar={aoFechar} aoRegistrar={(o) => aoRegistrar?.(o.id)} />;
}
