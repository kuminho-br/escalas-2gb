// As peças comuns das telas de ocorrências (6.210.2): o selo do estado (sempre cor, ícone e nome juntos) e o ícone da viatura.
import type { EstadoDaOcorrencia } from 'contratos';
import { Ambulance, Ban, Car, Truck } from 'lucide-react';
import { cn } from '@/lib/utils';
import { ESTADOS } from './formatos';

export function SeloDoEstado({ estado, pequeno }: { estado: EstadoDaOcorrencia; pequeno?: boolean }) {
  const { nome, Icone, selo } = ESTADOS[estado];
  return (
    <span className={cn('inline-flex shrink-0 items-center gap-1.5 rounded-full pr-2.5 pl-2 text-apoio leading-none font-semibold whitespace-nowrap', pequeno ? 'h-5.5' : 'h-6.5', selo)}>
      <Icone aria-hidden className={pequeno ? 'size-3.5' : 'size-4'} strokeWidth={1.8} />
      {nome}
    </span>
  );
}

/** O ícone sai do tipo de viatura do modelo de guarnição (texto livre): ambulância, carro leve ou caminhão. */
export function IconeDaViatura({ tipo, className }: { tipo: string | null; className?: string }) {
  const Icone = /^(AR|USA|USB|UR)\b|ambul/i.test(tipo ?? '') ? Ambulance : /^(ACO|APH|AP)\b|picape|pick-?up|4x4/i.test(tipo ?? '') ? Car : Truck;
  return <Icone aria-hidden className={cn('size-4.5 shrink-0', className)} strokeWidth={1.8} />;
}

/** A anulada: cinza, com o ícone e o nome (não conta em lugar nenhum). */
export function SeloDaAnulada({ pequeno }: { pequeno?: boolean }) {
  return (
    <span className={cn('inline-flex shrink-0 items-center gap-1.5 rounded-full bg-passa pr-2.5 pl-2 text-apoio leading-none font-semibold whitespace-nowrap text-apagado ring-1 ring-encaixe ring-inset', pequeno ? 'h-5.5' : 'h-6.5')}>
      <Ban aria-hidden className={pequeno ? 'size-3.5' : 'size-4'} strokeWidth={1.8} />
      Anulada
    </span>
  );
}
