import { useQueryClient } from '@tanstack/react-query';
import type { DocumentoNoHistorico, PedidoDeDocumento } from 'contratos';
import { FileText, LoaderCircle } from 'lucide-react';
import { useId, useState } from 'react';
import { mensagemDe } from '@/api/cliente';
import { gerarDocumento } from '@/api/visualizacao';
import { useAviso } from '@/componentes/resposta/useAviso';
import { Button } from '@/componentes/ui/button';
import { PainelDoDocumento } from './PainelDoDocumento';

/**
 * "Gerar PDF" (6.161): pede o documento ao servidor e abre o painel com ele e com o histórico da unidade. Enquanto gera, "Gerando…" com o ícone girando; desligado quando não há o que gerar.
 * O erro (a escala deixou de estar aberta, o dia ficou vazio) vem no aviso, e o painel não abre.
 * Gerando, o botão continua focável (`aria-disabled`, e o clique é ignorado) e uma região de status anuncia "Gerando o PDF…" (6.161.4). O desligado de verdade (`disabled`) é o de sem unidade, sem
 * escala ou com `motivoDesligado`: o motivo aparece ao lado, em texto de apoio, ligado ao botão.
 */
export function GerarPdf({ pedido, unidadeId, unidadeSigla, desligado = false, motivoDesligado, meuNome }: {
  pedido: PedidoDeDocumento;
  /** a unidade do histórico; sem ela (a tela ainda carregando), o botão fica desligado */
  unidadeId: string | undefined;
  unidadeSigla: string;
  desligado?: boolean;
  /** o botão fica desligado e este texto aparece ao lado, ligado a ele por `aria-describedby` (a escala em rascunho: o servidor não gera PDF dela) */
  motivoDesligado?: string;
  meuNome: string | null;
}) {
  const queryClient = useQueryClient();
  const avisar = useAviso();
  const [gerando, setGerando] = useState(false);
  const [gerado, setGerado] = useState<DocumentoNoHistorico | null>(null);
  const [aberto, setAberto] = useState(false);
  const idDoMotivo = useId();
  const gerar = async () => {
    // gerando, o botão segue focável: o clique é que é ignorado
    if (!unidadeId || gerando) return;
    setGerando(true);
    try {
      const d = await gerarDocumento(pedido);
      setGerado(d);
      setAberto(true);
      void queryClient.invalidateQueries({ queryKey: ['documentos', unidadeId] });
    } catch (e) {
      avisar({ texto: mensagemDe(e), erro: true });
    } finally {
      setGerando(false);
    }
  };
  return (
    <>
      {motivoDesligado && <p id={idDoMotivo} className="text-apoio text-apagado md:max-w-64">{motivoDesligado}</p>}
      <Button
        type="button"
        disabled={desligado || !unidadeId || !!motivoDesligado}
        aria-disabled={gerando ? true : undefined}
        aria-describedby={motivoDesligado ? idDoMotivo : undefined}
        onClick={() => void gerar()}
        // gerando (aria-disabled), a cara é a do desligado de sempre e o mouse não reage; o botão segue focável
        className="max-md:h-11 aria-disabled:pointer-events-none aria-disabled:bg-linha aria-disabled:text-apagado"
      >
        {gerando ? <LoaderCircle aria-hidden className="motion-safe:animate-spin" /> : <FileText aria-hidden />}
        {gerando ? 'Gerando…' : 'Gerar PDF'}
      </Button>
      {/* a região existe desde o começo, para o leitor de tela anunciar quando o texto entra; ao abrir o painel, volta a ficar vazia */}
      <span role="status" className="sr-only">{gerando ? 'Gerando o PDF…' : ''}</span>
      {unidadeId && <PainelDoDocumento aberto={aberto} aoFechar={() => setAberto(false)} gerado={gerado} unidadeId={unidadeId} unidadeSigla={unidadeSigla} meuNome={meuNome} />}
    </>
  );
}
