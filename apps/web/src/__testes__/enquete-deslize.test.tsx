import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EstadoDaCartaDaEnquete } from '@/api/enquete';
import { esquecerCartaDaEnquete, usarDeslizeDaEnquete } from '@/componentes/enquete/deslize';

// 6.126 (item 145, escolha 2A do mockup docs/telas/refatoracao/enquete/oficial.html): na volta à tela inicial, as cartas do oficial que acaba de votar deslizam em 560 ms, como as do QBMG. O deslize roda de
// "pendente" para "votado" (o QBMG, como hoje) e de "pendente" para "oficial" quando houve voto (o oficial que vota); a enquete que encerra com o oficial ainda "pendente" só muda a carta, sem o "acabou de votar".
// Em jsdom não há layout: os lugares das cartas vêm de getBoundingClientRect, e a animação é um espião no `animate`.
const CURVA = 'cubic-bezier(.2,.8,.2,1)';
type Lugar = { left: number; top: number; width: number; height: number };
let ul: HTMLUListElement;
let cartas: Record<string, HTMLLIElement>;
let lugares: Record<string, Lugar>;
const animar = vi.fn();

function lista(chaves: string[]) {
  ul = document.createElement('ul');
  cartas = {};
  for (const k of chaves) {
    const li = document.createElement('li');
    li.dataset.carta = k;
    (li as unknown as { animate: typeof animar }).animate = animar;
    li.getBoundingClientRect = () => rect(lugares[k] ?? { left: 0, top: 0, width: 0, height: 0 });
    ul.append(li);
    cartas[k] = li;
  }
  ul.getBoundingClientRect = () => rect({ left: 0, top: 0, width: 800, height: 600 });
  document.body.append(ul);
}
const rect = (l: Lugar) => ({ ...l, x: l.left, y: l.top, right: l.left + l.width, bottom: l.top + l.height, toJSON: () => l }) as DOMRect;
// antes do voto a enquete é a carta grande; depois, as outras abrem espaço (a das escalas desce)
const ANTES = { enquete: { left: 0, top: 0, width: 400, height: 400 }, escalas: { left: 410, top: 0, width: 400, height: 190 } };
const DEPOIS = { enquete: { left: 0, top: 0, width: 400, height: 190 }, escalas: { left: 0, top: 200, width: 400, height: 190 } };
const usar = (estado: EstadoDaCartaDaEnquete | null, votou: boolean, pronto = true) => usarDeslizeDaEnquete({ current: ul }, 'u1', estado, pronto, votou);

beforeEach(() => {
  animar.mockClear();
  lista(['enquete', 'escalas']);
  lugares = ANTES;
  // o jsdom não tem `animate`: com ele o deslize pode rodar (podeAnimar)
  (Element.prototype as unknown as { animate: unknown }).animate = animar;
});
afterEach(() => {
  esquecerCartaDaEnquete();
  ul.remove();
  delete (Element.prototype as unknown as { animate?: unknown }).animate;
  vi.unstubAllGlobals();
});

