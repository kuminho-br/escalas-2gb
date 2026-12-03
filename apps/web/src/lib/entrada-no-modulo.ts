// O armazém da entrada e da volta dos módulos (6.102.2), no padrão do armazém da transição do login: fora das rotas, para durar enquanto a tela troca. Quem desenha é a camada
// `componentes/inicio/EntradaNoModulo`, montada na raiz.
import type { CartaContada } from 'contratos';
import type { LucideIcon } from 'lucide-react';
import { useSyncExternalStore } from 'react';
import { pedeMenosMovimento } from './transicao-login/regra';

/** O desenho da carta, que a camada repete em tela cheia: a foto do quartel (e o ponto dela) ou o ícone grande em marca d'água. */
export type ArteDaCarta = { foto: 'quartel' | null; corte?: string; Icone: LucideIcon };
/** As cartas que animam: as contadas e a dos Retornos (que não é um módulo e não conta). */
export type CartaAnimada = CartaContada | 'retornos';
/** O lugar de uma carta na página (já somada a rolagem, para valer depois que a tela rola). */
export type Lugar = { left: number; top: number; width: number; height: number };

export type EstadoDaEntrada = {
  fase: 'parada' | 'entrando' | 'voltando';
  /** muda a cada animação: uma segunda começa a camada do zero */
  vez: number;
  carta?: CartaAnimada;
  nome?: string;
  arte?: ArteDaCarta;
  /** o lugar da carta clicada, de onde a camada cresce */
  origem?: DOMRect;
  /** o lugar de cada carta na hora da saída, para o deslize das que mudarem na volta */
  retratos?: Record<string, Lugar>;
  /** na volta, para onde a camada encolhe (na janela): undefined enquanto as cartas não apareceram; null = não há carta, a camada só some */
  destino?: Lugar | null;
  /** A carta da tela em que a pessoa estava antes de voltar ao início: é para ela que a volta encolhe. */
  cartaAnterior: CartaContada | null;
};

const INICIAL: EstadoDaEntrada = { fase: 'parada', vez: 0, cartaAnterior: null };
let estado: EstadoDaEntrada = INICIAL;
const ouvintes = new Set<() => void>();

function publicar(novo: EstadoDaEntrada) {
  estado = novo;
  for (const f of ouvintes) f();
}

/** Há como animar: o navegador anima e o aparelho não pede menos movimento. Sem isso, tudo acontece direto. */
export const podeAnimar = (): boolean => typeof Element.prototype.animate === 'function' && !pedeMenosMovimento();

export const naPagina = ({ left, top, width, height }: Lugar): Lugar => ({ left: left + window.scrollX, top: top + window.scrollY, width, height });
export const naJanela = ({ left, top, width, height }: Lugar): Lugar => ({ left: left - window.scrollX, top: top - window.scrollY, width, height });

/** O lugar de cada carta do mosaico na página, pela chave dela. */
export function retratarCartas(): Record<string, Lugar> {
  return Object.fromEntries([...document.querySelectorAll<HTMLElement>('li[data-carta]')].map((el) => [el.dataset.carta!, naPagina(el.getBoundingClientRect())]));
}

/** A pessoa entrou por uma carta: a camada começa (a navegação já está acontecendo). */
export function entrar(d: { carta: CartaAnimada; nome: string; arte: ArteDaCarta; origem: DOMRect; retratos: Record<string, Lugar> }): void {
  publicar({ ...d, fase: 'entrando', vez: estado.vez + 1, cartaAnterior: estado.cartaAnterior });
}

/** A tela inicial montou com a carta de onde a pessoa veio: a camada cobre a tela com a arte dela. O que serviu à volta é esquecido aqui, para ela não se repetir. */
export function voltar(d: { carta: CartaContada; nome: string; arte: ArteDaCarta }): void {
  publicar({ ...d, fase: 'voltando', vez: estado.vez + 1, cartaAnterior: null });
}

/** As cartas apareceram (ou a camada desistiu de esperá-las): diz para onde a camada encolhe; null = ela só some. */
export function pousar(destino: Lugar | null): void {
  if (estado.fase === 'voltando' && estado.destino === undefined) publicar({ ...estado, destino });
}

/** A tela inicial montou sem volta: esquece de onde se veio e os lugares guardados. */
export function esquecerSaida(): void {
  if (estado.cartaAnterior !== null || estado.retratos) publicar({ ...estado, cartaAnterior: null, retratos: undefined });
}

/** A camada saiu. Depois da entrada, os retratos e a carta anterior ficam para a volta. */
export function terminar(): void {
  if (estado.fase !== 'parada') publicar({ fase: 'parada', vez: estado.vez, retratos: estado.retratos, cartaAnterior: estado.cartaAnterior });
}

export function marcarCartaAnterior(carta: CartaContada | null): void {
  if (carta !== estado.cartaAnterior) publicar({ ...estado, cartaAnterior: carta });
}

/** Volta ao começo (os testes). */
export const reiniciarEntrada = (): void => publicar(INICIAL);

export const estadoDaEntrada = (): EstadoDaEntrada => estado;

const assinar = (f: () => void) => {
  ouvintes.add(f);
  return () => {
    ouvintes.delete(f);
  };
};
export function useEntrada(): EstadoDaEntrada {
  return useSyncExternalStore(assinar, estadoDaEntrada, estadoDaEntrada);
}
