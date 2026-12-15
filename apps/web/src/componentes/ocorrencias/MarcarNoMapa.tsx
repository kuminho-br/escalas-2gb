// "Marcar no mapa" no formulário da ocorrência (6.210.3): um mapa pequeno que abre embaixo do endereço, só quando a pessoa pede; o clique marca o ponto e "Usar este ponto" põe as coordenadas no campo.
import { useEffect, useRef, useState } from 'react';
import { Crosshair } from 'lucide-react';
import { Button } from '@/componentes/ui/button';
import type { Coordenadas } from '@/lib/coordenadas';
import { aoLimite, carregarGoogleMaps, codigoDoMapa, MapaIndisponivel, type MapaDoGoogle, type MarcadorDoGoogle, type MotivoDoMapa } from '@/lib/google-maps';
import { cn } from '@/lib/utils';
import { AvisoDeMapa } from './pecas';

/** O centro de partida quando ainda não há ponto: Pernambuco inteiro. */
const CENTRO_DE_PERNAMBUCO = { lat: -8.28, lng: -35.07 };

export function MarcarNoMapa({ inicial, aoUsar, aoFechar }: { inicial: Coordenadas | null; aoUsar: (c: Coordenadas) => void; aoFechar: () => void }) {
  const caixa = useRef<HTMLDivElement>(null);
  // o centro do mapa, para quem marca pelo teclado: preenchido quando o mapa existe
  const marcarCentro = useRef<(() => void) | null>(null);
  const [mapaPronto, setMapaPronto] = useState(false);
  const [indisponivel, setIndisponivel] = useState<MotivoDoMapa | null>(null);
  const [ponto, setPonto] = useState<Coordenadas | null>(inicial);
  const [tentativa, setTentativa] = useState(0);

  useEffect(() => aoLimite(() => setIndisponivel('limite')), []);

  useEffect(() => {
    let vivo = true;
    let mapa: MapaDoGoogle | null = null;
    let marcador: MarcadorDoGoogle | null = null;
    let escuta: { remove(): void } | null = null;
    setIndisponivel(null);
    void (async () => {
      try {
        const google = await carregarGoogleMaps();
        const [{ Map }, { AdvancedMarkerElement }] = await Promise.all([google.importLibrary('maps'), google.importLibrary('marker')]);
        if (!vivo || !caixa.current) return;
        mapa = new Map(caixa.current, {
          center: inicial ?? CENTRO_DE_PERNAMBUCO,
          zoom: inicial ? 16 : 8,
          mapId: codigoDoMapa(),
          mapTypeControl: false,
          streetViewControl: false,
          fullscreenControl: false,
          clickableIcons: false,
          // a rolagem da janela não pode ficar presa no mapa: com um dedo a página rola, com dois o mapa anda
          gestureHandling: 'cooperative',
        });
        const pino = () => {
          const el = document.createElement('div');
          el.className = 'pino-de-ocorrencia';
          el.dataset.estado = 'acionada';
          return el;
        };
        const marcar = (c: Coordenadas) => {
          if (marcador) marcador.position = c;
          else marcador = new AdvancedMarkerElement({ map: mapa, position: c, content: pino(), title: 'Local da ocorrência' });
        };
        if (inicial) marcar(inicial);
        setMapaPronto(true);
        marcarCentro.current = () => {
          const centro = mapa?.getCenter();
          if (!centro) return;
          const c = { lat: centro.lat(), lng: centro.lng() };
          marcar(c);
          setPonto(c);
        };
        escuta = mapa.addListener('click', (e) => {
          if (!e.latLng) return;
          const c = { lat: e.latLng.lat(), lng: e.latLng.lng() };
          marcar(c);
          setPonto(c);
        });
      } catch (e) {
        if (vivo) setIndisponivel(e instanceof MapaIndisponivel ? e.motivo : 'falhou');
      }
    })();
    return () => {
      vivo = false;
      setMapaPronto(false);
      marcarCentro.current = null;
      escuta?.remove();
      if (marcador) marcador.map = null;
    };
    // o ponto de partida vale só ao abrir
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tentativa]);

  return (
    <section role="region" aria-label="Mapa para marcar o local" className="grid gap-2 rounded-controle border border-linha bg-passa p-2.5">
      {indisponivel && <AvisoDeMapa motivo={indisponivel} aoTentarDeNovo={() => setTentativa((t) => t + 1)} />}
      {/* a caixa nunca sai da tela: com ela escondida o mapa que falhou refaz no mesmo lugar, no "Tentar de novo" */}
      <div className={cn('grid gap-2', indisponivel && 'hidden')}>
        <p className="text-apoio text-apagado">Toque no lugar da ocorrência, ou leve o mapa até ele e use o centro. Dá para mexer o ponto tocando de novo.</p>
        <div ref={caixa} role="application" aria-label="Mapa" className="h-64 w-full overflow-hidden rounded-controle bg-passa" />
      </div>
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="secundario" onClick={aoFechar}>
          Fechar
        </Button>
        {!indisponivel && (
          <Button type="button" variant="secundario" disabled={!mapaPronto} onClick={() => marcarCentro.current?.()}>
            <Crosshair aria-hidden />
            Usar o centro do mapa
          </Button>
        )}
        {!indisponivel && (
          <Button type="button" disabled={!ponto} onClick={() => ponto && aoUsar(ponto)}>
            Usar este ponto
          </Button>
        )}
      </div>
    </section>
  );
}
