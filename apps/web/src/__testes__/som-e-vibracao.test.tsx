import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { guardarNoAparelho, sentir, somEVibracaoLigados } from '@/lib/sensacao';

// 6.136, Task 2 (item 155): o som e a vibração. A chave vale para o aparelho e vem desligada.
function falsoAudio() {
  const osciladores: { type: string; frequencias: number[]; inicio: number; fim: number }[] = [];
  // o volume de cada toque, na ordem em que os ganhos são criados (um por oscilador)
  const volumes: number[] = [];
  const AC = vi.fn(function (this: Record<string, unknown>) {
    this.state = 'running';
    this.currentTime = 0;
    this.destination = {};
    this.resume = vi.fn();
    this.createOscillator = () => {
      const o = { type: '', frequencias: [] as number[], inicio: 0, fim: 0 };
      osciladores.push(o);
      return {
        set type(t: string) { o.type = t; },
        frequency: { setValueAtTime: (f: number) => o.frequencias.push(f), exponentialRampToValueAtTime: (f: number) => o.frequencias.push(f) },
        connect: vi.fn(), start: (t: number) => { o.inicio = t; }, stop: (t: number) => { o.fim = t; },
      };
    };
    this.createGain = () => ({ gain: { setValueAtTime: (v: number) => volumes.push(v), exponentialRampToValueAtTime: vi.fn() }, connect: vi.fn() });
  });
  return { AC, osciladores, volumes };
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

// 6.102.9, Tarefa 2: os sons novos (decisão C do plano). Curtos e baixos; a vibração: o clique 5 ms e o carimbo 20 ms; entrar e voltar só soam.
describe('os sons novos: clique, carimbo, entrar e voltar', () => {
  const duracao = (i: number) => audio.osciladores[i]!.fim - audio.osciladores[i]!.inicio - 0.02;

  it('o clique é um toque bem curto e agudo, volume 0,04, com 5 ms de vibração', () => {
    guardarNoAparelho(true);
    sentir('clique');
    expect(vibrate).toHaveBeenLastCalledWith(5);
    expect(audio.osciladores).toHaveLength(1);
    expect(audio.osciladores[0]!.frequencias[0]).toBeGreaterThan(1000);
    expect(duracao(0)).toBeLessThan(0.06);
    expect(audio.volumes).toEqual([0.04]);
  });

  it('o carimbo é um baque grave de 0,12 s, com 20 ms de vibração', () => {
    guardarNoAparelho(true);
    sentir('carimbo');
    expect(vibrate).toHaveBeenLastCalledWith(20);
    expect(audio.osciladores).toHaveLength(1);
    expect(audio.osciladores[0]!.frequencias[0]).toBeLessThan(160);
    expect(duracao(0)).toBeCloseTo(0.12, 2);
  });

  it('entrar sobe, como o abrir, um pouco mais longo; voltar desce, o inverso; os dois só soam', () => {
    guardarNoAparelho(true);
    sentir('abrir');
    sentir('entrar');
    sentir('voltar');
    expect(vibrate).not.toHaveBeenCalled();
    const [abrir, entrar, voltar] = audio.osciladores as [typeof audio.osciladores[number], typeof audio.osciladores[number], typeof audio.osciladores[number]];
    expect(entrar.frequencias[1]).toBeGreaterThan(entrar.frequencias[0]!);
    expect(voltar.frequencias[1]).toBeLessThan(voltar.frequencias[0]!);
    // o inverso: o mesmo trecho, ao contrário
    expect([voltar.frequencias[0], voltar.frequencias[1]]).toEqual([entrar.frequencias[1], entrar.frequencias[0]]);
    expect(entrar.fim - entrar.inicio).toBeGreaterThan(abrir.fim - abrir.inicio);
    expect(voltar.fim - voltar.inicio).toBeCloseTo(entrar.fim - entrar.inicio, 5);
  });

  it('Review Focus 1: com a chave desligada, nenhum dos quatro cria áudio nem vibra', () => {
    for (const tipo of ['clique', 'carimbo', 'entrar', 'voltar'] as const) sentir(tipo);
    expect(audio.AC).not.toHaveBeenCalled();
    expect(vibrate).not.toHaveBeenCalled();
  });
});
