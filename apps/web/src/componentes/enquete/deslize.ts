import { useLayoutEffect, useState, type RefObject } from 'react';
import type { EstadoDaCartaDaEnquete } from '@/api/enquete';
import { podeAnimar } from '@/lib/entrada-no-modulo';

/** O lugar de uma carta no mosaico, contado do canto da lista (a rolagem não conta). */
type Lugar = { x: number; y: number; w: number; h: number };
/** O último desenho do mosaico nesta aba: vale também para quem foi à tela de votar e voltou. */
let lembrado: { quem: string; estado: EstadoDaCartaDaEnquete; lugares: Map<string, Lugar> } | null = null;

export const esquecerCartaDaEnquete = () => {
  lembrado = null;
};

/**
 * Depois do voto (mockup, `deslizar` e `votou`): as cartas vão do lugar de antes para o novo em 560 ms, e a da enquete encolhe sem animação de apagar o fogo. Devolve `true` quando o voto acabou de
 * ser visto aqui: o brasão acende (QBMG) ou a barra enche e o ícone acende (o oficial que vota, 6.126). O oficial passa de "pendente" para "oficial" ao votar, mas também quando a enquete encerra sem o
 * voto dele: só vale como "acabou de votar" quando `votou` (o voto está na resposta da enquete).
 */
export function usarDeslizeDaEnquete(lista: RefObject<HTMLUListElement | null>, quem: string, estado: EstadoDaCartaDaEnquete | null, pronto: boolean, votou: boolean): boolean {
  const [recem, setRecem] = useState(false);
  useLayoutEffect(() => {
    const ul = lista.current;
    // sem carta (ainda carregando, ou sem enquete), o que se sabia continua valendo
    if (!ul || !pronto || !estado) return;
    const base = ul.getBoundingClientRect();
    const cartas = [...ul.querySelectorAll<HTMLElement>(':scope > li[data-carta]')];
    const lugares = new Map(cartas.map((li) => {
      const r = li.getBoundingClientRect();
      return [li.dataset.carta!, { x: r.left - base.left, y: r.top - base.top, w: r.width, h: r.height }];
    }));
    const antes = lembrado?.quem === quem ? lembrado : null;
    if (antes?.estado === 'pendente' && (estado === 'votado' || (estado === 'oficial' && votou))) {
      setRecem(true);
      if (podeAnimar()) {
        for (const li of cartas) {
          const a = antes.lugares.get(li.dataset.carta!);
          const d = lugares.get(li.dataset.carta!)!;
          if (!a || !d.w || !d.h || (a.x === d.x && a.y === d.y && a.w === d.w && a.h === d.h)) continue;
          li.animate([{ transformOrigin: '0 0', transform: `translate(${a.x - d.x}px,${a.y - d.y}px) scale(${a.w / d.w},${a.h / d.h})` }, { transformOrigin: '0 0', transform: 'none' }], { duration: 560, easing: 'cubic-bezier(.2,.8,.2,1)' });
        }
      }
    }
    lembrado = { quem, estado, lugares };
  });
  return recem;
}
