import type { ArteDaCarta } from '@/lib/entrada-no-modulo';

/**
 * A arte da carta em tela cheia, nas animações de entrar e voltar (6.102.2). As cores são fixas e escuras: a camada aparece também por cima das telas claras (o tema escuro é só da
 * tela inicial, e sai assim que ela sai).
 */
export function ArteDaCamada({ arte: { foto, corte, Icone } }: { arte: ArteDaCarta }) {
  return foto ? (
    <>
      <img src="/quartel.jpg" alt="" className="absolute inset-0 size-full object-cover" style={{ objectPosition: corte }} />
      <span className="veu-vinho absolute inset-0" />
    </>
  ) : (
    <>
      <span className="fundo-da-camada absolute inset-0" />
      <Icone className="absolute right-[4%] bottom-[5%] size-[min(46vw,460px)] text-white/7" />
    </>
  );
}
