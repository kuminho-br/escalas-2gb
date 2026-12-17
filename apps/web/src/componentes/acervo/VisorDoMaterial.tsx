import { tipoDoLink } from 'contratos';
import { ExternalLink, FileText, Image as IconeDeImagem, Play } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/componentes/ui/dialog';

/**
 * O material aberto na tela (6.245.3), pelo tipo do link: YouTube e arquivo do Drive no quadro (iframe), PDF no quadro (se o quadro não carregar, fica só o botão), imagem na tela. O resto só tem o
 * "Abrir em nova aba". Todos têm o botão. O Drive pede o arquivo compartilhado como "qualquer pessoa com o link".
 */
export function VisorDoMaterial({ titulo, link }: { titulo: string; link: string }) {
  const { tipo, embutir } = tipoDoLink(link);
  const [falhou, setFalhou] = useState(false);
  const quadro = useRef<HTMLIFrameElement>(null);
  // o React não repassa o erro de carga do quadro: o ouvinte é o do navegador
  useEffect(() => {
    const el = quadro.current;
    if (!el) return;
    const aoFalhar = () => setFalhou(true);
    el.addEventListener('error', aoFalhar);
    return () => el.removeEventListener('error', aoFalhar);
  }, [embutir]);
  const noQuadro = embutir !== null && (tipo === 'youtube' || tipo === 'drive' || tipo === 'pdf') && !falhou;
  return (
    <div className="grid gap-3">
      {tipo === 'imagem' && embutir && <img src={embutir} alt={titulo} referrerPolicy="no-referrer" className="max-h-[70dvh] w-full rounded-controle border border-linha object-contain" />}
      {noQuadro && (
        <iframe
          ref={quadro}
          title={titulo}
          src={embutir}
          loading="lazy"
          allowFullScreen
          allow={tipo === 'youtube' ? 'encrypted-media; picture-in-picture; fullscreen' : undefined}
          referrerPolicy={tipo === 'youtube' ? 'strict-origin-when-cross-origin' : 'no-referrer'}
          // o quadro nunca manda na aba do sistema (sem `allow-top-navigation`): o YouTube e o Drive precisam dos scripts deles e abrem janelas fora da proteção; o PDF de um servidor qualquer abre com a proteção
          // e os downloads (se o leitor de PDF do navegador não abrir assim, o botão "Abrir em nova aba" continua ali)
          sandbox={tipo === 'pdf' ? 'allow-scripts allow-same-origin allow-popups allow-downloads' : 'allow-scripts allow-same-origin allow-presentation allow-popups allow-popups-to-escape-sandbox'}
          className="h-[60dvh] w-full rounded-controle border border-linha bg-superficie"
        />
      )}
      {tipo === 'drive' && <p className="text-apoio text-apagado">Se não abrir, o arquivo precisa estar compartilhado como &quot;qualquer pessoa com o link&quot;.</p>}
      <a href={link} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-(--altura-controle) w-fit items-center gap-2 rounded-controle border border-encaixe bg-superficie px-3 text-corpo font-medium hover:bg-passa">
        <ExternalLink aria-hidden className="size-4" />
        Abrir em nova aba
      </a>
    </div>
  );
}

/** O ícone que diz o que o link é (para a lista): vídeo, imagem, documento ou só um link. */
export function IconeDoLink({ link, className }: { link: string; className?: string }) {
  const { tipo } = tipoDoLink(link);
  const Icone = tipo === 'youtube' ? Play : tipo === 'imagem' ? IconeDeImagem : tipo === 'pdf' || tipo === 'drive' ? FileText : ExternalLink;
  return <Icone aria-hidden className={className} />;
}

/** O link na janela: o material do tipo reconhecido abre aqui, na tela; o resto abre em nova aba. */
export function JanelaDoVisor({ titulo, link, aoFechar }: { titulo: string; link: string; aoFechar: () => void }) {
  return (
    <Dialog open onOpenChange={(v) => !v && aoFechar()}>
      <DialogContent aria-describedby={undefined} className="max-h-[92dvh] w-full max-w-3xl overflow-y-auto">
        <DialogHeader><DialogTitle>{titulo}</DialogTitle></DialogHeader>
        <VisorDoMaterial titulo={titulo} link={link} />
      </DialogContent>
    </Dialog>
  );
}
