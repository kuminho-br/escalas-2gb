// O clique que soa (6.102.9): o toque curto e agudo, ao soltar um elemento com o botão com peso da 6.136 (`COM_PESO`, que leva a marca `com-peso`). Um ouvinte só, no documento: nenhuma peça
// precisa saber do som. Desde a 6.196 ele só soa na tela inicial (`naInicial`); nas outras ficam os sons que informam algo (o encaixe e a recusa). A placa dos próximos serviços
// (`placa-com-peso`) tem o som dela, o "abrir", e não soma o clique. Com a chave desligada, `sentir` não faz nada.
import { useEffect } from 'react';
import { sentir } from './sensacao';

export function useSomDoClique(naInicial: boolean): void {
  useEffect(() => {
    if (!naInicial) return;
    const aoSoltar = (e: MouseEvent) => {
      if (e.target instanceof Element && e.target.closest('.com-peso')) sentir('clique');
    };
    document.addEventListener('click', aoSoltar);
    return () => document.removeEventListener('click', aoSoltar);
  }, [naInicial]);
}
