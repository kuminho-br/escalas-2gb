import { afterEach, describe, expect, it, vi } from 'vitest';
import { estado } from '@/lib/transicao-login/cena';
import { inicioDaAgua, inicioDasBoasVindas, quadroEm, TEMPOS, type Resposta } from '@/lib/transicao-login/linha-do-tempo';
import { entradaDaVez } from '@/lib/transicao-login/regra';

// 9.3, Tarefa 3: a animação de entrada, versão 3. As três mudanças: as garras só giram com o login aprovado (se a resposta demora, o engate espera encostado); com o login errado a cena não trava e as
// mangueiras recuam; o jato só sai quando a água chega ao esguicho. O ritmo, a duração (2,6 s com resposta rápida) e a regra das 12 h não mudam.
const D0 = 90;
const aprovada = (em: number): Resposta => ({ tipo: 'aprovada', em });
const recusada = (em: number): Resposta => ({ tipo: 'recusada', em });
const DE_UM_EM_UM = Array.from({ length: 500 }, (_, i) => i / 100);

describe('as garras só giram com o login aprovado', () => {
  it('sem resposta, o engate espera encostado: as mangueiras na batida, as garras sem girar (antes elas giravam aos 0,52 s)', () => {
    for (const t of [0.6, 0.75, 1, 2, 5]) expect(estado(t, null, D0).tw, `giro em ${t} s`).toBe(0);
    // depois do tranco da batida (0,14 s), as mangueiras ficam encostadas, paradas
    for (const t of [0.65, 1, 2, 5]) {
      const s = estado(t, null, D0);
      expect(s.dL, `${t} s`).toBe(0);
      expect(s.dR).toBe(0);
    }
    // o anel de espera pulsa, para a pessoa ver que o sistema espera
    expect(estado(2, null, D0).espera).toBeGreaterThan(0.9);
  });

  it('aprovada aos 3 s: as garras giram a partir dos 3 s e terminam o quarto de volta no mesmo tempo de sempre (0,18 s)', () => {
    const r = aprovada(3);
    expect(estado(2.99, r, D0).tw).toBe(0);
    const meio = estado(3 + (TEMPOS.trava - TEMPOS.giroInicio) / 2, r, D0).tw;
    expect(meio).toBeGreaterThan(0.3);
    expect(meio).toBeLessThan(1);
    expect(estado(3 + TEMPOS.trava - TEMPOS.giroInicio + 0.001, r, D0).tw).toBe(1);
    expect(estado(4, r, D0).tw).toBe(1);
  });

  it('aprovada antes da batida (aos 0,3 s ou aos 0,45 s): giram na mesma hora de sempre, aos 0,52 s', () => {
    for (const em of [0.3, 0.45]) {
      const r = aprovada(em);
      expect(estado(TEMPOS.giroInicio - 0.01, r, D0).tw, `${em} s`).toBe(0);
      expect(estado(TEMPOS.giroInicio + 0.09, r, D0).tw).toBeGreaterThan(0.3);
      expect(estado(TEMPOS.trava + 0.01, r, D0).tw).toBe(1);
    }
  });

  it('travou depois de esperar: um brilho curto no engate; sem espera (resposta rápida), a trava já vem junto do clarão da batida', () => {
    expect(estado(1, aprovada(0.45), D0).travou).toBe(-1);
    expect(estado(2.9, aprovada(3), D0).travou).toBe(-1);
    expect(estado(3.1, aprovada(3), D0).travou).toBeCloseTo(0.1, 5);
    expect(estado(3.6, aprovada(3), D0).travou).toBeCloseTo(0.6, 5);
  });
});

