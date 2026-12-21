import { useCallback, useEffect, useRef, useState, type RefCallback } from 'react';

/**
 * A largura de um elemento, medida (6.281): devolve a `ref` dele e a largura útil dele em pixels, que acompanha a janela. Enquanto não mediu (o primeiro desenho) ou sem `ResizeObserver`
 * (o teste sem layout), a largura é null e quem usa cai no desenho de antes.
 */
export function useLarguraDe<T extends HTMLElement>(): [RefCallback<T>, number | null] {
  const [largura, setLargura] = useState<number | null>(null);
  const desligar = useRef<(() => void) | null>(null);
  const ref = useCallback((el: T | null) => {
    desligar.current?.();
    desligar.current = null;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const observador = new ResizeObserver((entradas) => {
      const medida = entradas[0]?.contentRect.width;
      if (medida !== undefined) setLargura(Math.round(medida));
    });
    observador.observe(el);
    desligar.current = () => observador.disconnect();
  }, []);
  return [ref, largura];
}

/** A janela do navegador tem a largura do `sm` do Tailwind ou mais (640 px); sem `matchMedia`, vale que sim. Acompanha o redimensionamento. */
export function useTelaLarga(): boolean {
  const consulta = '(min-width: 640px)';
  const [larga, setLarga] = useState(() => typeof window === 'undefined' || typeof window.matchMedia !== 'function' || window.matchMedia(consulta).matches);
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const lista = window.matchMedia(consulta);
    const aoMudar = () => setLarga(lista.matches);
    aoMudar();
    lista.addEventListener('change', aoMudar);
    return () => lista.removeEventListener('change', aoMudar);
  }, []);
  return larga;
}
