import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { LinkDaUnidade, LinkUtil, UnidadeParaLink } from 'contratos';
import { ChevronLeft, ChevronRight, Pencil, Plus } from 'lucide-react';
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { mensagemDe } from '@/api/cliente';
import { consultaLinksDaUnidade, consultaUnidadesParaLink, tirarLinkDaUnidade } from '@/api/links-da-unidade';
import { pedeMenosMovimento } from '@/lib/transicao-login/regra';
import { COM_PESO } from '@/lib/com-peso';
import { cn } from '@/lib/utils';
import { ATRASO_DA_CHEGADA, atrasoDaChegada, type Chegada } from './chegada';
import { IconeDoLink } from './IconeDoLink';
import { JanelaDoLink } from './JanelaDoLink';

/**
 * Os "Links úteis" da tela inicial, entre os próximos serviços e os módulos: um carrossel de atalhos para outros sistemas, que abrem em aba nova. São os links da unidade (6.128): públicos, de quem está nela ou
 * abaixo dela; quem tem alcance os cadastra. No modo de edição, cada link que a conta altera vira o botão que abre a edição e ganha o "×" (6.143), e os ícones tremem de leve. Os links pessoais estão escondidos
 * por enquanto (6.143): o cadastro e a API deles continuam, sem uso na tela. Sem resposta da API o painel some, sem mensagem; enquanto ela não chega, o lugar dele fica reservado.
 */
export function LinksUteis({ chegada }: { chegada?: Chegada }) {
  const daUnidade = useQuery(consultaLinksDaUnidade);
  const onde = useQuery(consultaUnidadesParaLink);
  if (daUnidade.isPending || onde.isPending) {
    return (
      <div aria-hidden="true" data-lugar-dos-links className="pt-5">
        <div className="chanfrado h-[182px] bg-casco/60 md:h-[174px]" />
      </div>
    );
  }
  // a lista que não chegou conta como vazia
  const links = Array.isArray(daUnidade.data) ? daUnidade.data : [];
  const unidades = Array.isArray(onde.data) ? onde.data : [];
  if (links.length === 0 && unidades.length === 0) return null;
  return (
    <div data-chegada={chegada} style={atrasoDaChegada(ATRASO_DA_CHEGADA.links, chegada)} className="cartao-da-chegada grid min-w-0 gap-3 pt-5">
      <PainelDaUnidade links={links} unidades={unidades} />
    </div>
  );
}

/** Os links da unidade: a sigla de origem em cada um e, para quem cadastra, "+ Link da unidade" e a edição dos que alcança. */
function PainelDaUnidade({ links, unidades }: { links: LinkDaUnidade[]; unidades: UnidadeParaLink[] }) {
  const queryClient = useQueryClient();
  // o link cadastrado numa unidade de baixo, que a conta não vê (a faixa mostra a lotação e as de cima), não aparece na lista: a frase diz onde ele aparece
  const [aviso, setAviso] = useState<string | null>(null);
  const aoCadastrar = (l: LinkUtil) => {
    const novo = l as LinkDaUnidade;
    const lista = queryClient.getQueryData(consultaLinksDaUnidade.queryKey);
    setAviso(Array.isArray(lista) && lista.some((x) => x.id === novo.id) ? null : `Link cadastrado na ${novo.unidadeSigla}. Ele aparece para quem está lotado nela ou abaixo dela.`);
  };
  return (
    <PainelDeLinks
      titulo="Links úteis"
      apoio="Da sua unidade e das de cima"
      links={links}
      vazio={unidades.length > 0 ? 'Nenhum link da sua unidade ou das de cima ainda.' : undefined}
      aviso={aviso}
      tirar={(l) => tirarLinkDaUnidade(queryClient, l.id)}
      imagemDe={(l) => `/api/links-da-unidade/${l.id}/imagem${l.versaoDaImagem ? `?v=${l.versaoDaImagem}` : ''}`}
      adicionar={unidades.length > 0 ? { rotulo: 'Link da unidade', nome: 'Adicionar link da unidade' } : undefined}
      janela={({ aoFechar, aoConcluir, link }) => (
        <JanelaDoLink aoFechar={aoFechar} aoAdicionar={(l) => { aoCadastrar(l); aoConcluir(l.id); }} unidade={{ unidades, link: link as LinkDaUnidade | undefined }} />
      )}
    />
  );
}

/** O link do painel: o da unidade, com a sigla de origem e se a conta o altera. */
type ItemDoPainel = LinkDaUnidade;