describe('o login errado: a cena não trava, e as mangueiras recuam', () => {
  it('as garras tentam girar e escorregam (nunca passam de 0,3), em vez de travar e destravar', () => {
    const r = recusada(1.5);
    let maior = 0;
    for (let t = 1.5; t < 3; t += 0.01) maior = Math.max(maior, estado(t, r, D0).tw);
    expect(maior).toBeLessThanOrEqual(0.3 + 1e-9);
    expect(maior).toBeGreaterThan(0.25);
    // e terminam soltas
    expect(estado(3, r, D0).tw).toBeCloseTo(0, 5);
  });

  it('as mangueiras voltam ao lugar de saída (a distância inicial) quando o recuo acaba, e a tela volta ao formulário', () => {
    const r = recusada(1.5);
    expect(quadroEm(1.51, r)).toBe('recuo');
    expect(quadroEm(1.5 + TEMPOS.recuo + 0.01, r)).toBe('fim-do-erro');
    const s = estado(1.5 + TEMPOS.recuo + 0.01, r, D0);
    expect(s.dL).toBeCloseTo(D0, 3);
    expect(s.dR).toBeCloseTo(D0, 3);
    expect(s.pecas).toBe(false);
  });

  it('o erro depois de uma espera longa funciona do mesmo jeito: nada trava aos 1,5 s, aos 5 s nem aos 20 s', () => {
    for (const em of [1.5, 5, 20]) {
      const antes = estado(em - 0.01, recusada(em), D0);
      expect(antes.tw).toBe(0);
      const depois = estado(em + TEMPOS.recuo + 0.3, recusada(em), D0);
      expect(depois.dL).toBeCloseTo(D0, 3);
    }
  });
});

describe('o jato só sai quando a água chega ao esguicho', () => {
  it('sem água ainda, nenhum jato; o jato só começa depois que a frente da água passou do fim da mangueira, e chega a 1', () => {
    const r = aprovada(0.45);
    const tp = inicioDaAgua(r)!;
    expect(estado(tp - 0.05, r, D0).jato).toBe(0);
    let viuJato = false;
    for (const t of DE_UM_EM_UM) {
      const s = estado(t, r, D0);
      if (s.jato > 0) {
        viuJato = true;
        expect(s.frente, `${t} s`).toBeGreaterThanOrEqual(1123);
      }
    }
    expect(viuJato).toBe(true);
    expect(estado(tp + TEMPOS.pressurizacao + TEMPOS.jato + 0.01, r, D0).jato).toBe(1);
  });

  it('a água corre antes do jato: aos 0,3 s depois da água ainda não há jato, e ele leva 0,4 s para se formar', () => {
    const r = aprovada(0.45);
    const tp = inicioDaAgua(r)!;
    expect(estado(tp + 0.3, r, D0).jato).toBe(0);
    expect(TEMPOS.jato).toBe(0.4);
    const subindo = [0.5, 0.6, 0.7, 0.8, 0.9, 1.0, 1.1, 1.2, 1.3, 1.4].map((d) => estado(tp + d, r, D0).jato);
    for (let i = 1; i < subindo.length; i++) expect(subindo[i]!).toBeGreaterThanOrEqual(subindo[i - 1]!);
  });
});

describe('o ritmo e a regra das 12 h não mudam', () => {
  it('com a resposta em 0,45 s, a água começa aos 0,9 s e as boas-vindas chegam aos 2,6 s (a duração de hoje)', () => {
    const r = aprovada(0.45);
    expect(inicioDaAgua(r)).toBeCloseTo(0.9, 5);
    expect(inicioDasBoasVindas(r)).toBeCloseTo(2.6, 5);
  });

  it('resposta lenta: da aprovação até a água passam 0,3 s, para as garras terminarem de travar antes', () => {
    expect(TEMPOS.daTravaAAgua).toBe(0.3);
    expect(inicioDaAgua(aprovada(3))).toBeCloseTo(3.3, 5);
    expect(inicioDasBoasVindas(aprovada(3))).toBeCloseTo(5, 5);
  });

  it('a entrada curta e a regra das 12 h são as de sempre: dentro de 12 h, curta; depois, inteira', () => {
    const H = 60 * 60 * 1000;
    const base = { agora: 1_800_000_000_000, menosMovimento: false, cenaPronta: true, destinoEhOInicio: true, quando: '12h' as const };
    expect(entradaDaVez({ ...base, ultimaInteira: base.agora - 11 * H })).toBe('curta');
    expect(entradaDaVez({ ...base, ultimaInteira: base.agora - 13 * H })).toBe('inteira');
    expect(entradaDaVez({ ...base, ultimaInteira: null })).toBe('inteira');
  });
});

