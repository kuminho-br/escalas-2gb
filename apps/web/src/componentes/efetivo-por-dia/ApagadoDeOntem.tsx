import type { CSSProperties } from 'react';
import { cn } from '@/lib/utils';

/**
 * Quem vem do dia anterior no Efetivo por dia (6.133, item 139, forma B do mockup aprovado) e, desde a 6.280 (item 243), quem é do dia seguinte antes das 08h: a placa apagada das duas pontas, em cinza bem claro, sobre a
 * hachura quase sumindo. Com a matrícula, tem três linhas como a placa de hoje (a patente em cima, o nome de guerra no meio e a matrícula embaixo), sem a cor do serviço nem a etiqueta; sem ela (a lista "Sem escala"), fica
 * numa linha só, patente e nome. O que a placa não escreve (a função, de que dia vem, desde quando ou até quando) vai no nome acessível e na dica. Não se pega nem recebe soltar: se muda no dia em que o turno começa, e o clique,
 * quando há para onde ir, leva até lá (6.106).
 */
export function ApagadoDeOntem({ patente, nome, matricula, rotuloAcessivel, dica, aoClicar, className, style }: { patente: string; nome: string; matricula?: string; rotuloAcessivel: string; dica: string; aoClicar?: () => void; className?: string; style?: CSSProperties }) {
  const empilhada = matricula !== undefined;
  const classe = cn(
    'hachura-ontem h-full min-h-0 w-full min-w-0 rounded-controle text-left text-apoio leading-tight break-words',
    empilhada ? 'grid content-center gap-px py-1.25 pr-2 pl-2.75' : 'flex flex-wrap content-center items-center gap-x-1 px-2',
    className,
  );
  const corpo = empilhada ? (
    <>
      <span className="font-normal text-ontem-patente">{patente}</span>
      <span className="font-cond text-corpo leading-snug font-medium text-ontem">{nome}</span>
      <span className="font-normal text-ontem-patente">{matricula}</span>
    </>
  ) : (
    <>
      <span className="font-normal text-ontem-patente">{patente}</span>{' '}
      <span className="font-cond font-medium text-ontem">{nome}</span>
    </>
  );
  return aoClicar ? (
    <button type="button" data-ontem aria-label={rotuloAcessivel} title={dica} onClick={aoClicar} className={cn(classe, 'cursor-pointer hover:bg-tinta/5 focus-visible:z-10')} style={style}>
      {corpo}
    </button>
  ) : (
    <div data-ontem role="group" aria-label={rotuloAcessivel} title={dica} className={classe} style={style}>
      {corpo}
    </div>
  );
}
