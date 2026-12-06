import { useEffect, useState } from 'react';

/** Quanto falta (ms), contado aqui entre uma leitura e outra do servidor: `restanteMs` vale no instante `lidoEm`. */
export function useRestante(restanteMs: number, lidoEm: number): number {
  const [agora, setAgora] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setAgora(Date.now()), 250);
    return () => clearInterval(t);
  }, []);
  return Math.max(0, restanteMs - Math.max(0, agora - lidoEm));
}

export const segundos = (ms: number) => Math.ceil(ms / 1000);
export const nosSegundos = (ms: number) => `${segundos(ms)} ${segundos(ms) === 1 ? 'segundo' : 'segundos'}`;
