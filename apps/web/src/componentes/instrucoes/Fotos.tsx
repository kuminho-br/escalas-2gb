import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { FotoDaAplicacao } from 'contratos';
import { Camera, ImageOff } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { foiCancelado, mensagemDe } from '@/api/cliente';
import { apagarFoto, consultaFoto, enviarFoto } from '@/api/instrucoes';
import { useAviso } from '@/componentes/resposta/useAviso';
import { Button } from '@/componentes/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/componentes/ui/dialog';
import { dataCompleta } from '@/lib/instrucoes';
import { reduzirFoto } from '@/lib/reduzir-foto';

/** Uma foto escolhida e ainda não enviada: já reduzida; `id` depois que subiu (o envio do registro pode falhar e ser repetido sem subir de novo). */
type Nova = { chave: number; foto: Blob; url: string; id?: string };

export function useFotosNovas() {
  const [novas, setNovas] = useState<Nova[]>([]);
  const [erro, setErro] = useState<string | null>(null);
  // quantas ainda estão sendo reduzidas: enquanto houver, o envio espera (senão elas ficariam de fora sem aviso)
  const [porPreparar, setPorPreparar] = useState(0);
  const proxima = useRef(0);
  const atuais = useRef(novas);
  atuais.current = novas;
  useEffect(() => () => atuais.current.forEach((n) => URL.revokeObjectURL(n.url)), []);
  return {
    novas,
    erro,
    preparando: porPreparar > 0,
    async acrescentar(arquivos: File[]) {
      setErro(null);
      setPorPreparar((n) => n + arquivos.length);
      // uma de cada vez: várias fotos de celular abertas juntas pesam demais no aparelho
      for (const arquivo of arquivos) {
        try {
          const foto = await reduzirFoto(arquivo);
          const nova = { chave: ++proxima.current, foto, url: URL.createObjectURL(foto) };
          setNovas((antes) => [...antes, nova]);
        } catch (e) {
          setErro((e as Error).message);
        } finally {
          setPorPreparar((n) => n - 1);
        }
      }
    },
    tirar(chave: number) {
      setNovas((antes) => antes.filter((n) => n.chave !== chave));
    },
    /** Sobe as que ainda não subiram e devolve os ids de todas. */
    async subir(unidadeId: string, data: string): Promise<string[]> {
      const ids: string[] = [];
      for (const n of atuais.current) {
        n.id ??= (await enviarFoto(unidadeId, data, n.foto)).id;
        ids.push(n.id);
      }
      return ids;
    },
    limpar() {
      atuais.current.forEach((n) => URL.revokeObjectURL(n.url));
      setNovas([]);
      setErro(null);
    },
  };
}

const QUADRO = 'size-24 overflow-hidden rounded-controle border border-linha bg-passa sm:size-28';
const BOTAO_DA_FOTO = 'max-sm:min-h-11';

function Miniatura({ src, numero }: { src: string; numero: number }) {
  return (
    <a href={src} target="_blank" rel="noreferrer" className={`${QUADRO} block focus-visible:outline-2 focus-visible:outline-vinho-texto`}>
      <img src={src} alt={`Foto ${numero} da instrução`} className="size-full object-cover" />
    </a>
  );
}

