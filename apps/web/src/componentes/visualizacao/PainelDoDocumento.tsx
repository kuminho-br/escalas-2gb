import { useQuery } from '@tanstack/react-query';
import type { DocumentoNoHistorico } from 'contratos';
import { Check, FileText, X } from 'lucide-react';
import { Dialog } from 'radix-ui';
import { useId } from 'react';
import { mensagemDe } from '@/api/cliente';
import { baixarDocumento, consultaHistoricoDeDocumentos } from '@/api/visualizacao';
import { useAviso } from '@/componentes/resposta/useAviso';
import { Button } from '@/componentes/ui/button';
import { Etiqueta } from '@/componentes/ui/etiqueta';
import { nomeDoArquivo, quandoFoiGerado, rotuloDoDocumento } from '@/lib/documento-pdf';

/**
 * O painel do documento em PDF (6.161, `painelDoc` do mockup): o documento gerado agora, com "Baixar o PDF", e a lista dos já gerados da unidade, cada um com "Abrir". Entra pela direita, sobre
 * um véu; no celular sobe como folha. Quem gerou o documento aparece como "você".
 */
export function PainelDoDocumento({ aberto, aoFechar, gerado, unidadeId, unidadeSigla, meuNome }: {
  aberto: boolean;
  aoFechar: () => void;
  gerado: DocumentoNoHistorico | null;
  unidadeId: string;
  unidadeSigla: string;
  /** o posto e o nome de guerra da conta ("SD ANDRADE"): o documento gerado por ela diz "por você" */
  meuNome: string | null;
}) {
  const avisar = useAviso();
  const historico = useQuery({ ...consultaHistoricoDeDocumentos(unidadeId), enabled: aberto });
  const idDaLista = useId();
  const baixar = async (d: DocumentoNoHistorico) => {
    try {
      await baixarDocumento(d.id, nomeDoArquivo(d, unidadeSigla));
    } catch (e) {
      avisar({ texto: mensagemDe(e), erro: true });
    }
  };
  const por = (d: DocumentoNoHistorico) => (meuNome && d.por === meuNome ? 'você' : d.por);
  const lista = historico.data ?? [];
  return (
    <Dialog.Root open={aberto} onOpenChange={(v) => !v && aoFechar()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-veu/45 motion-safe:data-[state=open]:animate-in motion-safe:data-[state=open]:fade-in-0" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed z-50 grid content-start gap-4 bg-superficie shadow-2xl outline-none max-md:inset-x-0 max-md:bottom-0 max-md:max-h-[85dvh] max-md:overflow-y-auto max-md:rounded-t-2xl max-md:px-4 max-md:pt-4.5 max-md:pb-6 md:inset-y-0 md:right-0 md:w-100 md:overflow-y-auto md:px-6 md:py-5.5 motion-safe:data-[state=open]:animate-in motion-safe:max-md:data-[state=open]:slide-in-from-bottom-10 motion-safe:md:data-[state=open]:slide-in-from-right-6"
        >
          <span aria-hidden className="mx-auto -mt-2 mb-1 block h-1 w-10 rounded-full bg-linha md:hidden" />
          <Dialog.Title className="pr-10 font-cond text-bloco leading-tight font-bold">Documento em PDF</Dialog.Title>
          <Dialog.Close asChild>
            <Button type="button" variant="discreto" size="icon" aria-label="Fechar" className="absolute top-3.5 right-4 rounded-full max-md:size-11">
              <X aria-hidden />
            </Button>
          </Dialog.Close>
          {gerado && (
            <section aria-label="Documento gerado agora" className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-1 rounded-superficie border border-aprovado bg-aprovado-fundo px-3.5 py-3 motion-safe:animate-in motion-safe:zoom-in-95">
              <span aria-hidden className="row-span-2 grid size-10 place-items-center rounded-full bg-aprovado text-superficie">
                <Check className="size-5" strokeWidth={2.5} />
              </span>
              <b className="font-cond text-nome leading-tight font-semibold">{rotuloDoDocumento(gerado)}</b>
              <small className="text-apoio text-apagado">Gerado agora, por você. Fica guardado aqui e na unidade.</small>
              <Button type="button" className="col-span-2 mt-1.5 max-md:h-11" onClick={() => void baixar(gerado)}>
                <FileText aria-hidden />
                Baixar o PDF
              </Button>
            </section>
          )}
          {/* 6.161.4: o histórico que falha não some sem aviso; o documento gerado agora segue em cima */}
          {historico.isError && !historico.data && (
            <section aria-label="Já gerados" className="grid gap-2 rounded-superficie border border-alerta bg-superficie px-3.5 py-3">
              <p role="alert" className="text-corpo text-alerta">Não deu para carregar os documentos já gerados.</p>
              <Button type="button" variant="secundario" className="justify-self-start max-md:h-11" disabled={historico.isFetching} onClick={() => void historico.refetch()}>
                Tentar de novo
              </Button>
            </section>
          )}
          {lista.length > 0 && (
            <section className="grid gap-0.5">
              <h3 id={idDaLista} className="mb-1 text-corpo font-semibold text-apagado">{`Já gerados da ${unidadeSigla}`}</h3>
              <ul aria-labelledby={idDaLista} className="grid gap-0.5">
                {lista.map((d) => (
                  <li key={d.id} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-2.5 gap-y-0.5 rounded-controle px-2 py-2 hover:bg-passa">
                    <FileText aria-hidden className="row-span-2 size-4.5 text-apagado" />
                    <span className="flex min-w-0 flex-wrap items-center gap-x-2">
                      <b className="font-cond text-corpo leading-5 font-semibold">{rotuloDoDocumento(d)}</b>
                      {d.previa && <Etiqueta tipo="falta" className="font-semibold">Prévia</Etiqueta>}
                    </span>
                    <Button type="button" variant="link" className="row-span-2 h-auto px-0 text-vinho-texto" aria-label={`Abrir ${rotuloDoDocumento(d)}`} onClick={() => void baixar(d)}>
                      Abrir
                    </Button>
                    <small className="col-start-2 text-apoio text-apagado">{`${quandoFoiGerado(d.geradoEm)}, por ${por(d)}`}</small>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
