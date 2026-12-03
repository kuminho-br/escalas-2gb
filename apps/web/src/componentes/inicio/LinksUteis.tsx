import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { LinkUtil } from 'contratos';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { mensagemDe } from '@/api/cliente';
import { consultaLinks, tirarLink } from '@/api/links-uteis';
import { pedeMenosMovimento } from '@/lib/transicao-login/regra';
import { cn } from '@/lib/utils';
import { IconeDoLink } from './IconeDoLink';
import { JanelaDoLink } from './JanelaDoLink';

/**
 * Os links úteis da pessoa (6.102.3), entre os próximos serviços e os módulos: um carrossel de atalhos para outros sistemas, que abrem em aba nova, com "Adicionar" no último encaixe. No modo de edição
 * cada link ganha o "×" e os ícones tremem de leve. Sem resposta da API o painel some, sem mensagem; enquanto ela não chega, o lugar dele fica reservado.
 */
export function LinksUteis({ chegada }: { chegada?: string }) {
  const consulta = useQuery(consultaLinks);
  if (consulta.isPending) {
    return (
      <div aria-hidden="true" data-lugar-dos-links className="pt-5">
        <div className="chanfrado h-[174px] bg-casco/60 md:h-[166px]" />
      </div>
    );
  }
  if (!Array.isArray(consulta.data)) return null;
  return (
    <div data-chegada={chegada} className="cartao-da-chegada min-w-0 pt-5">
      <Painel links={consulta.data} />
    </div>
  );
}

function Painel({ links }: { links: LinkUtil[] }) {
  const queryClient = useQueryClient();
  const titulo = useId();
  const [editando, setEditando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [adicionando, setAdicionando] = useState(false);
  const [novoLink, setNovoLink] = useState<string | null>(null);
  const trilho = useRef<HTMLUListElement>(null);
  const sobra = useSobra(trilho, links);
  useRodaDeitada(trilho);
  const treme = editando && !pedeMenosMovimento();
  // ao tirar um link o botão clicado sai da tela: o foco vai para o "×" do que ocupou o lugar, ou para o "Adicionar"
  const focarDepois = useRef<number | 'adicionar' | null>(null);
  useLayoutEffect(() => {
    const onde = focarDepois.current;
    if (onde === null) return;
    focarDepois.current = null;
    const el = onde === 'adicionar' ? trilho.current?.querySelector<HTMLElement>('[data-adicionar]') : trilho.current?.querySelectorAll<HTMLElement>('[data-tirar]')[onde];
    el?.focus();
  }, [links]);

  // o link recém-criado entra no fim: o carrossel rola até lá, para ele ficar à vista
  useLayoutEffect(() => {
    const el = trilho.current;
    if (!el || !novoLink || !links.some((l) => l.id === novoLink)) return;
    el.scrollLeft = el.scrollWidth;
    setNovoLink(null);
  }, [links, novoLink]);

  async function tirar(link: LinkUtil, indice: number) {
    setErro(null);
    const ultimo = links.length === 1;
    focarDepois.current = ultimo ? 'adicionar' : Math.min(indice, links.length - 2);
    if (ultimo) setEditando(false);
    try {
      await tirarLink(queryClient, link.id);
    } catch (e) {
      setErro(mensagemDe(e));
    }
  }

  const andar = (sentido: 1 | -1) => {
    const el = trilho.current;
    el?.scrollBy?.({ left: sentido * el.clientWidth, behavior: pedeMenosMovimento() ? 'auto' : 'smooth' });
  };

  return (
    <section aria-labelledby={titulo} className="chanfrado grid min-w-0 gap-1 bg-casco px-3 pt-3 pb-2">
      <header className="flex items-center gap-2">
        <h2 id={titulo} className="font-cond text-nome font-semibold whitespace-nowrap">Links úteis</h2>
        <p className="truncate text-apoio text-apagado max-md:hidden">Seus atalhos para outros sistemas</p>
        <span aria-hidden className="h-px min-w-3 flex-1 bg-linear-to-r from-linha to-transparent" />
        {sobra && (
          <>
            <Seta rotulo="Links anteriores" Icone={ChevronLeft} aoClicar={() => andar(-1)} />
            <Seta rotulo="Mais links" Icone={ChevronRight} aoClicar={() => andar(1)} />
          </>
        )}
        {links.length > 0 && (
          <button
            type="button"
            aria-pressed={editando}
            onClick={() => { setErro(null); setEditando((v) => !v); }}
            className="min-h-[var(--altura-controle)] flex-none border border-linha px-3 text-apoio font-semibold text-apagado hover:text-tinta aria-pressed:border-limao aria-pressed:text-limao"
          >
            {editando ? 'Concluir' : 'Editar'}
          </button>
        )}
      </header>
      {/* a folga (p-1) é para o contorno do foco não ser cortado pela rolagem */}
      <ul ref={trilho} className="flex min-w-0 snap-x snap-proximity gap-2 overflow-x-auto p-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {links.map((l, i) => (
          <li key={l.id} className={CLASSE_DO_ENCAIXE}>
            {editando ? (
              <>
                <span className={CLASSE_DO_ATALHO}>
                  <span data-treme={treme ? '' : undefined} className={treme ? 'icone-tremendo' : undefined}>
                    <IconeDoLink link={l} />
                  </span>
                  <Nome>{l.nome}</Nome>
                </span>
                {/* o alvo tem 44 px; o círculo à vista fica no canto do ícone */}
                <button type="button" data-tirar aria-label={`Tirar ${l.nome}`} onClick={() => void tirar(l, i)} className="absolute top-0 left-1/2 ml-1.5 size-11 rounded-full">
                  <span aria-hidden className="absolute top-0.5 left-2.5 grid size-5 place-items-center rounded-full bg-alerta text-apoio leading-none font-bold text-white">×</span>
                </button>
              </>
            ) : (
              <a href={l.endereco} target="_blank" rel="noopener noreferrer" title={l.endereco} className={cn(CLASSE_DO_ATALHO, 'group hover:text-tinta')}>
                <IconeDoLink link={l} className={cn('motion-safe:transition motion-safe:group-hover:-translate-y-[3px]', l.icone.tipo === 'galeria' && 'group-hover:bg-vinho group-hover:text-white')} />
                <Nome>{l.nome}</Nome>
              </a>
            )}
          </li>
        ))}
        <li className={CLASSE_DO_ENCAIXE}>
          <button type="button" data-adicionar onClick={() => { setErro(null); setAdicionando(true); }} className={cn(CLASSE_DO_ATALHO, 'group hover:text-tinta')}>
            <span aria-hidden className="grid size-12 place-items-center rounded-controle border border-dashed border-encaixe group-hover:border-tinta">
              <Plus className="size-6" />
            </span>
            <Nome>Adicionar</Nome>
          </button>
        </li>
      </ul>
      {erro && <p role="alert" className="px-1 pb-1 text-apoio text-alerta">{erro}</p>}
      {adicionando && <JanelaDoLink aoFechar={() => setAdicionando(false)} aoAdicionar={(l) => setNovoLink(l.id)} />}
    </section>
  );
}

