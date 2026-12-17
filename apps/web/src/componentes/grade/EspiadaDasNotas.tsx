import { useQuery } from '@tanstack/react-query';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { consultaEu } from '@/api/eu';
import { consultaNotasDoMilitar } from '@/api/notas';

/** Quanto o mouse espera parado no nome até a espiada abrir, e quanto demora para fechar depois que ele sai (6.249, prancha). */
export const ESPERA_PARA_ABRIR = 500;
export const ESPERA_PARA_FECHAR = 250;
const LARGURA = 300;
const FOLGA = 12;
const MARGEM = 8;
/** As notas que a espiada lista; o resto vira "e mais N". */
const MAXIMO_DE_NOTAS = 3;

const ddmm = (dia: string) => `${dia.slice(8, 10)}/${dia.slice(5, 7)}`;
/** Só abre onde há mouse de verdade: no celular (sem passar o mouse) o toque abre a ficha, como sempre. Sem `matchMedia` (teste), vale o computador. */
const temMouse = () => typeof window === 'undefined' || typeof window.matchMedia !== 'function' || window.matchMedia('(hover: hover)').matches;

type Alvo = { chave: string; militarId: string; rotulo: string; topo: number; meio: number; esquerda: number; direita: number };

/**
 * A espiada das notas na Grade do computador (6.249): ao parar o mouse 500 ms no nome de quem tem a faixa vinho, abre um cartão ao lado da coluna do militar com as notas abertas das Escalas (até 3,
 * depois "e mais N"); sai 250 ms depois que o mouse sai (o mouse sobre o cartão o mantém aberto). Não abre pelo teclado nem no celular, e passar o mouse rápido por várias linhas não pede nada: o pedido
 * das notas só sai quando o cartão abre. O clique no nome segue abrindo a ficha.
 * Devolve os dois tratadores do mouse, para a caixa da tabela, e o cartão (num portal, para a caixa que rola não cortá-lo).
 */
export function useEspiadaDasNotas({ rotuloDe, hoje }: { rotuloDe: (militarId: string, unidadeId: string) => string | null; hoje: string }) {
  const [aberta, setAberta] = useState<Alvo | null>(null);
  const abertaChave = useRef<string | null>(null);
  const paraAbrir = useRef<number | undefined>(undefined);
  const paraFechar = useRef<number | undefined>(undefined);

  const cancelarAbertura = () => { window.clearTimeout(paraAbrir.current); paraAbrir.current = undefined; };
  const cancelarFechamento = () => { window.clearTimeout(paraFechar.current); paraFechar.current = undefined; };
  const fechar = useCallback(() => { window.clearTimeout(paraFechar.current); paraFechar.current = undefined; abertaChave.current = null; setAberta(null); }, []);
  /** Rolar ou clicar: o nome saiu de baixo do mouse ou a ficha vai abrir. Fecha o cartão e desiste de um que ainda esperava os 500 ms. */
  const encerrar = useCallback(() => { window.clearTimeout(paraAbrir.current); paraAbrir.current = undefined; fechar(); }, [fechar]);
  const agendarFechamento = () => {
    if (paraFechar.current !== undefined) return;
    paraFechar.current = window.setTimeout(fechar, ESPERA_PARA_FECHAR);
  };
  useEffect(() => () => { window.clearTimeout(paraAbrir.current); window.clearTimeout(paraFechar.current); }, []);
  // o cartão é fixo na janela: rolar a página (ou qualquer caixa) o deixaria longe do nome, e uma abertura que esperava os 500 ms cairia em outra linha
  useEffect(() => {
    window.addEventListener('scroll', encerrar, true);
    return () => window.removeEventListener('scroll', encerrar, true);
  }, [encerrar]);

  const aoMover = (e: MouseEvent) => {
    const alvo = e.target as Element;
    if (alvo.closest('[data-espiada]')) return;
    const placa = alvo.closest<HTMLElement>('[data-abrir-ficha][data-faixa-de-nota]');
    const linha = placa?.closest<HTMLElement>('tr[data-militar]');
    if (!placa || !linha || !temMouse()) {
      cancelarAbertura();
      if (abertaChave.current) agendarFechamento();
      return;
    }
    const militarId = linha.dataset.militar!;
    const unidadeId = linha.dataset.unidade ?? '';
    const chave = `${militarId}|${unidadeId}`;
    cancelarAbertura();
    if (abertaChave.current === chave) { cancelarFechamento(); return; }
    // outro nome com a faixa: o cartão que está aberto sai e o novo espera o mouse parar
    if (abertaChave.current) agendarFechamento();
    paraAbrir.current = window.setTimeout(() => {
      paraAbrir.current = undefined;
      const r = placa.getBoundingClientRect();
      abertaChave.current = chave;
      cancelarFechamento();
      setAberta({ chave, militarId, rotulo: rotuloDe(militarId, unidadeId) ?? '', topo: r.top, meio: r.top + r.height / 2, esquerda: r.left, direita: r.right });
    }, ESPERA_PARA_ABRIR);
  };
  const aoSair = () => {
    cancelarAbertura();
    if (abertaChave.current) agendarFechamento();
  };

  const cartao: ReactNode = aberta && typeof document !== 'undefined'
    ? createPortal(<Cartao key={aberta.chave} alvo={aberta} hoje={hoje} aoEntrar={cancelarFechamento} aoSair={agendarFechamento} />, document.body)
    : null;
  return { aoMover, aoSair, aoEncerrar: encerrar, cartao };
}

