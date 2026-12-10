import type { ChaveDeAjuda } from 'contratos';
import type { ReactNode } from 'react';
import { BotaoDeAjuda } from '@/componentes/ajuda/BotaoDeAjuda';
import { cn } from '@/lib/utils';

/**
 * A moldura da tela do sistema de estilo: o único lugar que escreve o título (h1) das telas. Cabeçalho com o título à esquerda (28 px estreita; 20 px no celular) e,
 * à direita, o contexto (o mês) e a ação principal; `antes` (um "Voltar") e `subtitulo` acompanham o título. `filtros` é a faixa de superfície com linha em cima e
 * embaixo, 52 px de altura mínima, que fica parada ao rolar. O resto é a área de trabalho, que usa a largura toda.
 */
export function Moldura({ titulo, ajuda, antes, subtitulo, contexto, classeDoContexto, acaoPrincipal, filtros, leitura, tituloOculto, aviso, children }: { /** a classe do bloco do contexto e da ação (o Efetivo do dia da Visualização o estende pela largura toda no celular, 6.158) */ classeDoContexto?: string; /** uma faixa de aviso logo abaixo do cabeçalho (o "Travado por" dos assuntos da configuração, 6.98.2) */ aviso?: ReactNode; /** a chave da ajuda desta tela (6.91): o botão "?" aparece ao lado do título, menos com o título oculto (a Grade em tela cheia) */ ajuda?: ChaveDeAjuda; titulo: ReactNode; antes?: ReactNode; subtitulo?: ReactNode; contexto?: ReactNode; acaoPrincipal?: ReactNode; filtros?: ReactNode; /** Tela de leitura: o conteúdo tem até 720 px de largura. */ leitura?: boolean; /** O título fica só para o leitor de tela (a tela cheia da Grade, 6.70). */ tituloOculto?: boolean; children?: ReactNode }) {
  return (
    <section className={cn('grid grid-cols-1 gap-4', leitura && 'mx-auto w-full max-w-180')}>
      <header className={cn('flex flex-wrap items-center justify-between gap-x-4 gap-y-2', tituloOculto && 'contents')}>
        <div className="min-w-0">
          {antes}
          {ajuda && !tituloOculto ? (
            <div className="flex items-center gap-2">
              <h1 className="font-cond text-bloco leading-tight font-semibold md:text-titulo">{titulo}</h1>
              <BotaoDeAjuda chave={ajuda} />
            </div>
          ) : (
            <h1 className={cn('font-cond text-bloco leading-tight font-semibold md:text-titulo', tituloOculto && 'sr-only')}>{titulo}</h1>
          )}
          {subtitulo && <p className="text-corpo text-apagado">{subtitulo}</p>}
        </div>
        {(contexto || acaoPrincipal) && (
          <div className={cn('flex flex-wrap items-center gap-2', classeDoContexto)}>
            {contexto}
            {acaoPrincipal}
          </div>
        )}
      </header>
      {aviso}
      {filtros && (
        <div data-filtros className="sticky top-0 z-10 flex min-h-13 flex-wrap items-center gap-3 border-y border-linha bg-superficie px-3 py-2">
          {filtros}
        </div>
      )}
      {children}
    </section>
  );
}