describe('o desenho: a imagem sem o jato até a água chegar ao esguicho', () => {
  afterEach(() => vi.restoreAllMocks());
  function contexto() {
    // as imagens desenhadas inteiras (a foto no quadro todo: `drawImage(img, 0, 0, largura, altura)`); os recortes das mangueiras também usam a imagem, e esses não contam
    const imagens: unknown[] = [];
    const fazer = (canvas: object) => {
      const alvo: Record<string | symbol, unknown> = { canvas };
      const ctx: unknown = new Proxy(alvo, {
        get: (a, p) =>
          p in a
            ? a[p]
            : (...args: unknown[]) => {
                if (p === 'drawImage' && args.length === 5 && args[1] === 0 && args[2] === 0 && args[3] === 1536 && args[4] === 1024) imagens.push(args[0]);
                return ctx;
              },
        set: (a, p, v) => {
          a[p] = v;
          return true;
        },
      });
      return ctx as CanvasRenderingContext2D;
    };
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement) {
      return fazer(this);
    } as never);
    return { ctx: fazer({ width: 1280, height: 800 }), imagens };
  }
  const imagem = { nome: 'com o jato', width: 1536, height: 1024 } as unknown as HTMLImageElement;
  const semJato = { nome: 'sem o jato', width: 1536, height: 1024 } as unknown as HTMLImageElement;

  it('antes de a água chegar ao esguicho o fundo é a imagem sem o jato; depois, a imagem inteira', async () => {
    const { desenhar } = await import('@/lib/transicao-login/cena');
    const r = aprovada(0.45);
    const tp = inicioDaAgua(r)!;
    // aos 0,9 s depois da água a câmera já se afasta (a foto aparece), e a água ainda corre: sem jato
    expect(estado(tp + 0.9, r, 90).fotoA).toBeGreaterThan(0);
    expect(estado(tp + 0.9, r, 90).jato).toBe(0);
    const cedo = contexto();
    desenhar(cedo.ctx, { t: tp + 0.9, resposta: r, largura: 1280, altura: 800, faixa: null, imagem, semJato });
    expect(cedo.imagens).toContain(semJato);
    expect(cedo.imagens).not.toContain(imagem);
    const tarde = contexto();
    desenhar(tarde.ctx, { t: tp + TEMPOS.pressurizacao + TEMPOS.jato + 0.05, resposta: r, largura: 1280, altura: 800, faixa: null, imagem, semJato });
    expect(tarde.imagens).toContain(imagem);
    expect(tarde.imagens).not.toContain(semJato);
  });
});

describe('o armazém carrega as duas imagens da cena', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.resetModules();
  });
  function palco() {
    vi.resetModules();
    const pedidas: { src: string; onload: (() => void) | null; onerror: (() => void) | null }[] = [];
    vi.stubGlobal('Image', class {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      private caminho = '';
      set src(v: string) {
        this.caminho = v;
        pedidas.push(this as never);
      }
      get src() {
        return this.caminho;
      }
    });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement) {
      const alvo: Record<string | symbol, unknown> = { canvas: this };
      const ctx: unknown = new Proxy(alvo, { get: (a, p) => (p in a ? a[p] : () => ctx), set: (a, p, v) => ((a[p] = v), true) });
      return ctx as CanvasRenderingContext2D;
    } as never);
    return pedidas;
  }

  it('a cena só fica pronta quando a foto de hoje e a foto sem o jato carregaram', async () => {
    const pedidas = palco();
    const { preparar, cenaPronta } = await import('@/lib/transicao-login/armazem');
    preparar();
    expect(pedidas.map((p) => p.src).sort()).toEqual(['/boas-vindas.jpg', '/combate-sem-jato.jpg']);
    expect(cenaPronta()).toBe(false);
    pedidas[0]!.onload?.();
    expect(cenaPronta()).toBe(false);
    pedidas[1]!.onload?.();
    expect(cenaPronta()).toBe(true);
  });

  it('se uma das duas não carrega, a cena não fica pronta (a entrada é a curta), e a próxima abertura do login tenta de novo', async () => {
    const pedidas = palco();
    const { preparar, cenaPronta } = await import('@/lib/transicao-login/armazem');
    preparar();
    pedidas[0]!.onload?.();
    pedidas[1]!.onerror?.();
    expect(cenaPronta()).toBe(false);
    preparar();
    expect(pedidas).toHaveLength(4);
  });
});
