// O som e a vibração (6.136, itens 150 e 155): curtos, gerados pela Web Audio API (sem arquivo de áudio) e opcionais. A chave vem desligada: sem ela, nada é criado, tocado nem vibrado.
// Desde a 6.102.9 a escolha é da CONTA (vale em todo aparelho em que a pessoa entrar) e fica no servidor; o `localStorage` do aparelho é só o espelho, para o primeiro som não esperar a rede.
// Onde o aparelho não vibra ou o áudio falha, nada acontece e nada quebra.
import { useSyncExternalStore } from 'react';
import { pedir } from '@/api/cliente';
import { emLaboratorio } from '@/laboratorio/modo';

const CHAVE = 'som-e-vibracao';
/** A marca de que a escolha que este aparelho já tinha foi para a conta (a migração da 6.102.9): ela só vai uma vez. */
const MARCA_DA_MIGRACAO = 'som-e-vibracao-migrado';

export type Sensacao = 'encaixe' | 'recusa' | 'abrir' | 'clique' | 'carimbo' | 'entrar' | 'voltar';

// quem mostra a chave (as Preferências e o rodapé) ouve o espelho: mudar numa muda na outra, e noutra aba
const ouvintes = new Set<() => void>();
const assinar = (f: () => void) => {
  ouvintes.add(f);
  window.addEventListener('storage', f);
  return () => {
    ouvintes.delete(f);
    window.removeEventListener('storage', f);
  };
};

/** O espelho: a chave neste aparelho. */
export function somEVibracaoLigados(): boolean {
  try {
    return localStorage.getItem(CHAVE) === '1';
  } catch {
    return false;
  }
}

/** Escreve só o espelho (o aparelho) e avisa as chaves abertas. Quem muda a escolha de verdade usa `ligarSomEVibracao`. */
export function guardarNoAparelho(ligado: boolean): void {
  try {
    if (ligado) localStorage.setItem(CHAVE, '1');
    else localStorage.removeItem(CHAVE);
  } catch {
    // sem armazenamento (modo privado): o aparelho não guarda; a conta continua valendo na próxima entrada
  }
  for (const f of ouvintes) f();
}

/** A chave "Som e vibração" como o React a lê: sempre a do aparelho, que a conta atualiza ao entrar. */
export function useSomEVibracaoLigado(): boolean {
  return useSyncExternalStore(assinar, somEVibracaoLigados, () => false);
}

const gravarNaConta = (ligado: boolean) => pedir<void>('PUT', '/api/eu/preferencias', { somEVibracao: ligado }).then(() => undefined);

/**
 * A pessoa liga ou desliga: o aparelho muda já (o som do primeiro toque não espera a rede) e a conta grava. A promessa é a da conta: se ela falha (recusa ou sem rede), quem chamou decide o que fazer
 * (as chaves desfazem a escolha e avisam).
 */
export function ligarSomEVibracao(ligado: boolean): Promise<void> {
  guardarNoAparelho(ligado);
  return gravarNaConta(ligado);
}

function lerMarca(): boolean {
  try {
    return localStorage.getItem(MARCA_DA_MIGRACAO) === '1';
  } catch {
    return false;
  }
}
function marcarMigracao(): void {
  try {
    localStorage.setItem(MARCA_DA_MIGRACAO, '1');
  } catch {
    // sem armazenamento: a migração, se for o caso, repete na próxima entrada (e grava a mesma coisa)
  }
}

/**
 * Ao entrar no sistema vale o da conta (`naConta`, do `/api/eu`): o aparelho a copia. Uma exceção, uma vez só: quem ligou o som neste aparelho antes de a escolha ir para a conta (6.136) tem
 * "ligado" gravado na conta, se ela ainda está desligada (a marca no aparelho diz que isso já foi feito). Devolve o valor que a conta passa a ter, ou `undefined` se nada mudou ou não foi possível
 * (sem o dado, no Laboratório, ou com a gravação da migração falhando: ela tenta de novo na entrada seguinte).
 */
export async function sincronizarSomEVibracao(naConta: boolean | undefined): Promise<boolean | undefined> {
  // o Laboratório mostra a conta de um perfil de teste, e não a da pessoa
  if (naConta === undefined || emLaboratorio()) return undefined;
  if (!lerMarca()) {
    if (somEVibracaoLigados() && !naConta) {
      try {
        await gravarNaConta(true);
      } catch {
        return undefined;
      }
      marcarMigracao();
      return true;
    }
    marcarMigracao();
  }
  guardarNoAparelho(naConta);
  return naConta;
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
  // 6.102.9: um toque bem curto e agudo, volume 0,04, ao soltar um botão com peso
  clique: [{ forma: 'sine', de: 1800, ate: 1200, dura: 0.03, volume: 0.04 }],
  // um baque grave, 0,12 s, quando a missão recebe o carimbo
  carimbo: [{ forma: 'sine', de: 110, ate: 42, dura: 0.12, volume: 0.12 }],
  // sobe, como o abrir, um pouco mais longo: a pessoa entra num módulo
  entrar: [{ forma: 'sine', de: 160, ate: 420, dura: 0.32, volume: 0.06 }],
  // desce, o inverso do entrar: a pessoa volta à tela inicial
  voltar: [{ forma: 'sine', de: 420, ate: 160, dura: 0.32, volume: 0.06 }],
};
// o clique, o carimbo, o encaixe e a recusa vibram; entrar e voltar só soam
const VIBRA: Partial<Record<Sensacao, number | number[]>> = { encaixe: 10, recusa: [30, 20, 30], clique: 5, carimbo: 20 };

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
