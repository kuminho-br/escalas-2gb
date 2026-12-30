import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CONTRASTE_MINIMO, razaoDeContraste } from '@/lib/cores';
import { faixasDosTons, tomDe } from '@/lib/tons-da-visao';

// 6.323: os três tons da concentração de livres na Visão do mês do voluntariado, repartidos entre 1 e o maior número do mês (terços iguais), e o 0 à parte.
describe('tomDe: o tom de um número, em terços do maior do mês', () => {
  it('com o maior em 9: 1–3 é o tom 1, 4–6 o tom 2, 7–9 o tom 3, e o 0 é o 0', () => {
    expect([0, 1, 3, 4, 6, 7, 9].map((n) => tomDe(n, 9))).toEqual([0, 1, 1, 2, 2, 3, 3]);
  });

  it('o maior número do mês cai sempre no tom mais escuro', () => {
    for (const max of [1, 2, 3, 4, 5, 7, 8, 10, 17, 40]) expect(tomDe(max, max)).toBe(3);
  });

  it('com poucos números, os tons escuros ficam para os maiores: no maior em 2, o 1 é o tom 2 e o 2 é o tom 3', () => {
    expect([tomDe(1, 2), tomDe(2, 2)]).toEqual([2, 3]);
    expect(tomDe(1, 1)).toBe(3);
  });

  it('o mês sem ninguém livre (o maior em 0) não divide por zero: só o 0 existe', () => {
    expect(tomDe(0, 0)).toBe(0);
  });
});

describe('faixasDosTons: as faixas da legenda, só as que têm número', () => {
  it('com o maior em 9, três faixas de terços iguais', () => {
    expect(faixasDosTons(9)).toEqual([{ tom: 1, texto: '1–3' }, { tom: 2, texto: '4–6' }, { tom: 3, texto: '7–9' }]);
  });

  it('com o maior em 10, o último terço leva a sobra: 1–3, 4–6 e 7–10', () => {
    expect(faixasDosTons(10)).toEqual([{ tom: 1, texto: '1–3' }, { tom: 2, texto: '4–6' }, { tom: 3, texto: '7–10' }]);
  });

  it('a faixa de um número só se escreve sem travessão', () => {
    expect(faixasDosTons(2)).toEqual([{ tom: 2, texto: '1' }, { tom: 3, texto: '2' }]);
    expect(faixasDosTons(1)).toEqual([{ tom: 3, texto: '1' }]);
  });

  it('sem ninguém livre no mês, nenhuma faixa', () => {
    expect(faixasDosTons(0)).toEqual([]);
  });

  it('as faixas combinam com o tom de cada número: todo n de 1 ao maior cai na faixa do próprio tom', () => {
    for (const max of [1, 2, 3, 5, 9, 10, 23]) {
      for (let n = 1; n <= max; n++) {
        const faixa = faixasDosTons(max).find((f) => f.tom === tomDe(n, max))!;
        const [de, ate] = faixa.texto.split('–').map(Number) as [number, number | undefined];
        expect(n, `n=${n} max=${max}`).toBeGreaterThanOrEqual(de);
        expect(n).toBeLessThanOrEqual(ate ?? de);
      }
    }
  });
});

describe('o contraste dos tons nos dois temas', () => {
  const css = readFileSync(join(process.cwd(), 'src', 'estilo.css'), 'utf8').replace(/\r\n/g, '\n');
  /** O que o bloco `abre` (um seletor) declara como `--color-tom-*`: o claro está no `@theme`, e o escuro, no bloco escuro de tela (o único, dentro do `@media screen`). */
  const tons = (abre: string): Record<string, string> => {
    const i = css.indexOf(abre);
    expect(i, `o bloco ${abre} existe`).toBeGreaterThanOrEqual(0);
    const corpo = css.slice(css.indexOf('{', i) + 1, css.indexOf('}', i));
    return Object.fromEntries([...corpo.matchAll(/--color-(tom-[\w-]+):\s*(#[0-9A-Fa-f]{6})\s*;/g)].map((m) => [`--${m[1]}`, m[2]!]));
  };
  const SUPERFICIE = { claro: '#FFFFFF', escuro: '#161C22' };
  const temas = { claro: tons('@theme {'), escuro: tons(":root[data-tema='escuro'] {") };

  for (const tema of ['claro', 'escuro'] as const) {
    it(`tema ${tema}: o número de cada tom (e do 0) lê-se com pelo menos 4,5:1`, () => {
      for (const n of ['0', '1', '2', '3']) {
        const fundo = temas[tema][`--tom-${n}`]!;
        const texto = temas[tema][`--tom-${n}-texto`]!;
        expect(fundo, `--tom-${n}`).toBeDefined();
        expect(texto, `--tom-${n}-texto`).toBeDefined();
        expect(razaoDeContraste(fundo, texto), `tom ${n} no tema ${tema}`).toBeGreaterThanOrEqual(CONTRASTE_MINIMO);
      }
    });

    it(`tema ${tema}: os três tons se distinguem entre si e o 0 não se confunde com nenhum`, () => {
      const t = temas[tema];
      expect(razaoDeContraste(t['--tom-1']!, t['--tom-2']!)).toBeGreaterThan(1.4);
      expect(razaoDeContraste(t['--tom-2']!, t['--tom-3']!)).toBeGreaterThan(1.4);
      // todo tom (e o 0) se vê sobre o cartão do dia, que aparece no vão entre os blocos: sem isso dois blocos vizinhos do mesmo tom viram um só
      for (const n of ['0', '1', '2', '3']) expect(razaoDeContraste(t[`--tom-${n}`]!, SUPERFICIE[tema]), `tom ${n} sobre o cartão, tema ${tema}`).toBeGreaterThan(1.3);
      // o 0 é de outra família de cor (vermelha), os tons são azuis: o canal vermelho domina no 0 e o azul, nos tons
      const canal = (hex: string, c: 0 | 1 | 2) => parseInt(hex.slice(1 + 2 * c, 3 + 2 * c), 16);
      expect(canal(t['--tom-0-texto']!, 0)).toBeGreaterThan(canal(t['--tom-0-texto']!, 2));
      for (const n of ['1', '2', '3']) expect(canal(t[`--tom-${n}`]!, 2)).toBeGreaterThan(canal(t[`--tom-${n}`]!, 0));
    });
  }

  it('a cor dos tons não é o vinho das marcações do calendário do militar', () => {
    for (const tema of ['claro', 'escuro'] as const) for (const n of ['1', '2', '3']) expect(temas[tema][`--tom-${n}`]!.toUpperCase()).not.toBe('#8E1B1B');
  });
});
