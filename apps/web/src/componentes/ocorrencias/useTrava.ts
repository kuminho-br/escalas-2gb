// A trava de toque duplo das ações de um toque só (6.212): "Reabrir" e "Voltou ao serviço" ficam desligados enquanto gravam e uns 2 s depois, como os horários
// (`useHorarios`). Cada ocorrência ou guarnição tem a sua trava. Se a gravação falha, o botão volta na hora, para a pessoa tentar de novo.
import { useEffect, useRef, useState } from 'react';

const PAUSA_DEPOIS_DA_GRAVACAO = 2000;

export function useTrava() {
  const [travadas, setTravadas] = useState<string[]>([]);
  // o registro síncrono: dois toques antes de a tela redesenhar passam pelo mesmo teste
  const presas = useRef(new Set<string>());
  const relogios = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => relogios.current.forEach(clearTimeout), []);
  const soltar = (chave: string) => {
    presas.current.delete(chave);
    setTravadas((ids) => ids.filter((x) => x !== chave));
  };
  return {
    /** O botão desta chave está desligado (gravando, ou logo depois de gravar). */
    travada: (chave: string) => travadas.includes(chave),
    /** Roda a gravação se a chave está livre; devolve se ela gravou. A falha sobe para quem chamou, com a trava já solta. */
    gravar: async (chave: string, f: () => Promise<unknown>): Promise<boolean> => {
      if (presas.current.has(chave)) return false;
      presas.current.add(chave);
      setTravadas((ids) => [...ids, chave]);
      try {
        await f();
      } catch (e) {
        soltar(chave);
        throw e;
      }
      relogios.current.push(setTimeout(() => soltar(chave), PAUSA_DEPOIS_DA_GRAVACAO));
      return true;
    },
  };
}

/** A chave da trava de "Reabrir", por ocorrência. */
export const chaveDaReabertura = (ocorrenciaId: string) => `reabrir|${ocorrenciaId}`;

/** A chave da trava de "Voltou ao serviço", por guarnição. */
export const chaveDaVolta = (guarnicaoId: string) => `voltou|${guarnicaoId}`;
