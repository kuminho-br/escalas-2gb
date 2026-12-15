import { useRouterState } from '@tanstack/react-router';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { FaixaRefletiva } from '@/componentes/FaixaRefletiva';
import { ArteDaCamada } from '@/componentes/inicio/ArteDaCamada';
import { pousar, terminar, useEntrada, type EstadoDaEntrada, type Lugar } from '@/lib/entrada-no-modulo';

/** A carta cresce até a tela. */
const CRESCE = 450;
/** A tela encolhe de volta para a carta. */
export const ENCOLHE = 450;
/** Quanto a volta espera as cartas aparecerem; passado isto, a camada só some. */
const ESPERA_DAS_CARTAS = 1000;
/** A entrada dura no mínimo isto, mesmo com a tela pronta (e não espera a faixa encher). */
const MINIMO = 700;
export const SOME = 150;
/** Com a carga demorando mais que isto, a camada sai e fica a espera da própria tela. */
const LIMITE = 8000;

export const CURVA = 'cubic-bezier(.2,.8,.2,1)';
/** O recorte que mostra só o retângulo da carta (o que sobra para cada lado da janela). */
const recorteDe = (r: Lugar) => `inset(${Math.max(0, r.top)}px ${Math.max(0, window.innerWidth - r.left - r.width)}px ${Math.max(0, window.innerHeight - r.top - r.height)}px ${Math.max(0, r.left)}px round 14px)`;
const TELA_TODA = 'inset(0px 0px 0px 0px round 0px)';

/**
 * A camada das animações dos módulos (6.102.2), por cima das telas e montada fora das rotas. Não recebe foco nem clique: a navegação começou no clique, e quem quer trabalhar trabalha.
 */
export function EntradaNoModulo() {
  const entrada = useEntrada();
  if (entrada.fase === 'entrando') return <Entrando key={entrada.vez} entrada={entrada} />;
  if (entrada.fase === 'voltando') return <Voltando key={entrada.vez} entrada={entrada} />;
  return null;
}

const CLASSE_DA_CAMADA = 'pointer-events-none fixed inset-0 z-50 overflow-hidden bg-camada text-white';

/** A volta: a camada cobre a tela com a arte da carta e encolhe até ela, o inverso da entrada. */
function Voltando({ entrada: { arte, destino } }: { entrada: EstadoDaEntrada }) {
  const camada = useRef<HTMLDivElement>(null);
  // as cartas aparecem quando os acessos respondem: a camada não fica esperando por eles
  useEffect(() => {
    if (destino !== undefined) return;
    const t = setTimeout(() => pousar(null), ESPERA_DAS_CARTAS);
    return () => clearTimeout(t);
  }, [destino]);
  useLayoutEffect(() => {
    if (destino === undefined) return;
    const el = camada.current;
    if (!el || typeof el.animate !== 'function') return terminar();
    const dura = destino ? ENCOLHE : SOME;
    // no fim do encolher a camada se desfaz sobre a carta de verdade, para a arte não trocar de uma vez
    el.animate(destino ? [{ clipPath: TELA_TODA, opacity: 1 }, { opacity: 1, offset: 0.8 }, { clipPath: recorteDe(destino), opacity: 0 }] : [{ opacity: 1 }, { opacity: 0 }], { duration: dura, easing: CURVA, fill: 'forwards' });
    const t = setTimeout(terminar, dura);
    return () => clearTimeout(t);
  }, [destino]);
  return (
    <div ref={camada} inert data-volta-do-modulo="" className={CLASSE_DA_CAMADA}>
      {arte && <ArteDaCamada arte={arte} />}
    </div>
  );
}

function Entrando({ entrada: { nome, arte, origem } }: { entrada: EstadoDaEntrada }) {
  const camada = useRef<HTMLDivElement>(null);
  // o roteador parou: a tela de destino carregou (ou falhou)
  const parado = useRouterState({ select: (s) => s.status === 'idle' && !s.isLoading });
  const falhou = useRouterState({ select: (s) => s.matches.some((m) => m.status === 'error' || m.status === 'notFound') });
  const [minimo, setMinimo] = useState(false);
  const [esgotado, setEsgotado] = useState(false);
  const [saindo, setSaindo] = useState(false);

  useLayoutEffect(() => {
    const el = camada.current;
    if (!el || typeof el.animate !== 'function') return terminar();
    el.animate([{ clipPath: origem ? recorteDe(origem) : TELA_TODA }, { clipPath: TELA_TODA }], { duration: CRESCE, easing: CURVA, fill: 'both' });
  }, []);
  useEffect(() => {
    const a = setTimeout(() => setMinimo(true), MINIMO);
    const b = setTimeout(() => setEsgotado(true), LIMITE);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
  }, []);
  // decidido sair, sai: uma navegação nova no meio do sumiço não traz a camada de volta
  useEffect(() => {
    if (falhou || esgotado || (minimo && parado)) setSaindo(true);
  }, [falhou, esgotado, minimo, parado]);
  useEffect(() => {
    if (!saindo) return;
    camada.current?.animate?.([{ opacity: 1 }, { opacity: 0 }], { duration: SOME, fill: 'forwards' });
    const t = setTimeout(terminar, SOME);
    return () => clearTimeout(t);
  }, [saindo]);

  return (
    <div ref={camada} inert data-entrada-no-modulo="" className={CLASSE_DA_CAMADA}>
      {arte && <ArteDaCamada arte={arte} />}
      <div className="miolo-da-camada absolute inset-x-[8%] bottom-[16%] grid gap-3">
        <span className="saudacao-sobre-a-foto text-corpo font-medium text-white/85">Entrando em</span>
        <b className="saudacao-sobre-a-foto font-cond text-entrada font-semibold break-words">{nome}</b>
        <FaixaRefletiva modo="enchendo" tamanho="grande" className="mt-2 max-w-md" />
      </div>
    </div>
  );
}
