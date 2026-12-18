import { useQueryClient } from '@tanstack/react-query';
import type { DocumentoNoHistorico, PedidoDeDocumento } from 'contratos';
import { Check, FileText, LoaderCircle, X } from 'lucide-react';
import { Dialog } from 'radix-ui';
import { useId, useState } from 'react';
import { mensagemDe } from '@/api/cliente';
import { baixarDocumento, gerarDocumento } from '@/api/visualizacao';
import { useAviso } from '@/componentes/resposta/useAviso';
import { Button } from '@/componentes/ui/button';
import { nomeDoArquivo, rotuloDoDocumento } from '@/lib/documento-pdf';

/**
 * "Gerar PDF" (6.161; na Confecção desde a 6.229): pede o documento ao servidor, que o guarda, e abre um painel com ele e o "Baixar o PDF". Quem não confecciona não vê o botão (as telas só o
 * montam para quem pode), e o servidor recusa os outros. Enquanto gera, "Gerando…" com o ícone girando; desligado quando não há o que gerar. O erro (a escala deixou de estar aberta, o dia ficou
 * vazio) vem no aviso, e o painel não abre. A lista de tudo que já foi gerado fica na Visualização ("PDFs gerados").
 * Gerando, o botão continua focável (`aria-disabled`, e o clique é ignorado) e uma região de status anuncia "Gerando o PDF…" (6.161.4). O desligado de verdade (`disabled`) é o de `desligado` ou
 * `motivoDesligado`: o motivo aparece ao lado, em texto de apoio, ligado ao botão.
 */
export function GerarPdf({ pedido, unidadeSigla, desligado = false, motivoDesligado, quantas }: {
  pedido: PedidoDeDocumento;
  /** a sigla da unidade, para o nome do arquivo do efetivo do dia */
  unidadeSigla: string;
  desligado?: boolean;
  /** o botão fica desligado e este texto aparece ao lado, ligado a ele por `aria-describedby` (a escala em rascunho: o servidor não gera PDF dela) */
  motivoDesligado?: string;
  /** 6.255: quantas unidades entram no PDF (o efetivo com as de baixo): o botão diz "Gerar PDF (3)" */
  quantas?: number;
}) {
  const queryClient = useQueryClient();
  const avisar = useAviso();
  const [gerando, setGerando] = useState(false);
  const [gerado, setGerado] = useState<DocumentoNoHistorico | null>(null);
  const idDoMotivo = useId();
  const gerar = async () => {
    // gerando, o botão segue focável: o clique é que é ignorado
    if (gerando) return;
    setGerando(true);
    try {
      setGerado(await gerarDocumento(pedido));
      // a lista da Visualização (e a busca da tela inicial) passam a trazer o PDF novo
      void queryClient.invalidateQueries({ queryKey: ['documentos'] });
    } catch (e) {
      avisar({ texto: mensagemDe(e), erro: true });
    } finally {
      setGerando(false);
    }
  };
  const baixar = async (d: DocumentoNoHistorico) => {
    try {
      await baixarDocumento(d.id, nomeDoArquivo(d, unidadeSigla));
    } catch (e) {
      avisar({ texto: mensagemDe(e), erro: true });
    }
  };
  return (
    <>
      {motivoDesligado && <p id={idDoMotivo} className="text-apoio text-apagado md:max-w-64">{motivoDesligado}</p>}
      <Button
        type="button"
        disabled={desligado || !!motivoDesligado}
        aria-disabled={gerando ? true : undefined}
        aria-describedby={motivoDesligado ? idDoMotivo : undefined}
        onClick={() => void gerar()}
        // gerando (aria-disabled), a cara é a do desligado de sempre e o mouse não reage; o botão segue focável
        className="max-md:h-11 aria-disabled:pointer-events-none aria-disabled:bg-linha aria-disabled:text-apagado"
      >
        {gerando ? <LoaderCircle aria-hidden className="motion-safe:animate-spin" /> : <FileText aria-hidden />}
        {gerando ? 'Gerando…' : quantas === undefined ? 'Gerar PDF' : `Gerar PDF (${quantas})`}
      </Button>
      {/* a região existe desde o começo, para o leitor de tela anunciar quando o texto entra; ao abrir o painel, volta a ficar vazia. É `aria-live` e não `role="status"`: as telas da Confecção já têm o status dos avisos */}
      <span aria-live="polite" className="sr-only">{gerando ? 'Gerando o PDF…' : ''}</span>
      <Dialog.Root open={gerado !== null} onOpenChange={(v) => !v && setGerado(null)}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-veu/45 motion-safe:data-[state=open]:animate-in motion-safe:data-[state=open]:fade-in-0" />
          <Dialog.Content
            aria-describedby={undefined}
            className="fixed z-50 grid content-start gap-4 bg-superficie shadow-2xl outline-none max-md:inset-x-0 max-md:bottom-0 max-md:max-h-[85dvh] max-md:overflow-y-auto max-md:rounded-t-2xl max-md:px-4 max-md:pt-4.5 max-md:pb-6 md:inset-y-0 md:right-0 md:w-100 md:overflow-y-auto md:px-6 md:py-5.5 motion-safe:data-[state=open]:animate-in motion-safe:max-md:data-[state=open]:slide-in-from-bottom-10 motion-safe:md:data-[state=open]:slide-in-from-right-6"
          >
            <span aria-hidden className="mx-auto -mt-2 mb-1 block h-1 w-10 rounded-full bg-linha md:hidden" />
            <Dialog.Title className="pr-10 font-cond text-bloco leading-tight font-bold">PDF gerado</Dialog.Title>
            <Dialog.Close asChild>
              <Button type="button" variant="discreto" size="icon" aria-label="Fechar" className="absolute top-3.5 right-4 rounded-full max-md:size-11">
                <X aria-hidden />
              </Button>
            </Dialog.Close>
            {gerado && (
              <section aria-label="PDF gerado agora" className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-1 rounded-superficie border border-aprovado bg-aprovado-fundo px-3.5 py-3 motion-safe:animate-in motion-safe:zoom-in-95">
                <span aria-hidden className="row-span-2 grid size-10 place-items-center rounded-full bg-aprovado text-superficie">
                  <Check className="size-5" strokeWidth={2.5} />
                </span>
                <b className="font-cond text-nome leading-tight font-semibold">{rotuloDoDocumento(gerado)}</b>
                <small className="text-apoio text-apagado">Gerado agora. Fica na lista "PDFs gerados" da Visualização.</small>
                <Button type="button" className="col-span-2 mt-1.5 max-md:h-11" onClick={() => void baixar(gerado)}>
                  <FileText aria-hidden />
                  Baixar o PDF
                </Button>
              </section>
            )}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}