function Cartao({ alvo, hoje, aoEntrar, aoSair }: { alvo: Alvo; hoje: string; aoEntrar: () => void; aoSair: () => void }) {
  const notas = useQuery({ ...consultaNotasDoMilitar(alvo.militarId), staleTime: 30_000 });
  const eu = useQuery(consultaEu);
  const ref = useRef<HTMLDivElement>(null);
  const [lugar, setLugar] = useState({ esquerda: alvo.direita + FOLGA, topo: alvo.topo - 4, bico: 16, bicoNaDireita: false });
  const abertas = (notas.data ?? []).filter((n) => !n.encerrada && n.modulo === 'escalas');
  const mostrando = abertas.length > 0;
  // cabe na janela: sem espaço à direita da coluna, o cartão vai para a esquerda; perto do pé da tela, sobe
  useLayoutEffect(() => {
    const c = ref.current;
    if (!c) return;
    const altura = c.offsetHeight;
    const doLado = alvo.direita + FOLGA + LARGURA + MARGEM > window.innerWidth;
    const esquerda = doLado ? Math.max(MARGEM, alvo.esquerda - FOLGA - LARGURA) : alvo.direita + FOLGA;
    const topo = Math.max(MARGEM, Math.min(alvo.topo - 4, window.innerHeight - altura - MARGEM));
    const bico = Math.max(10, Math.min(alvo.meio - topo - 6, Math.max(10, altura - 22)));
    setLugar({ esquerda, topo, bico, bicoNaDireita: doLado });
  }, [alvo, mostrando, abertas.length]);
  if (!mostrando) return null;
  const aparecem = abertas.slice(0, MAXIMO_DE_NOTAS);
  return (
    <div
      ref={ref}
      role="tooltip"
      data-espiada
      onMouseEnter={aoEntrar}
      onMouseLeave={aoSair}
      style={{ left: lugar.esquerda, top: lugar.topo }}
      className="fixed z-50 w-[300px] rounded-superficie border border-linha bg-superficie px-3.5 pt-3 pb-2.5 text-apoio leading-[19px] text-tinta shadow-por-cima"
    >
      <span
        aria-hidden
        style={{ top: lugar.bico }}
        className={lugar.bicoNaDireita ? 'absolute -right-[7px] size-3 rotate-45 border-t border-r border-linha bg-superficie' : 'absolute -left-[7px] size-3 rotate-45 border-b border-l border-linha bg-superficie'}
      />
      <header className="mb-2 flex items-center gap-[7px] font-cond text-corpo leading-none font-semibold">
        <i aria-hidden className="h-4 w-[5px] rounded-[2px] bg-vinho-texto" />
        {abertas.length} {abertas.length === 1 ? 'nota' : 'notas'} das Escalas
        {alvo.rotulo && <small className="ml-auto font-sans text-[12px] leading-none font-normal text-apagado">{alvo.rotulo}</small>}
      </header>
      <ul>
        {aparecem.map((n) => {
          const autor = n.autorId === eu.data?.usuario.id ? 'você' : (n.autor ?? 'alguém que saiu do sistema');
          return (
            <li key={n.id} className="border-t border-linha py-1.5 first:border-t-0 first:pt-0">
              <p className="text-corpo leading-5 font-medium [overflow-wrap:anywhere]">{n.texto}</p>
              <small className="block text-apagado">
                {autor}, {ddmm(n.criadaEm)} ·{' '}
                {!n.prazo ? 'sem prazo' : n.prazo < hoje ? <span data-vencida className="font-semibold text-pendencia">prazo venceu em {ddmm(n.prazo)}</span> : `prazo ${ddmm(n.prazo)}`}
              </small>
            </li>
          );
        })}
        {abertas.length > MAXIMO_DE_NOTAS && <li data-mais className="border-t border-linha py-1.5 text-apagado">e mais {abertas.length - MAXIMO_DE_NOTAS}</li>}
      </ul>
      <footer className="mt-1.5 border-t border-linha pt-[7px] text-[12px] text-apagado">Clique no nome para abrir a ficha, com as notas no alto.</footer>
    </div>
  );
}