const CLASSE_DO_ENCAIXE = 'relative w-24 flex-none snap-start max-md:w-[76px]';
const CLASSE_DO_ATALHO = 'flex w-full flex-col items-center gap-1.5 rounded-xs px-0.5 py-2 text-center text-apagado';

function Nome({ children }: { children: string }) {
  return (
    <span data-nome-do-link className="line-clamp-2 min-h-9 max-w-full font-cond text-apoio font-semibold [overflow-wrap:anywhere]">
      {children}
    </span>
  );
}

function Seta({ rotulo, Icone, aoClicar }: { rotulo: string; Icone: typeof ChevronLeft; aoClicar: () => void }) {
  return (
    <button type="button" aria-label={rotulo} onClick={aoClicar} className="grid size-[var(--altura-controle)] flex-none place-items-center border border-linha text-apagado hover:text-tinta">
      <Icone aria-hidden className="size-4" />
    </button>
  );
}

/** Há links fora da vista? Medido quando a lista muda e quando o carrossel muda de largura. */
function useSobra(trilho: React.RefObject<HTMLUListElement | null>, links: LinkUtil[]) {
  const [sobra, setSobra] = useState(false);
  useLayoutEffect(() => {
    const el = trilho.current;
    if (!el) return;
    const medir = () => setSobra(el.scrollWidth > el.clientWidth + 2);
    medir();
    if (typeof ResizeObserver === 'function') {
      const observador = new ResizeObserver(medir);
      observador.observe(el);
      return () => observador.disconnect();
    }
    window.addEventListener('resize', medir);
    return () => window.removeEventListener('resize', medir);
  }, [trilho, links]);
  return sobra;
}

/** A roda do mouse (de cima para baixo) anda o carrossel; nas pontas, a página volta a rolar. O ouvinte não é o do React, que não deixa segurar a rolagem da página. */
function useRodaDeitada(trilho: React.RefObject<HTMLUListElement | null>) {
  useEffect(() => {
    const el = trilho.current;
    if (!el) return;
    const aoRodar = (e: WheelEvent) => {
      if (e.ctrlKey || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      const fim = el.scrollWidth - el.clientWidth;
      if (fim <= 2 || (e.deltaY < 0 && el.scrollLeft <= 0) || (e.deltaY > 0 && el.scrollLeft >= fim - 1)) return;
      e.preventDefault();
      // em linhas (Firefox), cada linha vale 16 px
      el.scrollBy?.({ left: e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY, behavior: 'auto' });
    };
    el.addEventListener('wheel', aoRodar, { passive: false });
    return () => el.removeEventListener('wheel', aoRodar);
  }, [trilho]);
}
