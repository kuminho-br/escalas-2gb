// O Google Maps (6.210.3, decisões 18 e 19). O site só carrega o script quando alguém pede o mapa ou o local de uma ocorrência (a cota gratuita é por uso), e nunca sem a chave: a chave é da conta
// do Google Cloud da unidade, mora numa variável pública da hospedagem (VITE_GOOGLE_MAPS_KEY, restrita ao domínio no Google Cloud) e jamais entra no repositório. O limite diário de uso é configurado no
// Google Cloud, em cada serviço; quando ele chega, o Google recusa a chave: o site guarda "limite do dia" e deixa de chamar até o dia seguinte. Sem mapa, o serviço segue pelo endereço escrito.
import { hoje } from './meses';

/** O que o site usa do Google: só as bibliotecas e os campos que as telas leem (sem instalar os tipos do Google, que são grandes). */
export interface PosicaoDoGoogle { lat: number; lng: number }
export interface EventoDeCliqueNoMapa { latLng: { lat(): number; lng(): number } | null }
export interface MapaDoGoogle {
  setCenter(p: PosicaoDoGoogle): void;
  setZoom(z: number): void;
  panTo(p: PosicaoDoGoogle): void;
  getCenter(): { lat(): number; lng(): number } | undefined;
  fitBounds(limites: unknown, margem?: number): void;
  addListener(evento: 'click', f: (e: EventoDeCliqueNoMapa) => void): { remove(): void };
}
export interface MarcadorDoGoogle {
  position: PosicaoDoGoogle | null;
  map: MapaDoGoogle | null;
  addListener(evento: 'click', f: () => void): { remove(): void };
}
export interface SugestaoDoGoogle {
  placePrediction: { text: { text: string }; mainText?: { text: string }; secondaryText?: { text: string } } | null;
}
export interface BibliotecasDoGoogle {
  maps: { Map: new (el: HTMLElement, opcoes: Record<string, unknown>) => MapaDoGoogle; LatLngBounds: new () => { extend(p: PosicaoDoGoogle): void } };
  marker: { AdvancedMarkerElement: new (opcoes: { map?: MapaDoGoogle | null; position?: PosicaoDoGoogle; content?: HTMLElement; title?: string; gmpClickable?: boolean }) => MarcadorDoGoogle };
  places: {
    AutocompleteSuggestion: { fetchAutocompleteSuggestions(pedido: Record<string, unknown>): Promise<{ suggestions: SugestaoDoGoogle[] }> };
    AutocompleteSessionToken: new () => unknown;
  };
}
export interface GoogleMaps {
  importLibrary<K extends keyof BibliotecasDoGoogle>(nome: K): Promise<BibliotecasDoGoogle[K]>;
}

export type MotivoDoMapa = 'sem-chave' | 'limite' | 'falhou';

/** O mapa não está disponível, e o porquê: sem a chave configurada, limite do dia atingido ou o script que não carregou. */
export class MapaIndisponivel extends Error {
  constructor(readonly motivo: MotivoDoMapa) {
    super(`Mapa indisponível: ${motivo}`);
    this.name = 'MapaIndisponivel';
  }
}

/** A chave pública do mapa; null quando a hospedagem não a tem (o normal até a unidade criar a conta do Google Cloud). */
export const chaveDoGoogle = (): string | null => import.meta.env.VITE_GOOGLE_MAPS_KEY?.trim() || null;
/** O estilo do mapa (opcional); o do Google sem personalização vale como o código de demonstração dele. */
export const codigoDoMapa = (): string => import.meta.env.VITE_GOOGLE_MAPS_MAP_ID?.trim() || 'DEMO_MAP_ID';

const CHAVE_DO_LIMITE = 'escalas2gb.mapa-limite';
const ouvintes = new Set<() => void>();

/** O limite de uso do dia já chegou (a marca é do dia de Recife em que chegou; amanhã ela deixa de valer). */
export function limiteDoDiaAtingido(): boolean {
  try {
    return localStorage.getItem(CHAVE_DO_LIMITE) === hoje();
  } catch {
    return false;
  }
}

/** Guarda que o limite do dia chegou e avisa quem está com o mapa aberto: ele passa ao estado "o mapa volta amanhã". */
export function registrarLimiteDoDia(): void {
  try {
    localStorage.setItem(CHAVE_DO_LIMITE, hoje());
  } catch {
    // sem armazenamento: só não lembra no próximo carregamento
  }
  ouvintes.forEach((f) => f());
}

/** Esquece a marca do limite do dia: a pessoa quer tentar de novo (a chave ou a restrição pode ter sido corrigida no Google Cloud). Se o Google ainda recusar, a marca volta. */
export function esquecerLimiteDoDia(): void {
  try {
    localStorage.removeItem(CHAVE_DO_LIMITE);
  } catch {
    // sem armazenamento: nada a esquecer
  }
}

/** Quem quer saber quando o limite chega (devolve como parar de escutar). */
export function aoLimite(f: () => void): () => void {
  ouvintes.add(f);
  return () => void ouvintes.delete(f);
}

const CALLBACK = '__iniciarGoogleMaps';
/** O script que não responde nesse prazo (conexão de celular que trava) falha como os outros: a pessoa pode tentar de novo. */
const PRAZO_DO_SCRIPT_MS = 15_000;
let carregando: Promise<GoogleMaps> | null = null;

const doGoogle = (): GoogleMaps | undefined => (window as unknown as { google?: { maps?: GoogleMaps } }).google?.maps;

/**
 * Carrega o Google Maps uma vez, só quando pedido. Sem a chave, nem toca na página (MapaIndisponivel 'sem-chave'); com o limite do dia atingido, também não (MapaIndisponivel 'limite'); o script
 * que não carrega deixa tentar de novo. O Google chama `gm_authFailure` quando recusa a chave ou a cota: o site guarda o limite do dia.
 */
export function carregarGoogleMaps(): Promise<GoogleMaps> {
  const chave = chaveDoGoogle();
  if (!chave) return Promise.reject(new MapaIndisponivel('sem-chave'));
  if (limiteDoDiaAtingido()) return Promise.reject(new MapaIndisponivel('limite'));
  const pronto = doGoogle();
  if (pronto) return Promise.resolve(pronto);
  if (carregando) return carregando;
  const janela = window as unknown as Record<string, unknown>;
  janela.gm_authFailure = () => registrarLimiteDoDia();
  carregando = new Promise<GoogleMaps>((resolve, reject) => {
    const script = document.createElement('script');
    const parametros = new URLSearchParams({ key: chave, loading: 'async', v: 'weekly', language: 'pt-BR', region: 'BR', callback: CALLBACK });
    const prazo = setTimeout(() => {
      script.remove();
      carregando = null;
      reject(new MapaIndisponivel('falhou'));
    }, PRAZO_DO_SCRIPT_MS);
    janela[CALLBACK] = () => {
      // carregado: daqui em diante vale o que a página já tem
      clearTimeout(prazo);
      carregando = null;
      resolve(doGoogle()!);
    };
    script.src = `https://maps.googleapis.com/maps/api/js?${parametros}`;
    script.async = true;
    script.addEventListener('error', () => {
      clearTimeout(prazo);
      script.remove();
      carregando = null;
      reject(new MapaIndisponivel('falhou'));
    });
    document.head.appendChild(script);
  });
  return carregando;
}
