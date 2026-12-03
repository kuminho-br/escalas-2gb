import { useEffect, useState } from 'react';

/** O valor, só depois de `ms` sem mudar (o que a pessoa ainda está digitando não vai para a API). */
export function useAtrasado<T>(valor: T, ms: number): T {
  const [atrasado, setAtrasado] = useState(valor);
  useEffect(() => {
    const t = setTimeout(() => setAtrasado(valor), ms);
    return () => clearTimeout(t);
  }, [valor, ms]);
  return atrasado;
}
