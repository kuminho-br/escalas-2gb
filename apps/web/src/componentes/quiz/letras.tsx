import type { LetraDoQuiz } from 'contratos';
import { cn } from '@/lib/utils';

/** Cada alternativa tem letra, forma e cor, para quem não distingue cores (6.118). As cores levam texto branco nas três telas. */
export const ALTERNATIVAS: Record<LetraDoQuiz, { forma: string; cor: string; d: string }> = {
  A: { forma: 'triângulo', cor: 'var(--color-quiz-a)', d: 'M10 2 19 18H1z' },
  B: { forma: 'losango', cor: 'var(--color-quiz-b)', d: 'M10 1 19 10 10 19 1 10z' },
  C: { forma: 'círculo', cor: 'var(--color-quiz-c)', d: 'M10 1a9 9 0 1 1 0 18 9 9 0 0 1 0-18z' },
  D: { forma: 'quadrado', cor: 'var(--color-quiz-d)', d: 'M2 2h16v16H2z' },
};

/** O que o leitor de tela diz de uma alternativa. */
export const nomeDaAlternativa = (letra: LetraDoQuiz, texto: string) => `${letra}, ${ALTERNATIVAS[letra].forma}: ${texto}`;

/** A forma e a letra da alternativa, juntas; o tamanho vem do texto ao redor (`em`). */
export function Marca({ letra, className }: { letra: LetraDoQuiz; className?: string }) {
  const { forma, d } = ALTERNATIVAS[letra];
  return (
    <span aria-hidden className={cn('flex shrink-0 items-center gap-[0.35em] font-numero leading-none font-bold', className)}>
      <svg viewBox="0 0 20 20" data-forma={forma} className="size-[1em] fill-current">
        <path d={d} />
      </svg>
      {letra}
    </span>
  );
}
