import type { CSSProperties } from 'react';
import { cn } from '@/lib/utils';

/**
 * Quem vem do dia anterior no Efetivo por dia (6.133, item 139, forma B do mockup aprovado): só a patente e o nome, em cinza bem claro e sem negrito, sobre a hachura quase sumindo. Não é a placa do
 * site (sem faixa de serviço, selo nem matrícula): é o que continua de ontem, só para ler de relance. O que a linha não escreve (a função, de que dia vem, até que horas, a matrícula) vai no nome
 * acessível e na dica. Não se pega nem recebe soltar: se muda no dia em que o turno começou, e o clique, quando há para onde ir, leva até lá (6.106).
 */
export function ApagadoDeOntem({ patente, nome, rotuloAcessivel, dica, aoClicar, className, style }: { patente: string; nome: string; rotuloAcessivel: string; dica: string; aoClicar?: () => void; className?: string; style?: CSSProperties }) {
  const classe = cn('hachura-ontem flex h-full min-h-0 w-full min-w-0 flex-wrap content-center items-center gap-x-1 rounded-controle px-2 text-left text-apoio leading-tight break-words', className);
  const corpo = (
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