function PainelDeLinks({ titulo: textoDoTitulo, apoio, links, vazio, aviso, tirar: tirarNoServidor, imagemDe, adicionar, janela }: {
  titulo: string;
  apoio: string;
  links: ItemDoPainel[];
  /** O que se diz quando não há link nenhum. */
  vazio?: string;
  /** Uma frase de informação sob a lista (o que acabou de acontecer e a pessoa não vê na lista). */
  aviso?: string | null;
  tirar: (link: ItemDoPainel) => Promise<void>;
  /** O endereço da imagem do ícone dos links de PNG. */
  imagemDe: (link: ItemDoPainel) => string;
  /** O botão de adicionar, no cabeçalho; sem isto, a conta não adiciona. */
  adicionar?: { rotulo: string; nome: string };
  /** A janela do formulário (novo, ou editar o link dado); `aoConcluir` recebe o id do link que ficou, para o carrossel rolar até ele. */
  janela: (d: { aoFechar: () => void; aoConcluir: (id: string) => void; link?: ItemDoPainel }) => ReactNode;
}) {
  const titulo = useId();
  const [editando, setEditando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [aberta, setAberta] = useState<{ link?: ItemDoPainel } | null>(null);
  const [novoLink, setNovoLink] = useState<string | null>(null);
  const trilho = useRef<HTMLUListElement>(null);
  const sobra = useSobra(trilho, links);
  const semLinks = links.length === 0 && vazio !== undefined;
  useRodaDeitada(trilho, semLinks);
  const treme = editando && !pedeMenosMovimento();
  const alteraveis = links.filter((l) => l.podeAlterar);
  // ao tirar um link o botão clicado sai da tela: o foco vai para o "×" do que ocupou o lugar, ou para o "Adicionar"
  const focarDepois = useRef<number | 'adicionar' | null>(null);
  const raiz = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const onde = focarDepois.current;
    if (onde === null) return;
    focarDepois.current = null;
    const el = onde === 'adicionar' ? raiz.current?.querySelector<HTMLElement>('[data-adicionar]') : trilho.current?.querySelectorAll<HTMLElement>('[data-tirar]')[onde];
    el?.focus();
  }, [links]);

  // o link recém-criado entra no fim: o carrossel rola até lá, para ele ficar à vista
  useLayoutEffect(() => {
    const el = trilho.current;
    if (!el || !novoLink || !links.some((l) => l.id === novoLink)) return;
    el.scrollLeft = el.scrollWidth;
    setNovoLink(null);
  }, [links, novoLink]);

  async function tirar(link: ItemDoPainel) {
    setErro(null);
    // a posição entre os links que a conta altera (são os que têm "×")
    const indice = alteraveis.indexOf(link);
    const ultimo = alteraveis.length === 1;
    focarDepois.current = ultimo ? 'adicionar' : Math.min(indice, alteraveis.length - 2);
    if (ultimo) setEditando(false);
    try {
      await tirarNoServidor(link);
    } catch (e) {
      setErro(mensagemDe(e));
    }
  }

  const andar = (sentido: 1 | -1) => {
    const el = trilho.current;
    el?.scrollBy?.({ left: sentido * el.clientWidth, behavior: pedeMenosMovimento() ? 'auto' : 'smooth' });
  };

  const abrirJanela = (link?: ItemDoPainel) => { setErro(null); setAberta({ link }); };

  return (
    <section ref={raiz} aria-labelledby={titulo} className="chanfrado grid min-w-0 gap-1 bg-casco px-3 pt-3 pb-2">
      {/* nos aparelhos estreitos, os botões descem para uma segunda linha em vez de sair da tela (o painel da unidade tem mais botões que o dos pessoais) */}
      <header className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <h2 id={titulo} className="font-cond text-nome font-semibold whitespace-nowrap">{textoDoTitulo}</h2>
        <p className="truncate text-apoio text-apagado max-md:hidden">{apoio}</p>
        <span aria-hidden className="h-px min-w-3 flex-1 bg-linear-to-r from-linha to-transparent" />
        <div className="ml-auto flex items-center gap-2">
          {sobra && !semLinks && (
            <>
              <Seta rotulo="Links anteriores" Icone={ChevronLeft} aoClicar={() => andar(-1)} />
              <Seta rotulo="Mais links" Icone={ChevronRight} aoClicar={() => andar(1)} />
            </>
          )}
          {adicionar && (
            <button type="button" data-adicionar aria-label={adicionar.nome} onClick={() => abrirJanela()} className={cn(CLASSE_DO_BOTAO_DO_CABECALHO, 'inline-flex items-center gap-1.5 hover:text-tinta')}>
              <Plus aria-hidden className="size-4" />
              {adicionar.rotulo}
            </button>
          )}
          {alteraveis.length > 0 && (
            <button
              type="button"
              aria-pressed={editando}
              onClick={() => { setErro(null); setEditando((v) => !v); }}
              className={cn(CLASSE_DO_BOTAO_DO_CABECALHO, 'hover:text-tinta aria-pressed:border-limao aria-pressed:text-limao')}
            >
              {editando ? 'Concluir' : 'Editar'}
            </button>
          )}
        </div>
      </header>
      {semLinks ? (
        <p className="px-1 pt-1 pb-2 text-apoio text-apagado">{vazio}</p>
      ) : (
        /* a folga (p-1) é para o contorno do foco não ser cortado pela rolagem */
        <ul ref={trilho} className={cn('flex min-w-0 snap-x snap-proximity gap-2 overflow-x-auto p-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden', editando && 'pr-2')}>
          {links.map((l) => (
            <li key={l.id} className={cn(CLASSE_DO_ENCAIXE, editando ? 'w-26' : 'w-24 max-md:w-[84px]')}>
              {editando && l.podeAlterar ? (
                <>
                  {/* o link inteiro abre a edição (6.143, item 156); o lápis no canto do ícone só avisa */}
                  <button type="button" data-editar-link aria-label={`Editar ${l.nome}`} onClick={() => abrirJanela(l)} className={cn(CLASSE_DO_ATALHO, 'group hover:text-tinta')}>
                    <span className="relative">
                      <span data-treme={treme ? '' : undefined} className={cn('block', treme && 'icone-tremendo')}>
                        <IconeDoLink link={l} src={l.icone.tipo === 'imagem' ? imagemDe(l) : undefined} />
                      </span>
                      <span aria-hidden className="absolute -bottom-1 -left-1.5 grid size-5 place-items-center rounded-full border border-encaixe bg-casco3 text-tinta group-hover:border-tinta">
                        <Pencil className="size-3" />
                      </span>
                    </span>
                    <Nome sigla={l.unidadeSigla}>{l.nome}</Nome>
                  </button>
                  {/* o alvo tem 44 px e começa na borda do ícone, para o clique no ícone não apagar; o círculo à vista fica no canto dele */}
                  <button type="button" data-tirar aria-label={`Tirar ${l.nome}`} onClick={() => void tirar(l)} className="group/tirar absolute top-0 left-1/2 z-10 ml-4 size-11 outline-none">
                    <span aria-hidden className="absolute top-0.5 left-0 grid size-5 place-items-center rounded-full bg-alerta text-apoio leading-none font-bold text-white group-focus-visible/tirar:outline-2 group-focus-visible/tirar:outline-offset-2 group-focus-visible/tirar:outline-ring">×</span>
                  </button>
                </>
              ) : editando ? (
                // o link de quem a conta não altera fica como está, sem abrir: só quem tem alcance sobre a unidade mexe nele
                <span className={cn(CLASSE_DO_ATALHO, 'opacity-60')}>
                  <IconeDoLink link={l} src={l.icone.tipo === 'imagem' ? imagemDe(l) : undefined} />
                  <Nome sigla={l.unidadeSigla}>{l.nome}</Nome>
                </span>
              ) : (
                <a href={l.endereco} target="_blank" rel="noopener noreferrer" title={l.endereco} className={cn(CLASSE_DO_ATALHO, 'group hover:text-tinta')}>
                  <IconeDoLink link={l} src={l.icone.tipo === 'imagem' ? imagemDe(l) : undefined} className={cn('motion-safe:transition motion-safe:group-hover:-translate-y-[3px]', l.icone.tipo === 'galeria' && 'group-hover:bg-vinho group-hover:text-white')} />
                  <Nome sigla={l.unidadeSigla}>{l.nome}</Nome>
                </a>
              )}
            </li>
          ))}
        </ul>
      )}
      {erro && <p role="alert" className="px-1 pb-1 text-apoio text-alerta">{erro}</p>}
      {aviso && <p role="status" className="px-1 pb-1 text-apoio text-apagado">{aviso}</p>}
      {aberta && janela({ aoFechar: () => setAberta(null), aoConcluir: setNovoLink, link: aberta.link })}
    </section>
  );
}

