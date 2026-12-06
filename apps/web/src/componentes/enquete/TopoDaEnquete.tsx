import { Link } from '@tanstack/react-router';
import type { ReactNode } from 'react';

/** O topo das telas da enquete (mockup, `.enq-topo`): a volta para a tela inicial, o nome e, à direita, o que a tela quiser. */
export function TopoDaEnquete({ children }: { children?: ReactNode }) {
  return (
    <header className="enq-topo">
      <Link to="/" className="enq-volta">Tela inicial</Link>
      <h1>Destaques do 2º GB</h1>
      {children}
    </header>
  );
}

/** Uma tela da enquete sem o que mostrar: o topo e uma frase. */
export function RecadoDaEnquete({ children }: { children: ReactNode }) {
  return (
    <div className="ti enq recado">
      <TopoDaEnquete />
      <div className="enq-recado">{children}</div>
    </div>
  );
}
