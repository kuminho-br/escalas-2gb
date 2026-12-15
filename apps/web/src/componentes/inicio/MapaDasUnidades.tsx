import { Link } from '@tanstack/react-router';
import type { UnidadeNoMapa, UnidadesNoMapa } from 'contratos';
import type { LayerGroup, LeafletKeyboardEvent, Map as MapaDoLeaflet, Marker } from 'leaflet';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/componentes/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/componentes/ui/dialog';
import { cn } from '@/lib/utils';

/** "3 unidades no mapa"; com uma, "1 unidade no mapa". */
export const contaDoMapa = (n: number) => `${n} ${n === 1 ? 'unidade' : 'unidades'} no mapa`;
/** A rota até a unidade, no Google Maps (decisão E da 6.102.7). */
export const rotaAte = (u: Pick<UnidadeNoMapa, 'latitude' | 'longitude'>) => `https://www.google.com/maps/dir/?api=1&destination=${u.latitude},${u.longitude}`;

const CAMADA = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const ATRIBUICAO = '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';
const escapar = (t: string) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
/** O losango de cada unidade: o nome vai como texto (o leitor de tela o lê; na tela, aparece com o ponto escolhido, com o mouse em cima ou com o foco). */
const htmlDoPino = (u: UnidadeNoMapa, sua: boolean) =>
  `<span class="pino-no-mapa${sua ? ' sua' : ''}"><i aria-hidden="true"></i><b>${escapar(u.sigla)}</b>${sua ? '<span class="sr-only">, a sua unidade</span>' : ''}</span>`;
/**
 * A unidade que a janela destaca como a da pessoa (6.203): a dela ou, sem posição, a primeira de cima que está no mapa. As siglas se repetem entre grupamentos: a de cima é conferida com a mãe dela.
 */
function suaNoMapa(unidades: UnidadeNoMapa[], suaId: string, caminho: string[]): string | null {
  if (unidades.some((u) => u.id === suaId)) return suaId;
  for (let i = caminho.length - 2; i >= 0; i--) {
    const deCima = unidades.find((u) => u.sigla === caminho[i] && u.deCima === (caminho[i - 1] ?? null));
    if (deCima) return deCima.id;
  }
  return null;
}
const calmo = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

type Escopo = 'grupamento' | 'todas';
type Leaflet = { L: typeof import('leaflet'); mapa: MapaDoLeaflet; pinos: LayerGroup };

/**
 * "As unidades no mapa" (6.102.7): abre por cima da tela inicial, pelo "Ver no mapa" do rodapé. A escolha "2º GB" (o grupamento da pessoa) ou "Todas"; o mapa do OpenStreetMap com um losango por
 * unidade (a da pessoa em vermelho, com o pulso; a escolhida em brasa, com o nome); a lista ao lado (embaixo, no celular), em que a escolhida mostra o endereço, "Abrir a rota" e "Ver na Árvore
 * hierárquica"; "N unidades no mapa" e "Voltar à tela inicial". O Leaflet só carrega quando a janela abre; se o mapa não carregar, a lista continua valendo.
 */
