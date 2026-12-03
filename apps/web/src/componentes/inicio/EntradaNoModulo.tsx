import { useRouterState } from '@tanstack/react-router';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { FaixaRefletiva } from '@/componentes/FaixaRefletiva';
import { ArteDaCamada } from '@/componentes/inicio/ArteDaCamada';
import { terminar, useEntrada, type EstadoDaEntrada } from '@/lib/entrada-no-modulo';

/** A carta cresce até a tela. */
const CRESCE = 450;
/** A entrada dura no mínimo isto, mesmo com a tela pronta (e não espera a faixa encher). */
const MINIMO = 700;
const SOME = 150;
/** Com a carga demorando mais que isto, a camada sai e fica a espera da própria tela. */
const LIMITE = 8000;

const CURVA = 'cubic-bezier(.2,.8,.2,1)';
/** O recorte que mostra só o retângulo da carta (o que sobra para cada lado da janela). */
export const recorteDe = (r: DOMRect) => `inset(${Math.max(0, r.top)}px ${Math.max(0, window.innerWidth - r.right)}px ${Math.max(0, window.innerHeight - r.bottom)}px ${Math.max(0, r.left)}px round 14px)`;
export const TELA_TODA = 'inset(0px 0px 0px 0px round 0px)';

/**
 * A camada das animações dos módulos (6.102.2), por cima das telas e montada fora das rotas. Não recebe foco nem clique: a navegação começou no clique, e quem quer trabalhar trabalha.
 */
export function EntradaNoModulo() {
  const entrada = useEntrada();
  if (entrada.fase !== 'entrando') return null;
  return <Entrando key={entrada.vez} entrada={entrada} />;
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
    <div ref={camada} inert data-entrada-no-modulo="" className="pointer-events-none fixed inset-0 z-50 overflow-hidden bg-casco text-white">
      {arte && <ArteDaCamada arte={arte} />}
      <div className="miolo-da-camada absolute inset-x-[8%] bottom-[16%] grid gap-3">
        <span className="saudacao-sobre-a-foto text-corpo font-medium text-white/85">Entrando em</span>
        <b className="saudacao-sobre-a-foto font-cond text-entrada font-semibold break-words">{nome}</b>
        <FaixaRefletiva modo="enchendo" tamanho="grande" className="mt-2 max-w-md" />
      </div>
    </div>
  );
}
