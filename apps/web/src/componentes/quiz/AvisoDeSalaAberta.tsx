import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Gauge } from 'lucide-react';
import { consultaSalasAbertas } from '@/api/quiz';
import { Button } from '@/componentes/ui/button';

/** A sala do quiz aberta, no alto da tela inicial do Laboratório (6.118): quem está de serviço no horário entra por aqui, sem código; quem abriu volta à condução. */
export function AvisoDeSalaAberta() {
  const salas = useQuery(consultaSalasAbertas()).data;
  if (!salas?.length) return null;
  return (
    <section aria-label="Quiz aberto" className="mt-4 grid gap-2">
      {salas.map((s) => (
        <div key={s.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-superficie border-2 border-vinho bg-superficie px-4 py-3">
          <Gauge aria-hidden className="size-8 shrink-0 text-vinho" strokeWidth={1.75} />
          <p className="min-w-0 flex-1 text-corpo">
            <span className="block font-cond text-nome font-semibold">O quiz da instrução está aberto</span>
            {`${s.baralho}, ${s.unidadeSigla}`}
          </p>
          <Button asChild className="max-sm:w-full">
            <Link to={s.conduzo ? '/quiz/conduzir/$id' : '/quiz/sala/$id'} params={{ id: s.id }}>{s.conduzo ? 'Conduzir' : 'Entrar na sala'}</Link>
          </Button>
        </div>
      ))}
    </section>
  );
}
