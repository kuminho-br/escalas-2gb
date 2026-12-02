import { useLayoutEffect } from 'react';

/** O tema escuro da tela inicial (6.102.1): ligado enquanto ela está montada. Vai no `<html>`, para valer também nas janelas que abrem por cima. */
export function usarTemaDaInicial(): void {
  // antes da primeira pintura, para a tela não nascer clara e escurecer
  useLayoutEffect(() => {
    document.documentElement.dataset.tema = 'escuro';
    return () => {
      delete document.documentElement.dataset.tema;
    };
  }, []);
}
