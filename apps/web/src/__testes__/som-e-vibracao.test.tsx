import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { guardarNoAparelho, sentir, somEVibracaoLigados } from '@/lib/sensacao';

// 6.136, Task 2 (item 155): o som e a vibração. A chave vale para o aparelho e vem desligada.
function falsoAudio() {
  const osciladores: { type: string; frequencias: number[] }[] = [];
  const AC = vi.fn(function (this: Record<string, unknown>) {
    this.state = 'running';
    this.currentTime = 0;
    this.destination = {};
    this.resume = vi.fn();
    this.createOscillator = () => {
      const o = { type: '', frequencias: [] as number[] };
      osciladores.push(o);
      return {
        set type(t: string) { o.type = t; },
        frequency: { setValueAtTime: (f: number) => o.frequencias.push(f), exponentialRampToValueAtTime: (f: number) => o.frequencias.push(f) },
        connect: vi.fn(), start: vi.fn(), stop: vi.fn(),
      };
    };
    this.createGain = () => ({ gain: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() }, connect: vi.fn() });
  });
  return { AC, osciladores };
}
const vibrate = vi.fn();
let audio: ReturnType<typeof falsoAudio>;

beforeEach(() => {
  localStorage.clear();
  audio = falsoAudio();
  vi.stubGlobal('AudioContext', audio.AC);
  Object.defineProperty(navigator, 'vibrate', { configurable: true, value: vibrate });
  vibrate.mockClear();
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('a chave "Som e vibração"', () => {
  it('a chave começa desligada e fica guardada no aparelho', () => {
    expect(somEVibracaoLigados()).toBe(false);
    guardarNoAparelho(true);
    expect(somEVibracaoLigados()).toBe(true);
    expect(localStorage.length).toBe(1);
    guardarNoAparelho(false);
    expect(somEVibracaoLigados()).toBe(false);
    expect(localStorage.length).toBe(0);
  });

  it('Review Focus 4: com a chave desligada nenhum AudioContext é criado e nada vibra', () => {
    for (const tipo of ['encaixe', 'recusa', 'abrir'] as const) sentir(tipo);
    expect(audio.AC).not.toHaveBeenCalled();
    expect(vibrate).not.toHaveBeenCalled();
  });

  it('ligada: o encaixe toca um toque curto e grave e vibra 10 ms; a recusa, dois toques que descem e 30-20-30', () => {
    guardarNoAparelho(true);
    sentir('encaixe');
    expect(vibrate).toHaveBeenLastCalledWith(10);
    expect(audio.osciladores).toHaveLength(1);
    expect(audio.osciladores[0]!.frequencias[0]).toBeLessThan(300);
    sentir('recusa');
    expect(vibrate).toHaveBeenLastCalledWith([30, 20, 30]);
    expect(audio.osciladores).toHaveLength(3);
    // o segundo toque da recusa é mais grave que o primeiro
    expect(audio.osciladores[2]!.frequencias[0]).toBeLessThan(audio.osciladores[1]!.frequencias[0]!);
    // um contexto só para a sessão
    expect(audio.AC).toHaveBeenCalledTimes(1);
  });

  it('abrir o detalhe toca (sem vibrar)', () => {
    guardarNoAparelho(true);
    sentir('abrir');
    expect(audio.osciladores).toHaveLength(1);
    expect(vibrate).not.toHaveBeenCalled();
  });

  it('sem vibração no aparelho, ou com o áudio que falha, nada quebra', () => {
    guardarNoAparelho(true);
    Object.defineProperty(navigator, 'vibrate', { configurable: true, value: undefined });
    vi.stubGlobal('AudioContext', vi.fn(() => { throw new Error('sem áudio'); }));
    expect(() => sentir('encaixe')).not.toThrow();
    expect(() => sentir('recusa')).not.toThrow();
    vi.stubGlobal('AudioContext', undefined);
    expect(() => sentir('abrir')).not.toThrow();
  });
});