/* no modo de edição o encaixe alarga (104 px): o alvo de 44 px do "×" começa na borda do ícone e acaba onde começa o vizinho, sem entrar nele */
const CLASSE_DO_ENCAIXE = 'relative flex-none snap-start';
const CLASSE_DO_ATALHO = cn(COM_PESO, 'flex w-full flex-col items-center gap-1.5 rounded-xs px-0.5 py-2 text-center text-apagado');
const CLASSE_DO_BOTAO_DO_CABECALHO = 'min-h-[var(--altura-controle)] flex-none border border-linha px-3 text-apoio font-semibold text-apagado';

/** O nome do link, em até duas linhas, e a sigla da unidade de onde ele veio, discreta, logo abaixo. */
function Nome({ children, sigla }: { children: string; sigla: string }) {
  return (
    <>
      <span data-nome-do-link className="line-clamp-2 min-h-9 max-w-full font-cond text-apoio font-semibold [overflow-wrap:anywhere]">
        {children}
      </span>
      <span data-sigla-do-link className="-mt-1 block max-w-full truncate text-apoio font-normal text-apagado">{sigla}</span>
    </>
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
function useSobra(trilho: React.RefObject<HTMLUListElement | null>, links: unknown[]) {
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
function useRodaDeitada(trilho: React.RefObject<HTMLUListElement | null>, semLista: boolean) {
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
  }, [trilho, semLista]);
}
