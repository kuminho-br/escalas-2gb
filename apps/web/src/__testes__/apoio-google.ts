// O Google Maps de mentira (6.210.3): nenhum teste chama o Google. Põe um `google.maps` falso na janela; `carregarGoogleMaps` o usa como já carregado.
import type { EventoDeCliqueNoMapa, GoogleMaps, MapaDoGoogle, MarcadorDoGoogle } from '@/lib/google-maps';

type Opcoes = {
  /** O que as sugestões respondem a cada texto (a ordem é a da lista). */
  sugestoes?: string[];
  /** A sugestão que falha, como o Google faz quando a cota acaba. */
  falhaDasSugestoes?: Error;
  /** As primeiras N chamadas ao `importLibrary('maps')` falham (o Google já carregado, mas a biblioteca não vem). */
  falhasDoImportDoMapa?: number;
};

export function googleDeMentira(opcoes: Opcoes = {}) {
  const cliques: ((e: EventoDeCliqueNoMapa) => void)[] = [];
  const cliquesDosMarcadores: Map<MarcadorDoGoogle, () => void> = new Map();
  const mapas: { opcoes: Record<string, unknown>; centro: { lat: number; lng: number } | null }[] = [];
  const marcadores: (MarcadorDoGoogle & { titulo?: string; elemento?: HTMLElement })[] = [];
  const textos: string[] = [];

  class Mapa implements MapaDoGoogle {
    registro: { opcoes: Record<string, unknown>; centro: { lat: number; lng: number } | null };
    constructor(_el: HTMLElement, o: Record<string, unknown>) {
      this.registro = { opcoes: o, centro: (o.center as { lat: number; lng: number }) ?? null };
      mapas.push(this.registro);
    }
    setCenter(p: { lat: number; lng: number }) { this.registro.centro = p; }
    getCenter() { const c = this.registro.centro; return c ? { lat: () => c.lat, lng: () => c.lng } : undefined; }
    setZoom() {}
    panTo(p: { lat: number; lng: number }) { this.registro.centro = p; }
    fitBounds() {}
    addListener(_e: 'click', f: (e: EventoDeCliqueNoMapa) => void) { cliques.push(f); return { remove: () => void cliques.splice(cliques.indexOf(f), 1) }; }
  }
  class Marcador implements MarcadorDoGoogle {
    position: { lat: number; lng: number } | null;
    map: MapaDoGoogle | null;
    titulo?: string;
    elemento?: HTMLElement;
    constructor(o: { map?: MapaDoGoogle | null; position?: { lat: number; lng: number }; content?: HTMLElement; title?: string }) {
      this.position = o.position ?? null;
      this.map = o.map ?? null;
      this.titulo = o.title;
      this.elemento = o.content;
      marcadores.push(this);
    }
    addListener(_e: 'click', f: () => void) { cliquesDosMarcadores.set(this, f); return { remove: () => void cliquesDosMarcadores.delete(this) }; }
  }
  const bibliotecas = {
    maps: { Map: Mapa, LatLngBounds: class { extend() {} } },
    marker: { AdvancedMarkerElement: Marcador },
    places: {
      AutocompleteSessionToken: class {},
      AutocompleteSuggestion: {
        async fetchAutocompleteSuggestions(pedido: Record<string, unknown>) {
          textos.push(String(pedido.input));
          if (opcoes.falhaDasSugestoes) throw opcoes.falhaDasSugestoes;
          return { suggestions: (opcoes.sugestoes ?? []).map((t) => ({ placePrediction: { text: { text: t } } })) };
        },
      },
    },
  };
  let faltaFalhar = opcoes.falhasDoImportDoMapa ?? 0;
  const maps = {
    importLibrary: async (nome: keyof typeof bibliotecas) => {
      if (nome === 'maps' && faltaFalhar > 0) {
        faltaFalhar--;
        throw new Error('A biblioteca do mapa não veio.');
      }
      return bibliotecas[nome];
    },
  } as unknown as GoogleMaps;
  (window as unknown as { google: { maps: GoogleMaps } }).google = { maps };
  return {
    /** Os textos que foram pedidos às sugestões. */
    textos,
    mapas,
    marcadores,
    clicarNoMapa(lat: number, lng: number) {
      cliques.forEach((f) => f({ latLng: { lat: () => lat, lng: () => lng } }));
    },
    clicarNoMarcador(m: MarcadorDoGoogle) {
      cliquesDosMarcadores.get(m)?.();
    },
    remover() {
      delete (window as unknown as { google?: unknown }).google;
    },
  };
}
