import { useLayoutEffect, useSyncExternalStore } from 'react';
import type { Tema } from 'contratos';

/**
 * O tema da tela (6.102.1, 6.208). Duas coisas pedem o escuro: a escolha "Escuro" da conta, que vale em todas as telas, e as telas que são sempre escuras (a inicial e os Destaques), enquanto
 * estão montadas. O atributo vai no `<html>`, para valer também nas janelas que abrem por cima. O "claro" ainda não é oferecido: enquanto isso, ele é o "padrao".
 */
let daConta: Tema = 'padrao';
let sempreEscuras = 0;
const ouvintes = new Set<() => void>();

function pintar(): void {
  if (daConta === 'escuro' || sempreEscuras > 0) document.documentElement.dataset.tema = 'escuro';
  else delete document.documentElement.dataset.tema;
}

/** Aplica o tema da conta (ao entrar, ao escolher nas Preferências e ao voltar de uma gravação recusada). */
export function aplicarTema(tema: Tema): void {
  daConta = tema;
  pintar();
  ouvintes.forEach((avisar) => avisar());
}

const assinar = (avisar: () => void) => {
  ouvintes.add(avisar);
  return () => void ouvintes.delete(avisar);
};

/** O tema que está valendo para a conta, para marcar a opção nas Preferências. */
export function useTemaDaConta(): Tema {
  return useSyncExternalStore(assinar, () => daConta, () => 'padrao');
}

/** Nas telas que são sempre escuras: a inicial (no Padrão) e os Destaques. */
export function usarTemaDaInicial(): void {
  // antes da primeira pintura, para a tela não nascer clara e escurecer
  useLayoutEffect(() => {
    sempreEscuras += 1;
    pintar();
    return () => {
      sempreEscuras -= 1;
      pintar();
    };
  }, []);
}
