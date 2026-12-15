import { cn } from '@/lib/utils';

// Os dois ícones da linha de quem saiu (6.181, mockup `afastado-que-manteve`): a seta para baixo de quem saiu por afastamento (vermelha) e a troca de quem saiu numa permuta (vinho). Desenhados como no
// mockup, num quadro de 24 × 24, para a tela e o documento serem a mesma peça; só enfeite (o texto da linha diz o que eles dizem).

/** A seta para baixo de quem saiu por afastamento: a haste `M12 4v15` e a ponta `m6 13 6 6 6-6`, traço de 2,4, na cor de alerta. */
export function SetaDeSaida({ className }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" className={cn('size-3.5 shrink-0 text-alerta', className)}>
      <path d="M12 4v15" />
      <path d="m6 13 6 6 6-6" />
    </svg>
  );
}

/** A troca de quem saiu numa permuta: as duas setas, traço de 2, em vinho. */
export function IconeDeTroca({ className }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={cn('size-3.5 shrink-0 text-vinho-texto', className)}>
      <path d="M7 4 3 8l4 4" />
      <path d="M3 8h14" />
      <path d="m17 20 4-4-4-4" />
      <path d="M21 16H7" />
    </svg>
  );
}
