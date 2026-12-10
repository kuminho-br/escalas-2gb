import { useQueryClient } from '@tanstack/react-query';
import type { DocumentoNoHistorico, PedidoDeDocumento } from 'contratos';
import { FileText, LoaderCircle } from 'lucide-react';
import { useState } from 'react';
import { mensagemDe } from '@/api/cliente';
import { gerarDocumento } from '@/api/visualizacao';
import { useAviso } from '@/componentes/resposta/useAviso';
import { Button } from '@/componentes/ui/button';
import { PainelDoDocumento } from './PainelDoDocumento';

/**
 * "Gerar PDF" (6.161): pede o documento ao servidor e abre o painel com ele e com o histórico da unidade. Enquanto gera, "Gerando…" com o ícone girando; desligado quando não há o que gerar.
 * O erro (a escala deixou de estar aberta, o dia ficou vazio) vem no aviso, e o painel não abre.
 */
export function GerarPdf({ pedido, unidadeId, unidadeSigla, desligado = false, meuNome }: {
  pedido: PedidoDeDocumento;
  /** a unidade do histórico; sem ela (a tela ainda carregando), o botão fica desligado */
  unidadeId: string | undefined;
  unidadeSigla: string;
  desligado?: boolean;
  meuNome: string | null;
}) {
  const queryClient = useQueryClient();
  const avisar = useAviso();
  const [gerando, setGerando] = useState(false);
  const [gerado, setGerado] = useState<DocumentoNoHistorico | null>(null);
  const [aberto, setAberto] = useState(false);
  const gerar = async () => {
    if (!unidadeId) return;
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
      <Button type="button" disabled={desligado || gerando || !unidadeId} onClick={() => void gerar()} className="max-md:h-11">
        {gerando ? <LoaderCircle aria-hidden className="motion-safe:animate-spin" /> : <FileText aria-hidden />}
        {gerando ? 'Gerando…' : 'Gerar PDF'}
      </Button>
      {unidadeId && <PainelDoDocumento aberto={aberto} aoFechar={() => setAberto(false)} gerado={gerado} unidadeId={unidadeId} unidadeSigla={unidadeSigla} meuNome={meuNome} />}
    </>
  );
}