export function MapaDasUnidades({ dados, suaId: daPessoa, caminho, veArvore, aoFechar, voltarFoco }: {
  dados: UnidadesNoMapa;
  suaId: string;
  /** as siglas do alto até a unidade da pessoa: por elas se acha a de cima quando a dela não tem posição (6.203) */
  caminho: string[];
  /** a pessoa vê o módulo Árvore hierárquica (quem não vê seria mandado de volta à tela inicial): só então a escolhida traz "Ver na Árvore hierárquica" */
  veArvore: boolean;
  aoFechar: () => void;
  voltarFoco?: () => void;
}) {
  const { unidades, grupamento } = dados;
  const suaId = suaNoMapa(unidades, daPessoa, caminho);
  const doGrupamento = useMemo(() => (grupamento ? unidades.filter((u) => grupamento.ids.includes(u.id)) : []), [unidades, grupamento]);
  // abre no grupamento (decisão C); sem nenhuma unidade dele no mapa, em "Todas"
  const [escopo, setEscopo] = useState<Escopo>(doGrupamento.length ? 'grupamento' : 'todas');
  const visiveis = escopo === 'grupamento' ? doGrupamento : unidades;
  const [escolhida, setEscolhida] = useState<string | null>(visiveis.some((u) => u.id === suaId) ? suaId : null);
  const caixa = useRef<HTMLDivElement>(null);
  const leaflet = useRef<Leaflet | null>(null);
  // os losangos da escolha, por unidade: escolher só troca a marca (refazê-los tiraria o foco de quem usa o teclado)
  const pinos = useRef(new Map<string, Marker>());
  const escolhidaAgora = useRef(escolhida);
  escolhidaAgora.current = escolhida;
  const [pronto, setPronto] = useState(false);
  const [falhou, setFalhou] = useState(false);
  const chaveDosVisiveis = visiveis.map((u) => u.id).join(',');

  // o mapa: só quando a janela abre, e some com ela
  useEffect(() => {
    let vivo = true;
    (async () => {
      try {
        const [{ default: L }] = await Promise.all([import('leaflet'), import('leaflet/dist/leaflet.css')]);
        if (!vivo || !caixa.current) return;
        const mapa = L.map(caixa.current, { zoomSnap: 0.5 });
        mapa.attributionControl.setPrefix(false);
        L.tileLayer(CAMADA, { maxZoom: 19, attribution: ATRIBUICAO }).addTo(mapa);
        leaflet.current = { L, mapa, pinos: L.layerGroup().addTo(mapa) };
        setPronto(true);
      } catch {
        if (vivo) setFalhou(true);
      }
    })();
    return () => {
      vivo = false;
      leaflet.current?.mapa.remove();
      leaflet.current = null;
    };
  }, []);

  // enquadra as unidades da escolha (a janela acabou de abrir: o tamanho do mapa é conferido antes)
  useEffect(() => {
    const l = leaflet.current;
    if (!l || !visiveis.length) return;
    l.mapa.invalidateSize();
    l.mapa.fitBounds(visiveis.map((u) => [u.latitude, u.longitude] as [number, number]), { padding: [48, 48], maxZoom: 13, animate: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a chave dos visíveis basta
  }, [pronto, chaveDosVisiveis]);

  // os losangos: refeitos só quando muda a escolha "2º GB" / "Todas"
  useEffect(() => {
    const l = leaflet.current;
    if (!l) return;
    l.pinos.clearLayers();
    pinos.current = new Map();
    for (const u of visiveis) {
      const pino = l.L.marker([u.latitude, u.longitude], {
        icon: l.L.divIcon({ className: 'pino-no-mapa-caixa', html: htmlDoPino(u, u.id === suaId), iconSize: [44, 44], iconAnchor: [22, 22] }),
        keyboard: true,
      });
      pino.on('click', () => escolher(u.id, false));
      // o Leaflet põe o losango na ordem do Tab, como botão, mas não o aciona pelo teclado: o Enter e o espaço escolhem, como num botão
      pino.on('keydown', (e) => {
        const tecla = (e as LeafletKeyboardEvent).originalEvent;
        if (tecla.key !== 'Enter' && tecla.key !== ' ') return;
        tecla.preventDefault();
        escolher(u.id, false);
      });
      pino.addTo(l.pinos);
      pinos.current.set(u.id, pino);
    }
    marcarEscolhida(escolhidaAgora.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- os visíveis entram pela chave
  }, [pronto, chaveDosVisiveis, suaId]);

  // a escolhida: a marca (aria-pressed, a brasa e o nome) e por cima das outras
  useEffect(() => marcarEscolhida(escolhida), [escolhida]);
  function marcarEscolhida(id: string | null) {
    for (const [uid, pino] of pinos.current) {
      pino.getElement()?.setAttribute('aria-pressed', String(uid === id));
      pino.setZIndexOffset(uid === id ? 1000 : uid === suaId ? 500 : 0);
    }
  }

  /** Escolhe a unidade; pela lista, o mapa vai até ela. */
  function escolher(id: string, levarOMapa = true) {
    setEscolhida(id);
    const u = unidades.find((x) => x.id === id);
    if (levarOMapa && u) leaflet.current?.mapa.panTo([u.latitude, u.longitude], { animate: !calmo() });
  }
  function trocarEscopo(novo: Escopo) {
    setEscopo(novo);
    const daqui = novo === 'grupamento' ? doGrupamento : unidades;
    if (!daqui.some((u) => u.id === escolhida)) setEscolhida(daqui.some((u) => u.id === suaId) ? suaId : null);
  }

  const opcoes: { valor: Escopo; rotulo: string }[] = [...(grupamento && doGrupamento.length ? [{ valor: 'grupamento' as const, rotulo: grupamento.sigla }] : []), { valor: 'todas', rotulo: 'Todas' }];

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && aoFechar()}>
      <DialogContent
        aria-describedby={undefined}
        // sem DialogTrigger, o Radix não sabe para onde devolver o foco: volta a quem abriu ("Ver no mapa")
        onCloseAutoFocus={(e) => {
          e.preventDefault();
          voltarFoco?.();
        }}
        className="mapa-das-unidades max-h-[calc(100dvh-1rem)] w-[min(980px,calc(100%-1.5rem))] max-w-none grid-cols-[minmax(0,1fr)] content-start gap-0 overflow-y-auto p-0 sm:max-w-none"
      >
        <header className="flex flex-wrap items-center gap-x-4 gap-y-2.5 border-b border-linha py-3.5 pr-14 pl-5 sm:pl-6">
          <DialogTitle className="mr-auto font-cond text-bloco font-bold">As unidades no mapa</DialogTitle>
          <div role="group" aria-label="Quais unidades aparecem" className="flex border border-linha">
            {opcoes.map((o, i) => (
              <button
                key={o.valor}
                type="button"
                aria-pressed={escopo === o.valor}
                onClick={() => trocarEscopo(o.valor)}
                className={cn('min-h-11 px-3.5 text-apoio font-semibold text-apagado hover:text-tinta aria-pressed:bg-casco3 aria-pressed:text-tinta aria-pressed:shadow-[inset_0_-2px_0_var(--color-limao)]', i > 0 && 'border-l border-linha')}
              >
                {o.rotulo}
              </button>
            ))}
          </div>
        </header>
        <div className="grid md:grid-cols-[minmax(0,1.7fr)_minmax(15.5rem,1fr)]">
          {/* sem altura mínima: com a proporção, ela forçaria uma largura mínima maior que o celular */}
          <div className="relative aspect-[4/3] w-full min-w-0 bg-casco md:aspect-[25/16]">
            <div ref={caixa} className="absolute inset-0" />
            {falhou && <p className="absolute inset-0 grid place-items-center p-6 text-center text-apoio text-apagado">O mapa não carregou agora. A lista ao lado continua valendo.</p>}
          </div>
          <div className="md:relative">
            <ul aria-label="Unidades no mapa" className="grid content-start border-t border-linha md:absolute md:inset-0 md:overflow-y-auto md:border-t-0 md:border-l">
              {visiveis.map((u) => {
                const sua = u.id === suaId;
                const aberta = u.id === escolhida;
                return (
                  <li key={u.id} className="border-b border-linha last:border-b-0">
                    <button
                      type="button"
                      aria-pressed={aberta}
                      onClick={() => escolher(u.id)}
                      className="grid min-h-11 w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-2.5 gap-y-0.5 border-l-[3px] border-transparent py-2.5 pr-4 pl-3.5 text-left hover:bg-casco2 aria-pressed:border-brasa aria-pressed:bg-casco2"
                    >
                      <i aria-hidden className={cn('size-2.5 rotate-45 border-2', aberta ? 'border-brasa bg-brasa' : sua ? 'border-alerta bg-alerta' : 'border-prata')} />
                      <b className="min-w-0 truncate font-cond text-corpo font-semibold">{u.sigla}</b>
                      {sua ? <span className="bg-alerta px-1.5 text-apoio font-bold text-white">A sua unidade</span> : <span />}
                      {u.deCima && <small className="col-span-2 col-start-2 text-apoio text-apagado">{u.deCima}</small>}
                    </button>
                    {aberta && (
                      <div className="grid gap-1 border-l-[3px] border-brasa bg-casco2 pr-4 pb-3 pl-[2.35rem]">
                        {u.nome !== u.sigla && <p className="text-apoio text-apagado">{u.nome}</p>}
                        {u.endereco.map((l) => <p key={l} className="text-apoio">{l}</p>)}
                        <p className="flex flex-wrap gap-x-4 gap-y-1 pt-0.5">
                          <a href={rotaAte(u)} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center text-apoio underline underline-offset-4 hover:text-brasa md:min-h-0">
                            Abrir a rota
                          </a>
                          {veArvore && (
                            <Link to="/estrutura" search={{ unidade: u.id }} className="inline-flex min-h-11 items-center text-apoio underline underline-offset-4 hover:text-brasa md:min-h-0">
                              Ver na Árvore hierárquica
                            </Link>
                          )}
                        </p>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-linha px-5 py-3 sm:px-6">
          <p role="status" className="text-apoio text-apagado">{contaDoMapa(visiveis.length)}</p>
          <Button type="button" variant="secundario" onClick={aoFechar}>Voltar à tela inicial</Button>
        </footer>
      </DialogContent>
    </Dialog>
  );
}
