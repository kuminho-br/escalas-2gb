import { useQuery } from '@tanstack/react-query';
import { useRouteContext } from '@tanstack/react-router';
import type { ChaveDeAjuda } from 'contratos';
import { useEffect, useRef } from 'react';
import { consultaAjuda } from '@/api/ajuda';
import { Button } from '@/componentes/ui/button';
import { TextoDeAjuda } from './TextoDeAjuda';

/**
 * A janela flutuante da ajuda (6.91): um painel fixo no canto de baixo à direita, com o título "Ajuda: {nome}", o texto e "Fechar". Não é modal: sem fundo escurecido, sem prender o foco, e a tela
 * atrás continua usável. O texto é simples: listas numeradas, listas com traço e `**negrito**` viram elementos (`TextoDeAjuda`, 6.309); HTML e o resto do Markdown aparecem como texto, nunca como marcação. Esc a fecha só quando o foco está dentro dela. No celular ocupa a largura da tela menos a
 * margem, com no máximo 60% da altura e rolagem própria.
 */
export function JanelaDeAjuda({ chave, aoFechar }: { chave: ChaveDeAjuda; aoFechar: () => void }) {
  const unidadeId = useRouteContext({ from: '/_app', select: (c) => c.eu.unidade.id });
  const lista = useQuery(consultaAjuda(unidadeId));
  const texto = lista.data?.find((t) => t.chave === chave);
  const painel = useRef<HTMLDivElement>(null);
  // o foco vai para a janela ao abrir (quem usa o teclado a lê e fecha com Esc); nada o prende lá dentro
  useEffect(() => painel.current?.focus(), [chave]);
  if (!texto) return null;
  return (
    <div
      ref={painel}
      role="dialog"
      data-ajuda
      aria-modal="false"
      aria-labelledby="titulo-da-ajuda"
      tabIndex={-1}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          aoFechar();
        }
      }}
      className="fixed right-4 bottom-4 z-30 grid max-h-[60dvh] w-[min(26rem,calc(100vw-2rem))] gap-3 overflow-y-auto rounded-superficie border border-linha bg-superficie p-4 font-sans text-tinta shadow-por-cima outline-none max-md:inset-x-4 max-md:w-auto"
    >
      <div className="flex items-start justify-between gap-2">
        <h2 id="titulo-da-ajuda" className="font-cond text-nome leading-tight font-semibold">{`Ajuda: ${texto.rotulo}`}</h2>
        <Button type="button" size="sm" variant="secundario" className="shrink-0 max-md:h-11" onClick={aoFechar}>Fechar</Button>
      </div>
      <div className="text-corpo">
        <TextoDeAjuda texto={texto.texto} />
      </div>
    </div>
  );
}
