// Tela larga ou não pela largura: a partir de `minimo` px (o padrão, 1280, é onde a busca do Pecúlio Geral cabe com as pílulas dentro dela; 1024 é onde os selecionados cabem ao lado da lista, 6.135).
// Sem `matchMedia` (ambiente de teste sem layout), vale "larga", como o computador de `useEhCelular`.
import { useEffect, useState } from 'react';

export function useEhTelaLarga(minimo = 1280): boolean {
  const consulta = `(min-width: ${minimo}px)`;
  const [larga, setLarga] = useState(() => (typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia(consulta).matches : true));
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const m = window.matchMedia(consulta);
    const aoMudar = () => setLarga(m.matches);
    aoMudar();
    if (typeof m.addEventListener === 'function') {
      m.addEventListener('change', aoMudar);
      return () => m.removeEventListener('change', aoMudar);
    }
    m.addListener(aoMudar);
    return () => m.removeListener(aoMudar);
  }, [consulta]);
  return larga;
}
