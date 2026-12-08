// O som e a vibração (6.136, itens 150 e 155): curtos, gerados pela Web Audio API (sem arquivo de áudio) e opcionais. A chave vale para o aparelho (fica no navegador, sem conta e sem
// migração) e vem desligada: sem ela, nada é criado, tocado nem vibrado. Onde o aparelho não vibra ou o áudio falha, nada acontece e nada quebra.

const CHAVE = 'som-e-vibracao';

export type Sensacao = 'encaixe' | 'recusa' | 'abrir';

export function somEVibracaoLigados(): boolean {
  try {
    return localStorage.getItem(CHAVE) === '1';
  } catch {
    return false;
  }
}

export function ligarSomEVibracao(ligado: boolean): void {
  try {
    if (ligado) localStorage.setItem(CHAVE, '1');
    else localStorage.removeItem(CHAVE);
  } catch {
    // sem armazenamento (modo privado): a escolha não fica
  }
}

/** Um contexto de áudio só para a sessão; trocar a classe (nos testes) cria outro. */
let contexto: { de: unknown; ctx: AudioContext } | null = null;

type Nota = { forma: OscillatorType; de: number; ate: number; dura: number; volume: number; apos?: number };
const NOTAS: Record<Sensacao, Nota[]> = {
  // um toque curto e grave
  encaixe: [{ forma: 'triangle', de: 220, ate: 140, dura: 0.08, volume: 0.1 }],
  // dois toques que descem
  recusa: [
    { forma: 'triangle', de: 300, ate: 260, dura: 0.08, volume: 0.1 },
    { forma: 'triangle', de: 200, ate: 150, dura: 0.12, volume: 0.1, apos: 0.1 },
  ],
  // o painel que abre
  abrir: [{ forma: 'sine', de: 160, ate: 420, dura: 0.24, volume: 0.06 }],
};
const VIBRA: Partial<Record<Sensacao, number | number[]>> = { encaixe: 10, recusa: [30, 20, 30] };

function tocar(tipo: Sensacao) {
  const Classe = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Classe) return;
  if (contexto?.de !== Classe) contexto = { de: Classe, ctx: new Classe() };
  const c = contexto.ctx;
  if (c.state === 'suspended') void c.resume();
  const agora = c.currentTime;
  for (const n of NOTAS[tipo]) {
    const o = c.createOscillator();
    const g = c.createGain();
    const inicio = agora + (n.apos ?? 0);
    o.type = n.forma;
    o.frequency.setValueAtTime(n.de, inicio);
    o.frequency.exponentialRampToValueAtTime(n.ate, inicio + n.dura);
    g.gain.setValueAtTime(n.volume, inicio);
    g.gain.exponentialRampToValueAtTime(0.0001, inicio + n.dura);
    o.connect(g);
    g.connect(c.destination);
    o.start(inicio);
    o.stop(inicio + n.dura + 0.02);
  }
}

/** Toca e vibra, só com a chave ligada. */
export function sentir(tipo: Sensacao): void {
  if (!somEVibracaoLigados()) return;
  try {
    const padrao = VIBRA[tipo];
    if (padrao !== undefined) navigator.vibrate?.(padrao);
  } catch {
    // aparelho que não deixa vibrar
  }
  try {
    tocar(tipo);
  } catch {
    contexto = null; // sem áudio
  }
}
