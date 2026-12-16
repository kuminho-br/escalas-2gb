import { useQuery } from '@tanstack/react-query';
import type { DocumentoNoHistorico } from 'contratos';
import { FileText, History, X } from 'lucide-react';
import { Dialog } from 'radix-ui';
import { useId, useState } from 'react';
import { mensagemDe } from '@/api/cliente';
import { baixarDocumento, consultaPdfsGerados, type AlvoDosPdfs } from '@/api/visualizacao';
import { Espera } from '@/componentes/resposta/Espera';
import { useAviso } from '@/componentes/resposta/useAviso';
import { Button } from '@/componentes/ui/button';
import { Etiqueta } from '@/componentes/ui/etiqueta';
import { geradoEmPor, nomeDoArquivo, rotuloDoDocumento } from '@/lib/documento-pdf';

/**
 * "PDFs gerados" (6.229): o botão da Visualização e o painel com a lista dos PDFs daquela escala e mês, ou daquele dia, do mais novo ao mais velho, cada um com "Abrir". Só lista e abre: gerar é da
 * Confecção. O PDF é a foto do que quem o gerou via, a prévia inclusive ("Prévia"); o que ficou para trás leva "Desatualizado: a escala mudou depois". Entra pela direita, sobre um véu; no celular
 * sobe como folha. A lista só é pedida quando o painel abre.
 */
export function PainelDoDocumento({ alvo, unidadeSigla }: {
  alvo: AlvoDosPdfs;
  /** a sigla da unidade, para o nome do arquivo do efetivo do dia */
  unidadeSigla: string;
}) {
  const [aberto, setAberto] = useState(false);
  const avisar = useAviso();
  const lista = useQuery({ ...consultaPdfsGerados(alvo), enabled: aberto });
  const idDaLista = useId();
  const baixar = async (d: DocumentoNoHistorico) => {
    try {
      await baixarDocumento(d.id, nomeDoArquivo(d, unidadeSigla));
    } catch (e) {
      avisar({ texto: mensagemDe(e), erro: true });
    }
  };
  const itens = lista.data ?? [];
  const vazio = alvo.tipo === 'escala' ? 'Ainda não há PDF desta escala neste mês.' : 'Ainda não há PDF deste dia.';
  return (
    <Dialog.Root open={aberto} onOpenChange={setAberto}>
      <Dialog.Trigger asChild>
        <Button type="button" variant="secundario" className="max-md:h-11">
          <FileText aria-hidden />
          PDFs gerados
        </Button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-veu/45 motion-safe:data-[state=open]:animate-in motion-safe:data-[state=open]:fade-in-0" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed z-50 grid content-start gap-4 bg-superficie shadow-2xl outline-none max-md:inset-x-0 max-md:bottom-0 max-md:max-h-[85dvh] max-md:overflow-y-auto max-md:rounded-t-2xl max-md:px-4 max-md:pt-4.5 max-md:pb-6 md:inset-y-0 md:right-0 md:w-100 md:overflow-y-auto md:px-6 md:py-5.5 motion-safe:data-[state=open]:animate-in motion-safe:max-md:data-[state=open]:slide-in-from-bottom-10 motion-safe:md:data-[state=open]:slide-in-from-right-6"
        >
          <span aria-hidden className="mx-auto -mt-2 mb-1 block h-1 w-10 rounded-full bg-linha md:hidden" />
          <Dialog.Title className="pr-10 font-cond text-bloco leading-tight font-bold">PDFs gerados</Dialog.Title>
          <Dialog.Close asChild>
            <Button type="button" variant="discreto" size="icon" aria-label="Fechar" className="absolute top-3.5 right-4 rounded-full max-md:size-11">
              <X aria-hidden />
            </Button>
          </Dialog.Close>
          {lista.isPending && <Espera />}
          {/* o que falha não some sem aviso, e dá para tentar de novo */}
          {lista.isError && (
            <section aria-label="Erro" className="grid gap-2 rounded-superficie border border-alerta bg-superficie px-3.5 py-3">
              <p role="alert" className="text-corpo text-alerta">Não deu para carregar os PDFs gerados.</p>
              <small className="text-apoio text-apagado">{mensagemDe(lista.error)}</small>
              <Button type="button" variant="secundario" className="justify-self-start max-md:h-11" disabled={lista.isFetching} onClick={() => void lista.refetch()}>
                Tentar de novo
              </Button>
            </section>
          )}
          {lista.data && itens.length === 0 && <p className="text-corpo text-apagado">{vazio}</p>}
          {itens.length > 0 && (
            <ul aria-label="PDFs gerados" id={idDaLista} className="grid gap-0.5">
              {itens.map((d) => (
                <li key={d.id} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-2.5 gap-y-0.5 rounded-controle px-2 py-2 hover:bg-passa">
                  <FileText aria-hidden className="row-span-3 size-4.5 text-apagado" />
                  <span className="flex min-w-0 flex-wrap items-center gap-x-2">
                    <b className="font-cond text-corpo leading-5 font-semibold">{rotuloDoDocumento(d)}</b>
                    {d.previa && <Etiqueta tipo="falta" className="font-semibold">Prévia</Etiqueta>}
                  </span>
                  <Button type="button" variant="link" className="row-span-3 h-auto px-0 text-vinho-texto max-md:min-h-11 max-md:px-2" aria-label={`Abrir ${rotuloDoDocumento(d)}`} onClick={() => void baixar(d)}>
                    Abrir
                  </Button>
                  <small className="col-start-2 text-apoio text-apagado">{geradoEmPor(d)}</small>
                  {d.desatualizado && (
                    <small className="col-start-2 inline-flex items-center gap-1 text-apoio font-medium text-pendencia">
                      <History aria-hidden className="size-3.5 shrink-0" />
                      Desatualizado: a escala mudou depois
                    </small>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