describe('o deslize das cartas da enquete na volta à tela inicial', () => {
  it('de pendente para oficial (o oficial acabou de votar), as cartas deslizam em 560 ms, com a curva do QBMG, e a função devolve recem = true', () => {
    const { result, rerender } = renderHook(({ estado, votou }) => usar(estado, votou), { initialProps: { estado: 'pendente' as EstadoDaCartaDaEnquete, votou: false } });
    expect(result.current).toBe(false);
    lugares = DEPOIS;
    rerender({ estado: 'oficial', votou: true });
    expect(result.current).toBe(true);
    // as duas cartas mudaram de lugar: as duas deslizam, do lugar de antes para o novo
    expect(animar).toHaveBeenCalledTimes(2);
    for (const [quadros, opcoes] of animar.mock.calls) {
      expect(opcoes).toEqual({ duration: 560, easing: CURVA });
      expect(quadros).toHaveLength(2);
    }
    const daEnquete = animar.mock.calls[0]![0] as { transform: string }[];
    expect(daEnquete[0]!.transform).toBe('translate(0px,0px) scale(1,2.1052631578947367)');
    expect(daEnquete[1]!.transform).toBe('none');
  });

  it('de pendente para votado (o QBMG), continua como hoje: desliza em 560 ms e devolve recem = true', () => {
    const { result, rerender } = renderHook(({ estado, votou }) => usar(estado, votou), { initialProps: { estado: 'pendente' as EstadoDaCartaDaEnquete, votou: false } });
    lugares = DEPOIS;
    rerender({ estado: 'votado', votou: true });
    expect(result.current).toBe(true);
    expect(animar).toHaveBeenCalledTimes(2);
    expect(animar.mock.calls[0]![1]).toEqual({ duration: 560, easing: CURVA });
  });

  // Review Focus 1: o oficial vota, vai ver a votação (a tela inicial não está à vista) e só depois volta à tela inicial: o deslize roda na primeira volta, e não se repete
  it('Review Focus 1: o deslize roda na primeira volta à tela inicial e não se repete (nem no mesmo desenho, nem na volta seguinte)', () => {
    const primeira = renderHook(({ estado, votou }) => usar(estado, votou), { initialProps: { estado: 'pendente' as EstadoDaCartaDaEnquete, votou: false } });
    primeira.unmount();
    // a pessoa votou e foi ao acompanhamento: ao voltar, a tela inicial nasce já com a carta do oficial
    lugares = DEPOIS;
    const volta = renderHook(() => usar('oficial', true));
    expect(volta.result.current).toBe(true);
    expect(animar).toHaveBeenCalledTimes(2);
    animar.mockClear();
    volta.rerender();
    volta.rerender();
    expect(animar).not.toHaveBeenCalled();
    volta.unmount();
    // e na volta seguinte (outra visita à tela inicial) o mosaico já era o do oficial: nada desliza e nada acende
    const outra = renderHook(() => usar('oficial', true));
    expect(outra.result.current).toBe(false);
    expect(animar).not.toHaveBeenCalled();
  });

  // Review Focus 2: o oficial com a opção desligada nunca foi "pendente"
  it('Review Focus 2: o oficial com a opção desligada (sempre "oficial") não desliza nem acende', () => {
    const { result, rerender } = renderHook(() => usar('oficial', false));
    lugares = DEPOIS;
    rerender();
    expect(result.current).toBe(false);
    expect(animar).not.toHaveBeenCalled();
  });

  // Review Focus 3: a enquete encerra com o oficial ainda "pendente": a carta vira "oficial", mas ele não votou
  it('Review Focus 3: a enquete que encerra com o oficial "pendente" vira "oficial" sem o "acabou de votar": nada desliza e nada acende', () => {
    const { result, rerender } = renderHook(({ estado, votou }) => usar(estado, votou), { initialProps: { estado: 'pendente' as EstadoDaCartaDaEnquete, votou: false } });
    lugares = DEPOIS;
    rerender({ estado: 'oficial', votou: false });
    expect(result.current).toBe(false);
    expect(animar).not.toHaveBeenCalled();
  });

  it('com menos movimento, o oficial que acaba de votar vê a troca sem deslize (como o QBMG); o "recem" continua valendo para a carta', () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('prefers-reduced-motion'), media: q, addEventListener: () => {}, removeEventListener: () => {} }));
    const { result, rerender } = renderHook(({ estado, votou }) => usar(estado, votou), { initialProps: { estado: 'pendente' as EstadoDaCartaDaEnquete, votou: false } });
    lugares = DEPOIS;
    rerender({ estado: 'oficial', votou: true });
    expect(animar).not.toHaveBeenCalled();
    expect(result.current).toBe(true);
  });

  it('outra pessoa na mesma aba não herda o desenho de quem saiu', () => {
    const { rerender } = renderHook(({ quem }) => usarDeslizeDaEnquete({ current: ul }, quem, quem === 'u1' ? 'pendente' : 'oficial', true, quem !== 'u1'), { initialProps: { quem: 'u1' } });
    lugares = DEPOIS;
    rerender({ quem: 'u2' });
    expect(animar).not.toHaveBeenCalled();
  });
});
