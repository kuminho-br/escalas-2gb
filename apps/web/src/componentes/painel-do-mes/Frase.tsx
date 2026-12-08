import { Fragment } from 'react';
import type { Pedaco } from '@/lib/painel-do-mes';
import { cn } from '@/lib/utils';

/** A resposta do mês em palavras, antes do gráfico: os dias mais cheio e mais vazio são botões que marcam o dia. */
export function Frase({ frase, marcado, aoEscolher }: { frase: { vazia: boolean; pedacos: Pedaco[] }; marcado: number | null; aoEscolher: (dia: number) => void }) {
  return (
    <p data-leitura className={cn('pm-leitura', frase.vazia && 'vazia')}>
      {frase.pedacos.map((x, i) =>
        typeof x === 'string' ? (
          <Fragment key={i}>{x}</Fragment>
        ) : 'forte' in x ? (
          <b key={i}>{x.forte}</b>
        ) : (
          <button key={i} type="button" aria-pressed={marcado === x.dia} onClick={() => aoEscolher(x.dia)}>
            {x.rotulo}
          </button>
        ),
      )}
    </p>
  );
}
