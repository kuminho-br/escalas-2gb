import { useEffect } from 'react';
import { sentir } from '@/lib/sensacao';
import { cn } from '@/lib/utils';

/** O carimbo vermelho da missão cumprida (6.102.4): um círculo com o visto, sem palavra. Grande, bate sobre a linha; pequeno, marca as cumpridas. É desenho: quem diz "cumprida" é a leitura de tela. */
export function Carimbo({ tamanho, className }: { tamanho: 'grande' | 'pequeno'; className?: string }) {
  // o carimbo grande é o que bate na missão que acaba de ser cumprida (6.102.9: o baque grave e a vibração); o pequeno só marca as cumpridas
  useEffect(() => {
    if (tamanho === 'grande') sentir('carimbo');
  }, []);
  return (
    <svg aria-hidden="true" data-carimbo={tamanho} viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} className={cn('flex-none text-alerta', tamanho === 'grande' ? 'carimbo-grande size-14' : 'size-4', className)}>
      <circle cx={24} cy={24} r={20.5} strokeDasharray="58 3 34 2 26 4" />
      <circle cx={24} cy={24} r={15.5} strokeWidth={1.4} />
      <path d="M15.5 24.5l6 6 11.5-13" strokeWidth={4.5} />
    </svg>
  );
}