function Guardada({ unidadeId, foto, numero, aoApagar }: { unidadeId: string; foto: FotoDaAplicacao; numero: number; aoApagar: ((id: string) => void) | null }) {
  const conteudo = useQuery({ ...consultaFoto(unidadeId, foto.id), enabled: !foto.apagadaEm });
  const [url, setUrl] = useState('');
  useEffect(() => {
    if (!conteudo.data) return;
    const nova = URL.createObjectURL(conteudo.data);
    setUrl(nova);
    return () => URL.revokeObjectURL(nova);
  }, [conteudo.data]);
  if (foto.apagadaEm) {
    return (
      <li className={`${QUADRO} grid place-content-center justify-items-center gap-1 border-dashed border-encaixe p-1.5 text-center text-apoio text-apagado`}>
        <ImageOff aria-hidden className="size-4" />
        <span>foto apagada em {dataCompleta(foto.apagadaEm)}</span>
      </li>
    );
  }
  return (
    <li className="grid justify-items-center gap-1">
      {url ? <Miniatura src={url} numero={numero} /> : <span className={`${QUADRO} grid place-content-center text-apoio text-apagado`}>{conteudo.error ? 'Não abriu' : '…'}</span>}
      {aoApagar && <Button type="button" variant="discreto" size="sm" className={BOTAO_DA_FOTO} aria-label={`Apagar a foto ${numero}`} onClick={() => aoApagar(foto.id)}>Apagar</Button>}
    </li>
  );
}

/**
 * As fotos de comprovação do registro (6.204): as que ele já tem (a apagada diz quando), as escolhidas agora e o quadro "Pôr foto", que no celular oferece a câmera ou a galeria.
 * Sem `novas` (o resumo do registro enviado), só mostra e apaga.
 */
export function FotosDoRegistro({ unidadeId, guardadas, podeApagar, novas }: { unidadeId: string; guardadas: FotoDaAplicacao[]; podeApagar: boolean; novas?: ReturnType<typeof useFotosNovas> }) {
  const queryClient = useQueryClient();
  const avisar = useAviso();
  const [aApagar, setAApagar] = useState<string | null>(null);
  const [apagando, setApagando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const apagar = async () => {
    if (!aApagar) return;
    setApagando(true);
    setErro(null);
    try {
      await apagarFoto(queryClient, unidadeId, aApagar);
      avisar({ texto: 'Foto apagada.' });
    } catch (e) {
      if (!foiCancelado(e)) setErro(mensagemDe(e));
    } finally {
      setApagando(false);
      setAApagar(null);
    }
  };

  return (
    <div className="grid gap-1.5">
      <span className="text-sm font-medium">Fotos</span>
      <ul aria-label="Fotos da instrução" className="flex flex-wrap items-start gap-2">
        {guardadas.map((f, i) => <Guardada key={f.id} unidadeId={unidadeId} foto={f} numero={i + 1} aoApagar={podeApagar ? setAApagar : null} />)}
        {novas?.novas.map((n, i) => (
          <li key={n.chave} className="grid justify-items-center gap-1">
            <Miniatura src={n.url} numero={guardadas.length + i + 1} />
            <Button type="button" variant="discreto" size="sm" className={BOTAO_DA_FOTO} aria-label={`Tirar a foto ${guardadas.length + i + 1}`} onClick={() => novas.tirar(n.chave)}>Tirar</Button>
          </li>
        ))}
        {novas && (
          <li>
            <label className={`${QUADRO} grid cursor-pointer place-content-center justify-items-center gap-1 border-dashed border-encaixe bg-superficie text-corpo font-medium transition-colors hover:bg-passa focus-within:outline-2 focus-within:outline-vinho-texto`}>
              <Camera aria-hidden className="size-5" />
              Pôr foto
              <input type="file" accept="image/*" multiple className="sr-only" onChange={(e) => { const escolhidas = [...(e.target.files ?? [])]; e.target.value = ''; void novas.acrescentar(escolhidas); }} />
            </label>
          </li>
        )}
      </ul>
      {(novas?.erro || erro) && <p role="alert" className="text-sm text-alerta">{novas?.erro ?? erro}</p>}
      {aApagar && (
        <Dialog open onOpenChange={(aberto) => { if (!aberto) setAApagar(null); }}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Apagar esta foto?</DialogTitle>
              <DialogDescription>O registro continua valendo. A foto não volta.</DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button type="button" variant="discreto" onClick={() => setAApagar(null)}>Cancelar</Button>
              <Button type="button" variant="perigoso" disabled={apagando} onClick={() => void apagar()}>Apagar</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
