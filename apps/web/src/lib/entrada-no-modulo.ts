// O armazém da entrada e da volta dos módulos (6.102.2), no padrão do armazém da transição do login: fora das rotas, para durar enquanto a tela troca.
import type { CartaContada } from 'contratos';
import { useSyncExternalStore } from 'react';

export type EstadoDaEntrada = {
  /** A carta da tela em que a pessoa estava antes de voltar ao início: é para ela que a volta encolhe. */
  cartaAnterior: CartaContada | null;
};

let estado: EstadoDaEntrada = { cartaAnterior: null };
const ouvintes = new Set<() => void>();

function publicar(novo: Partial<EstadoDaEntrada>) {
  estado = { ...estado, ...novo };
  for (const f of ouvintes) f();
}

export function marcarCartaAnterior(carta: CartaContada | null): void {
  if (carta !== estado.cartaAnterior) publicar({ cartaAnterior: carta });
}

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
