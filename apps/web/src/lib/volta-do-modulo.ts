// A volta de um módulo para a tela inicial (6.102.2): a camada encolhe para a carta de onde a pessoa veio (por qualquer caminho, inclusive o "voltar" do navegador); depois a carta
// ganha o "+1" e as cartas que mudaram de lugar deslizam do antigo para o novo.
import type { CartaContada } from 'contratos';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { CURVA, ENCOLHE, SOME } from '@/componentes/inicio/EntradaNoModulo';
import { sentir } from './sensacao';
import { esquecerSaida, estadoDaEntrada, naJanela, naPagina, podeAnimar, pousar, terminar, voltar, type ArteDaCarta, type Lugar } from './entrada-no-modulo';

const MAIS_UM = 500;
const DESLIZA = 300;

/**
 * A carta tem de estar à vista, onde é vista e para onde vai, ou a tela encolheria para fora dela: abaixo da dobra (a regra no celular), a página rola até lá, ainda coberta pela camada.
 * Sem caber os dois lugares, vale o de onde ela é vista, que é onde a camada pousa. Os lugares são da página.
 */
function trazerAVista(visto: Lugar, destino: Lugar): void {
  const altura = window.innerHeight;
  const aVista = (r: Lugar) => r.top >= window.scrollY && r.top + r.height <= window.scrollY + altura;
  if (aVista(visto) && aVista(destino)) return;
  const topo = Math.min(visto.top, destino.top);
  const fundo = Math.max(visto.top + visto.height, destino.top + destino.height);
  const meio = fundo - topo <= altura ? (topo + fundo) / 2 : visto.top + visto.height / 2;
  window.scrollTo(0, Math.max(0, Math.round(meio - altura / 2)));
}

/** Cada carta que mudou de lugar ou de tamanho desde a saída vai do antigo ao novo, depois de `atraso`; até lá, é vista no antigo. */
function deslizar(retratos: Record<string, Lugar> | undefined, atraso: number): void {
  for (const li of document.querySelectorAll<HTMLElement>('li[data-carta]')) {
    const antes = retratos?.[li.dataset.carta!];
    if (!antes) continue;
    const depois = naPagina(li.getBoundingClientRect());
    const mudou = (['left', 'top', 'width', 'height'] as const).some((k) => Math.abs(antes[k] - depois[k]) >= 1);
    if (!mudou || !depois.width || !depois.height) continue;
    li.animate(
      [
        { transform: `translate(${antes.left - depois.left}px, ${antes.top - depois.top}px) scale(${antes.width / depois.width}, ${antes.height / depois.height})`, transformOrigin: '0 0' },
        { transform: 'none', transformOrigin: '0 0' },
      ],
      { duration: DESLIZA, delay: atraso, easing: CURVA, fill: 'backwards' },
    );
  }
}

/**
 * Para a tela inicial. `pronto` = as cartas já estão na tela; `desenhoDa` diz o nome e a arte de uma carta. Devolve a carta que mostra o "+1" agora.
 * Sem animação (menos movimento ou sem `animate`), a tela aparece direto.
 */
export function useVoltaDoModulo(pronto: boolean, desenhoDa: (carta: CartaContada) => { nome: string; arte: ArteDaCarta }): CartaContada | null {
  // lido uma vez, ao montar: a volta é desta abertura da tela
  const [saida] = useState(() => {
    const { cartaAnterior, retratos } = estadoDaEntrada();
    return cartaAnterior && podeAnimar() ? { carta: cartaAnterior, retratos } : null;
  });
  // o som de voltar é da volta, e não da animação: quem pede menos movimento ouve do mesmo jeito (6.102.9; só a chave decide). Lido ao montar, antes de `esquecerSaida` limpar a carta de onde se veio
  const [veioDeModulo] = useState(() => estadoDaEntrada().cartaAnterior !== null);
  useEffect(() => {
    if (veioDeModulo) sentir('voltar');
  }, []);
  const [maisUm, setMaisUm] = useState<CartaContada | null>(null);
  const feito = useRef(false);
  const relogios = useRef<ReturnType<typeof setTimeout>[]>([]);

  useLayoutEffect(() => {
    if (!saida) return esquecerSaida();
    voltar({ carta: saida.carta, ...desenhoDa(saida.carta) });
    // sair da tela inicial no meio da volta leva a camada junto
    return () => {
      if (estadoDaEntrada().fase === 'voltando') terminar();
    };
  }, []);

  useLayoutEffect(() => {
    if (!saida || !pronto || feito.current) return;
    feito.current = true;
    // a camada desistiu de esperar (ou outra animação tomou o lugar): as cartas aparecem direto
    const agora = estadoDaEntrada();
    if (agora.fase !== 'voltando' || agora.destino !== undefined) return;
    const li = document.querySelector<HTMLElement>(`li[data-carta="${saida.carta}"]`);
    // a camada encolhe para onde a carta é vista agora: no lugar de onde a pessoa saiu, antes de ela deslizar (medido antes dos deslizes)
    let destino: Lugar | null = null;
    if (li) {
      const atual = naPagina(li.getBoundingClientRect());
      const visto = saida.retratos?.[saida.carta] ?? atual;
      trazerAVista(visto, atual);
      destino = naJanela(visto);
    }
    deslizar(saida.retratos, destino ? ENCOLHE : SOME);
    pousar(destino);
    if (!li) return;
    relogios.current = [setTimeout(() => setMaisUm(saida.carta), ENCOLHE), setTimeout(() => setMaisUm(null), ENCOLHE + MAIS_UM)];
  }, [pronto]);

  useEffect(() => () => relogios.current.forEach(clearTimeout), []);
  return maisUm;
}
