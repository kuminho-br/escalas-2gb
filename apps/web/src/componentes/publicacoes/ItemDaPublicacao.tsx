import { Link } from '@tanstack/react-router';
import type { ResumoDaPublicacao } from 'contratos';
import { Link2, Paperclip } from 'lucide-react';
import { caminhoDaPublicacao, diaDaPublicacao } from '@/lib/publicacoes';
import { CapaDaPublicacao } from './CapaDaPublicacao';

/**
 * Uma publicação na lista (6.102.5): "Nova" enquanto a pessoa não abriu, o título, o resumo em até duas linhas, quem publicou e quando, e o tipo do anexo. Em destaque (a primeira da tela inicial), com a
 * capa por cima. O item todo é o link para o endereço dela; a tela não volta ao topo.
 */
export function ItemDaPublicacao({ publicacao: p, destaque }: { publicacao: ResumoDaPublicacao; destaque?: boolean }) {
  const Icone = p.anexo === 'link' ? Link2 : Paperclip;
  return (
    <Link to={caminhoDaPublicacao(p.endereco) as never} resetScroll={false} data-destaque={destaque ? '' : undefined} className="group grid gap-1 rounded-controle py-3 text-left">
      {destaque && p.temCapa && (
        <span aria-hidden className="relative mb-1.5 block h-28 overflow-hidden rounded-controle bg-passa">
          <CapaDaPublicacao id={p.id} className="size-full object-cover motion-safe:transition-transform motion-safe:duration-500 motion-safe:group-hover:scale-105" />
          <span className="veu-vinho absolute inset-0" />
        </span>
      )}
      {p.nova && <span className="etiqueta-nova justify-self-start bg-brasa px-2.5 text-apoio leading-5 font-bold text-black">Nova</span>}
      <b className="text-corpo font-semibold [overflow-wrap:anywhere] group-hover:underline group-hover:underline-offset-4">{p.titulo}</b>
      <span className="line-clamp-2 text-apoio text-apagado [overflow-wrap:anywhere]">{p.resumo}</span>
      <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-apoio text-apagado">
        <span>{`${p.autor.posto} ${p.autor.nomeGuerra}, ${diaDaPublicacao(p.publicadaEm)}`}</span>
        {p.anexo && (
          <span className="inline-flex items-center gap-1 rounded-xs bg-passa px-1.5 font-semibold">
            <Icone aria-hidden className="size-3.5" />
            {p.anexo === 'link' ? 'Link' : 'Documento'}
          </span>
        )}
      </span>
    </Link>
  );
}
