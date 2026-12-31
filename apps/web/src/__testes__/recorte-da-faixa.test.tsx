import { afterEach, describe, expect, it, vi } from 'vitest';
import { IH, IW, posicaoHorizontal, POSICAO_VERTICAL, RAIO_DO_QUADRO, recorteDaFaixa } from '@/lib/transicao-login/recorte';
import { desenhar, pousoNaFaixa } from '@/lib/transicao-login/cena';

// O recorte da foto do alto da tela inicial: o quadro e a animação do login usam a mesma conta, para o pouso não saltar (6.42, 6.102.1).
describe('o recorte da imagem no quadro (Review Focus 1)', () => {
  it('a imagem cobre o quadro, centrada, com o ponto de 66% da altura dela no de 66% do quadro', () => {
    expect(POSICAO_VERTICAL).toBe(0.66);
    const r = recorteDaFaixa(900, 300);
    expect(r.escala).toBeCloseTo(900 / IW, 6);
    expect(r.x0).toBe(0);
    // cabem 512 linhas da imagem (1536 / 3); o que sobra, 512 linhas, fica 66% acima e 34% abaixo
    expect(r.y0).toBeCloseTo((IH - 512) * 0.66, 6);
  });

  it('abaixo de 1024 px o quadro é mais alto que a imagem: cobre pela altura e corta dos lados no ponto de 68%', () => {
    expect([posicaoHorizontal(390), posicaoHorizontal(1023), posicaoHorizontal(1024), posicaoHorizontal(1440)]).toEqual([0.68, 0.68, 0.5, 0.5]);
    const r = recorteDaFaixa(366, 330, posicaoHorizontal(390));
    expect(r.escala).toBeCloseTo(330 / IH, 6);
    expect(r.y0).toBe(0);
    expect(r.x0).toBeCloseTo((IW - 366 / r.escala) * 0.68, 6);
    // e a animação pousa no mesmo corte
    const p = pousoNaFaixa({ left: 12, top: 68, width: 366, height: 330 }, posicaoHorizontal(390));
    expect(p.t1[0]).toBeCloseTo(12 - r.x0 * r.escala, 6);
  });

  it('um quadro mais alto que a imagem (1,5:1) corta dos lados, centrado', () => {
    const r = recorteDaFaixa(300, 300);
    expect(r.escala).toBeCloseTo(300 / IH, 6);
    expect(r.y0).toBe(0);
    expect(r.x0).toBeCloseTo((IW - 300 / r.escala) / 2, 6);
  });

  describe('a silhueta do pouso tem os cantos do quadro (12 px)', () => {
    // um contexto de canvas que só anota as chamadas, como no teste da transição
    function contextoAnotado() {
      const chamadas: Record<string, number> = {};
      const fazer = (alvo: Record<string | symbol, unknown>): CanvasRenderingContext2D => {
        const ctx: unknown = new Proxy(alvo, {
          get: (a, p) => (p in a ? a[p] : () => {
            chamadas[String(p)] = (chamadas[String(p)] ?? 0) + 1;
            return ctx;
          }),
          set: (a, p, v) => {
            a[p] = v;
            return true;
          },
        });
        return ctx as CanvasRenderingContext2D;
      };
      // um objeto novo por canvas (e não o elemento: `translate` é atributo HTML do elemento e esconderia o método)
      vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement) {
        return fazer({ canvas: this, width: this.width, height: this.height });
      } as never);
      return { ctx: fazer({ width: 1440, height: 900, canvas: { width: 1440, height: 900 } }), chamadas };
    }
    afterEach(() => vi.restoreAllMocks());
    const faixa = { left: 32, top: 80, width: 1376, height: 300, right: 1408, bottom: 380, x: 32, y: 80, toJSON: () => ({}) } as DOMRect;
    const aprovada = { tipo: 'aprovada' as const, em: 0.2 };

    it('o raio é o da superfície', () => {
      expect(RAIO_DO_QUADRO).toBe(12);
    });

    it('no afastamento e depois do pouso, o recorte do canvas é um retângulo de cantos arredondados, não um retângulo vivo', () => {
      // a água começa aos 0,90 s; o afastamento vai de 1,32 s a 2,60 s; o pouso vem depois
      for (const t of [2.0, 3.0]) {
        const { ctx, chamadas } = contextoAnotado();
        desenhar(ctx, { t, resposta: aprovada, largura: 1440, altura: 900, faixa, imagem: {} as HTMLImageElement, semJato: {} as HTMLImageElement });
        expect(chamadas.roundRect ?? 0, `t=${t}`).toBeGreaterThanOrEqual(1);
        vi.restoreAllMocks();
      }
    });
  });

  it('a animação do login pousa com o mesmo recorte: a escala e o canto da imagem na tela batem com a conta do quadro', () => {
    const faixa = { left: 32, top: 80, width: 900, height: 300 };
    const p = pousoNaFaixa(faixa);
    const r = recorteDaFaixa(900, 300);
    expect(p.s1).toBeCloseTo(r.escala, 9);
    // o canto (0,0) da imagem fica em (left - x0 * escala, top - y0 * escala)
    expect(p.t1[0]).toBeCloseTo(32 - r.x0 * r.escala, 6);
    expect(p.t1[1]).toBeCloseTo(80 - r.y0 * r.escala, 6);
  });
});
