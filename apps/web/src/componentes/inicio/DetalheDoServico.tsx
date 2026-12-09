import { Link } from '@tanstack/react-router';
import type { MeuServico } from 'contratos';
import { TriangleAlert, X } from 'lucide-react';
import { useId, type CSSProperties } from 'react';
import { Button } from '@/componentes/ui/button';
import { diaDaSemanaCurto, diaDoMes, emServicoAgora, horarioCurto, linhaDoDia, nomeDoEstado, progressoDoTurno, tituloDoServico } from '@/lib/proximos-servicos';
import { COM_PESO } from '@/lib/com-peso';
import { cn } from '@/lib/utils';

/**
 * O conteúdo do painel do próximo serviço (6.136, item 150, forma B): o alto com o dia grande, o título ("Pronto, das 19h às 7h"), a linha do dia e as etiquetas do estado;
 * a faixa "Em serviço agora" com a linha do turno; os avisos da prévia e da retificação; a escala com a unidade; e a guarnição, com a função de cada um e "Você" no seu lugar.
 * Sem viatura e sem local (decisão de 06/12). `embarque` liga as animações de chegada (o `.detalhe-embarca` do estilo.css), que somem para quem pede menos movimento.
 */
export function DetalheDoServico({ s, agora, aoFechar, idDoTitulo }: { s: MeuServico; agora: Date; aoFechar: () => void; idDoTitulo: string }) {
  const ids = useId();
  const acesa = emServicoAgora(s, agora);
  const previa = s.estado === 'previa';
  const inicio = horarioCurto(s.inicio, s.inicio).split(' às ')[0]!;
  const fim = horarioCurto(s.inicio, s.fim).split(' às ')[1]!;
  return (
    <>
      <header className="detalhe-alto grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-5 pt-5 pb-4 max-md:grid-cols-[auto_minmax(0,1fr)] max-md:px-4 max-md:pt-4">
        <div aria-hidden className="grid min-w-13 justify-items-center">
          <b className="font-numero text-dia font-bold tracking-tight">{diaDoMes(s.data)}</b>
          <small className="text-apoio font-semibold text-apagado">{diaDaSemanaCurto(s.data)}</small>
        </div>
        <div className="min-w-0">
          <h3 id={idDoTitulo} className="font-cond text-bloco leading-tight font-bold text-balance md:text-titulo">{tituloDoServico(s)}</h3>
          <p className="mt-1 text-corpo text-apagado">{linhaDoDia(s)}</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {s.estado && <span className="inline-flex h-5.5 items-center rounded-controle bg-passa px-2 text-xs font-medium text-apagado">{nomeDoEstado(s.estado)}</span>}
            {s.emRetificacao && <span className="inline-flex h-5.5 items-center rounded-controle bg-pendencia-fundo px-2 text-xs font-semibold text-pendencia">Escala em retificação</span>}
          </div>
        </div>
        <Button type="button" variant="discreto" size="icon-sm" aria-label="Fechar" onClick={aoFechar} className="-mt-2 -mr-1.5 self-start rounded-full max-md:col-span-2 max-md:col-start-1 max-md:row-start-1 max-md:-mb-1.5 max-md:justify-self-end">
          <X aria-hidden />
        </Button>
      </header>
      {acesa && (
        <div className="detalhe-agora grid gap-2 px-5 pt-3 pb-3.5 max-md:px-4">
          <span className="flex items-center gap-2 font-cond text-corpo font-semibold text-brasa">
            <span aria-hidden className="lampada size-2 flex-none rounded-full bg-brasa motion-safe:animate-lampada" />
            Em serviço agora
          </span>
          <div role="img" aria-label={`O turno começou às ${inicio} e termina às ${fim}`} style={{ '--pct': `${progressoDoTurno(s, agora).toFixed(1)}%` } as CSSProperties} className="detalhe-turno relative h-5.5 rounded-sm bg-passa">
            <span className="feito absolute inset-y-0 left-0 rounded-l-sm" />
            <span className="pt absolute -inset-y-0.75 w-0.5 bg-brasa" />
          </div>
          <div aria-hidden className="-mt-0.5 flex justify-between text-xs font-semibold text-apagado">
            <span>{inicio}</span>
            <span>{fim}</span>
          </div>
        </div>
      )}
      {previa && (
        <p className="detalhe-aviso flex items-start gap-2.5 bg-pendencia-fundo px-5 py-2.5 text-apoio text-pendencia max-md:px-4">
          <TriangleAlert aria-hidden className="mt-0.5 size-4 flex-none" />
          <span><b className="font-semibold">Em prévia.</b> Pode mudar até o dia do serviço.</span>
        </p>
      )}
      {s.emRetificacao && (
        <p className="detalhe-aviso flex items-start gap-2.5 bg-pendencia-fundo px-5 py-2.5 text-apoio text-pendencia max-md:px-4">
          <TriangleAlert aria-hidden className="mt-0.5 size-4 flex-none" />
          <span><b className="font-semibold">Escala em retificação.</b> O escalante está corrigindo a escala. Confira de novo perto do dia.</span>
        </p>
      )}
      <div className="detalhe-miolo grid gap-4 px-5 pt-4 pb-2.5 max-md:px-4">
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-3">
          <dt className="font-cond text-apoio font-semibold text-encaixe">Escala</dt>
          <dd className="text-corpo">{`${s.escala ?? 'Sem escala'} · ${s.unidadeSigla}`}</dd>
        </dl>
        {s.guarnicao ? (
          <section aria-labelledby={`${ids}-g`} className="grid gap-2">
            <h4 id={`${ids}-g`} className="detalhe-h4 flex items-center gap-2.5 font-cond text-corpo font-semibold">
              Guarnição <span className="text-apagado">{s.guarnicao}</span>
            </h4>
            <ol className="grid gap-1.5">
              {s.composicao.map((c, i) => (
                <li
                  key={`${c.patente}-${c.nomeGuerra}-${i}`}
                  data-eu={c.eu ? '' : undefined}
                  style={{ '--i': i } as CSSProperties}
                  className={cn('detalhe-lugar relative grid min-h-10.5 grid-cols-[5.75rem_auto_minmax(0,1fr)_auto] items-center gap-2.5 bg-passa py-1.5 pr-3 pl-3.5 max-md:grid-cols-[4.75rem_auto_minmax(0,1fr)_auto]')}
                >
                  <span className={cn('font-cond text-apoio leading-tight font-semibold text-apagado', c.eu && 'text-brasa')}>{c.funcao ?? 'Sem função'}</span>
                  <span className="font-cond text-apoio font-semibold text-encaixe">{c.patente}</span>
                  <b className="truncate font-cond text-nome leading-tight font-semibold">{c.eu ? 'Você' : c.nomeGuerra}</b>
                  {c.eu ? <span aria-hidden className="detalhe-losango grid size-5.5 place-items-center bg-brasa" /> : <span />}
                </li>
              ))}
            </ol>
          </section>
        ) : s.dosOficiais || s.escala === null ? null : (
          // a escala dos oficiais e o serviço sem escala (6.119) não têm guarnições: nada a esperar
          <section aria-labelledby={`${ids}-g`} className="grid gap-2">
            <h4 id={`${ids}-g`} className="detalhe-h4 flex items-center gap-2.5 font-cond text-corpo font-semibold">Guarnição · A definir</h4>
            <p className="text-corpo text-apagado">O escalante ainda não pôs você numa guarnição. Quando puser, a sua função e quem vai com você aparecem aqui.</p>
            <div aria-hidden className="grid gap-1.5">
              {[0, 1, 2].map((i) => (
                <div key={i} style={{ '--i': i } as CSSProperties} className="detalhe-lugar grid min-h-10.5 grid-cols-[5.75rem_auto_minmax(0,1fr)] items-center gap-2.5 py-1.5 pr-3 pl-3.5 outline-1 -outline-offset-1 outline-dashed outline-linha max-md:grid-cols-[4.75rem_auto_minmax(0,1fr)]">
                  <span className="font-cond text-apoio font-semibold text-encaixe">Função</span>
                  <span />
                  <span className="font-cond text-nome font-semibold text-encaixe">A definir</span>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
      <footer className="detalhe-pe mt-1.5 flex items-center justify-between gap-3 border-t border-linha px-5 pt-3 pb-4 max-md:px-4">
        <span className="text-xs text-encaixe max-md:hidden"><kbd className="inline-block min-w-4.5 rounded-sm border border-linha px-1 text-center text-xs font-semibold">Esc</kbd> fecha.</span>
        {/* o botão claro e cheio, com os cantos cortados (mockup) */}
        <Link to="/minha-escala" className={cn(COM_PESO, 'detalhe-ir inline-flex min-h-10 items-center justify-center bg-tinta px-4 font-cond text-corpo font-semibold text-fundo focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tinta max-md:min-h-11 max-md:flex-1')}>Ver a minha escala</Link>
      </footer>
    </>
  );
}
