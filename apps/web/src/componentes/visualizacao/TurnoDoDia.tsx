import type { TurnoNaCorporacao } from 'contratos';
import { CartaoDaGuarnicaoDoDia } from '@/componentes/visualizacao/CartaoDaGuarnicaoDoDia';
import { pluralDe, reguaDoTurno, textoDoTurno } from '@/lib/efetivo-da-corporacao';

/**
 * Um turno do dia de serviço no Efetivo do dia (6.158): o título com o horário e quantas guarnições estão ativadas, a régua das 24 h do dia com a posição do turno e os cartões das guarnições.
 * `primeiroCartao` é a posição do primeiro cartão do turno no dia inteiro (a cascata continua de um turno para o outro).
 */
export function TurnoDoDia({ turno, dia, primeiroCartao }: { turno: TurnoNaCorporacao; dia: string; primeiroCartao: number }) {
  const ativadas = turno.guarnicoes.filter((g) => g.ativada).length;
  const { de, ate } = reguaDoTurno(turno.inicio, turno.fim);
  return (
    <section aria-label={`Turno ${turno.letra}`} className="grid gap-2.5">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-b-2 border-tinta pb-1.5">
        <h2 className="font-cond text-bloco leading-none font-bold">Turno {turno.letra}</h2>
        <span className="text-corpo font-medium text-apagado">{textoDoTurno(turno, dia)}</span>
        <span className="ml-auto text-apoio text-apagado">{`${ativadas} de ${pluralDe(turno.guarnicoes.length, 'guarnição ativada', 'guarnições ativadas')}`}</span>
      </div>
      <div aria-hidden className="relative mt-0.5 mb-1 h-2.5 overflow-hidden rounded-full bg-linha">
        <i className="absolute inset-y-0 origin-left rounded-full bg-tinta motion-safe:animate-regua" style={{ left: `${de}%`, width: `${ate}%` }} />
      </div>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,18.75rem),1fr))] items-start gap-3">
        {turno.guarnicoes.map((g, i) => (
          <CartaoDaGuarnicaoDoDia key={g.guarnicaoId} g={g} ordem={primeiroCartao + i} />
        ))}
      </div>
    </section>
  );
}
